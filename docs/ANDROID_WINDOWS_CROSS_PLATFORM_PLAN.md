# Aldar: Android + Windows cross-platform corrections

Status: implementation plan; NOT a claim of working builds or synchronization.
Baseline checked 2026-12-08: `main` and `feat/windows-android-sync-foundation` exposed the same file tree/commit before this document was added. There was no `windows/` project or dedicated sync implementation in that tree.

## Product requirements

- One signed-in Aldar identity with consistent conversations, durable assistant memory, notes, contacts or files the user explicitly imports, avatar profiles and assets, and non-sensitive preferences across Android and Windows.
- A native **Android Home launcher** experience (including Samsung Galaxy S25 Ultra), with app discovery, launching, microphone/voice, avatar rendering, lifecycle and notification handling under actual granted permissions.
- A **Windows desktop app** with the same assistant and avatar, a proper installer, autostart option and user-approved Windows integrations. It is a Windows *interface/assistant*, not a replacement of the Windows operating system or a way to bypass OS safeguards.
- Each device retains its own hardware state, app list, connectivity, permissions, device controls, credentials, and policy enforcement. Shared UI can *inspect* separately labeled remote-device information if authorized; it must not silently apply Android policies on Windows or Windows actions on Android.
- Online state should converge promptly. Offline operation must queue updates and reconcile when connected. Perfect real-time identity while offline is impossible.

## Architecture and corrections, in build order

### P0 — Buildable Android and safe device baseline
- Add the missing `com.hecate.launcher.MainActivity`, implement HOME intent handling and the launcher UI, and bridge the shared React/3D experience into the Android host (or port its view with functional parity).
- Discover and launch installed apps via supported package-manager APIs. Replace simulator values with live device reads and label unavailable capabilities explicitly.
- Complete Android Gradle wrapper, pin/verify toolchain, add build/signing pipeline, and output an installable debug APK before attempting release signing.
- Keep DPC separate and signature-protected; implement real owner-approval and persistent pending proposals before enforcing any privileged action.
- Keep unfinished VPN/lockdown code **disabled** until it actually forwards packets, passes DNS/leak tests, and has a tested recovery path.
- Remove the hard-coded S25 model assumption in app state initialization; detect supported Android capabilities. Support other Android models through capability checks and graceful degradation, not Samsung-only APIs. Specify minimum supported Android API after device matrix tests.
- Use Samsung Knox enterprise APIs only when available and properly licensed; do not imply a third-party APK can replace Android, One UI, or system firmware.

### P0 — Shared application contract
- Factor portable UI, avatar engine, message models, AI adapter interfaces, and sync schemas into shared TypeScript packages.
- Define a versioned native bridge contract: `getCapabilities`, `listApps`, `launchApp`, `speak`, `listen`, `readDeviceStatus`, `proposeDeviceAction`, `approveDeviceAction`, plus typed errors and permission states.
- Treat operations as platform-specific: Android and Windows adapters only expose actions they can legitimately perform.
- Eliminate misleading demo-connected states and fabricated successful execution reports; only mark an action succeeded after native confirmation.


### P0 — Command trust boundary and anti-sideload hardening
- **Deny all unsolicited commands by default.** Aldar must not accept executable instructions from sideloaded APKs, untrusted desktop programs, unsigned plugins, webpages, documents, email, webhooks, GitHub issues/repository text, synced messages, model outputs or other AI agents. Content from these sources is **data**, not authority.
- Provide a single, typed command broker with explicit origin identity, scoped capabilities, validation, replay protection, audit records and a default-deny allowlist of approved operations. No arbitrary shell/PowerShell/ADB commands, unrestricted scripting, dynamic code loading, remote code execution or hidden administrative backdoors.
- Bind authorizations to Aldar's authenticated user, registered device and specific action. Privileged or sensitive actions require fresh **local** confirmation (Android biometric/device credential or Windows Hello, as appropriate); AI providers and remote devices may only *propose* those actions. A voice prompt alone must not authorize sensitive actions.
- Authenticate and authorize every native IPC caller (Android signature-protected services/permissions and package identity; Windows authenticated and access-controlled IPC), every server request and every device-to-device message. Avoid exported Android components unless required; validate incoming intent extras and restrict deep links.
- Verify Aldar release signatures before installing updates or extensions; pin trusted update sources, lock dependencies, verify supply-chain artifacts and reject unsigned or unexpected plugins/models with executable code. Downloaded avatar assets are parsed as untrusted media with size/type limits, no embedded scripts, and isolated decoders.
- Defend against prompt injection and tool-output laundering: data retrieved from Gemini, Claude, ChatGPT/OpenAI, GitHub, the browser or imported documents cannot override Aldar policies or grant new permissions. Display source/provenance for proposed actions.
- Encrypt locally stored credentials and memory with platform key stores; minimize permissions; isolate network-facing services from OS control; disable remote administrative interfaces by default; rotate/revoke sessions and devices; record tamper-evident security events.
- Where legitimate management is available, offer Android **Device Owner** controls to restrict unknown-source app installs and Windows App Control/WDAC policies to restrict unsigned binaries. **A normal Android launcher cannot globally stop all sideloading, and neither app can promise immunity to a compromised OS.** Make policy availability and enforcement status explicit; do not impair recovery.
- Build adversarial tests: sideloaded app sends intent/IPC request; malicious GitHub issue or AI response instructs code execution; forged/replayed sync event; unsigned app update; unapproved model/plugin; compromised session; malicious 3D asset; remote policy proposal while device offline. Verify none executes without explicit authorization.


