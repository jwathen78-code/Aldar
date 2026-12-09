package com.hecate.dpc.bridge

import android.app.Service
import android.content.Intent
import android.os.IBinder
import com.hecate.bridge.IHecateDpcBridge
import com.hecate.dpc.policy.ManagementAuthority
import com.hecate.dpc.policy.PolicyEngine
import com.hecate.dpc.storage.EncryptedPolicyStore
import org.json.JSONObject
import java.util.UUID

/**
 * Signature-restricted status/proposal-only DPC bridge.
 * This does not accept privileged commands, approve proposals or apply policy.
 * Full local MFA/session binding is still an explicit release blocker.
 */
class HecateDpcBridgeService : Service() {
    private val permissionName = "com.hecate.dpc.permission.PROPOSE_POLICY"

    private fun verifyCaller() {
        enforceCallingPermission(
            permissionName,
            "Caller must be a signature-trusted Aldar native process"
        )
    }

    private val binder = object : IHecateDpcBridge.Stub() {
        override fun getSanitizedStatusJson(): String {
            verifyCaller()
            val engine = PolicyEngine(applicationContext)
            val authority = engine.detectAuthority()
            return JSONObject()
                .put("authority", authority.name)
                .put("isDeviceOwner", authority == ManagementAuthority.DEVICE_OWNER)
                .put("isProfileOwner", authority == ManagementAuthority.PROFILE_OWNER)
                .put("knoxSdkClassDetected", engine.isKnoxSdkAvailable())
                .put("knoxLicenseVerified", false)
                .put("policyWritesFromLauncherAllowed", false)
                .put("nativeMfaSessionAvailable", false)
                .put("proposalApprovalImplemented", false)
                .put("vpnAvailable", false)
                .toString()
        }

        override fun submitPolicyProposal(
            providerId: String,
            policyKey: String,
            proposedValue: String,
            rationale: String,
        ): String {
            verifyCaller()
            val validated = PolicyProposalRules.parse(
                providerId, policyKey, proposedValue, rationale
            )
            val proposalId = "prop-${UUID.randomUUID()}"
            val saved = EncryptedPolicyStore.recordPendingProposal(
                applicationContext, proposalId, validated.provider,
                validated.key, validated.value, validated.rationale
            )
            if (!saved) {
                throw SecurityException(
                    "Owner credential store locked, unavailable or proposal queue full"
                )
            }
            // Intentionally record metadata only, not external transcript text.
            EncryptedPolicyStore.appendAuditEntry(
                applicationContext, "LAUNCHER_PROPOSAL",
                "Pending ${proposalId} policy=${validated.key}"
            )
            return proposalId
        }

        override fun getProposalStatus(proposalId: String): String {
            verifyCaller()
            return EncryptedPolicyStore.getPendingProposalStatus(
                applicationContext, proposalId
            )
        }
    }

    override fun onBind(intent: Intent?): IBinder = binder
}
