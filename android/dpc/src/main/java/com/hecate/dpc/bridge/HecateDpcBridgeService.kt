package com.hecate.dpc.bridge

import android.app.Service
import android.content.Intent
import android.os.IBinder
import com.hecate.bridge.IHecateDpcBridge
import com.hecate.dpc.policy.PolicyEngine
import com.hecate.dpc.storage.EncryptedPolicyStore
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap

/**
 * Signature-protected IPC bridge exposed by :dpc to :launcher.
 * Strictly read-only status + proposal submission; AI agents can NEVER
 * invoke DevicePolicyManager write methods directly.
 */
class HecateDpcBridgeService : Service() {

    private val proposals = ConcurrentHashMap<String, String>()

    private val binder = object : IHecateDpcBridge.Stub() {
        override fun getSanitizedStatusJson(): String {
            val engine = PolicyEngine(applicationContext)
            val auth = engine.detectAuthority().name
            val knox = engine.isKnoxSdkAvailable()
            return """{"authority":"$auth","knoxAvailable":$knox,"ownerOnly":true}"""
        }

        override fun submitPolicyProposal(
            providerId: String,
            policyKey: String,
            proposedValue: String,
            rationale: String,
        ): String {
            val id = "prop-${UUID.randomUUID().toString().take(8)}"
            proposals[id] = "PENDING"
            EncryptedPolicyStore.appendAuditEntry(
                applicationContext,
                "AI_PROPOSAL:$providerId",
                "Queued $id -> $policyKey=$proposedValue ($rationale)"
            )
            return id
        }

        override fun getProposalStatus(proposalId: String): String =
            proposals[proposalId] ?: "UNKNOWN"
    }

    override fun onBind(intent: Intent?): IBinder = binder
}
