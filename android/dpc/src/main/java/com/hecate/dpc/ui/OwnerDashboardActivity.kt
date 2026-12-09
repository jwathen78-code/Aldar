package com.hecate.dpc.ui

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import androidx.compose.material3.Text
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.hecate.dpc.policy.PolicyEngine

/**
 * Standalone OWNER administration console shipped inside :dpc.
 * Remains fully accessible from Android Settings / Samsung One UI Home
 * even if the AI launcher APK (:launcher) is terminated or uninstalled.
 */
class OwnerDashboardActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val engine = PolicyEngine(this)

        setContent {
            var status by remember { mutableStateOf(engine.reconcileWithAndroid()) }

            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .background(Color(0xFF090B0E))
                    .padding(24.dp)
            ) {
                Text(
                    text = "Hecate Local DPC",
                    color = Color(0xFFECEFF4),
                    fontSize = 26.sp,
                    fontWeight = FontWeight.SemiBold
                )
                Spacer(Modifier.height(6.dp))
                Text(
                    text = "Authority: ${status.authority} · Knox SDK: ${status.knoxAvailable}",
                    color = Color(0xFF949BA8),
                    fontSize = 13.sp
                )
                Spacer(Modifier.height(16.dp))
                Text(
                    text = "Observed restrictions: ${status.appliedCount} · Drift reported: ${status.driftKeys.size}",
                    color = Color(0xFFD4A359),
                    fontSize = 14.sp
                )
                Spacer(Modifier.height(20.dp))
                Button(onClick = { status = engine.reconcileWithAndroid() }) {
                    Text("Refresh verified status (read-only)")
                }
            }
        }
    }
}
