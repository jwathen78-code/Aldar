package com.hecate.launcher.ai

import com.hecate.bridge.IHecateDpcBridge

enum class AiProviderId { GEMINI, OPENAI, CLAUDE, MICROSOFT_AI, MUSE }

data class AgentProposal(
    val provider: AiProviderId,
    val policyKey: String,
    val proposedValue: String,
    val rationale: String,
)

interface AiProviderAdapter {
    val id: AiProviderId
    suspend fun generateReplyAndProposals(prompt: String, sanitizedStatusJson: String): Pair<String, List<AgentProposal>>
}

/**
 * Unified local action controller decoupling avatar rendering from AI reasoning.
 * Supports interchangeable Gemini, OpenAI, Claude, Microsoft AI, and Muse adapters.
 * Never bypasses OWNER authorization — all policy proposals route through IHecateDpcBridge.
 */
class HecateAiOrchestrator(
    private val adapters: Map<AiProviderId, AiProviderAdapter>,
    private val dpcBridge: IHecateDpcBridge?,
) {
    suspend fun handlePrompt(
        activeProvider: AiProviderId,
        prompt: String,
    ): Pair<String, List<String>> {
        val adapter = adapters[activeProvider]
            ?: return "Provider $activeProvider is not configured." to emptyList()

        val statusJson = runCatching { dpcBridge?.sanitizedStatusJson }.getOrNull()
            ?: """{"authority":"UNAVAILABLE"}"""

        val (reply, proposals) = adapter.generateReplyAndProposals(prompt, statusJson)
        val proposalIds = proposals.mapNotNull { prop ->
            runCatching {
                dpcBridge?.submitPolicyProposal(
                    prop.provider.name,
                    prop.policyKey,
                    prop.proposedValue,
                    prop.rationale
                )
            }.getOrNull()
        }
        return reply to proposalIds
    }
}
