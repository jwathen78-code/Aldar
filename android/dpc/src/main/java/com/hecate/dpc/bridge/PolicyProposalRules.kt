package com.hecate.dpc.bridge

/**
 * Pure JVM-safe validation for proposed policy metadata.
 * A proposal is inert data; this object NEVER applies Android policies.
 */
data class ProposedPolicy(
    val provider: String,
    val key: String,
    val value: Boolean,
    val rationale: String,
)

object PolicyProposalRules {
    private val supportedKeys = setOf(
        "disable_camera",
        "disable_screen_capture",
        "disallow_debugging_features",
        "disallow_usb_file_transfer",
        "disallow_unknown_sources",
        "disallow_uninstall_apps",
        "disallow_config_private_dns",
        "password_complexity_high",
    )
    private val providerPattern = Regex("^[a-z0-9_-]{2,40}$")

    fun parse(
        providerId: String?,
        policyKey: String?,
        proposedValue: String?,
        rationale: String?,
    ): ProposedPolicy {
        val provider = providerId?.trim()?.lowercase()
            ?: throw IllegalArgumentException("Provider required")
        require(providerPattern.matches(provider)) { "Invalid provider label" }

        val key = policyKey?.trim() ?: throw IllegalArgumentException("Policy key required")
        require(key in supportedKeys) { "Unsupported policy proposal" }

        val value = when (proposedValue?.trim()?.lowercase()) {
            "true" -> true
            "false" -> false
            else -> throw IllegalArgumentException("Policy value must be boolean")
        }

        val cleaned = rationale?.replace(Regex("[\\r\\n\\t]+"), " ")?.trim()
            ?: throw IllegalArgumentException("Rationale required")
        require(cleaned.isNotBlank() && cleaned.length <= 400) { "Invalid rationale length" }
        require(cleaned.none { it.code in 0..31 || it.code == 127 }) {
            "Rationale has control characters"
        }
        return ProposedPolicy(provider, key, value, cleaned)
    }
}
