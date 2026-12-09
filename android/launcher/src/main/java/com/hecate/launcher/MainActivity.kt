package com.hecate.launcher

import android.content.ActivityNotFoundException
import android.content.Intent
import android.os.Bundle
import android.provider.Settings
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import com.hecate.launcher.security.NativeAuthenticator

/** Safety-first native HOME entry point with local two-factor app unlock. */
class MainActivity : ComponentActivity() {
    private lateinit var authenticator: NativeAuthenticator
    private var authenticated by mutableStateOf(false)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.setFlags(WindowManager.LayoutParams.FLAG_SECURE, WindowManager.LayoutParams.FLAG_SECURE)
        authenticator = NativeAuthenticator(this)
        setContent {
            MaterialTheme {
                if (authenticated) {
                    VerifiedHome(onLock = { authenticated = false }, onRestoreHome = ::openHomeSettings)
                } else {
                    NativeAuthScreen(
                        authenticator = authenticator,
                        onAuthenticated = { authenticated = true },
                        onRestoreHome = ::openHomeSettings,
                    )
                }
            }
        }
    }

    override fun onStop() {
        // Never keep a controlling Aldar session alive after leaving the foreground.
        authenticated = false
        super.onStop()
    }

    private fun openHomeSettings() {
        try {
            startActivity(Intent(Settings.ACTION_HOME_SETTINGS))
        } catch (_: ActivityNotFoundException) {
            startActivity(Intent(Settings.ACTION_SETTINGS))
        }
    }
}

@Composable
private fun NativeAuthScreen(
    authenticator: NativeAuthenticator,
    onAuthenticated: () -> Unit,
    onRestoreHome: () -> Unit,
) {
    var password by remember { mutableStateOf("") }
    var confirmation by remember { mutableStateOf("") }
    var code by remember { mutableStateOf("") }
    var pendingSecret by remember { mutableStateOf<ByteArray?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var enrolled by remember { mutableStateOf(false) }
    var storageError by remember { mutableStateOf(false) }

    try {
        enrolled = authenticator.isEnrolled()
    } catch (_: Exception) {
        storageError = true
    }

    Column(
        modifier = Modifier.fillMaxSize().background(Color(0xFF0A1011)).padding(28.dp),
        verticalArrangement = Arrangement.Center,
    ) {
        Text("Aldar · Native authentication", color = Color(0xFFE7F4EB),
            style = MaterialTheme.typography.headlineSmall)
        Spacer(Modifier.height(12.dp))
        Text(
            "This launcher requires a strong password and a six-digit authenticator code on every unlock. " +
                "No chat, app controls, or device policy actions are available in this development build.",
            color = Color(0xFFBBC9C0),
        )
        Spacer(Modifier.height(18.dp))

        if (storageError) {
            Text("Secure authentication storage is unavailable. Access remains locked.", color = Color(0xFFFFB4AB))
        } else if (!enrolled) {
            Text("First-time setup", color = Color(0xFFE7F4EB), style = MaterialTheme.typography.titleMedium)
            Spacer(Modifier.height(8.dp))
            OutlinedTextField(
                value = password,
                onValueChange = { password = it; error = null },
                label = { Text("Strong password (12+ characters)") },
                visualTransformation = PasswordVisualTransformation(),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
            )
            Spacer(Modifier.height(8.dp))
            OutlinedTextField(
                value = confirmation,
                onValueChange = { confirmation = it; error = null },
                label = { Text("Confirm password") },
                visualTransformation = PasswordVisualTransformation(),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
            )
            if (pendingSecret == null) {
                Spacer(Modifier.height(12.dp))
                Button(onClick = {
                    if (password.length < 12 || password != confirmation) {
                        error = "Use matching passwords of at least 12 characters."
                    } else {
                        pendingSecret = authenticator.newTotpSecret()
                        error = null
                    }
                }) { Text("Create authenticator setup key") }
            } else {
                Spacer(Modifier.height(10.dp))
                Text("Add this key to an authenticator app (TOTP / SHA-1 / 6 digits / 30 seconds):",
                    color = Color(0xFFBBC9C0))
                Text(NativeAuthenticator.base32(pendingSecret!!), color = Color(0xFFFFD18B))
                Spacer(Modifier.height(8.dp))
                OutlinedTextField(
                    value = code,
                    onValueChange = { code = it.filter(Char::isDigit).take(6); error = null },
                    label = { Text("Enter the current 6-digit code to confirm setup") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
                Spacer(Modifier.height(10.dp))
                Button(onClick = {
                    try {
                        if (password != confirmation) throw IllegalArgumentException("Passwords do not match.")
                        authenticator.enroll(password.toCharArray(), pendingSecret!!, code)
                        password = ""; confirmation = ""; code = ""
                        pendingSecret?.fill(0); pendingSecret = null
                        enrolled = true
                        error = "Setup complete. Unlock with both factors."
                    } catch (e: Exception) {
                        error = e.message ?: "Enrollment failed; no account was created."
                    }
                }) { Text("Confirm and secure this installation") }
                Text("Keep the authenticator app available. Aldar stores no password or setup key in plaintext preferences.",
                    color = Color(0xFFBBC9C0), style = MaterialTheme.typography.bodySmall)
            }
        } else {
            Text("Unlock Aldar", color = Color(0xFFE7F4EB), style = MaterialTheme.typography.titleMedium)
            Spacer(Modifier.height(8.dp))
            OutlinedTextField(
                value = password,
                onValueChange = { password = it; error = null },
                label = { Text("Password") },
                visualTransformation = PasswordVisualTransformation(),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
            )
            Spacer(Modifier.height(8.dp))
            OutlinedTextField(
                value = code,
                onValueChange = { code = it.filter(Char::isDigit).take(6); error = null },
                label = { Text("Authenticator code") },
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
            )
            Spacer(Modifier.height(12.dp))
            Button(onClick = {
                val result = authenticator.unlock(password.toCharArray(), code)
                password = ""; code = ""
                if (result.unlocked) onAuthenticated() else error = result.message
            }) { Text("Unlock with both factors") }
        }

        error?.let {
            Spacer(Modifier.height(8.dp))
            Text(it, color = if (it.startsWith("Setup complete")) Color(0xFF9FE2BF) else Color(0xFFFFB4AB))
        }
        Spacer(Modifier.height(16.dp))
        Button(onClick = onRestoreHome) { Text("Choose another Home app") }
    }
}

@Composable
private fun VerifiedHome(onLock: () -> Unit, onRestoreHome: () -> Unit) {
    Column(
        modifier = Modifier.fillMaxSize().background(Color(0xFF0A1011)).padding(28.dp),
        verticalArrangement = Arrangement.Center,
    ) {
        Text("Local authentication verified", color = Color(0xFFE7F4EB),
            style = MaterialTheme.typography.headlineSmall)
        Spacer(Modifier.height(12.dp))
        Text("Both factors were checked by the Android launcher. Other Aldar features remain disabled in this build.",
            color = Color(0xFFBBC9C0))
        Spacer(Modifier.height(18.dp))
        Button(onClick = onLock) { Text("Lock now") }
        Spacer(Modifier.height(8.dp))
        Button(onClick = onRestoreHome) { Text("Choose another Home app") }
    }
}
