import test from 'node:test';
import assert from 'node:assert/strict';
import { SECURITY_CAPABILITIES, preflightSecurityRequest } from './managementCapabilities.ts';

test('Android and Windows security policy catalog has required domains', () => {
  const ids = new Set(SECURITY_CAPABILITIES.map(c => c.id));
  for (const id of ['android.device-policy', 'android.enrollment', 'android.knox',
    'windows.local-group-policy', 'windows.domain-group-policy', 'windows.enrollment',
    'windows.bitlocker', 'windows.defender']) assert.ok(ids.has(id));
});

test('no catalog entry advertises completed enforcement', () => {
  assert.ok(SECURITY_CAPABILITIES.every(c =>
    ['read-only-catalog', 'unimplemented', 'blocked'].includes(c.status)));
});

test('disabled or unknown capability is unavailable', () => {
  for (const capabilityId of ['missing.capability', 'android.vpn']) {
    assert.equal(preflightSecurityRequest({
      capabilityId, operation: 'propose-change', originatingLocalSession: true,
      twoFactorsVerified: true, locallyConfirmed: true,
    }).status, 'unsupported');
  }
});

test('secondary or remote Aldar process cannot originate a security request', () => {
  assert.equal(preflightSecurityRequest({
    capabilityId: 'windows.local-group-policy',
    operation: 'propose-change', originatingLocalSession: false,
    twoFactorsVerified: true, locallyConfirmed: true,
  }).status, 'local-origin-required');
});

test('locked Aldar cannot read security information', () => {
  assert.equal(preflightSecurityRequest({
    capabilityId: 'android.management.status',
    operation: 'inspect', originatingLocalSession: true,
    twoFactorsVerified: false, locallyConfirmed: false,
  }).status, 'locked');
});

test('even a verified, confirmed request never becomes permission to execute', () => {
  for (const capability of SECURITY_CAPABILITIES) {
    for (const operation of ['inspect', 'propose-change'] as const) {
      const result = preflightSecurityRequest({
        capabilityId: capability.id, operation, originatingLocalSession: true,
        twoFactorsVerified: true, locallyConfirmed: true,
      });
      assert.equal(result.allowed, false, capability.id);
    }
  }
});
