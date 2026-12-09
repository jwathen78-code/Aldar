# Aldar — master implementation checklist

**Updated:** 2026-12-08  
**Target:** Samsung Galaxy S25 Ultra and other supported Android phones; Windows 11 desktop; consistent AI avatar and private, offline-capable data sync.  
**Status:** Backlog / acceptance criteria. **No unchecked item should be represented as completed or production-tested.**

## Current verified repository baseline

Checked the accessible `feat/windows-android-sync-foundation` GitHub tree and selected source files on 2026-12-08; this was a **static source inspection**, not a successful build or runtime audit.

- [x] React/Vite UI, avatar components, a Gemini-facing Express backend, Android DPC/launcher *source scaffolding*, and limited tests exist.
- [x] Technical requirements are recorded in [the cross-platform plan](./ANDROID_WINDOWS_CROSS_PLATFORM_PLAN.md), [FIDO2 assistant unlock](./FIDO2_ASSISTANT_UNLOCK.md), and [FIDO2 vault](./FIDO2_HARDWARE_PASSWORD_VAULT.md).
- [x] Android `MainActivity` **development placeholder** added with a locked Home screen and recovery path to Home Settings; **functional launcher and FIDO2 unlock are not implemented**.
- [ ] Gradle wrapper: absent from current tree; Android builds not verified.
- [x] Unsafe VPN tunnel establishment removed, service disabled in manifest and always-on VPN write method blocked; forwarding remains unimplemented. **Do not activate an always-on/lockdown VPN.**
- [ ] Production Windows desktop package: not present; a read-only PowerShell security inventory script and capability catalog are now in development.
- [ ] Actual secure cross-device sync, physical FIDO2 UI/login and password vault: not present as implemented components in the checked tree.
- [ ] Native Android↔web UI control bridge, durable native approval queue and real-device policy verification: incomplete/untested; browser UI now labels itself as preview, not device enforcement.
- [ ] Production security review, installer/APK signing, automated CI and hardware tests: not established.

## Implementation progress (code branch `feat/aldar-implementation-phase1`)

- [x] Added typed, deny-by-default security capability catalog and unit tests covering Android enterprise/Knox and Windows local/domain Group Policy, enrollment, Defender, firewall and BitLocker.
- [x] Added frontend **Security Management** catalog displaying actual implementation status, not live management.
- [x] Added a local, read-only Windows security-inventory PowerShell script with no Group Policy or enrollment writes.
- [x] Removed unsafe Android VPN establishment; the DPC status view is read-only with drift clearly identified.
- [x] Added an Android Home activity skeleton that remains locked until real 2FA is implemented, and provides Home-settings recovery.
- [x] Protected all web `/api` routes with fail-closed 503 until a native hardware/session verifier is built, rather than accepting unauthenticated requests.
- [x] Reset unverified persisted browser owner/Knox/VPN state and added an explicit preview warning; the browser remains a prototype, not authenticated device control.
- [x] Added GitHub Actions workflows for web TypeScript/security tests, Android compilation and Windows PowerShell syntax.
- [ ] **Latest branch CI builds must complete and pass**. Prior web checks passed after dependency correction; prior Android workflow setup had an obsolete SDK package error, corrected in CI but final APK compilation has not been confirmed.
- [ ] No FIDO2/TOTP login, four-digit PIN verifier, Windows native write agent, live Group Policy changes, Android enrollment management, full desktop launcher, or production signed APK is ready.

## Phase 2 development progress (branch `feat/aldar-implementation-phase2`)

These are **code-level foundations**, not integrated production functionality:

