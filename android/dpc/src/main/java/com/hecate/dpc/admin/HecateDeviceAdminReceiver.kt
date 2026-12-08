package com.hecate.dpc.admin

import android.app.admin.DeviceAdminReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import com.hecate.dpc.policy.PolicyEngine
import com.hecate.dpc.storage.EncryptedPolicyStore

/**
 * Official Android Enterprise DeviceAdminReceiver for Hecate Local DPC (SM-S938U).
 * Enforced policies are registered directly with Android's system framework and
 * persist across restarts and DPC process termination without root access.
 */
class HecateDeviceAdminReceiver : DeviceAdminReceiver() {

    override fun onEnabled(context: Context, intent: Intent) {
        super.onEnabled(context, intent)
        EncryptedPolicyStore.recordDeviceProtectedBootEvent(context, "ADMIN_ENABLED")
    }

    override fun onProfileProvisioningComplete(context: Context, intent: Intent) {
        super.onProfileProvisioningComplete(context, intent)
        PolicyEngine(context).reconcileWithAndroid()
    }

    override fun onSecurityLogsAvailable(context: Context, intent: Intent) {
        super.onSecurityLogsAvailable(context, intent)
        val dpm = getManager(context)
        if (dpm.isDeviceOwnerApp(context.packageName)) {
            val count = dpm.retrieveSecurityLogs(getComponentName(context))?.size ?: 0
            EncryptedPolicyStore.appendAuditEntry(context, "DPC_SYSTEM", "Retrieved $count Android security log events")
        }
    }

    companion object {
        fun getComponentName(context: Context): ComponentName =
            ComponentName(context.applicationContext, HecateDeviceAdminReceiver::class.java)
    }
}
