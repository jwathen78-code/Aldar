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