- [x] Personal/Work and Space data models reject cross-mode references and hidden or temporary chat records; imported AI output remains inert transcript data.
- [x] AES-256-GCM sealed mode records, wrong-key/tamper tests and ciphertext-only offline storage interface with an IndexedDB backend; native hardware-backed per-mode key binding and unlock integration are still required.
- [x] Offline sync record reconciliation supports conflicts, tombstones, device allowlist hooks and queueing only data; authenticated sync transport and encryption key provisioning are not yet implemented.
- [x] Extensible metadata catalog for Google/Microsoft/Adobe, OpenAPI and MCP connectors with read/write proposal-only policy checks; no live vendor credentials or executed API calls.
- [x] RFC 6238 software TOTP implementation with tests and replay counters; no native account enrollment, session unlock or tamper-resistant rate limiting yet.
- [x] Configurable Auto/Battery/Balanced/High/Ultra avatar render profiles; GLB header/resource validation and polygon budgets; audio-reactive facial jaw shapes and animated rig clip selection/crossfade.
- [x] Defined a 3D visual quality acceptance standard in [AVATAR_3D_FIDELITY.md](./AVATAR_3D_FIDELITY.md). A photoreal rigged production asset and real GPU tests remain outstanding.
- [x] Added installable web app metadata, a static-only service worker and ciphertext-only offline cache foundations; never cache private API traffic, and never call this a fully functioning offline AI yet.
- [x] Added a sandboxed **Windows desktop preview** source with single-instance lock, local-asset protocol, no native bridge, blocked remote navigation, disabled unapproved renderer permissions and restrictive CSP. Development-only source, **not** a validated signed desktop installer.
- [ ] Production Windows installer, signed APK, validated login, physical FIDO2 vault, on-device inference, real API integrations, encrypted device sync transport and enterprise policy control still need substantial implementation.
- [ ] CI checks on the **latest Phase 2 commit** must be green before moving code to a release candidate; later Android/Windows physical acceptance is separate.

## Phase 3 development progress (branch `feat/aldar-phase3-native-security`)

- [x] Local-only, deny-by-default **preflight** for command source, current device, Personal/Work mode, claimed MFA factors, expiry, one-time intent IDs and per-action local approval. This is a pure checked interface, **not** native authentication.
- [x] Vault-key AES-GCM wrapping from fresh verified FIDO2 PRF output, and mode-isolated encrypted credential records. Tests check wrong key/credential, wrong mode and corruption. A physical authenticator ceremony and signed device identity are **not** yet connected.
- [x] Android IPC proposal allowlist and encrypted, size-bounded, process-restart-safe pending queue. The current AIDL service **cannot approve or apply any proposal**. It reports observed Device Owner/Knox status without claiming a licensed Knox connection.
- [x] All Android DPC privileged policy mutation methods and deprovisioning fail closed pending trusted native MFA and separate owner authorization.
- [x] Browser preview no longer reads or writes full DPC state, private AI memories or conversations to plaintext localStorage. Only allowlisted harmless visual settings may persist. Legacy unencrypted browser data is left untouched for voluntary secure migration, not silently destroyed.
- [x] Personal and Work preview headers switch isolated volatile conversation and memory views. This is **not** production encrypted/continuous cross-device memory or a persistent chat service.
- [ ] Authenticated native Windows/Android owner login, password+FIDO2 or TOTP enrollment, four-digit PIN hardening, hardware key vault access and secured persistence still require implementation and device tests.
- [ ] A production server with device registration, end-to-end sync, production app installers/signing, offline language model and functioning vendor connectors remains to be built.
- [ ] No action may be executed based on a JavaScript `VerifiedNativeSession` claim; the native host must verify cryptographic factor proof and enforce one-time nonces in its own protected storage before accepting any command.

## P0 — Make the existing phone app build and behave truthfully

- [ ] Implement Android launcher `MainActivity`, real HOME selection, lifecycle, robust rendering and accessibility.
- [ ] Bridge the shared 3D/avatar/assistant interface to Android native APIs or port supported views with functional parity.
- [ ] Discover and launch allowed installed apps using correct Android permissions, intents and package visibility restrictions.
- [ ] Remove hardcoded device-identity and simulated policy/VPN/owner status; show live verified status, permission denials and unsupported states.
- [ ] Add verified Gradle wrapper, pinned supported Android/Kotlin/JDK versions, reproducible builds and installable debug APK.
- [ ] Make DPC a separately protected app/service. Persist proposed policies and required owner approvals; require biometric/credential consent where actually supported.
- [ ] Implement policy reads, application and post-operation verification only through authorized Android Enterprise/Knox APIs. Document provisioning/licensing/firmware limits.
- [ ] Do not enforce VPN/lockdown until traffic forwarding, DNS routing, leak tests, connectivity, rollback and recovery pass.

