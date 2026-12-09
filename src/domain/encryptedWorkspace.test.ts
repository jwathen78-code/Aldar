import assert from 'node:assert/strict';
import test from 'node:test';
import { createConversation, makeModeStorageEnvelope } from './workspaces.ts';
import { encryptModeEnvelope, decryptModeEnvelope } from './encryptedWorkspace.ts';

const timestamp = '2026-12-08T12:00:00Z';
const conversation = createConversation({ id: 'c1', title: 'Sensitive notes',
  mode: 'personal', provider: 'local', createdAt: timestamp }, []);
async function key() {
  return crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
test('encrypted Personal records decrypt only using the correct mode and key', async () => {
  const dataKey = await key();
  const wrongKey = await key();
  const plain = makeModeStorageEnvelope('personal', [conversation]);
  const sealed = await encryptModeEnvelope(dataKey, plain);
  assert.equal(sealed.mode, 'personal');
  assert.equal(sealed.format, 'aldar-aesgcm-v1');
  assert.equal(JSON.stringify(sealed).includes('Sensitive notes'), false);
  assert.deepEqual((await decryptModeEnvelope(dataKey, 'personal', sealed)).records, plain.records);
  await assert.rejects(decryptModeEnvelope(wrongKey, 'personal', sealed));
  await assert.rejects(decryptModeEnvelope(dataKey, 'work', sealed), /Wrong-mode/);
});
test('random nonces make encryptions distinct', async () => {
  const dataKey = await key();
  const payload = makeModeStorageEnvelope('personal', [conversation]);
  const a = await encryptModeEnvelope(dataKey, payload);
  const b = await encryptModeEnvelope(dataKey, payload);
  assert.notEqual(a.iv, b.iv);
  assert.notEqual(a.ciphertext, b.ciphertext);
});
test('tampering with ciphertext or IV fails authenticated decryption', async () => {
  const dataKey = await key();
  const sealed = await encryptModeEnvelope(dataKey, makeModeStorageEnvelope('personal', [conversation]));
  const tamperedText = sealed.ciphertext.slice(0, -5) + (sealed.ciphertext.at(-5) === 'A' ? 'B' : 'A') + sealed.ciphertext.slice(-4);
  await assert.rejects(decryptModeEnvelope(dataKey, 'personal', { ...sealed, ciphertext: tamperedText }));
  const invalidIV = btoa(String.fromCharCode(...new Uint8Array(12)));
  await assert.rejects(decryptModeEnvelope(dataKey, 'personal', { ...sealed, iv: invalidIV }));
});
test('never accept mixed Personal / Work data for encryption', async () => {
  const dataKey = await key();
  const wrong = createConversation({ id: 'w1', title: 'Office notes', mode: 'work',
    provider: 'local', createdAt: timestamp }, []);
  await assert.rejects(encryptModeEnvelope(dataKey, { schemaVersion: 1, mode: 'personal',
    records: [conversation, wrong] }), /Mixed-mode/);
});
