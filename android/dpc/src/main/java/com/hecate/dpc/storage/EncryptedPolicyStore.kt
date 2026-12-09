package com.hecate.dpc.storage

import android.content.Context
import android.os.UserManager
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import java.security.MessageDigest
import org.json.JSONObject

/**
 * Strict split between:
 * 1. Device-protected storage (minimal non-sensitive Direct Boot flags)
 * 2. Credential-protected EncryptedSharedPreferences (policies & hash-chained audit log)
 */
object EncryptedPolicyStore {

    private const val DP_PREFS = "hecate_dp_boot_state"
    private const val CP_PREFS = "hecate_cp_encrypted_policies"

    fun recordDeviceProtectedBootEvent(context: Context, event: String) {
        val dpContext = context.createDeviceProtectedStorageContext()
        dpContext.getSharedPreferences(DP_PREFS, Context.MODE_PRIVATE)
            .edit()
            .putString("last_boot_event", event)
            .putLong("last_boot_ts", System.currentTimeMillis())
            .apply()
    }

    private fun isUserUnlocked(context: Context): Boolean {
        val um = context.getSystemService(Context.USER_SERVICE) as UserManager
        return um.isUserUnlocked
    }

    private fun openCredentialStore(context: Context) =
        EncryptedSharedPreferences.create(
            context,
            CP_PREFS,
            MasterKey.Builder(context)
                .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
                .build(),
            EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
            EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
        )

    /**
     * Durable, encrypted, INERT PENDING queue. No approval or policy mutation
     * API exists yet. Only the OWNER console may eventually authorize one.
     * Caller must already pass signature-protected IPC validation.
     */
    @Synchronized
    fun recordPendingProposal(
        context: Context,
        proposalId: String,
        provider: String,
        policyKey: String,
        proposedValue: Boolean,
        rationale: String,
    ): Boolean {
        if (!isUserUnlocked(context)) return false
        if (!proposalId.matches(Regex("^prop-[a-f0-9-]{36}$"))) return false
        val prefs = openCredentialStore(context)
        val prefix = "proposal.pending."
        if (prefs.all.keys.count { it.startsWith(prefix) } >= 128) return false
        val record = JSONObject()
            .put("id", proposalId)
            .put("status", "PENDING")
            .put("provider", provider)
            .put("key", policyKey)
            .put("value", proposedValue)
            .put("rationale", rationale)
            .put("created", System.currentTimeMillis())
        // commit() is synchronous. Never report PENDING if disk write failed.
        return prefs.edit().putString(prefix + proposalId, record.toString()).commit()
    }

    fun getPendingProposalStatus(context: Context, proposalId: String): String {
        if (!isUserUnlocked(context)) return "LOCKED"
        if (!proposalId.matches(Regex("^prop-[a-f0-9-]{36}$"))) return "UNKNOWN"
        return if (openCredentialStore(context)
                .contains("proposal.pending.$proposalId")) "PENDING" else "UNKNOWN"
    }

    fun loadDesiredPolicies(context: Context): Map<String, Boolean> {
        if (!isUserUnlocked(context)) return emptyMap()
        val prefs = openCredentialStore(context)
        return prefs.all
            .filterKeys { it.startsWith("policy.") }
            .mapKeys { it.key.removePrefix("policy.") }
            .mapValues { it.value == true }
    }

    fun appendAuditEntry(context: Context, actor: String, detail: String) {
        if (!isUserUnlocked(context)) return
        val prefs = openCredentialStore(context)
        val prevHash = prefs.getString("audit.head_hash", "GENESIS") ?: "GENESIS"
        val ts = System.currentTimeMillis()
        val payload = "$ts|$actor|$detail|$prevHash"
        val hash = sha256Hex(payload).take(16)
        val existing = prefs.getString("audit.log", "") ?: ""
        val next = "$existing$ts|$actor|$detail|$hash\n"
        prefs.edit()
            .putString("audit.head_hash", hash)
            .putString("audit.log", next)
            .apply()
    }

    private fun sha256Hex(input: String): String =
        MessageDigest.getInstance("SHA-256")
            .digest(input.toByteArray())
            .joinToString("") { "%02x".format(it) }
}