## P0 — Universal security boundary and local-only control

- [ ] Build one central, default-deny, typed **command broker** for all native actions and provider tool calls. No arbitrary shell, PowerShell, ADB, script execution, remote code loader or unvetted plugin installation.
- [ ] **Only the current locally authenticated Aldar control session can originate actionable commands**. Require FIDO2-unlocked, device/user/mode/process-bound short-lived tokens, fresh nonces and replay prevention.
- [ ] Block unsolicited commands from secondary Aldar instances, other AI conversations/apps, remote devices, webhooks, deep links, sideloaded apps, cloned clients, untrusted documents and background processes.
- [ ] Accept solicited Gemini/ChatGPT/OpenAI/Claude/GitHub responses as **data** only when correlated with an active local request; responses can be shown and logged but cannot initiate actions or approve themselves.
- [ ] Do **not** reject otherwise valid solicited responses merely because an external AI calls its own chat temporary/hidden. Aldar cannot reliably read all third-party chat-mode settings.
- [ ] Permit encrypted history/settings sync from other Aldar devices, but no executable commands over sync. A target device needs its **own local authorization**.
- [ ] Authenticate Android signature IPC, exported components/intents and Windows native IPC; protect backend endpoints, secrets, sessions, rate limits and uploads.
- [ ] Enforce the same tool policy for every provider, imported data and local model; treat prompts and connector responses as untrusted. Audit security events without storing secrets.
- [ ] Implement per-action user confirmation for sensitive writes, filesystem edits, application installs/settings changes, repository mutations and policy controls. Prevent credential, transcript and cross-mode data leakage.
- [ ] Verify signed updates and supply chain; sandbox/validate downloaded 3D files and other assets; eliminate insecure demo credentials and misleading fake-success messages.

## P0 — Authorized security management on Android and Windows

- [ ] Build one **security-management dashboard** with capability discovery, effective policy inventory, desired-versus-actual drift, source of authority (local / domain / MDM / Device Owner / Knox), and clearly labeled unsupported or managed controls.
- [ ] Implement **Android DevicePolicyManager** inventory and allowed management actions only after valid Device Owner or Profile Owner provisioning; never reassign or erase existing organizational enrollment without legitimate authority.
- [ ] Implement optional **Samsung Knox** capabilities after confirming supported Knox APIs, device availability, license and organizational permissions. Do not confuse SDK-class detection with a licensed/authorized controller.
- [ ] Implement **Windows local Group Policy** reads and authorized changes using supported administrative interfaces, with elevation, per-change approval, system state verification, backup and rollback. Respect domain GPO precedence, Windows App Control, Tamper Protection and MDM restrictions.
- [ ] For **domain GPO**, require authorized domain administrative credentials/delegation and approved directory/group-policy interfaces; do not attempt to silently override existing enterprise policies or weaken security settings.
- [ ] Implement **Windows/Entra/Intune/MDM enrollment management** and audit only through documented interfaces and tenant permissions. Provide enrollment visibility, compliant enrollment requests and authorized release/un-enrollment with confirmation; do not bypass organizational device management.
- [ ] Add supported security inventory/control adapters for Windows Defender, firewall, BitLocker, Windows Update, device certificates, local account policy, audit logging and application control. Require policy-aware privilege checks and truthful verification of each change.
- [ ] Expose **read-only** catalog of possible capabilities in `src/security/managementCapabilities.ts`; add tested native implementations per capability. The catalog/preflight must never be mistaken for an OS executor or a successful policy change.
- [ ] Sensitive actions require a currently local, two-factor unlocked Aldar session, native OS privilege, explicit permission scope, owner approval, audit trail, safe rollback and post-operation readback. All external AI/provider requests remain non-executable proposals.

