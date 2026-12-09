package com.hecate.dpc

import com.hecate.dpc.bridge.PolicyProposalRules
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class PolicyProposalRulesTest {
    @Test fun validProposalIsOnlySanitizedMetadata() {
        val p = PolicyProposalRules.parse(
            "Gemini", "disable_camera", "true", "OWNER asked for a recommendation\nnot execution"
        )
        assertEquals("gemini", p.provider)
        assertEquals("disable_camera", p.key)
        assertTrue(p.value)
        assertFalse(p.rationale.contains("\n"))
    }

    @Test fun arbitraryCommandsAndUnknownPolicyKeysRejected() {
        for (key in listOf("shell", "../settings", "knox_bypass", "run_powershell")) {
            try {
                PolicyProposalRules.parse("local", key, "true", "Owner request")
                throw AssertionError("Accepted forbidden policy: $key")
            } catch (_: IllegalArgumentException) { }
        }
    }

    @Test fun untrustedValuesAndOversizedTextRejected() {
        for (value in listOf("launch", "true; rm -rf", "1", "{}")) {
            try {
                PolicyProposalRules.parse("local", "disable_camera", value, "Owner request")
                throw AssertionError("Accepted invalid value: $value")
            } catch (_: IllegalArgumentException) { }
        }
        try {
            PolicyProposalRules.parse("local", "disable_camera", "true", "x".repeat(401))
            throw AssertionError("Accepted oversized payload")
        } catch (_: IllegalArgumentException) { }
    }
}
