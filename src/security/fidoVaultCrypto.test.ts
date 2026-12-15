import test from 'node:test';
import assert from 'node:assert/strict';
import { createWrappedFidoVaultKey, unwrapFidoVaultKey } from './fidoVaultCrypto.ts';

const credential = 'physical-fido-0123456789';
const prf = Uint8Array.from({ length: 32 }, (_, i) => i + 1);
test('mode-bound vault keys are never extractable and only correct PRF unwraps', async () => {
  const { key, wrapped } = await createWrappedFidoVaultKey(prf, 'personal', credential);
  assert.equal(key.extractable, false);
  assert.equal(wrapped.mode, 'personal');
  assert.equal(JSON.stringify(wrapped).includes(prf.join(',')), false);
  const recovered = await unwrapFidoVaultKey(prf, 'personal', credential, wrapped);
  assert.equal(recovered.extractable, false);
  const message = new TextEncoder().encode('secret held only inside authenticated vault');
  const nonce = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, message);
  const plaintext = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce }, recovered, ciphertext);
  assert.deepEqual(new Uint8Array(plaintext), message);
});
test('wrong FIDO2 key, wrong mode and wrong credential fail without recovery bypass', async () => {
  const { wrapped } = await createWrappedFidoVaultKey(prf, 'work', credential);
  const wrongPrf = new Uint8Array(prf); wrongPrf[0] ^= 0x80;
  await assert.rejects(unwrapFidoVaultKey(wrongPrf, 'work', credential, wrapped));
  await assert.rejects(unwrapFidoVaultKey(prf, 'personal', credential, wrapped), /Wrong vault/);
  await assert.rejects(unwrapFidoVaultKey(prf, 'work', 'second-fido-12345', wrapped), /Wrong vault/);
});
test('corrupted wrapped key and invalid fake PRF are rejected', async () => {
  const { wrapped } = await createWrappedFidoVaultKey(prf, 'personal', credential);
  const tampered = {
    ...wrapped,
    wrappedKeyB64: wrapped.wrappedKeyB64.slice(0, -5) + 'AAAAA',
  };
  await assert.rejects(unwrapFidoVaultKey(prf, 'personal', credential, tampered));
  await assert.rejects(createWrappedFidoVaultKey(new Uint8Array(32), 'personal', credential), /Verified/);
});
