import { makeModeStorageEnvelope, type AldarMode, type ConversationRecord, type ModeStorageEnvelope } from './workspaces.ts';

/**
 * Ciphertext-only portable envelope.
 * Callers MUST provide a separate hardware-protected AES-GCM key per mode.
 * This code intentionally does not derive keys from passwords or four-digit PINs.
 */
export interface SealedModeData {
  readonly format: 'aldar-aesgcm-v1';
  readonly mode: AldarMode;
  readonly iv: string;
  readonly ciphertext: string;
}
const enc = new TextEncoder();
const dec = new TextDecoder('utf-8', { fatal: true });
const te = (m: AldarMode) => enc.encode('aldar/v1/mode/' + m);

function b64(bytes: Uint8Array): string {
  let output = '';
  for (let i = 0; i < bytes.length; i += 16384) {
    output += String.fromCharCode(...bytes.subarray(i, i + 16384));
  }
  return btoa(output);
}
function bytes(b64text: string): Uint8Array {
  if (typeof b64text !== 'string' || b64text.length > 64_000_000 ||
      !/^(?:[a-zA-Z0-9+/]{4})*(?:[a-zA-Z0-9+/]{2}==|[a-zA-Z0-9+/]{3}=)?$/.test(b64text)) {
    throw new Error('Invalid encrypted data encoding');
  }
  const raw = atob(b64text);
  return Uint8Array.from(raw, c => c.charCodeAt(0));
}
function assertKey(key: CryptoKey): void {
  if (!key || key.type !== 'secret' || key.algorithm.name !== 'AES-GCM' ||
      !key.usages.includes('encrypt') || !key.usages.includes('decrypt')) {
    throw new Error('Authenticated native AES-GCM mode key required');
  }
}
function isRecord(r: unknown, mode: AldarMode): r is ConversationRecord {
  if (!r || typeof r !== 'object') return false;
  const v = r as Record<string, unknown>;
  if (typeof v.id !== 'string' || !v.id || v.mode !== mode ||
      typeof v.title !== 'string' || typeof v.createdAt !== 'string' ||
      !Array.isArray(v.spaceIds) || !Array.isArray(v.turns) ||
      v.visibility !== 'visible' || v.retention !== 'persistent' ||
      typeof v.archived !== 'boolean' || typeof v.imported !== 'boolean') return false;
  if (!v.spaceIds.every(s => typeof s === 'string') ||
      new Set(v.spaceIds).size !== v.spaceIds.length) return false;
  const turns = v.turns as unknown[];
  return turns.every(t => {
    if (!t || typeof t !== 'object') return false;
    const a = t as Record<string, unknown>;
    return a.executable === false && typeof a.id === 'string' &&
      typeof a.text === 'string' && typeof a.provider === 'string' &&
      typeof a.createdAt === 'string' && ['user', 'assistant', 'tool-result'].includes(String(a.role));
  }) && new Set(turns.map(t => (t as ConversationRecord['turns'][number]).id)).size === turns.length;
}

/** Caller supplies a locally authenticated, separately mode-bound key. */
export async function encryptModeEnvelope(
  key: CryptoKey,
  envelope: ModeStorageEnvelope,
): Promise<SealedModeData> {
  assertKey(key);
  makeModeStorageEnvelope(envelope.mode, envelope.records);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const payload = enc.encode(JSON.stringify(envelope));
  const ciphertext = await crypto.subtle.encrypt({
    name: 'AES-GCM', iv, additionalData: te(envelope.mode), tagLength: 128,
  }, key, payload);
  return { format: 'aldar-aesgcm-v1', mode: envelope.mode, iv: b64(iv),
    ciphertext: b64(new Uint8Array(ciphertext)) };
}

/** The requested mode is trusted application context, not a value taken from sync. */
export async function decryptModeEnvelope(
  key: CryptoKey,
  requestedMode: AldarMode,
  sealed: SealedModeData,
): Promise<ModeStorageEnvelope> {
  assertKey(key);
  if (requestedMode !== 'personal' && requestedMode !== 'work') throw new Error('Invalid requested mode');
  if (!sealed || sealed.format !== 'aldar-aesgcm-v1' || sealed.mode !== requestedMode) {
    throw new Error('Wrong-mode or unsupported ciphertext');
  }
  const iv = new Uint8Array(bytes(sealed.iv));
  if (iv.length !== 12) throw new Error('Invalid AEAD nonce');
  const data = new Uint8Array(bytes(sealed.ciphertext));
  if (data.length < 17) throw new Error('Invalid ciphertext');
  const plaintext = await crypto.subtle.decrypt({
    name: 'AES-GCM', iv, additionalData: te(requestedMode), tagLength: 128,
  }, key, data);
  let parsed: unknown;
  try { parsed = JSON.parse(dec.decode(plaintext)); }
  catch { throw new Error('Encrypted payload is not valid workspace JSON'); }
  if (!parsed || typeof parsed !== 'object') throw new Error('Invalid mode storage envelope');
  const v = parsed as Record<string, unknown>;
  if (v.schemaVersion !== 1 || v.mode !== requestedMode || !Array.isArray(v.records) ||
      !v.records.every(r => isRecord(r, requestedMode))) {
    throw new Error('Invalid decrypted workspace records');
  }
  return makeModeStorageEnvelope(requestedMode, v.records as ConversationRecord[]);
}
