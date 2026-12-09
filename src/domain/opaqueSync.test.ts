import assert from 'node:assert/strict';
import test from 'node:test';
import { queueOfflineChange, reconcileOpaqueSync, type OpaqueSyncChange } from './opaqueSync.ts';

const ciphertext = { format: 'aldar-aesgcm-v1', mode: 'personal', iv: 'AAAAAAAAAAAAAAAA', ciphertext: 'dummy-data' } as const;
const initial: OpaqueSyncChange = {
  id: 'chat-1', kind: 'conversation', mode: 'personal',
  deviceId: 'phone', changeId: 'one', revision: 1, baseRevision: 0,
  deleted: false, encrypted: ciphertext,
};
const next: OpaqueSyncChange = { ...initial, deviceId: 'pc', changeId: 'two', revision: 2, baseRevision: 1 };
const authorized = new Set(['phone', 'pc']);

test('both devices converge in order and duplicate deliveries are idempotent', () => {
  const first = reconcileOpaqueSync('personal', [], [initial, initial], authorized);
  assert.equal(first.records.length, 1);
  assert.deepEqual(first.appliedIds, ['one']);
  const second = reconcileOpaqueSync('personal', first.records, [next, next], authorized);
  assert.equal(second.records[0].revision, 2);
  assert.deepEqual(second.appliedIds, ['two']);
  assert.equal(second.conflicts.length, 0);
});
test('out-of-order or simultaneous offline changes never silently overwrite', () => {
  const concurrent: OpaqueSyncChange = { ...next, deviceId: 'phone',
    changeId: 'conflict', revision: 2, baseRevision: 1 };
  const result = reconcileOpaqueSync('personal', [next], [concurrent], authorized);
  assert.equal(result.records[0].changeId, 'two');
  assert.equal(result.conflicts[0].reason, 'concurrent-edit');
});
test('mode crossing, unregistered device and invented higher revision are rejected', () => {
  const wrongMode: OpaqueSyncChange = { ...initial, changeId: 'work-copy', mode: 'work',
    encrypted: { ...ciphertext, mode: 'work' } };
  const rogue: OpaqueSyncChange = { ...initial, changeId: 'rogue', deviceId: 'unknown' };
  const future: OpaqueSyncChange = { ...next, changeId: 'future', baseRevision: 15, revision: 16 };
  const result = reconcileOpaqueSync('personal', [initial], [wrongMode, rogue, future], authorized);
  assert.deepEqual(result.rejectedIds, ['work-copy', 'rogue']);
  assert.equal(result.conflicts.length, 1);
  assert.equal(result.records[0].revision, 1);
});
test('deletion tombstones propagate without resurrecting old content', () => {
  const tombstone: OpaqueSyncChange = { ...next, deleted: true, encrypted: null };
  const result = reconcileOpaqueSync('personal', [initial], [tombstone, initial], authorized);
  assert.equal(result.records[0].deleted, true);
  assert.equal(result.conflicts.length, 1);
});
test('external source cannot place a pending command into offline sync queue', () => {
  assert.throws(() => queueOfflineChange(initial, 'pc'), /nonlocal/);
  assert.equal(queueOfflineChange(initial, 'phone').id, initial.id);
  const injected = { ...initial, kind: 'device-command' } as unknown as OpaqueSyncChange;
  assert.throws(() => queueOfflineChange(injected, 'phone'), /Refused/);
});
