import type { AldarMode } from '../domain/workspaces.ts';

/**
 * Hardware-FIDO2-PRF vault *cryptographic primitive*.
 *
 * This function does not obtain or attest a physical FIDO2 key. Call it ONLY
 * with output returned by a verified fresh cross-platform WebAuthn PRF ceremony
 * performed by the trusted native host. Do not use password, PIN, synced
 * passkeys or cached PRF bytes as a fallback.
 */
export interface WrappedFidoVaultKey {
  readonly version: 1;
  readonly mode: AldarMode;
  readonly credentialId: string;
  readonly keyId: string;
  readonly saltB64: string;
  readonly nonceB64: string;
  readonly wrappedKeyB64: string;
}
const utf8 = new TextEncoder();
function toB64(v: Uint8Array): string {
  let s = '';
  for (const b of v) s += String.fromCharCode(b);
  return btoa(s);
}
function fromB64(v: string): Uint8Array {
  if (typeof v !== 'string' || v.length > 2048 ||
      !/^(?:[a-zA-Z0-9+/]{4})*(?:[a-zA-Z0-9+/]{2}==|[a-zA-Z0-9+/]{3}=)?$/.test(v)) {
    throw new Error('Invalid vault ciphertext encoding');
  }
  return Uint8Array.from(atob(v), c => c.charCodeAt(0));
}
function checkMode(mode: AldarMode) {
  if (mode !== 'personal' && mode !== 'work') throw new Error('Invalid vault mode');
}
function checkCredentialId(id: string) {
  if (!/^[a-zA-Z0-9_-]{8,512}$/.test(id)) throw new Error('Invalid FIDO2 credential identifier');
}
function checkPrfOutput(prf: Uint8Array) {
  if (!(prf instanceof Uint8Array) || prf.length !== 32 || prf.every(b => b === 0)) {
    throw new Error('Verified FIDO2 PRF 256-bit output required');
  }
}
async function deriveVaultWrappingKey(
  prf: Uint8Array, mode: AldarMode, credentialId: string, salt: Uint8Array,
): Promise<CryptoKey> {
  const raw = new Uint8Array(prf);
  try {
    const base = await crypto.subtle.importKey('raw', raw, 'HKDF', false, ['deriveKey']);
    return await crypto.subtle.deriveKey({
      name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(salt),
      info: utf8.encode(`aldar/fido2-prf/vault-wrap/v1/${mode}/${credentialId}`),
    }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  } finally {
    raw.fill(0);
  }
}
function aad(mode: AldarMode, credentialId: string, keyId: string): Uint8Array {
  return utf8.encode(`aldar-vault/v1/${mode}/${credentialId}/${keyId}`);
}
export async function createWrappedFidoVaultKey(
  verifiedFreshHardwarePrfOutput: Uint8Array,
  mode: AldarMode,
  credentialId: string,
): Promise<{ readonly key: CryptoKey; readonly wrapped: WrappedFidoVaultKey }> {
  checkMode(mode); checkCredentialId(credentialId); checkPrfOutput(verifiedFreshHardwarePrfOutput);
  const salt = crypto.getRandomValues(new Uint8Array(32));
  const nonce = crypto.getRandomValues(new Uint8Array(12));
  const keyId = crypto.randomUUID();
  const rawVaultKey = crypto.getRandomValues(new Uint8Array(32));
  try {
    const wrappingKey = await deriveVaultWrappingKey(
      verifiedFreshHardwarePrfOutput, mode, credentialId, salt,
    );
    const wrapped = await crypto.subtle.encrypt({
      name: 'AES-GCM', iv: new Uint8Array(nonce),
      additionalData: new Uint8Array(aad(mode, credentialId, keyId)),
    }, wrappingKey, rawVaultKey);
    // Imported DEK is non-extractable; no plaintext vault DEK is persisted.
    const key = await crypto.subtle.importKey('raw', rawVaultKey,
      { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    return { key, wrapped: {
      version: 1, mode, credentialId, keyId,
      saltB64: toB64(salt), nonceB64: toB64(nonce),
      wrappedKeyB64: toB64(new Uint8Array(wrapped)),
    } };
  } finally {
    rawVaultKey.fill(0);
  }
}
export async function unwrapFidoVaultKey(
  verifiedFreshHardwarePrfOutput: Uint8Array,
  expectedMode: AldarMode,
  expectedCredentialId: string,
  wrapped: WrappedFidoVaultKey,
): Promise<CryptoKey> {
  checkMode(expectedMode);
  checkCredentialId(expectedCredentialId);
  checkPrfOutput(verifiedFreshHardwarePrfOutput);
  if (!wrapped || wrapped.version !== 1 || wrapped.mode !== expectedMode ||
      wrapped.credentialId !== expectedCredentialId ||
      !/^[0-9a-f-]{36}$/.test(wrapped.keyId)) {
    throw new Error('Wrong vault mode, credential or key version');
  }
  const salt = fromB64(wrapped.saltB64);
  const nonce = fromB64(wrapped.nonceB64);
  const cipher = fromB64(wrapped.wrappedKeyB64);
  if (salt.length !== 32 || nonce.length !== 12 || cipher.length !== 48) {
    throw new Error('Invalid wrapped vault key dimensions');
  }
  const wrappingKey = await deriveVaultWrappingKey(
    verifiedFreshHardwarePrfOutput, expectedMode, expectedCredentialId, salt,
  );
  const raw = new Uint8Array(await crypto.subtle.decrypt({
    name: 'AES-GCM', iv: new Uint8Array(nonce),
    additionalData: new Uint8Array(aad(expectedMode, expectedCredentialId, wrapped.keyId)),
  }, wrappingKey, new Uint8Array(cipher)));
  try {
    if (raw.length !== 32) throw new Error('Invalid unwrapped key');
    return await crypto.subtle.importKey('raw', raw, {
      name: 'AES-GCM', length: 256,
    }, false, ['encrypt', 'decrypt']);
  } finally { raw.fill(0); }
}
