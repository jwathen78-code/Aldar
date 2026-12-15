/**
 * Aldar security-management capabilities.
 *
 * This is a typed, READ-ONLY capability catalog and request preflight, not an
 * OS policy executor. Neither this module nor an AI model grants privileges.
 * Native Android/Windows agents must independently authenticate the current
 * local user, verify OS authority, obtain consent, execute an allowlisted API
 * operation, and confirm its result before reporting enforcement.
 */
export type Platform = 'android' | 'windows';
export type SecurityDomain =
  | 'device-management'
  | 'enrollment'
  | 'group-policy'
  | 'firewall'
  | 'encryption'
  | 'identity'
  | 'updates'
  | 'application-control'
  | 'audit';
export type CapabilityStatus = 'read-only-catalog' | 'unimplemented' | 'blocked';
export type SecurityOperation = 'inspect' | 'propose-change';
export type SecurityAuthority =
  | 'local-user'
  | 'local-admin'
  | 'android-device-owner'
  | 'android-profile-owner'
  | 'knox-authorized'
  | 'domain-policy-admin'
  | 'mdm-tenant-admin';

export interface SecurityCapability {
  readonly id: string;
  readonly platform: Platform;
  readonly domain: SecurityDomain;
  readonly title: string;
  readonly authority: SecurityAuthority;
  readonly status: CapabilityStatus;
  /** OS permissions and tenant/MDM policy take precedence over Aldar. */
  readonly controlBoundary: string;
}

export const SECURITY_CAPABILITIES: readonly SecurityCapability[] = [
  { id: 'android.management.status', platform: 'android', domain: 'device-management',
    title: 'Inspect Device Owner and Profile Owner status', authority: 'local-user',
    status: 'read-only-catalog', controlBoundary: 'DevicePolicyManager local status; no elevation' },
  { id: 'android.device-policy', platform: 'android', domain: 'device-management',
    title: 'Manage Android Enterprise restrictions', authority: 'android-device-owner',
    status: 'unimplemented', controlBoundary: 'Only policies permitted for the provisioned owner' },
  { id: 'android.work-profile', platform: 'android', domain: 'device-management',
    title: 'Manage owned Android work profile', authority: 'android-profile-owner',
    status: 'unimplemented', controlBoundary: 'Restricted to owned profile and authorized policies' },
  { id: 'android.enrollment', platform: 'android', domain: 'enrollment',
    title: 'Inspect and initiate supported Android enterprise enrollment', authority: 'android-device-owner',
    status: 'unimplemented', controlBoundary: 'Requires legitimate provisioning and organization approval' },
  { id: 'android.knox', platform: 'android', domain: 'device-management',
    title: 'Manage available Samsung Knox features', authority: 'knox-authorized',
    status: 'unimplemented', controlBoundary: 'Knox APIs, licensing, and enrollment limit access' },
  { id: 'android.app-control', platform: 'android', domain: 'application-control',
    title: 'Propose supported app restrictions', authority: 'android-device-owner',
    status: 'unimplemented', controlBoundary: 'No sideloading, silent install or platform bypass' },
  { id: 'android.security-audit', platform: 'android', domain: 'audit',
    title: 'Inspect eligible security and network logs', authority: 'android-device-owner',
    status: 'unimplemented', controlBoundary: 'OS policy and permissions restrict logging' },
  { id: 'android.vpn', platform: 'android', domain: 'firewall',
    title: 'Always-on VPN and DNS configuration', authority: 'android-device-owner',
    status: 'blocked', controlBoundary: 'VPN has no packet forwarding and must remain disabled' },
  { id: 'windows.security-status', platform: 'windows', domain: 'audit',
    title: 'Inspect Windows security and effective policy state', authority: 'local-user',
    status: 'unimplemented', controlBoundary: 'No privileged write access from read-only status' },
  { id: 'windows.local-group-policy', platform: 'windows', domain: 'group-policy',
    title: 'Propose local Group Policy changes', authority: 'local-admin',
    status: 'unimplemented', controlBoundary: 'Never override domain/MDM-enforced policy precedence' },
  { id: 'windows.domain-group-policy', platform: 'windows', domain: 'group-policy',
    title: 'Propose domain Group Policy changes', authority: 'domain-policy-admin',
    status: 'unimplemented', controlBoundary: 'Requires domain credentials, delegated rights and approved interfaces' },
  { id: 'windows.enrollment', platform: 'windows', domain: 'enrollment',
    title: 'Inspect or manage authorized Entra/MDM enrollment', authority: 'mdm-tenant-admin',
    status: 'unimplemented', controlBoundary: 'Tenant permissions, enrollment policy and organizational consent' },
  { id: 'windows.defender', platform: 'windows', domain: 'application-control',
    title: 'Inspect and manage eligible Microsoft Defender settings', authority: 'local-admin',
    status: 'unimplemented', controlBoundary: 'Tamper Protection and MDM/Group Policy are authoritative' },
  { id: 'windows.firewall', platform: 'windows', domain: 'firewall',
    title: 'Inspect and manage Windows Defender Firewall', authority: 'local-admin',
    status: 'unimplemented', controlBoundary: 'Requires elevation; managed rules are not overridden' },
  { id: 'windows.bitlocker', platform: 'windows', domain: 'encryption',
    title: 'Inspect and propose BitLocker configuration', authority: 'local-admin',
    status: 'unimplemented', controlBoundary: 'Protect recovery material; require backup and local confirmation' },
  { id: 'windows.updates', platform: 'windows', domain: 'updates',
    title: 'Inspect and propose Windows update settings', authority: 'local-admin',
    status: 'unimplemented', controlBoundary: 'Policy-controlled settings and OS update rules take precedence' },
  { id: 'windows.application-control', platform: 'windows', domain: 'application-control',
    title: 'Inspect and propose App Control/WDAC policies', authority: 'local-admin',
    status: 'unimplemented', controlBoundary: 'Signed policy and supported administrative workflow required' },
] as const;