## P0 — Physical FIDO2 unlock and dedicated password vault

- [ ] Aldar initial enrollment requires a **strong password** plus a verified **physical FIDO2 key or a TOTP authenticator app** (second factor). Never unlock with only one factor, voice, a remote provider or a background agent.
- [ ] **After** successful password and second-factor setup, offer an optional **exactly four-digit PIN** in place of the password for routine first-factor entry; still require a registered FIDO2 key or TOTP code on **every** unlock.
- [ ] The PIN option needs hardware-backed local rate limiting, persistence across restarts, secure key handling and failed-attempt controls; if unavailable, retain a strong-password requirement. Four digits alone have only 10,000 combinations.
- [ ] First-factor reset, factor enrollment/revocation and PIN-to-password changes require the strong password, an existing second factor and fresh local owner confirmation. Recommend a separate second-factor device when using TOTP.
- [ ] Verify FIDO2 fresh challenges or local TOTP with one-time replay protection, rate limits, secure provisioning and offline operation where supported. Keep assistant MFA separate from the **hardware-FIDO2-only** password vault.
- [ ] Disable speech handling, private memory access and provider/native actions while Aldar is locked; revoke active control capability when leaving/locking.
- [ ] Create an independently encrypted **Password Vault** that requires a **second, fresh hardware-key interaction** even if Aldar itself is unlocked.
- [ ] Use vetted encryption, random vault DEK and hardware-backed FIDO2 PRF/hmac-secret key wrapping where supported. An ordinary FIDO2 login alone is **not** vault encryption.
- [ ] Store no plaintext vault entries or unwrapped keys in sync/cloud; use device keystore, encrypted storage, least-privilege autofill and redacted logs.
- [ ] Enroll backup physical key(s), handle revocation and documented irrecoverability when all keys are lost; do not create password-only recovery backdoors.
- [ ] Test real USB/NFC key support on S25 Ultra and Windows; never claim unsupported APIs provide hardware-key-only offline protection.
- [ ] Leave Android emergency calling, OS unlock/recovery and Windows logon outside Aldar's app-level lock. Full OS lockout cannot be promised from a standard launcher.

## P1 — Fully functional Windows and shared application

- [ ] Split portable avatar, UI, conversation/memory schemas, API adapters and capability interfaces into versioned shared modules.
- [ ] Ship a native Windows 11 desktop shell (choose Tauri/Electron after testing GPU, audio and security integration), installer and signed updater for supported x64/ARM64 targets.
- [ ] Implement allowlisted Windows native actions, desktop notifications, file picker, local app launch, audio/microphone and user-controlled tray/startup behavior.
- [ ] Provide matching Android and Windows avatar appearance, conversations, navigation, project Spaces, AI capabilities and error reporting while respecting platform differences.
- [ ] Make Windows usable without phone connectivity; make Android usable without desktop connectivity.

## P1 — Offline-first operation, local AI and multi-provider memory

- [ ] Store locally encrypted conversations, assistant memory, preferences, Space/project data and asset metadata with migrations and secure search indexes.
- [ ] Add an optional, compatible local language model on each device for chat and basic assistant functions while offline; document reduced capabilities against cloud models and hardware resource needs.
- [ ] Offer offline STT/TTS with downloaded speech assets where supported; maintain typed input fallback and local avatar animations.
- [ ] Persist every conversation **conducted through Aldar** across Gemini, ChatGPT/OpenAI, Claude, GitHub tools and local AI in canonical, provider-attributed history; guarantee no silent or temporary Aldar chats.
- [ ] Add user-reviewed memory extraction, searchable history, summaries, retention/deletion controls and consent before sharing context to a different provider.
- [ ] Treat preexisting external chats as importable only through legitimate provider APIs/user exports. Never claim access to chats hidden inside unrelated third-party apps.
- [ ] Queue safe offline edits and encrypted sync; do not auto-execute privileged commands when the connection returns.

