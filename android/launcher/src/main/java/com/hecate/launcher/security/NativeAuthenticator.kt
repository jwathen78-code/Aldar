package com.hecate.launcher.security

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import org.json.JSONObject
import java.nio.ByteBuffer
import java.security.KeyStore
import java.security.MessageDigest
import java.security.SecureRandom
import javax.crypto.Cipher
import javax.crypto.Mac
import javax.crypto.SecretKey
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.PBEKeySpec
import javax.crypto.spec.SecretKeySpec

/**
 * Native, local-only first implementation of password + authenticator TOTP.
 *
 * The credential record is AES-GCM encrypted with an Android Keystore key;
 * the password verifier uses PBKDF2-HMAC-SHA256 and the TOTP secret is never
 * stored as a plaintext preference. This is app authentication, not Android
 * OS login or proof of a server-side identity. Native hardware FIDO2, secure
 * recovery, rollback-resistant throttling, and independent review remain
 * separate release requirements. Any storage/key error fails closed.
 */
class NativeAuthenticator(context: Context) {
    private val appContext = context.applicationContext
    private val prefs = appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    data class UnlockResult(val unlocked: Boolean, val message: String)

    fun isEnrolled(): Boolean = prefs.contains(RECORD_KEY)

    /** Generate a 160-bit TOTP seed. Keep it only in the enrollment UI until confirmed. */
    fun newTotpSecret(): ByteArray = ByteArray(20).also(SecureRandom()::nextBytes)

    fun enroll(password: CharArray, secret: ByteArray, submittedCode: String) {
        require(password.size >= MIN_PASSWORD_CHARS) { "Use a password of at least 12 characters." }
        require(password.size <= MAX_PASSWORD_CHARS) { "Password is too long." }
        require(secret.size == 20) { "Invalid authenticator secret." }
        check(!isEnrolled()) { "Aldar is already enrolled on this installation." }

        val counter = verifyTotp(secret, submittedCode, System.currentTimeMillis(), -1)
            ?: throw IllegalArgumentException("Code not accepted. Check the authenticator and try its current code.")
        val salt = ByteArray(16).also(SecureRandom()::nextBytes)
        val verifier = passwordVerifier(password, salt)
        val record = JSONObject()
            .put("version", RECORD_VERSION)
            .put("salt", encode(salt))
            .put("passwordVerifier", encode(verifier))
            .put("totpSecret", encode(secret))
            .put("lastTotpCounter", counter)
            .put("failedAttempts", 0)
            .put("lockedUntilMillis", 0L)
        writeEncrypted(record.toString())
        password.fill('\u0000')
        verifier.fill(0)
        salt.fill(0)
    }

    /** Both factors must be correct in the same foreground unlock attempt. */
    fun unlock(password: CharArray, submittedCode: String, nowMillis: Long = System.currentTimeMillis()): UnlockResult {
        if (password.size > MAX_PASSWORD_CHARS || !submittedCode.matches(Regex("^[0-9]{6}$"))) {
            password.fill('\u0000')
            return UnlockResult(false, "Password or authenticator code was not accepted.")
        }
        val record = try {
            readRecord()
        } catch (_: Exception) {
            password.fill('\u0000')
            return UnlockResult(false, "Secure authentication storage is unavailable. Access remains locked.")
        }
        if (record == null) {
            password.fill('\u0000')
            return UnlockResult(false, "Complete local enrollment first.")
        }

        val lockedUntil = record.optLong("lockedUntilMillis", 0L)
        if (nowMillis < lockedUntil) {
            password.fill('\u0000')
            return UnlockResult(false, "Too many attempts. Try again after the device cooldown.")
        }

        val salt = decode(record.getString("salt"))
        val expected = decode(record.getString("passwordVerifier"))
        val actual = try { passwordVerifier(password, salt) } catch (_: Exception) {
            password.fill('\u0000')
            return UnlockResult(false, "Secure authentication is unavailable. Access remains locked.")
        }
        password.fill('\u0000')
        val passwordOk = MessageDigest.isEqual(expected, actual)
        expected.fill(0)
        actual.fill(0)

        val secret = decode(record.getString("totpSecret"))
        val acceptedCounter = verifyTotp(
            secret,
            submittedCode,
            nowMillis,
            record.optLong("lastTotpCounter", -1L),
        )
        secret.fill(0)

        if (!passwordOk || acceptedCounter == null) {
            record.put("failedAttempts", record.optInt("failedAttempts", 0) + 1)
            val attempts = record.getInt("failedAttempts")
            if (attempts >= LOCKOUT_THRESHOLD) {
                val exponent = (attempts - LOCKOUT_THRESHOLD).coerceAtMost(8)
                val delay = (BASE_LOCKOUT_MILLIS * (1L shl exponent)).coerceAtMost(MAX_LOCKOUT_MILLIS)
                record.put("lockedUntilMillis", nowMillis + delay)
            }
            return try {
                writeEncrypted(record.toString())
                UnlockResult(false, "Password or authenticator code was not accepted.")
            } catch (_: Exception) {
                UnlockResult(false, "Secure authentication storage failed. Access remains locked.")
            }
        }

        record.put("lastTotpCounter", acceptedCounter)
        record.put("failedAttempts", 0)
        record.put("lockedUntilMillis", 0L)
        return try {
            writeEncrypted(record.toString())
            UnlockResult(true, "Both local authentication factors verified.")
        } catch (_: Exception) {
            UnlockResult(false, "Could not persist authentication state. Access remains locked.")
        }
    }

