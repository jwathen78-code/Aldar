import test from 'node:test';
import assert from 'node:assert/strict';
import { createWrappedFidoVaultKey, unwrapFidoVaultKey } from './fidoVaultCrypto.ts';
import { sealVaultEntry, openVaultEntry } from './vaultRecords.ts';

const prf = Uint8Array.from({ length: 32 }, (_, i) => i + 20);
const credential = 'fido2-credential-0123456';
const entry = {
  id: 'record-01234567', label: 'Sample login', username: 'owner',
  secret: 'this-never-leaves-vault', website: 'https://example.test',
  notes: 'A password vault entry', updatedAt: '2026-12-09T00:00:00Z',
};
test('vault item decrypts with a genuine matching FIDO-derived secret key', async () => {
  const { key, wrapped } = await createWrappedFidoVaultKey(prf, 'work', credential);
  const sealed = await sealVaultEntry(key, 'work', entry);
  assert.equal(JSON.stringify(sealed).includes(entry.secret), false);
  assert.equal(sealed.mode, 'work');
  const reopened = await unwrapFidoVaultKey(prf, 'work', credential, wrapped);
  assert.deepEqual(await openVaultEntry(reopened, 'work', sealed), entry);
});
test('vault record refuses wrong FIDO key, Personal mode and tampered ciphertext', async () => {
  const { key } = await createWrappedFidoVaultKey(prf, 'personal', credential);
  const { key: otherKey } = await createWrappedFidoVaultKey(prf, 'personal', credential);
  const sealed = await sealVaultEntry(key, 'personal', entry);
  await assert.rejects(openVaultEntry(otherKey, 'personal', sealed));
  await assert.rejects(openVaultEntry(key, 'work', sealed), /mode/);
  const bad = { ...sealed, id: 'record-12345678' };
  await assert.rejects(openVaultEntry(key, 'personal', bad));
});
test('vault refuses empty credential secret and extractable key objects', async () => {
  const { key } = await createWrappedFidoVaultKey(prf, 'personal', credential);
  await assert.rejects(sealVaultEntry(key, 'personal', { ...entry, secret: '' }));
  const raw = crypto.getRandomValues(new Uint8Array(32));
  const extractable = await crypto.subtle.importKey('raw', raw, 'AES-GCM', true, ['encrypt','decrypt']);
  await assert.rejects(sealVaultEntry(extractable, 'personal', entry), /Unexportable/);
});
