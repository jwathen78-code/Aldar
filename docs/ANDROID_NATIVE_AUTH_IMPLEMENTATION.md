# Android native authentication implementation (development)

The launcher now contains a native, local-only first implementation of password + TOTP authentication.

## Enrollment and unlock

- First launch creates a strong password (minimum 12 characters), generates a random 160-bit TOTP seed, and requires the owner to confirm a current six-digit code from an authenticator app before enrollment is committed.
- The seed uses RFC 6238 SHA-1, six digits, and a 30-second period. The current Base32 seed is shown once during setup for manual entry. Keep it private and retain access to the authenticator.
- Every unlock requires both the password and a valid authenticator code. Accepted TOTP counters are persisted and cannot be reused.
- Password verifier: PBKDF2-HMAC-SHA256, 310,000 iterations, random salt, 256-bit output.
- Authentication record: AES-256-GCM encrypted with a non-exportable Android Keystore key. Storage and cryptographic failures fail closed. The launcher locks on leaving the foreground, supports an explicit Lock action, and sets `FLAG_SECURE` to reduce screenshots/recents exposure.
- Failure throttling persists with the encrypted record: five failed attempts trigger a 30-second cooldown with exponential backoff capped at one hour.

## Deliberate scope limits

This provides app-level authentication on the Android installation. It is not Android OS login, FIDO2 verification, device-owner proof, or a backend identity system. There is no four-digit PIN option. Android app data can be reset by uninstalling/clearing data, device compromise can defeat app-level controls, and wall-clock changes can affect time-based codes and cooldowns. Treat this as a development implementation, not independently reviewed production authentication. Recovery, key rotation, hardware FIDO2 support, Windows auth, and hardware-backed rollback-resistant rate limiting are future security work.

No chat, device policy write, app control, or VPN capability is enabled after unlock; the authenticated screen remains a placeholder until those features have their own native authorization and verification.

## Validation

The launcher test source includes RFC TOTP vector, Base32, invalid-code, and replay checks. Android Gradle CI/device execution is needed to validate compilation and behavior; passing pure tests would not constitute a security review.
