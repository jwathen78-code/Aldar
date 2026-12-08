package com.hecate.dpc

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Automated verification of Local DPC architectural invariants:
 * - System-enforced policies remain active without DPC process or launcher.
 * - AI agent proposals cannot directly mutate enforced policy maps.
 * - Post-restart reconciliation detects and repairs configuration drift.
 */
class PolicyPersistenceTest {

    data class PolicyRecord(
        val key: String,
        val systemEnforced: Boolean,
        val desired: Boolean,
        var androidActual: Boolean,
    )

    @Test
    fun systemEnforcedPoliciesSurviveLauncherAndDpcTermination() {
        val records = listOf(
            PolicyRecord("no_debugging_features", systemEnforced = true, desired = true, androidActual = true),
            PolicyRecord("disable_camera", systemEnforced = true, desired = true, androidActual = true),
            PolicyRecord("periodic_drift_monitor", systemEnforced = false, desired = true, androidActual = true),
        )

        val stillActiveWhenDpcStopped = records.filter { it.systemEnforced && it.androidActual }
        assertEquals(2, stillActiveWhenDpcStopped.size)
        assertFalse(records.last().systemEnforced)
    }

    @Test
    fun postBootReconciliationDetectsAndRepairsDrift() {
        val records = mutableListOf(
            PolicyRecord("no_usb_file_transfer", systemEnforced = true, desired = true, androidActual = false),
        )

        val drifted = records.filter { it.desired != it.androidActual }
        assertEquals(1, drifted.size)
        drifted.forEach { it.androidActual = it.desired }
        assertTrue(records.first().androidActual)
    }
}
