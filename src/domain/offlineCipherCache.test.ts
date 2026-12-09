import assert from 'node:assert/strict';
import test from 'node:test';
import { InMemoryCipherBackend, OfflineCipherCache } from './offlineCipherCache.ts';
import { encryptModeEnvelope } from './encryptedWorkspace.ts';
import { makeModeStorageEnvelope } from './workspaces.ts';
import type { OpaqueSyncChange } from './opaqueSync.ts';

async function sealed(mode: 'personal' | 'work') {
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 },
    false, ['encrypt', 'decrypt']);
  return encryptModeEnvelope(key, makeModeStorageEnvelope(mode, []));
}
test('offline storage persists only ciphertext in separate Personal and Work partitions', async () => {
  const backend = new InMemoryCipherBackend();
  const phone = new OfflineCipherCache(backend, 'owner1', 'phone');
  const personal = await sealed('personal');
  const work = await sealed('work');
  await phone.save('personal', 'r1', personal);
  await phone.save('work', 'r1', work);
  assert.deepEqual(await phone.read('personal', 'r1'), personal);
  assert.deepEqual(await phone.read('work', 'r1'), work);
  assert.equal((await phone.list('personal')).length, 1);
  assert.equal((await phone.list('work')).length, 1);
  assert.equal(JSON.stringify(await phone.list('personal')).includes('plaintext-secret'), false);
  const laptop = new OfflineCipherCache(backend, 'owner1', 'laptop');
  assert.equal(await laptop.read('personal', 'r1'), undefined);
  await assert.rejects(phone.save('work', 'foreign', personal), /encrypted mode-bound/);
});
test('outgoing work and personal records never mix; remote-source writes rejected', async () => {
  const backend = new InMemoryCipherBackend();
  const cache = new OfflineCipherCache(backend, 'owner1', 'phone');
  const ciphertext = await sealed('personal');
  const change: OpaqueSyncChange = {
    id: 'r1', kind: 'conversation', mode: 'personal', deviceId: 'phone',
    changeId: 'change-1', revision: 1, baseRevision: 0,
    deleted: false, encrypted: ciphertext,
  };
  await cache.enqueue(change);
  assert.equal((await cache.pending('personal')).length, 1);
  assert.deepEqual(await cache.pending('work'), []);
  await assert.rejects(cache.enqueue({ ...change, deviceId: 'other', changeId: 'rogue' }), /nonlocal/);
  await cache.acknowledge('personal', 'change-1');
  assert.equal((await cache.pending('personal')).length, 0);
});
