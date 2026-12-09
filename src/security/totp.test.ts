import test from 'node:test';
import assert from 'node:assert/strict';
import { generateTotpSecret, totpCode, verifyTotpCode } from './totp.ts';

const rfcSecret = new TextEncoder().encode('12345678901234567890');

test('TOTP matches published RFC6238 SHA1 time-step vectors', async () => {
  assert.equal(await totpCode(rfcSecret, Math.floor(59 / 30), 8), '94287082');
  assert.equal(await totpCode(rfcSecret, Math.floor(1111111109 / 30), 8), '07081804');
});
test('offline 6-digit TOTP is accepted once and never replayed', async () => {
  const now = 1_700_000_000_000;
  const counter = Math.floor(now / 30000);
  const code = await totpCode(rfcSecret, counter);
  const first = await verifyTotpCode(rfcSecret, code, now, -1);
  assert.equal(first.accepted, true);
  assert.equal(first.counter, counter);
  assert.equal((await verifyTotpCode(rfcSecret, code, now, counter)).accepted, false);
});
test('wrong length, invalid secret and previous step replay fail closed', async () => {
  const time = 1_700_000_000_000;
  assert.equal((await verifyTotpCode(rfcSecret, '0000', time, -1)).accepted, false);
  assert.equal((await verifyTotpCode(rfcSecret, 'not-six', time, -1)).accepted, false);
  await assert.rejects(totpCode(new Uint8Array(6), 0), /160 bits/);
});
test('new secrets use 20 random bytes', () => {
  const a = generateTotpSecret();
  const b = generateTotpSecret();
  assert.equal(a.length, 20);
  assert.notDeepEqual(a, b);
});