## P1 — Personal and Work modes with hard data separation

- [ ] Add prominent **Personal / Work** mode controls and active-mode indicators in conversation, voice, search, Spaces and integrations.
- [ ] Give each mode independent encrypted messages, long-term memory, summaries, search/embeddings, Spaces, tasks, attachments and provider credentials.
- [ ] Enforce data isolation in storage, prompts, tool calls, imports, sync and background jobs—not just in the UI.
- [ ] Reset transient context on mode switch. Disable cross-mode reading by default and require deliberate, previewed, audited local consent for any transfer.
- [ ] Honor enterprise account/tenant controls where applicable without letting Work enterprise restrictions invisibly leak into Personal data or vice versa.

## P1 — Spaces/projects and automatic history organization

- [ ] Implement Spaces sidebar on Windows and equivalent drawer on Android; All, Unsorted, Recent, Pinned, Archived and custom Spaces with optional projects.
- [ ] Support project-scoped instructions, files, notes, decisions, summaries and memory; require reviewed context before sending it to external providers.
- [ ] Provide full-text search, filters (provider/date/topic/space), pin/archive/recover, tags, merge/split, bulk move and cross-project references without duplicate private transcripts.
- [ ] Add opt-in automatic topic clustering/filing and a review queue for uncertain suggestions; preserve source/provenance. Allow local inference offline.
- [ ] Keep Personal and Work Spaces strictly separate and encrypted; support conflict-safe cross-device sync of organizing edits.

## P1 — Secure encrypted Android↔Windows sync

- [ ] Implement account registration, locally authorized per-device identity, revocable sessions, key-management/recovery and minimal data-access scopes.
- [ ] Use server-stored **ciphertext only** for sensitive data with authenticated transport, record/attachment encryption and versioned schemas/migrations.
- [ ] Sync opted-in conversations, approved memories, Spaces, avatar settings/assets, preferences and files **both directions**, while preserving source mode/device and explicit consent.
- [ ] Store Android and Windows device policies, app inventory, current status, OS permissions and credentials **locally**; sync sanitized remote status only when authorized and visibly labeled.
- [ ] Add immutable identifiers, per-record revisions, tombstones, merge/conflict UI, idempotency, encrypted offline queues, incremental cursors and restart-safe retries.
- [ ] Verify no other device can turn a synced record into a local action or silently unlock Aldar or its vault.

## P1 — Universal external software connectors and control

- [ ] Replace vendor-only hardcoding with a **versioned connector SDK/catalog** for approved APIs, OAuth/OIDC, OpenAPI, MCP-style tool servers, native OS integrations, CLI adapters where explicitly trusted, webhooks and event subscriptions.
- [ ] Provide a unified integrations screen to register software endpoints, discover documented capabilities, connect accounts, show actual scopes/permissions, configure read/write tools, remove/revoke and inspect audit history.
- [ ] Allow Aldar to **read and control any compatible external software** only to the extent that software exposes authorized APIs or controlled automation; give each action a typed schema, permissions and result confirmation. Unsupported software must remain unsupported, not simulated.
- [ ] Keep locally activated commands separate from passive connector events and AI replies. No inbound connector/webhook may create a remote Aldar control session or install executable code.
- [ ] Use scoped OAuth and user/tenant authorization when required; do not skip consent, OS UAC/elevation or enterprise policies. Do not place connector tokens in AI transcripts or the password vault without separate authorization.
- [ ] Connectors respect Personal/Work isolation, FIDO2/password-or-PIN+2FA lock, offline cache/retry, privacy rules and signed/allowlisted extension distribution.

## P1 — Provider and product integrations