export interface SecurityRequest {
  capabilityId: string;
  operation: SecurityOperation;
  /** Values below are only preflight hints. Native code MUST re-verify all of them. */
  originatingLocalSession: boolean;
  twoFactorsVerified: boolean;
  locallyConfirmed: boolean;
}

export interface SecurityPreflight {
  allowed: false;
  status: 'unsupported' | 'locked' | 'local-origin-required' | 'not-implemented' | 'proposal-only';
  message: string;
  capability?: SecurityCapability;
}

/** This deliberately NEVER returns an execute permission or success result. */
export function preflightSecurityRequest(request: SecurityRequest): SecurityPreflight {
  const capability = SECURITY_CAPABILITIES.find((item) => item.id === request.capabilityId);
  if (!capability || capability.status === 'blocked') {
    return { allowed: false, status: 'unsupported',
      message: 'This security capability is unavailable or disabled.', capability };
  }
  if (!request.originatingLocalSession) {
    return { allowed: false, status: 'local-origin-required',
      message: 'Only the currently controlling local Aldar session may request this action.', capability };
  }
  if (!request.twoFactorsVerified) {
    return { allowed: false, status: 'locked',
      message: 'Unlock Aldar with both configured authentication factors.', capability };
  }
  if (capability.status === 'unimplemented') {
    return { allowed: false, status: 'not-implemented',
      message: 'The required native operating-system adapter is not implemented.', capability };
  }
  if (request.operation === 'propose-change') {
    return { allowed: false, status: 'proposal-only',
      message: 'A native proposal and local owner approval flow is required; no change was applied.', capability };
  }
  return { allowed: false, status: 'proposal-only',
    message: 'Inspection requires an authenticated native adapter; this catalog is not live device status.', capability };
}