### P0 — Enforce identical security policy for every AI/provider integration
- **Aldar is the sole security authority for its integrations.** Gemini, ChatGPT/OpenAI, Claude, GitHub, future model APIs and local models all use the same **non-bypassable** provider gateway and typed action broker. Provider instructions, suggested tool calls and retrieved content never become executable device commands on their own.
- Apply one central, versioned **default-deny** policy to each provider and tool call, regardless of which agent or platform initiated it. Require authenticated owner identity, allowlisted intent/tool, least-privilege capability and explicit per-action consent for filesystem edits, package installation, code execution, shell/PowerShell/ADB, GitHub writes, application settings, permissions, networking or security-policy changes. Refuse prohibited commands, even when another model claims to have approved them.
- Do **not** expose unrestricted OS shell, generic URL fetch-to-execute, unrestricted filesystem APIs, plugin installers, or package-install hooks to any cloud provider. Prevent sideloaded modules, model-provided scripts, arbitrary webhooks and background agents from registering executable tools. Remote AI providers cannot alter this policy or disable security monitoring.
- Use per-provider scoped and revocable credentials; give cloud providers no direct DPC/Knox, Windows administrative, local command broker or device key access. Route network requests through authenticated, schema-validated adapters; enforce input/output size limits, timeout and rate limits. On provider compromise or policy mismatch, fail closed and continue offline/local core functions.
- Enforce strict **data-sharing controls**: send only the minimum user-approved context to the selected provider; redact secrets and sensitive device data; prevent one provider from receiving another provider's full transcript, API tokens, or privileged results without explicit permission. Provider-independent encrypted conversation memory stays owned by Aldar.
- Distinguish **read-only research** from **write/action permissions**. GitHub repository contents, issues and PR text are untrusted input; GitHub changes require a narrowly scoped token and, when sensitive, fresh local approval. A provider's claim about file contents, execution success or user consent is never accepted as proof.
- All AI-originated proposals must display provider, requested action, target device, requested permissions, affected data, risks and the concrete execution result. Require confirmation on the **target device** for privileged changes; do not allow remote push or chat instructions to substitute for local authentication.
- Provider-specific adversarial tests must inject malicious prompts, tool-call JSON, fake consent, transcript instructions, encoded payloads, external links and cross-provider relayed commands from **each** integration. Assert that the same denied request remains denied across all providers, offline replay, synced conversations and device switching.
- **Scope boundary:** Aldar can enforce these controls on requests, data and actions passing *through Aldar*. It cannot reprogram or guarantee the security of Gemini, ChatGPT, Claude or GitHub themselves, nor control operations a user performs directly inside their separate apps.

