package com.hecate.launcher.security

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class NativeAuthenticatorTotpTest {
    // RFC 6238 SHA-1 vectors with the standard test secret.
    private val secret = "12345678901234567890".toByteArray(Charsets.US_ASCII)

    @Test fun publishedRfcVectorIsAccepted() {
        assertEquals(1L, NativeAuthenticator.verifyTotp(secret, "94287082".takeLast(6), 59_000L, -1L))
    }

    @Test fun base32SecretUsesExpectedAlphabetAndLength() {
        assertEquals("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ", NativeAuthenticator.base32(secret))
    }

    @Test fun replayedCounterIsRejected() {
        assertNull(NativeAuthenticator.verifyTotp(secret, "287082", 59_000L, 1L))
    }

    @Test fun invalidCodesAreRejected() {
        assertNull(NativeAuthenticator.verifyTotp(secret, "94287", 59_000L, -1L))
        assertNull(NativeAuthenticator.verifyTotp(secret, "942870", 59_000L, -1L))
    }
}
