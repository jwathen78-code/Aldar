import test from 'node:test';
import assert from 'node:assert/strict';
import { preflightCurrentLocalIntent, type VerifiedNativeSession, type LocalCommandIntent,
  type LocalAuthorizationContext } from './localSessionGate.ts';

const now = 1_800_000_000_000;
const session: VerifiedNativeSession = {
  sessionId: 'session-012345', deviceId: 'android-phone-01234',
  platform: 'android', mode: 'personal',
  ownerAuthenticated: true, verifiedBy: 'native-authenticator',
  firstFactor: 'pin', secondFactor: 'totp',
  issuedAtEpochMs: now - 10_000, expiresAtEpochMs: now + 180_000,
};
const intent: LocalCommandIntent = {
  intentId: 'intent-012345', source: 'current-local-owner-ui',
  deviceId: session.deviceId, sessionId: session.sessionId, mode: 'personal',
  commandClass: 'launch-app', createdAtEpochMs: now - 1_000, localUserConfirmed: false,
};
const context: LocalAuthorizationContext = {
  deviceId: session.deviceId, platform: 'android', activeMode: 'personal', nowEpochMs: now,
  session, usedIntentIds: new Set(),
};
test('only a fresh local MFA session produces a proposal, never an executed command', () => {
  assert.deepEqual(preflightCurrentLocalIntent(intent, context), {
    allowed: true, outcome: 'native-approval-required', intentId: intent.intentId,
  });
});
test('all remote provider, sync, import and webhook origins are always rejected', () => {
  for (const source of ['ai-provider', 'sync', 'remote-instance', 'webhook',
    'import', 'background-service'] as const) {
    assert.equal(preflightCurrentLocalIntent({ ...intent, source }, context).allowed, false);
  }
});
test('device, mode, missing MFA, session mismatch and expiration fail', () => {
  assert.equal(preflightCurrentLocalIntent(intent, { ...context, activeMode: 'work' }).allowed, false);
  assert.equal(preflightCurrentLocalIntent(intent, { ...context, deviceId: 'other-01234567' }).allowed, false);
  assert.equal(preflightCurrentLocalIntent(intent, { ...context, session: null }).allowed, false);
  assert.equal(preflightCurrentLocalIntent(intent, { ...context, nowEpochMs: session.expiresAtEpochMs }).allowed, false);
  assert.equal(preflightCurrentLocalIntent(intent, { ...context,
    session: { ...session, secondFactor: 'fake' as never } }).allowed, false);
  assert.equal(preflightCurrentLocalIntent({ ...intent, sessionId: 'session-other1' }, context).allowed, false);
});
test('nonces reject replay and stale or future requests', () => {
  assert.equal(preflightCurrentLocalIntent(intent, {
    ...context, usedIntentIds: new Set([intent.intentId]),
  }).allowed, false);
  assert.equal(preflightCurrentLocalIntent({ ...intent, createdAtEpochMs: now - 90_000 }, context).allowed, false);
  assert.equal(preflightCurrentLocalIntent({ ...intent, createdAtEpochMs: now + 90_000 }, context).allowed, false);
});
test('sensitive actions need local confirmation; vault always needs fresh FIDO2', () => {
  assert.deepEqual(preflightCurrentLocalIntent({
    ...intent, commandClass: 'security-policy',
  }, context), { allowed: false, reason: 'owner-confirmation-required' });
  assert.equal(preflightCurrentLocalIntent({
    ...intent, commandClass: 'security-policy', localUserConfirmed: true,
  }, context).allowed, true);
  assert.deepEqual(preflightCurrentLocalIntent({
    ...intent, commandClass: 'vault', localUserConfirmed: true,
  }, context), { allowed: false, reason: 'vault-needs-fresh-hardware-key' });
});
