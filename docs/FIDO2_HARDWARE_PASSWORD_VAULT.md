# Aldar physical FIDO2-key password vault — security specification

Status: design requirement only; not implemented or verified on Android or Windows.

## Required access rules

1. The vault is **locked by default**. To create, unlock, reveal, copy, autofill, export or administer vault secrets, require an enrolled **physical roaming FIDO2 security key** presented to the local device. A password, device biometric, SMS, cloud account, voice command, software passkey or AI assistant **cannot replace** this hardware key.
2. Require a fresh, cryptographically validated hardware-key assertion with user presence and user verification (hardware-key PIN or supported onboard verification), and a credential bound to the user's vault. Require fresh interaction to unlock. Expire sessions on short inactivity, screen lock, device sleep, account switch or explicit lock. Require reauthentication before exports and key management.
3. No model, connector, GitHub hook, browser content, sideloaded app, background agent or remotely synchronized command may open, query, export or authorize access to the vault. Each vault request must pass Aldar's local default-deny command broker. There are no hidden recovery APIs, silent unlocks, master-password overrides or emergency administrator backdoors.
4. The user's secrets remain under their control. No provider (Gemini, ChatGPT/OpenAI, Claude, Google, Microsoft, Adobe or GitHub) receives raw vault entries or encryption keys. A narrowly scoped user-approved credential use may fill an intended destination without adding secrets to prompts, conversation memory, telemetry or logs.

## Cryptography and implementation

- Generate a random high-entropy 256-bit **data-encryption key (DEK)** for the vault; use established authenticated encryption (e.g., AES-256-GCM with uniquely generated nonces and authenticated metadata) for per-entry records. Never invent cryptographic primitives.
- A mere **FIDO2/WebAuthn login assertion is not an encryption key**. Use a supported FIDO2/WebAuthn **PRF extension / CTAP2 hmac-secret** capability with per-vault salt to obtain cryptographically bound key material, then use HKDF to derive a key-encryption key (KEK) that wraps the DEK. Verify the credential/assertion and confirm hardware roaming-key requirements; require key presence and user verification on every unlock. Never store the raw PRF output or unwrapped keys on disk.
- If the target platform's WebAuthn/CTAP implementation cannot deliver suitable PRF key material from a physical key **without a software bypass**, treat that platform as **unsupported for the vault** until an appropriately reviewed native integration is available. Do not fake offline security by simply checking a cached server login, and do not silently downgrade to PIN-only decryption.
- Store only ciphertext and authenticated metadata in persistent local storage; hold decrypted secrets and DEK in memory only for an active authorized vault session, clear as promptly as the runtime permits, prevent inclusion in crash reports, avoid clipboard use where possible and clear copied items quickly. Use Android screen-capture restrictions on vault screens where supported; note Windows cannot offer absolute screenshot prevention.
- Require reviewed cryptography/CTAP libraries, security tests and independent assessment before release. Compromised operating systems or malicious processes with privileged access may still compromise secrets during an unlocked session; do not claim absolute immunity.

## Android, Windows, offline mode and sync

- Implement and test both **Samsung Galaxy S25 Ultra (Android)** and **Windows desktop** native USB/NFC transport and FIDO2 APIs where available; detect hardware-key PRF support explicitly. Test with actual physical keys across supported OS versions. A physical key connecting to the phone may have transport-specific constraints.
- Unlock locally **while offline**, without contacting a server, only when cryptographic hardware-key support makes that possible. Decryption and viewing of previously synchronized vault items must never require cloud availability. Offline writes remain encrypted and queue for subsequent sync.
- Synchronize **encrypted vault records and per-key wrapped DEKs only** between Android and Windows. The sync server and AI backends never receive plaintext secrets or usable unwrapped DEKs. Authenticated sync sessions do not confer decryption or unlock authority.
- Provide encrypted backups, history and conflict resolution without secret leakage. Deletion/tombstones, revocation and device loss must not silently restore deleted credentials. Never use the vault for general OS privilege escalation.

## Enrollment, backup and recovery

- Recommend enrolling **at least two separate physical FIDO2 PRF-capable keys**, each with its own wrapped copy of the same vault DEK. Enrolling/removing keys or rotating DEK requires existing-key authentication and local user confirmation; adding a key must not make unapproved copies of the DEK.
- Offer a documented key-loss procedure based on a pre-enrolled backup physical key. **If every enrolled physical key is lost, the vault must remain inaccessible and encrypted content may be permanently unrecoverable.** Do not create a weaker fallback contrary to the hardware-key requirement.
- Support authenticated export/re-encryption for moving to a new physical key while one enrolled key remains available. Keep key serials or hardware identifiers minimal; show the user which keys are enrolled.

## User interface and release acceptance

- Dedicated **Password Vault** screen in Android and Windows: locked status, Insert/tap security key, key PIN/verification, encrypted entry search, password generator, manual entry import, key enrollment/revocation, lock now, and last-access audit metadata. Avoid displaying secrets in notifications, logs, AI transcripts or synced device-status cards.
- **Must-pass tests:** no physical key = access denied; wrong/unregistered key = denied; correct enrolled key + PIN/presence = granted; cloud offline = access only with enrolled key; 2nd registered hardware key unlocks; all keys lost = locked; copied ciphertext on another user account cannot be decrypted; synced data does not convey unlock; malicious AI prompt or plugin cannot reveal secrets; session expiration locks; export/recovery requires fresh local confirmation; unsupported FIDO2 PRF platforms report unavailable, never downgrade.
- The vault must not be labeled production-secure until the actual on-device implementations pass the tests and independent security review.