- [ ] Create a Connectors screen with per-product Connect/Disconnect, supported scopes, granted read/write privileges, consent details, errors and revocation.
- [ ] Implement verified official **Google** service adapters in phases: Gmail, Drive, Calendar, Docs, Sheets, Slides, Contacts/People, Tasks, Chat and other eligible Workspace/Cloud features.
- [ ] Implement verified official **Microsoft** adapters in phases: Graph/Microsoft 365 Outlook, OneDrive, SharePoint, Teams, Word, Excel, PowerPoint, To Do, OneNote and eligible Azure/Power BI/Dynamics services.
- [ ] Implement verified official **Adobe** adapters in phases: Acrobat/PDF Services, Acrobat Sign, approved Creative Cloud/Photoshop/Firefly/Experience services as their public/licensed APIs allow.
- [ ] Add AI model/provider adapters for Gemini, ChatGPT/OpenAI, Claude and supported others without pretending one provider can access another's native chat history.
- [ ] Use secure OAuth/OIDC and scoped token storage, honor admin/tenant and API entitlement restrictions, minimize shared context and avoid granting privileged device control to any connector.
- [ ] Keep connector results **data-only** in the current local Aldar session, never external-originated executable commands. Verify current API availability and permissions per product before marking supported.

## P1 — Avatar and voice quality

- [ ] Optimize existing Three.js/custom GLB avatar animations for Android thermals, battery and Windows GPU compatibility with fallback rendering.
- [ ] Persist approved avatar custom models, animation clips, textures, settings and voice packs using encrypted/validated asset storage; reconcile across devices.
- [ ] Implement continuous state-driven expression, speech-to-lips/face sync, wake/listen/think/speak states and explicit microphone consent.
- [ ] Offer appearance/customization controls, accessible touch/keyboard interface and optional wallpaper/lock-screen integrations only within supported OS limits.

## P2 — Operational hardening and release

- [ ] Complete unit/integration tests and security-negative tests for FIDO2, vault, local-only command origin, cloned/replayed sessions, provider prompt injection, mode/Space leakage, consent, offline behavior and sync conflicts.
- [ ] Run physical-device testing on Galaxy S25 Ultra and at least one non-Samsung Android model; validate Android permissions, app lifecycle, VPN safeguards and FIDO2 transport support.
- [ ] Test Windows 11 x64/ARM64 environments, native bridge behavior, device unlock, storage, signing and 3D/audio fallback.
- [ ] Build signed Android APKs and Windows installers through reproducible CI; verify update rollback and recovery paths.
- [ ] Perform dependency scanning, secret scanning, threat modeling, independent cryptographic/security review, migration/backup tests and accessibility checks.
- [ ] Maintain a release matrix of **actually tested** capabilities. Expose unsupported Knox, FIDO2, enterprise, offline and provider API features honestly in the UI.

## Acceptance milestones (do not mark complete without evidence)

1. **Bootable Android:** installed APK selects as Home; live app launcher works and does not break phone connectivity.
2. **Windows parity:** signed installer runs with functioning avatar and equivalent secure features.
3. **Local security:** every Aldar session requires password **or approved 4-digit PIN** plus an enrolled **FIDO2 key or authenticator TOTP**. Locally originated user commands work only after both factors; cloned/remote/other-AI-instance commands fail; model *replies* remain non-executable data.
4. **Vault:** physical FIDO2 key is necessary for a separate fresh vault unlock, including offline on tested hardware; no bypass or cloud plaintext.
5. **Continuity:** offline model/voice where supported; searchable persistent conversation records; encrypted Android/Windows sync converges without data loss.
6. **Organization:** separate Personal/Work memory, visible non-temporary chats, project Spaces, reviewed auto filing and verified non-leakage.
7. **Connectors and security controls:** tested generic integrations and Google/Microsoft/Adobe AI adapters perform only authorized operations. Android Device Owner and Windows GPO/enrollment actions must respect actual OS/domain/tenant privileges, with no command or data-access escalation.
8. **Release:** CI, physical tests and independent security assessment pass; risks and unsupported cases are documented.

**Planning references:** [cross-platform design](./ANDROID_WINDOWS_CROSS_PLATFORM_PLAN.md) · [Aldar FIDO2 unlock](./FIDO2_ASSISTANT_UNLOCK.md) · [hardware-key vault](./FIDO2_HARDWARE_PASSWORD_VAULT.md).
