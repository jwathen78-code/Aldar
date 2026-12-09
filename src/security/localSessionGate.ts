/**
 * Aldar local command authorization boundary.
 *
 * Preflight only: a native, trusted authenticator must cryptographically
 * verify password/PIN, FIDO2/TOTP, native process identity and presence.
 * A JS/browser object containing these assertions is NEVER itself proof.
 * All provider replies, imports, background sync and incoming hooks are data.
 */
import type { AldarMode } from '../domain/workspaces.ts';

export type CommandSource =
  | 'current-local-owner-ui'
  | 'ai-provider'
  | 'sync'
  | 'remote-instance'
  | 'webhook'
  | 'import'
  | 'background-service';
export type OperatingSystem = 'android' | 'windows';
export type CommandClass =
  | 'read'
  | 'launch-app'
  | 'write-file'
  | 'connector-write'
  | 'security-policy'
  | 'enrollment'
  | 'vault';
export interface VerifiedNativeSession {
  readonly sessionId: string;
  readonly deviceId: string;
  readonly platform: OperatingSystem;
  readonly mode: AldarMode;
  readonly ownerAuthenticated: true;
  readonly verifiedBy: 'native-authenticator';
  readonly firstFactor: 'password' | 'pin';
  readonly secondFactor: 'fido2' | 'totp';
  readonly issuedAtEpochMs: number;
  readonly expiresAtEpochMs: number;
}
export interface LocalCommandIntent {
  readonly intentId: string;
  readonly source: CommandSource;
  readonly deviceId: string;
  readonly sessionId: string;
  readonly mode: AldarMode;
  readonly commandClass: CommandClass;
  readonly createdAtEpochMs: number;
  readonly localUserConfirmed: boolean;
}
export interface LocalAuthorizationContext {
  readonly deviceId: string;
  readonly platform: OperatingSystem;
  readonly activeMode: AldarMode;
  readonly nowEpochMs: number;
  readonly session: VerifiedNativeSession | null;
  readonly usedIntentIds: ReadonlySet<string>;
}
export type IntentDecision =
  | { readonly allowed: false; readonly reason:
      'external-source' | 'invalid-intent' | 'session-unverified' | 'expired-session' |
      'wrong-device' | 'wrong-mode' | 'session-mismatch' | 'stale-or-replayed' |
      'owner-confirmation-required' | 'vault-needs-fresh-hardware-key' }
  | { readonly allowed: true; readonly outcome: 'native-approval-required'; readonly intentId: string };

const SAFE_ID = /^[a-zA-Z0-9._-]{8,160}$/;
const MAX_SESSION_DURATION_MS = 15 * 60_000;
const MAX_INTENT_AGE_MS = 30_000;
const ACTIONS_REQUIRING_CONFIRMATION = new Set<CommandClass>([
  'write-file', 'connector-write', 'security-policy', 'enrollment', 'vault',
]);

export function preflightCurrentLocalIntent(
  intent: LocalCommandIntent,
  context: LocalAuthorizationContext,
): IntentDecision {
  if (!intent || intent.source !== 'current-local-owner-ui')
    return { allowed: false, reason: 'external-source' };
  if (!SAFE_ID.test(intent.intentId) || !SAFE_ID.test(intent.sessionId) ||
      !SAFE_ID.test(intent.deviceId) ||
      !['personal', 'work'].includes(intent.mode) ||
      !['read', 'launch-app', 'write-file', 'connector-write', 'security-policy', 'enrollment', 'vault'].includes(intent.commandClass) ||
      !Number.isSafeInteger(intent.createdAtEpochMs) ||
      !Number.isSafeInteger(context.nowEpochMs))
    return { allowed: false, reason: 'invalid-intent' };

  const s = context.session;
  if (!s || s.ownerAuthenticated !== true || s.verifiedBy !== 'native-authenticator' ||
      !SAFE_ID.test(s.sessionId) || !SAFE_ID.test(s.deviceId) ||
      !['android', 'windows'].includes(s.platform) ||
      !['personal', 'work'].includes(s.mode) ||
      !['password', 'pin'].includes(s.firstFactor) ||
      !['fido2', 'totp'].includes(s.secondFactor) ||
      !Number.isSafeInteger(s.issuedAtEpochMs) ||
      !Number.isSafeInteger(s.expiresAtEpochMs) ||
      s.expiresAtEpochMs <= s.issuedAtEpochMs ||
      s.expiresAtEpochMs - s.issuedAtEpochMs > MAX_SESSION_DURATION_MS)
    return { allowed: false, reason: 'session-unverified' };
  if (context.nowEpochMs < s.issuedAtEpochMs || context.nowEpochMs >= s.expiresAtEpochMs)
    return { allowed: false, reason: 'expired-session' };
  if (s.deviceId !== context.deviceId || intent.deviceId !== context.deviceId ||
      s.platform !== context.platform)
    return { allowed: false, reason: 'wrong-device' };
  if (s.mode !== context.activeMode || intent.mode !== context.activeMode)
    return { allowed: false, reason: 'wrong-mode' };
  if (s.sessionId !== intent.sessionId)
    return { allowed: false, reason: 'session-mismatch' };
  if (context.usedIntentIds.has(intent.intentId) ||
      intent.createdAtEpochMs > context.nowEpochMs + 1_000 ||
      context.nowEpochMs - intent.createdAtEpochMs > MAX_INTENT_AGE_MS)
    return { allowed: false, reason: 'stale-or-replayed' };
  if (intent.commandClass === 'vault')
    return { allowed: false, reason: 'vault-needs-fresh-hardware-key' };
  if (ACTIONS_REQUIRING_CONFIRMATION.has(intent.commandClass) &&
      intent.localUserConfirmed !== true)
    return { allowed: false, reason: 'owner-confirmation-required' };

  // The native broker must atomically mark nonce used and verify OS rights,
  // action schema, target and scope. This never executes a command.
  return { allowed: true, outcome: 'native-approval-required', intentId: intent.intentId };
}