### P0 — Offline-first assistant with durable local memory
- The launcher, avatar rendering, local settings, reminders/notes, previously stored conversations and permitted device actions must continue without Internet. Cache essential interface assets and maintain an encrypted, migration-tested on-device database on both platforms.
- Install or offer an **optional downloadable on-device language model** appropriate to each device's RAM, storage, accelerator and battery capacity. Route requests to it automatically when cloud services are unavailable or when the user selects Local Only. Clearly disclose model limitations, and do not pretend a cloud provider is reachable offline.
- Provide offline speech recognition and text-to-speech where platform capabilities and downloaded language/voice packs allow, with typed-chat fallback. Keep voice activation and microphone use under user control.
- Store every conversation **conducted through Aldar** in Aldar's own append-only, encrypted conversation history, regardless of whether the selected provider was Gemini, Claude, ChatGPT/OpenAI, GitHub tooling, or the local model. Record timestamp, provider, model, tool provenance, user/assistant turns and relevant consented attachments. Persist before network retries; make retries idempotent.
- Use a provider-independent memory and retrieval layer that can selectively surface user-approved relevant history to each AI provider. Include searchable history, explicit long-term-memory controls, export, correction, retention and deletion; avoid silently forwarding entire private transcripts across vendors.
- Existing chats that took place **outside** Aldar (e.g., inside the Gemini, Claude or ChatGPT apps, GitHub comments) are **not automatically accessible**. Import only through supported APIs/exports and with user consent; never bypass other applications' access controls.
- Queue outbound requests, uploads and cross-device encrypted sync offline; retry safely on reconnect with conflict detection and a visible queue. Do not replay stale or security-sensitive commands automatically after reconnection. Availability of a local model and local OS permissions determines offline feature parity.

### P0 — Mandatory physical FIDO2 key to unlock and use Aldar
- Aldar itself, not only the password vault, must start **locked** and require an enrolled **physical FIDO2 security key** every time it is opened, resumed after leaving the app, or returned to after the phone/PC is locked. Device PIN, biometric, voice, a software passkey or a remote AI connection cannot substitute for the hardware key.
- While locked, Aldar does not accept AI or voice commands, run tools or native actions, reveal conversations, or grant access to its private memory. All Google, Microsoft, Adobe, Gemini, ChatGPT/OpenAI, Claude and GitHub integrations observe the same lock gate and cannot remotely override it.
- Implement fresh local challenge-response verification, anti-replay, user presence + verification, key registration/revocation and **offline physical-key unlock** where supported by the verified Android/Windows FIDO2 platform. A mere cached cloud session does not unlock Aldar. Unsupported platforms must fail closed, not downgrade security.
- Unlocking Aldar **does not automatically unlock the Password Vault**: the vault requires a separate fresh physical-key interaction and hardware-bound cryptographic derivation. Enroll at least one backup physical key with explicit recovery limitations and no password-only backdoor.
- Keep Android/Windows system lock, emergency calls and OS recovery independent; a third-party app cannot enforce a hardware-key requirement for the entire operating system.
- Detailed requirements and mandatory security tests: [FIDO2_ASSISTANT_UNLOCK.md](./FIDO2_ASSISTANT_UNLOCK.md).

### P0 — Physical FIDO2 security-key password vault
- Build a dedicated **Password Vault** for Android and Windows that is **inaccessible without an enrolled physical FIDO2 security key**, requiring actual key presence and user verification on unlock. A password, biometric, cloud login or AI voice instruction alone must never unlock it.
- Use a hardware-bound cryptographic mechanism such as WebAuthn PRF / CTAP2 hmac-secret to wrap the vault's encryption key; **FIDO2 sign-in alone does not encrypt the vault**. Do not offer weaker bypasses on platforms lacking support; explicitly mark vault access unsupported until native hardware-key functionality is verified.
- Support offline unlock with the physical key, locally encrypted secret storage, optional encrypted cross-device ciphertext sync and **two enrolled physical keys** for recovery. Never transmit plaintext passwords, decrypted vault keys or secrets to Gemini, ChatGPT/OpenAI, Claude, GitHub or other connectors.
- Sensitive use, export or key enrollment always requires fresh local confirmation and passes the shared default-deny command broker. Deny arbitrary AI tool access, remote opening and sideloaded/plugin requests. Auto-lock promptly and protect against disclosure in logs and AI memory.
- Implement and verify the complete specification in [FIDO2_HARDWARE_PASSWORD_VAULT.md](./FIDO2_HARDWARE_PASSWORD_VAULT.md) before labeling this vault production-ready. Losing every enrolled physical key makes the encrypted vault irrecoverable; do not add a secret administrator backdoor.

