/**
 * RFC 6238 TOTP calculations for Aldar's offline second-factor adapter.
 * NOT a login/session implementation. Native hosts must own encrypted secret
 * storage, persistent rate limiting, MFA binding, enrollment and recovery.
 */
export interface TotpResult { readonly accepted: boolean; readonly counter: number | null }
const STEP_SECONDS = 30;
const DIGITS = 6;
const MODULUS = 10 ** DIGITS;

function validateSecret(secret: Uint8Array): void {
  if (!(secret instanceof Uint8Array) || secret.byteLength < 20) {
    throw new Error('TOTP secret must contain at least 160 bits of randomness');
  }
}
export function generateTotpSecret(): Uint8Array {
  const secret = new Uint8Array(20);
  crypto.getRandomValues(secret);
  return secret;
}
export async function totpCode(
  secret: Uint8Array,
  counter: number,
  digits: 6 | 8 = 6,
): Promise<string> {
  validateSecret(secret);
  if (!Number.isSafeInteger(counter) || counter < 0) throw new Error('Invalid TOTP counter');
  const payload = new Uint8Array(8);
  const dv = new DataView(payload.buffer);
  const c = BigInt(counter);
  dv.setUint32(0, Number((c >> 32n) & 0xffffffffn), false);
  dv.setUint32(4, Number(c & 0xffffffffn), false);
  const key = await crypto.subtle.importKey('raw', new Uint8Array(secret),
    { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  const signature = new Uint8Array(await crypto.subtle.sign('HMAC', key, payload));
  const offset = signature[signature.length - 1] & 0x0f;
  const binary = ((signature[offset] & 0x7f) << 24) |
    (signature[offset + 1] << 16) |
    (signature[offset + 2] << 8) |
    signature[offset + 3];
  return String(binary % (digits === 6 ? MODULUS : 100_000_000)).padStart(digits, '0');
}
/**
 * A caller must persist lastAcceptedCounter in tamper-resistant local state.
 * Returning a new counter without that durable update MUST NOT unlock Aldar.
 */
export async function verifyTotpCode(
  secret: Uint8Array,
  submittedCode: string,
  nowMillis: number,
  lastAcceptedCounter: number,
): Promise<TotpResult> {
  if (!/^\d{6}$/.test(submittedCode) || !Number.isFinite(nowMillis) ||
      nowMillis < 0 || !Number.isSafeInteger(lastAcceptedCounter) ||
      lastAcceptedCounter < -1) return { accepted: false, counter: null };
  validateSecret(secret);
  const current = Math.floor(nowMillis / 1000 / STEP_SECONDS);
  // A bounded one-step skew is allowed; stale or replayed codes are refused.
  for (const offset of [0, -1, 1]) {
    const counter = current + offset;
    if (counter <= lastAcceptedCounter || counter < 0) continue;
    const candidate = await totpCode(secret, counter);
    // Fixed-size code comparison avoids early-return string-position probing.
    let difference = 0;
    for (let i = 0; i < DIGITS; i++) {
      difference |= submittedCode.charCodeAt(i) ^ candidate.charCodeAt(i);
    }
    if (difference === 0) return { accepted: true, counter };
  }
  return { accepted: false, counter: null };
}
