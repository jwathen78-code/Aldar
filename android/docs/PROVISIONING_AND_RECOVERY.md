# Hecate SM-S938U Provisioning, Recovery & Deprovisioning Guide

**Target Device:** Samsung Galaxy S25 Ultra (`SM-S938U`, Original Samsung One UI / Android 15)  
**Authority Model:** OWNER ONLY — Independent Local DPC (`com.hecate.dpc`) + Separate AI Launcher (`com.hecate.launcher`)  
**Signing Requirement:** Both APKs must be signed with the **same OWNER keystore** so Android grants the `signature`-level permission `com.hecate.dpc.permission.PROPOSE_POLICY`.

---

## 1. Build Both Independent APKs

```bash
cd android
./gradlew :dpc:assembleRelease :launcher:assembleRelease
```

Outputs:
- `dpc/build/outputs/apk/release/dpc-release.apk`
- `launcher/build/outputs/apk/release/launcher-release.apk`

## 2. Legitimate Device Owner Provisioning (SM-S938U)

Policies requiring **Device Owner** authority (`DISALLOW_DEBUGGING_FEATURES`, Always-On VPN lockdown, system update window, security/network logging) are only enabled after legitimate Android provisioning on a device with **no existing user accounts** (or right after factory reset via QR/NFC setup):

```bash
adb install -r dpc/build/outputs/apk/release/dpc-release.apk
adb shell dpm set-device-owner com.hecate.dpc/.admin.HecateDeviceAdminReceiver
```

Verify active authority:
```bash
adb shell dumpsys device_policy | grep -A 3 "Device Owner"
```

## 3. Install AI Launcher Separately

```bash
adb install -r launcher/build/outputs/apk/release/launcher-release.apk
```
Set Hecate as default Home app in **Settings -> Apps -> Choose default apps -> Home app**.

## 4. Samsung Knox Licensing
Knox Enterprise APIs on `SM-S938U` require an active Samsung Knox Enterprise license key activated through the official Knox SDK (`KnoxEnterpriseLicenseManager`). Standard Android Enterprise `DevicePolicyManager` policies operate without a Knox license.

## 5. Emergency Recovery (If Launcher Fails)
1. Enforced DPC restrictions remain active inside Android's system framework even if `:launcher` crashes or is uninstalled.
2. Open **Settings -> Apps -> Choose default apps -> Home app -> One UI Home** (or boot into Samsung Safe Mode).
3. Launch **Hecate Local DPC** (`OwnerDashboardActivity`) directly to inspect policies, review audit logs, or recover access.

## 6. Authorized Deprovisioning (OWNER Only)
1. Export an encrypted local policy backup from **Hecate Local DPC -> Backup**.
2. Authenticate as OWNER and select **Deprovision Device Owner** (invokes `DevicePolicyManager.clearDeviceOwnerApp`).
3. Alternatively, perform a factory reset from Samsung Settings if removing a test Device Owner installation.
