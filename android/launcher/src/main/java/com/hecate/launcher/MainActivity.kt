package com.hecate.launcher

import android.content.ActivityNotFoundException
import android.content.Intent
import android.os.Bundle
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp

/**
 * Safety-first HOME entry point.
 * No avatar, app control, microphone, credentials or conversation content is
 * exposed until real offline two-factor verification is implemented.
 * This development-only build intentionally does NOT mock an unlock.
 */
class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            MaterialTheme { LockedHome(onRestoreHome = ::openHomeSettings) }
        }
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
private fun LockedHome(onRestoreHome: () -> Unit) {
    Column(
        modifier = Modifier.fillMaxSize()
            .background(Color(0xFF0A1011))
            .padding(28.dp),
        verticalArrangement = Arrangement.Center
    ) {
        Text("Aldar is locked", color = Color(0xFFE7F4EB),
            style = MaterialTheme.typography.headlineMedium)
        Spacer(Modifier.height(16.dp))
        Text(
            "First setup requires a strong password and a FIDO2 key or authenticator app. " +
            "You may later choose a four-digit PIN instead of the password, " +
            "but a second factor remains mandatory. Verification is not implemented. " +
            "The assistant and app launcher remain disabled.",
            color = Color(0xFFBBC9C0)
        )
        Spacer(Modifier.height(20.dp))
        Button(onClick = onRestoreHome) {
            Text("Choose another Home app")
        }
    }
}