    private fun readRecord(): JSONObject? {
        val stored = prefs.getString(RECORD_KEY, null) ?: return null
        val wrapper = JSONObject(stored)
        val iv = decode(wrapper.getString("iv"))
        val ciphertext = decode(wrapper.getString("ciphertext"))
        require(iv.size == GCM_IV_BYTES && ciphertext.size >= 16) { "Invalid authentication record." }
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.DECRYPT_MODE, getOrCreateKey(), GCMParameterSpec(GCM_TAG_BITS, iv))
        return JSONObject(String(cipher.doFinal(ciphertext), Charsets.UTF_8)).also {
            require(it.optInt("version") == RECORD_VERSION) { "Unsupported auth record." }
        }
    }

    private fun writeEncrypted(plaintext: String) {
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, getOrCreateKey())
        val ciphertext = cipher.doFinal(plaintext.toByteArray(Charsets.UTF_8))
        val wrapper = JSONObject()
            .put("iv", encode(cipher.iv))
            .put("ciphertext", encode(ciphertext))
        check(prefs.edit().putString(RECORD_KEY, wrapper.toString()).commit()) {
            "Could not persist secure authentication state."
        }
    }

    private fun getOrCreateKey(): SecretKey {
        val store = KeyStore.getInstance(ANDROID_KEYSTORE).apply { load(null) }
        (store.getKey(KEY_ALIAS, null) as? SecretKey)?.let { return it }
        val generator = javax.crypto.KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, ANDROID_KEYSTORE)
        generator.init(
            KeyGenParameterSpec.Builder(
                KEY_ALIAS,
                KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT,
            )
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setRandomizedEncryptionRequired(true)
                .build(),
        )
        return generator.generateKey()
    }

    private fun passwordVerifier(password: CharArray, salt: ByteArray): ByteArray {
        val spec = PBEKeySpec(password, salt, PBKDF2_ITERATIONS, VERIFIER_BITS)
        return try {
            SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).encoded
        } finally {
            spec.clearPassword()
        }
    }

    companion object {
        private const val PREFS_NAME = "aldar_native_auth_v1"
        private const val RECORD_KEY = "encrypted_record"
        private const val KEY_ALIAS = "aldar.native.auth.record.v1"
        private const val ANDROID_KEYSTORE = "AndroidKeyStore"
        private const val RECORD_VERSION = 1
        private const val PBKDF2_ITERATIONS = 310_000
        private const val VERIFIER_BITS = 256
        private const val MIN_PASSWORD_CHARS = 12
        private const val MAX_PASSWORD_CHARS = 256
        private const val GCM_IV_BYTES = 12
        private const val GCM_TAG_BITS = 128
        private const val LOCKOUT_THRESHOLD = 5
        private const val BASE_LOCKOUT_MILLIS = 30_000L
        private const val MAX_LOCKOUT_MILLIS = 3_600_000L

        private fun encode(bytes: ByteArray): String = Base64.encodeToString(bytes, Base64.NO_WRAP)
        private fun decode(value: String): ByteArray = Base64.decode(value, Base64.NO_WRAP)

        /** RFC 6238 SHA-1, six digits, one-step clock skew; rejects replayed counters. */
        internal fun verifyTotp(secret: ByteArray, code: String, nowMillis: Long, lastAcceptedCounter: Long): Long? {
            if (secret.size < 20 || !code.matches(Regex("^[0-9]{6}$")) || nowMillis < 0) return null
            val current = nowMillis / 1000L / 30L
            for (counter in listOf(current, current - 1L, current + 1L)) {
                if (counter < 0 || counter <= lastAcceptedCounter) continue
                val data = ByteBuffer.allocate(8).putLong(counter).array()
                val mac = Mac.getInstance("HmacSHA1")
                mac.init(SecretKeySpec(secret, "HmacSHA1"))
                val digest = mac.doFinal(data)
                val offset = digest[digest.lastIndex].toInt() and 0x0f
                val binary = ((digest[offset].toInt() and 0x7f) shl 24) or
                    ((digest[offset + 1].toInt() and 0xff) shl 16) or
                    ((digest[offset + 2].toInt() and 0xff) shl 8) or
                    (digest[offset + 3].toInt() and 0xff)
                val candidate = (binary % 1_000_000).toString().padStart(6, '0')
                if (MessageDigest.isEqual(code.toByteArray(Charsets.US_ASCII), candidate.toByteArray(Charsets.US_ASCII))) {
                    return counter
                }
            }
            return null
        }

        /** RFC 4648 Base32 without padding for manual authenticator enrollment. */
        internal fun base32(secret: ByteArray): String {
            val alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"
            val output = StringBuilder()
            var buffer = 0
            var bits = 0
            for (byte in secret) {
                buffer = (buffer shl 8) or (byte.toInt() and 0xff)
                bits += 8
                while (bits >= 5) {
                    bits -= 5
                    output.append(alphabet[(buffer shr bits) and 31])
                }
            }
            if (bits > 0) output.append(alphabet[(buffer shl (5 - bits)) and 31])
            return output.toString()
        }
    }
}
