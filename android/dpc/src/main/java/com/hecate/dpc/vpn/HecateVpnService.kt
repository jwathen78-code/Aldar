package com.hecate.dpc.vpn

import android.content.Intent
import android.net.VpnService
import android.os.ParcelFileDescriptor

/**
 * Independent local VPN & DNS filtering service hosted inside :dpc.
 * Configured with DevicePolicyManager.setAlwaysOnVpnPackage so closing
 * the AI launcher or avatar never disconnects network protection.
 */
class HecateVpnService : VpnService() {

    private var tunnelInterface: ParcelFileDescriptor? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        establishTunnel()
        return START_STICKY
    }

    private fun establishTunnel() {
        tunnelInterface?.close()
        tunnelInterface = Builder()
            .setSession("Hecate Local DPC Tunnel")
            .addAddress("10.184.0.2", 32)
            .addDnsServer("9.9.9.9") // Independent DNS (Quad9) — no cloud AI dependency
            .addRoute("0.0.0.0", 0)
            .setBlocking(false)
            .establish()
    }

    override fun onRevoke() {
        tunnelInterface?.close()
        tunnelInterface = null
        stopSelf()
        super.onRevoke()
    }

    override fun onDestroy() {
        tunnelInterface?.close()
        tunnelInterface = null
        super.onDestroy()
    }
}
