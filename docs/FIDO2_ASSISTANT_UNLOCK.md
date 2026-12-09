# Aldar authentication: setup password, optional 4-digit PIN, and required second factor

**Status:** Security design requirement only. NOT implemented or tested. Applies to Aldar on Android and Windows. The password vault retains a separate hardware-FIDO2-only protection boundary; see [vault specification](./FIDO2_HARDWARE_PASSWORD_VAULT.md).

## Initial enrollment (first use)

1. On first local launch, owner must create a **strong unique account password** (knowledge factor). Verify confirmation and protect verifier with a vetted password KDF (prefer Argon2id with a unique salt and sound parameters). Never store plaintext passwords or forward credentials to AI models.
2. Owner must enroll **at least one permitted second factor**:
   - **Registered physical FIDO2 security key**, verified through WebAuthn/CTAP2 with user presence and verification, cryptographic challenge, origin/relying-party binding and counter/replay controls where applicable; or
   - **Authenticator application generating TOTP codes** (RFC 6238), using a fresh random per-account secret, QR/provisioning instructions, time-window controls and one-time-code replay prevention. Recommend an authenticator on **a different device** from Aldar.
3. Confirm the enrolled second factor before activating the account. Enrollment fails closed if password or second-factor verification is incomplete. Let the owner enroll both methods and backup/recovery methods in a reviewed, explicit flow.

## After initial setup: optional PIN substitution

- Once initial password enrollment and second-factor verification succeed, the owner may **choose to replace the password prompt for routine Aldar unlock with a 4-digit numeric PIN**. Initial setup cannot begin with only a PIN.
- PIN must contain **exactly four digits** including leading zeroes; reject obvious repeated/sequential values as a warning or configurable restriction. The PIN is the first factor for routine use, **never the only factor**.
- Every new Aldar access after locking must verify either **password + enrolled FIDO2 key/TOTP**, or **configured 4-digit PIN + enrolled FIDO2 key/TOTP**. No key-only, authenticator-only, PIN-only, software-passkey-only, voice-only, remote or background bypass.
- Because 4 digits have only **10,000** possibilities, do not depend on hashing alone. PIN verification and private-data unlocking must require **hardware-backed, device-bound rate limiting/secret protection** (Android Keystore/secure hardware, Windows TPM/Windows Hello/DPAPI as appropriate) with persistent failure counters, increasing backoff and a lockout path that cannot be reset through app reinstall or offline copying. If those guarantees cannot be established on a platform, **disable the 4-digit PIN option** there and retain a strong password instead.
- Keep the original strong password as a **separate, securely stored verifier for enrollment recovery or account-security changes**, never as a hidden automatic fallback for regular unlock if the owner selected PIN-only for the first-factor prompt. For changes to the first factor, reset, enrollment of a new authenticator or disabling a factor, require strong password **plus** an already enrolled second factor and fresh local consent.
- Do not derive encryption keys directly from the 4-digit PIN. Locally encrypted memory, conversations and Spaces must remain protected by hardware-backed device keys and independently audited key access policies.

## Every-use lock and session rules

- Aldar starts locked after launch, reboot, device lock, explicit lock, app background/return or session loss. Its only interactive surface while locked is the first/second-factor challenge, limited help/status and an Android/Windows recovery path outside Aldar.
- Gate avatar input, microphone, private memory, cloud AI connector calls, command broker, actions and queued tasks behind *both* verified factors. Clearing either factor or switching Personal/Work mode must not create a second controlling session or bypass local trust checks.
- FIDO2 and TOTP verification should work offline when the platform supports a securely provisioned local verifier and trusted clock; do not confuse a cached cloud sign-in with proof of the second factor. Require unique challenges for FIDO2 and consumed-code tracking for TOTP, with clock skew limitations disclosed.
- TOTP is **less phishing-resistant than FIDO2** and can become effectively single-device authentication when its generator lives on the same phone as Aldar. Recommend a separate FIDO2 key or authenticator device, and require a hardware key for the dedicated vault regardless of the assistant's second-factor choice.
- Bind verified unlock to the current local instance/user/device/mode; revoke on lock, focus loss and crash. Other Aldar instances, outside AIs and synced data cannot send control commands. Audit failures without logging PINs, passwords, recovery codes, raw TOTP secrets or challenges.
- Recovery: do not grant email/SMS-only, AI-controlled, device-biometric-only or password-only access. Require owner-controlled pre-enrolled recovery factors; if none remain, a protected reinstall/account reset may lose encrypted data. Do not block basic Android/Windows OS access, emergency calling or system recovery.

## Platform support

- Android: verify native support for secure local FIDO2 and rate-limited PIN handling on the Galaxy S25 Ultra and a second Android phone. Support TOTP without putting the verifier secret into insecure local storage. USB-C/NFC availability is device-specific.
- Windows: verify WebAuthn security-key support, OS-backed PIN protections and TOTP validation on tested Windows 11 builds. Aldar controls its own UI, not the Windows sign-in screen.
- The launcher development screen must honestly say **authentication is not implemented** until real enrollment, verification and recovery are shipped. Do not render an unsecured working PIN form that accepts a hardcoded code.

## Mandatory acceptance tests

1. Initial enrollment requires a strong password and one verified FIDO2 key **or** independently provisioned authenticator TOTP.
2. Successful initial enrollment permits an explicit switch to a 4-digit PIN; all future unlocks still require one registered second factor.
3. Wrong PIN/password, expired/replayed authenticator code, unexpected FIDO2 assertion, clone/remote requests and single-factor attempts never unlock.
4. Exhaustive offline PIN guessing, app restart, restored database and app reinstall cannot bypass hardware-enforced throttling or decrypt private content. If hardware guarantees fail, PIN enrollment is unavailable.
5. FIDO2 key and TOTP authenticator tests pass offline only on compatible hardware/platforms; no cloud-only state is accepted as proof.
6. Aldar unlock does not unlock the password vault. The vault independently requires a fresh enrolled physical key and its cryptographic unlock flow.
7. Every chat and command stays unavailable before both factors complete; no second AI instance or external provider can generate an unlock token.
8. Both Android and Windows test results and independent security review are required before claiming production readiness.
