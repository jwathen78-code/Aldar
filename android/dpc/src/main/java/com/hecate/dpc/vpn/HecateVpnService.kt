package com.hecate.dpc.vpn

import android.content.Intent
import android.net.VpnService

/**
 * Disabled placeholder: creating a VPN with a 0.0.0.0/0 route but no packet
 * forwarding can black-hole the user's connectivity.
 *
 * The manifest explicitly disables this service. Keep it inactive until a
 * complete forwarding stack passes DNS, routing, leak and recovery tests.
 */
class HecateVpnService : VpnService() {
    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        stopSelf(startId)
        return START_NOT_STICKY
    }
}
