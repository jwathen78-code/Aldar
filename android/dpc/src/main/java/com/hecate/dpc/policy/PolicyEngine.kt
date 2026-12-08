package com.hecate.dpc.policy

import android.app.admin.DevicePolicyManager
import android.app.admin.SystemUpdatePolicy
import android.content.Context
import android.os.Build
import android.os.UserManager
import com.hecate.dpc.admin.HecateDeviceAdminReceiver
import com.hecate.dpc.storage.EncryptedPolicyStore

enum class ManagementAuthority { DEVICE_OWNER, PROFILE_OWNER, DEVICE_ADMIN, UNPROVISIONED }

data class PolicyReconciliationResult(
    val authority: ManagementAuthority,
    val knoxAvailable: Boolean,
    val appliedCount: Int,
    val driftKeys: List<String>,
    val unsupportedKeys: List<String>,
)

/**
 * Local Android Enterprise & Samsung Knox policy enforcement engine.
 * Every restriction is registered with Android's system DevicePolicyManager so
 * enforcement persists even when :dpc, :launcher, or AI providers are stopped.
 */
class PolicyEngine(private val context: Context) {

    private val dpm = context.getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager
    private val admin = HecateDeviceAdminReceiver.getComponentName(context)

    fun detectAuthority(): ManagementAuthority = when {
        dpm.isDeviceOwnerApp(context.packageName) -> ManagementAuthority.DEVICE_OWNER
        dpm.isProfileOwnerApp(context.packageName) -> ManagementAuthority.PROFILE_OWNER
        dpm.isAdminActive(admin) -> ManagementAuthority.DEVICE_ADMIN
        else -> ManagementAuthority.UNPROVISIONED
    }

    /** Checks whether Samsung Knox Enterprise SDK classes are present on SM-S938U firmware. */
    fun isKnoxSdkAvailable(): Boolean = try {
        Class.forName("com.samsung.android.knox.EnterpriseDeviceManager")
        true
    } catch (_: ClassNotFoundException) {
        false
    }

    fun applyUserRestriction(restriction: String, enabled: Boolean): Boolean {
        if (detectAuthority() != ManagementAuthority.DEVICE_OWNER) return false
        return try {
            if (enabled) dpm.addUserRestriction(admin, restriction)
            else dpm.clearUserRestriction(admin, restriction)
            EncryptedPolicyStore.appendAuditEntry(context, "OWNER", "UserRestriction $restriction=$enabled")
            true
        } catch (_: SecurityException) {
            false
        }
    }

    fun setCameraDisabled(disabled: Boolean): Boolean {
        if (detectAuthority() == ManagementAuthority.UNPROVISIONED) return false
        dpm.setCameraDisabled(admin, disabled)
        return dpm.getCameraDisabled(admin) == disabled
    }

    fun setScreenCaptureDisabled(disabled: Boolean): Boolean {
        val auth = detectAuthority()
        if (auth != ManagementAuthority.DEVICE_OWNER && auth != ManagementAuthority.PROFILE_OWNER) return false
        dpm.setScreenCaptureDisabled(admin, disabled)
        return dpm.getScreenCaptureDisabled(admin) == disabled
    }

    fun setPasswordComplexityHigh(enabled: Boolean): Boolean {
        if (detectAuthority() == ManagementAuthority.UNPROVISIONED) return false
        val level = if (enabled) {
            DevicePolicyManager.PASSWORD_COMPLEXITY_HIGH
        } else {
            DevicePolicyManager.PASSWORD_COMPLEXITY_NONE
        }
        dpm.requiredPasswordComplexity = level
        return true
    }

    fun configureAlwaysOnVpn(vpnPackage: String, lockdown: Boolean): Boolean {
        if (detectAuthority() != ManagementAuthority.DEVICE_OWNER) return false
        return try {
            dpm.setAlwaysOnVpnPackage(admin, vpnPackage, lockdown)
            true
        } catch (_: Exception) {
            false
        }
    }

    fun configureSystemUpdatePolicy(windowed: Boolean): Boolean {
        if (detectAuthority() != ManagementAuthority.DEVICE_OWNER) return false
        val policy = if (windowed) {
            SystemUpdatePolicy.createWindowedInstallPolicy(120, 300) // 02:00–05:00 local
        } else {
            SystemUpdatePolicy.createAutomaticInstallPolicy()
        }
        dpm.setSystemUpdatePolicy(admin, policy)
        return true
    }

    /** Reconciles stored desired policies with Android's actual runtime enforcement state. */
    fun reconcileWithAndroid(): PolicyReconciliationResult {
        val auth = detectAuthority()
        val desired = EncryptedPolicyStore.loadDesiredPolicies(context)
        val drift = mutableListOf<String>()
        val unsupported = mutableListOf<String>()
        var applied = 0

        if (auth == ManagementAuthority.DEVICE_OWNER) {
            val bundle = dpm.getUserRestrictions(admin)
            for (key in listOf(
                UserManager.DISALLOW_DEBUGGING_FEATURES,
                UserManager.DISALLOW_USB_FILE_TRANSFER,
                UserManager.DISALLOW_INSTALL_UNKNOWN_SOURCES,
                UserManager.DISALLOW_UNINSTALL_APPS,
                UserManager.DISALLOW_CONFIG_PRIVATE_DNS,
            )) {
                val want = desired[key] == true
                val actual = bundle.getBoolean(key, false)
                if (want != actual) {
                    drift.add(key)
                    applyUserRestriction(key, want)
                }
                if (want) applied++
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                dpm.setSecurityLoggingEnabled(admin, desired["security_logging"] == true)
                dpm.setNetworkLoggingEnabled(admin, desired["network_logging"] == true)
            }
        } else {
            unsupported.add("device_owner_restrictions_require_provisioning")
        }

        EncryptedPolicyStore.appendAuditEntry(
            context,
            "DPC_RECONCILE",
            "Reconciled authority=$auth applied=$applied drift=${drift.size}"
        )

        return PolicyReconciliationResult(
            authority = auth,
            knoxAvailable = isKnoxSdkAvailable(),
            appliedCount = applied,
            driftKeys = drift,
            unsupportedKeys = unsupported,
        )
    }

    /** Authorized OWNER-only deprovisioning. */
    fun deprovisionDeviceOwner(): Boolean {
        if (!dpm.isDeviceOwnerApp(context.packageName)) return false
        EncryptedPolicyStore.appendAuditEntry(context, "OWNER", "Authorized Device Owner deprovisioning")
        @Suppress("DEPRECATION")
        dpm.clearDeviceOwnerApp(context.packageName)
        return true
    }
}
