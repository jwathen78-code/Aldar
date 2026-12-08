package com.hecate.dpc.boot

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import com.hecate.dpc.policy.PolicyEngine
import com.hecate.dpc.storage.EncryptedPolicyStore
import java.util.concurrent.TimeUnit

/**
 * Handles Direct Boot (before owner unlock), standard boot completion,
 * user unlock transitions, and package replacement updates safely.
 */
class BootAndRecoveryReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent) {
        when (intent.action) {
            Intent.ACTION_LOCKED_BOOT_COMPLETED -> {
                // Direct Boot: ONLY touch device-protected storage before owner unlock.
                EncryptedPolicyStore.recordDeviceProtectedBootEvent(context, "LOCKED_BOOT_COMPLETED")
            }
            Intent.ACTION_USER_UNLOCKED,
            Intent.ACTION_BOOT_COMPLETED,
            Intent.ACTION_MY_PACKAGE_REPLACED -> {
                // Credential-protected storage is now available; reconcile policies.
                PolicyEngine(context).reconcileWithAndroid()
                schedulePeriodicVerification(context)
            }
        }
    }

    companion object {
        private const val WORK_NAME = "hecate_dpc_policy_reconcile"

        fun schedulePeriodicVerification(context: Context) {
            val request = PeriodicWorkRequestBuilder<PolicyVerificationWorker>(
                6, TimeUnit.HOURS
            ).build()
            WorkManager.getInstance(context).enqueueUniquePeriodicWork(
                WORK_NAME,
                ExistingPeriodicWorkPolicy.KEEP,
                request
            )
        }
    }
}

class PolicyVerificationWorker(
    appContext: Context,
    params: WorkerParameters,
) : CoroutineWorker(appContext, params) {
    override suspend fun doWork(): Result {
        PolicyEngine(applicationContext).reconcileWithAndroid()
        return Result.success()
    }
}