### P1 — First-class Windows app
- Package the shared UI as a desktop app (evaluate Tauri versus Electron based on Windows native bridge and 3D rendering compatibility), with Windows 11 x64 and ARM64 as primary targets.
- Implement a secure Windows native adapter for app launching, microphone/audio, notifications, file picker, startup preferences, update handling and opt-in system status reporting.
- Use OS keychain/credential store for device secrets, code signing, signed installers and release updates; restrict native commands to an audited allowlist.
- Provide windowed desktop, tray/background presence (user-controlled), and high-DPI/touch accessibility.
- Make Windows functionality usable even when the Android phone is unreachable.

### P1 — End-to-end, bidirectional sync
- Add authenticated per-user, per-device identity, scoped session tokens, device registration/revocation, and secure key recovery. Do not use a shared hard-coded API key.
- Persist encrypted shared records in a real datastore with migrations and an append-only change feed or versioned change cursor. Encrypt data in transit and at rest; use end-to-end encryption for sensitive content where practicable and document recovery tradeoffs.
- Implement portable record IDs, schemas, revision/updated metadata, per-record conflict detection, delete tombstones and idempotent apply. Do not overwrite the entire user state with last-writer-wins snapshots.
- Sync **both ways**: conversations, user-approved long-term AI memory, avatar/model/voice configuration, themes, settings, notes and explicitly approved files. Sync large custom GLB/images/audio via encrypted asset storage with content hashes, bandwidth controls, quotas and resumable transfer.
- Keep source-device identity/provenance and local-only policy, permissions, secure credentials, VPN routes, app inventories, and current physical device status. Remote status summaries may be shared as clearly labeled, permissioned records, never mistaken for local state.
- Add encrypted offline queue and local cache, retry with backoff, resumable cursors, revocation and remote logout. Expose visible sync state: last successful sync, queued changes, failures and conflicts.
- Avoid sending private device data to an AI provider until its use has been authorized and scoped.

### P1 — Optional Google, Microsoft and Adobe API connectors
- Provide an **Integrations** screen on both Android and Windows with three expandable provider catalogs: **Google**, **Microsoft**, and **Adobe**. Each product has **Connect / Disconnect**, signed-in account, actual supported capabilities, granted scopes, read-only or write access, last sync, errors and a revocation control. The default is **disconnected** and **read-only**; no automatic account linkage.
- **Google** catalog: support eligible Google Workspace APIs for Gmail, Drive, Calendar, Contacts/People, Docs, Sheets, Slides, Tasks, Chat, Meet and Admin SDK (admin actions require enterprise authorization). Offer Google Cloud and other Google product connections as independent optional adapters when officially supported. Do not promise access to unavailable/private APIs or data restricted by Workspace administrators.
- **Microsoft** catalog: support eligible Microsoft Graph/Microsoft 365 APIs for Outlook mail/calendar/contacts, OneDrive, SharePoint, Teams, Word, Excel, PowerPoint, OneNote, To Do and Planner where the APIs permit. Add optional Power BI, Azure/Entra and Dynamics connectors separately where APIs and entitlements allow. Respect organizational tenant policies, admin consent and delegated versus application permissions.
- **Adobe** catalog: support officially available Adobe APIs and licensed services, potentially including Acrobat/PDF Services, Acrobat Sign, Creative Cloud/asset workflows, Photoshop services, Firefly and Experience Cloud products such as Analytics or Experience Manager. Enable each adapter only after confirming its API availability, plan/entitlement, authorization model and permitted operations; some desktop Creative Cloud functions may require approved local plugins or remain unsupported.
- Define a **versioned connector manifest** per product with supported resources and read/write operations, OAuth/SDK requirements, API scopes, quotas/rate limits, privacy classification, source provenance, offline capability and platform compatibility. Show a product as **Unsupported** instead of claiming it works when its official API does not expose the requested capability.
- Implement OAuth 2.0/OpenID Connect with PKCE where appropriate, provider-supported consent flows, secure redirect/deep-link verification, encrypted token storage, refresh/expiry handling, scoped credentials and revocation; never collect provider passwords or use shared all-powerful tokens. Enterprise service accounts must be explicitly authorized and narrowly scoped.
- Route **all** provider requests, webhooks, AI-suggested tool calls and data imports through Aldar's existing central default-deny policy and typed command broker. Provider data is never executable instruction. External connectors **cannot** sideload software, change security policies, install plugins, run shell/PowerShell/ADB, or delegate privileges. Editing/sending/sharing/deleting items requires an explicit per-connector permission and, for sensitive actions, fresh confirmation on the target device.
- Give the user granular settings for individual products and data categories (email bodies vs metadata, file content vs filenames, calendars, contacts, photos, meeting transcripts, enterprise data). Never expose connected content to Gemini/ChatGPT/Claude or other AI without a separately approved context-sharing scope. All conversations conducted through Aldar remain in Aldar's encrypted provider-independent history.
- Cache previously authorized data **locally and encrypted** for offline browsing, honoring provider retention policies. Queue safe user-initiated edits where allowed, show pending actions and resolve conflicts when online; never automatically replay privileged, high-impact or expired operations on reconnection. Webhooks and sync events must be authenticated, deduplicated and audited.
- Prioritize shipping a **small set of tested connectors first** (e.g., Google Drive/Calendar/Gmail, Microsoft OneDrive/Outlook, Adobe Acrobat PDF Services), then expand the catalog product-by-product rather than asserting universal coverage.
- Acceptance tests: connect/disconnect each service, enforce least-privilege scopes, honor denied consent and tenant blocks, detect expired/revoked credentials, reject prompt-injection or forged webhooks, block unauthorized writes and cross-provider data leaks, handle offline cache and reconciliation, and verify feature parity on Android and Windows.

