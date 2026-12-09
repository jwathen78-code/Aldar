import type { AldarMode } from '../domain/workspaces.ts';

/** Encrypted credential-record format; no plaintext record is synchronized. */
export interface VaultEntry {
  readonly id: string;
  readonly label: string;
  readonly username: string;
  readonly secret: string;
  readonly website: string;
  readonly notes: string;
  readonly updatedAt: string;
}
export interface SealedVaultEntry {
  readonly version: 1;
  readonly mode: AldarMode;
  readonly id: string;
  readonly iv: string;
  readonly ciphertext: string;
}
const enc = new TextEncoder();
const dec = new TextDecoder('utf-8', { fatal: true });

function validateMode(mode: AldarMode) {
  if (mode !== 'personal' && mode !== 'work') throw new Error('Invalid vault mode');
}
function validateId(id: string) {
  if (!/^[a-zA-Z0-9._-]{8,160}$/.test(id)) throw new Error('Invalid vault record ID');
}
function validateKey(key: CryptoKey) {
  if (!key || key.type !== 'secret' || key.extractable ||
      key.algorithm.name !== 'AES-GCM' ||
      !key.usages.includes('encrypt') || !key.usages.includes('decrypt')) {
    throw new Error('Unexportable hardware-FIDO2-wrapped vault key required');
  }
}
function validateEntry(entry: VaultEntry) {
  if (!entry || typeof entry !== 'object') throw new Error('Invalid vault entry');
  validateId(entry.id);
  for (const [field, limit] of [
    ['label', 256], ['username', 1024], ['secret', 32768],
    ['website', 2048], ['notes', 8192], ['updatedAt', 128],
  ] as const) {
    const value = entry[field];
    if (typeof value !== 'string' || value.length > limit)
      throw new Error('Invalid vault entry field: ' + field);
  }
  if (!entry.label.trim() || !entry.secret) throw new Error('Empty vault label/secret');
}
function base64(bytes: Uint8Array) {
  let text = '';
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text);
}
function decode64(text: string): Uint8Array {
  if (typeof text !== 'string' || text.length > 200_000 ||
      !/^(?:[a-zA-Z0-9+/]{4})*(?:[a-zA-Z0-9+/]{2}==|[a-zA-Z0-9+/]{3}=)?$/.test(text))
    throw new Error('Invalid vault payload encoding');
  return Uint8Array.from(atob(text), c => c.charCodeAt(0));
}
function context(mode: AldarMode, id: string) {
  return enc.encode(`aldar/fido2/vault-record/v1/${mode}/${id}`);
}

/**
 * Caller must hold the fresh hardware-FIDO2-unwrapped session CryptoKey.
 * Encryption alone is not proof that a real FIDO2 ceremony occurred.
 */
export async function sealVaultEntry(
  key: CryptoKey, mode: AldarMode, entry: VaultEntry,
): Promise<SealedVaultEntry> {
  validateKey(key); validateMode(mode); validateEntry(entry);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt({
    name: 'AES-GCM', iv: new Uint8Array(iv),
    additionalData: new Uint8Array(context(mode, entry.id)), tagLength: 128,
  }, key, enc.encode(JSON.stringify(entry)));
  return { version: 1, mode, id: entry.id,
    iv: base64(iv), ciphertext: base64(new Uint8Array(ciphertext)) };
}

export async function openVaultEntry(
  key: CryptoKey, expectedMode: AldarMode, sealed: SealedVaultEntry,
): Promise<VaultEntry> {
  validateKey(key); validateMode(expectedMode);
  if (!sealed || sealed.version !== 1 || sealed.mode !== expectedMode)
    throw new Error('Vault mode mismatch');
  validateId(sealed.id);
  const iv = decode64(sealed.iv);
  const payload = decode64(sealed.ciphertext);
  if (iv.length !== 12 || payload.length < 17) throw new Error('Corrupt vault record');
  const raw = await crypto.subtle.decrypt({
    name: 'AES-GCM', iv: new Uint8Array(iv),
    additionalData: new Uint8Array(context(expectedMode, sealed.id)), tagLength: 128,
  }, key, new Uint8Array(payload));
  let data: unknown;
  try { data = JSON.parse(dec.decode(raw)); }
  catch { throw new Error('Invalid decrypted vault record'); }
  if (!data || typeof data !== 'object') throw new Error('Invalid decrypted vault record');
  const entry = data as VaultEntry;
  validateEntry(entry);
  if (entry.id !== sealed.id) throw new Error('Vault record ID mismatch');
  return entry;
}
