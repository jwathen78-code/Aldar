import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_DPC_STATE } from '../data/dpcPresets';
import {
  getPolicyVerificationState,
  parsePolicyBackup,
  queuePolicyProposal,
  reconcilePolicies,
  resolvePolicyProposal,
  runReliabilityScenario,
  serializePolicyBackup,
  verifyAuditChain,
} from './dpcEngine';

test('initial audit log hash chain verifies cleanly and detects tampering', () => {
  const valid = verifyAuditChain(INITIAL_DPC_STATE.auditLog);
  assert.equal(valid.valid, true);
  assert.equal(valid.checked, 2);

  const tampered = structuredClone(INITIAL_DPC_STATE.auditLog);
  tampered[0].detail = 'Tampered entry';
  const check = verifyAuditChain(tampered);
  assert.equal(check.valid, false);
});

test('AI proposal NEVER mutates enforced policies until OWNER approves', () => {
  const base = structuredClone(INITIAL_DPC_STATE);
  const { nextState: queued, proposal } = queuePolicyProposal(base, {
    provider: 'gemini',
    actionType: 'policy_toggle',
    targetKey: 'disable_camera',
    targetLabel: 'Global camera hardware restriction',
    proposedValue: 'true',
    rationale: 'Owner requested privacy mode.',
    risk: 'high',
  });

  // Still disabled before owner approval!
  const camBefore = queued.policies.find((p) => p.key === 'disable_camera')!;
  assert.equal(camBefore.actualEnabled, false);
  assert.equal(queued.proposals[0].status, 'pending');

  // After OWNER approves, policy becomes enforced
  const approved = resolvePolicyProposal(queued, proposal.id, 'approved');
  const camAfter = approved.policies.find((p) => p.key === 'disable_camera')!;
  assert.equal(camAfter.actualEnabled, true);
  assert.equal(verifyAuditChain(approved.auditLog).valid, true);
});

test('Device Owner & Knox gating accurately block unauthorized policies', () => {
  const unprov = { ...structuredClone(INITIAL_DPC_STATE), authority: 'device_admin' as const };
  const usbDebug = unprov.policies.find((p) => p.key === 'disallow_debugging_features')!;
  const knoxFw = unprov.policies.find((p) => p.key === 'knox_firewall_rules')!;

  assert.equal(getPolicyVerificationState(usbDebug, unprov), 'blocked_authority');
  assert.equal(getPolicyVerificationState(knoxFw, unprov), 'blocked_knox');
});

test('reconcilePolicies repairs drift between desired and actual Android state', () => {
  const drifted = structuredClone(INITIAL_DPC_STATE);
  drifted.policies[0].desiredEnabled = true;
  drifted.policies[0].actualEnabled = false;

  const { nextState, repaired } = reconcilePolicies(drifted);
  assert.equal(repaired, 1);
  assert.equal(nextState.policies[0].actualEnabled, true);
  assert.equal(verifyAuditChain(nextState.auditLog).valid, true);
});

test('reliability test distinguishes system-enforced policies from active monitoring on DPC stop', () => {
  const { result } = runReliabilityScenario(INITIAL_DPC_STATE, 'dpc_process_stopped');
  assert.equal(result.passed, true);
  assert.ok(result.systemEnforcedSurvived > 0);
  assert.equal(result.activeMonitoringState, 'paused_until_wake');
});

test('backup serialization and parser round-trip and reject invalid JSON', () => {
  const json = serializePolicyBackup(INITIAL_DPC_STATE);
  const parsed = parsePolicyBackup(json);
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.policies.length, INITIAL_DPC_STATE.policies.length);
  }

  const bad = parsePolicyBackup('{"schema":"wrong"}');
  assert.equal(bad.ok, false);
});