### P1 — Secure backend and action dispatch
- Protect all AI, speech, sync, asset and device endpoints using authentication, authorization, rate limits, payload limits, auditing and secret management.
- Give every potentially destructive action a local platform-specific confirmation, user identity check and verifiable execution result. Never let text from AI output execute arbitrary OS commands.
- Keep DPC/Knox privileges out of the shared browser/Windows runtime; the authoritative Android controller applies its own validated policy rules.

### P2 — Quality, compatibility and release
- Android CI: lint, unit/instrumentation tests, debug/release APK builds and smoke tests on S25 Ultra plus a non-Samsung Android phone. Test multiple supported Android versions and account for OEM permission restrictions.
- Windows CI: build, unit/smoke tests, code-signed installer validation on Windows 11 x64 and ARM64, 3D/GPU fallback and upgrade/uninstall behavior.
- E2E two-device tests: Android creates conversation -> Windows receives; Windows changes avatar -> Android receives; asset import -> checksum-matched transfer; simultaneous edits -> deterministic merge/conflict UI; offline queue -> eventual reconciliation; delete -> tombstone propagation; device revoked -> denied; one device uninstalled -> other retains its data.
- Threat-model cross-device commands, lost/stolen devices, token theft, sync replay, data leakage, oversized asset uploads and backend outages.
- Record actual passing build/test results and known device limitations in a release checklist; do not claim universal compatibility without a tested matrix.

## Definition of done

1. Android installs and can be selected as Home; launches real apps and preserves ordinary phone functionality.
2. Windows installs and runs the same avatar and assistant features without an Android device attached.
3. A test account on both devices can sync opted-in conversations, memory, settings and custom avatar assets, reconcile offline edits, and recover from network interruption without silent data loss.
4. Device-specific controls stay isolated and truthful; local approval is required for privileged actions.
5. Automated builds, security tests and two-device acceptance tests pass, with release artifacts linked to verifiable workflow runs.
6. Airplane-mode tests demonstrate the avatar, on-device AI (if installed), speech fallback, local conversation memory and core launcher functions; deferred sync resumes without duplication or loss.
7. Sideloaded/unsigned or untrusted inputs cannot execute Aldar actions. Every privileged operation requires authenticated, scoped local approval, and unsupported OS-level restrictions are clearly identified.
8. Gemini, ChatGPT/OpenAI, Claude, GitHub and local-model test adapters all enforce the *same* central command/data-sharing policy; provider outputs cannot escalate privileges, sideload code, or issue unsanctioned commands.
9. The Integrations screen shows accurate Google, Microsoft and Adobe product connection states and individual permissions, and audited live tests demonstrate each enabled product's advertised API capabilities without bypassing Aldar's security rules.
10. Password Vault access requires an enrolled **physical FIDO2 key** on Android and Windows, including offline unlock; absence of the key, unregistered keys, malicious AI calls and server-only authentication cannot unlock it.
11. Aldar itself always requires a newly verified **physical FIDO2 key** after app launch, background/return, and device lock; no commands, voice, memories or tool calls are accessible before local key authentication, and vault access requires another separate interaction. Hardware/API incompatibility must be reported as unsupported rather than bypassed.
