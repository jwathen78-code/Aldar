import type { AldarMode } from './workspaces.ts';
import type { SealedModeData } from './encryptedWorkspace.ts';
import { queueOfflineChange, type OpaqueSyncChange } from './opaqueSync.ts';

/**
 * Ciphertext-only offline persistence. Never stores or receives password,
 * TOTP secret, unlocked CryptoKey, plaintext conversations or AI instructions.
 * The native authenticated host supplies account and device scope.
 */
export type StoredCipherValue =
  | { readonly recordType: 'record'; readonly mode: AldarMode;
      readonly recordId: string; readonly sealed: SealedModeData }
  | { readonly recordType: 'outbox'; readonly mode: AldarMode;
      readonly recordId: string; readonly change: OpaqueSyncChange };
export interface CipherStoreBackend {
  put(key: string, value: StoredCipherValue): Promise<void>;
  get(key: string): Promise<StoredCipherValue | undefined>;
  remove(key: string): Promise<void>;
  listPrefix(prefix: string): Promise<readonly StoredCipherValue[]>;
}

/** Allows safe unit testing and offline development without IndexedDB. */
export class InMemoryCipherBackend implements CipherStoreBackend {
  private readonly records = new Map<string, StoredCipherValue>();
  async put(key: string, value: StoredCipherValue) {
    this.records.set(key, structuredClone(value));
  }
  async get(key: string) {
    const value = this.records.get(key);
    return value === undefined ? undefined : structuredClone(value);
  }
  async remove(key: string) { this.records.delete(key); }
  async listPrefix(prefix: string) {
    return [...this.records.entries()].filter(([key]) => key.startsWith(prefix))
      .map(([, value]) => structuredClone(value));
  }
}

/** IndexedDB caches only already encrypted records; callers never store keys. */
export class IndexedDbCipherBackend implements CipherStoreBackend {
  private dbPromise: Promise<IDBDatabase> | null = null;
  private open(): Promise<IDBDatabase> {
    if (!this.dbPromise) this.dbPromise = new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('Encrypted offline browser storage is not supported.'));
        return;
      }
      const request = indexedDB.open('aldar-ciphertext-cache-v1', 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains('items')) db.createObjectStore('items', { keyPath: 'key' });
      };
      request.onerror = () => reject(new Error('Cannot open encrypted offline cache'));
      request.onsuccess = () => resolve(request.result);
    });
    return this.dbPromise;
  }
  private async transaction<T>(
    mode: IDBTransactionMode, work: (store: IDBObjectStore, onResult: (value: T) => void) => void,
  ): Promise<T> {
    const db = await this.open();
    return new Promise<T>((resolve, reject) => {
      let result: T;
      let valueReceived = false;
      const tx = db.transaction('items', mode);
      tx.onerror = () => reject(new Error('Encrypted offline cache transaction failed'));
      tx.onabort = () => reject(new Error('Encrypted offline cache transaction aborted'));
      tx.oncomplete = () => valueReceived ? resolve(result) : reject(new Error('Cache returned no result'));
      work(tx.objectStore('items'), (v) => { result = v; valueReceived = true; });
    });
  }
  async put(key: string, value: StoredCipherValue): Promise<void> {
    await this.transaction<void>('readwrite', (store, report) => {
      store.put({ key, value });
      report(undefined);
    });
  }
  async get(key: string): Promise<StoredCipherValue | undefined> {
    return this.transaction('readonly', (store, report) => {
      const request = store.get(key);
      request.onsuccess = () => report(request.result?.value as StoredCipherValue | undefined);
    });
  }
  async remove(key: string): Promise<void> {
    await this.transaction<void>('readwrite', (store, report) => {
      store.delete(key);
      report(undefined);
    });
  }
  async listPrefix(prefix: string): Promise<readonly StoredCipherValue[]> {
    return this.transaction('readonly', (store, report) => {
      const range = IDBKeyRange.bound(prefix, prefix + '\uffff');
      const request = store.getAll(range);
      request.onsuccess = () =>
        report((request.result as Array<{ value: StoredCipherValue }>).map(record => record.value));
    });
  }
}
function requireScope(accountId: string, deviceId: string): void {
  if (!/^[a-zA-Z0-9._-]{1,128}$/.test(accountId) ||
      !/^[a-zA-Z0-9._-]{1,128}$/.test(deviceId)) {
    throw new Error('Native account/device scope is required');
  }
}
function requireRecordId(id: string): void {
  if (!/^[a-zA-Z0-9._-]{1,160}$/.test(id)) throw new Error('Invalid record identifier');
}
function requireMode(mode: AldarMode): void {
  if (mode !== 'personal' && mode !== 'work') throw new Error('Unknown offline storage mode');
}
function requireSealed(mode: AldarMode, value: SealedModeData): void {
  if (!value || value.format !== 'aldar-aesgcm-v1' || value.mode !== mode ||
      typeof value.ciphertext !== 'string' || value.ciphertext.length < 20 ||
      typeof value.iv !== 'string') throw new Error('Only encrypted mode-bound records may be cached');
}
export class OfflineCipherCache {
  private readonly backend: CipherStoreBackend;
  readonly accountId: string;
  readonly localDeviceId: string;
  constructor(backend: CipherStoreBackend, accountId: string, localDeviceId: string) {
    requireScope(accountId, localDeviceId);
    this.backend = backend;
    this.accountId = accountId;
    this.localDeviceId = localDeviceId;
  }

  private prefix(mode: AldarMode, kind: 'record' | 'outbox') {
    requireMode(mode);
    return `aldar/${this.accountId}/${this.localDeviceId}/${mode}/${kind}/`;
  }
  async save(mode: AldarMode, id: string, sealed: SealedModeData) {
    requireRecordId(id);
    requireSealed(mode, sealed);
    await this.backend.put(this.prefix(mode, 'record') + id,
      { recordType: 'record', mode, recordId: id, sealed });
  }
  async read(mode: AldarMode, id: string): Promise<SealedModeData | undefined> {
    requireRecordId(id);
    const record = await this.backend.get(this.prefix(mode, 'record') + id);
    if (!record) return undefined;
    if (record.recordType !== 'record' || record.mode !== mode || record.recordId !== id) {
      throw new Error('Cross-mode or corrupt ciphertext cache record');
    }
    requireSealed(mode, record.sealed);
    return record.sealed;
  }
  async list(mode: AldarMode): Promise<readonly SealedModeData[]> {
    const list = await this.backend.listPrefix(this.prefix(mode, 'record'));
    return list.map(item => {
      if (item.recordType !== 'record' || item.mode !== mode) throw new Error('Corrupt mode storage');
      requireSealed(mode, item.sealed);
      return item.sealed;
    });
  }
  async enqueue(change: OpaqueSyncChange) {
    queueOfflineChange(change, this.localDeviceId);
    await this.backend.put(this.prefix(change.mode, 'outbox') + change.changeId,
      { recordType: 'outbox', mode: change.mode, recordId: change.changeId, change });
  }
  async pending(mode: AldarMode): Promise<readonly OpaqueSyncChange[]> {
    const list = await this.backend.listPrefix(this.prefix(mode, 'outbox'));
    return list.map(item => {
      if (item.recordType !== 'outbox' || item.mode !== mode) throw new Error('Corrupt outbox');
      return queueOfflineChange(item.change, this.localDeviceId);
    });
  }
  /** Call only after authenticated server acknowledgment, never on an AI response. */
  async acknowledge(mode: AldarMode, changeId: string) {
    requireRecordId(changeId);
    await this.backend.remove(this.prefix(mode, 'outbox') + changeId);
  }
}
