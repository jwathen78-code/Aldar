import type { AldarMode } from './workspaces.ts';
import type { SealedModeData } from './encryptedWorkspace.ts';

/**
 * Offline-first, ciphertext-only record reconciliation.
 * Transport MUST authenticate the sending user and registered source device;
 * this pure module does not verify signatures, keys or device enrollment.
 * Synced content is NEVER executable (no command/action record kinds).
 */
export type SyncKind = 'conversation' | 'space' | 'approved-memory' | 'avatar-preference' | 'attachment';
export interface OpaqueSyncChange {
  readonly id: string;
  readonly kind: SyncKind;
  readonly mode: AldarMode;
  readonly deviceId: string;
  readonly changeId: string;
  readonly revision: number;
  readonly baseRevision: number;
  readonly deleted: boolean;
  readonly encrypted: SealedModeData | null;
}
export interface SyncConflict {
  readonly id: string;
  readonly reason: 'concurrent-edit' | 'mode-mismatch' | 'kind-mismatch';
  readonly local: OpaqueSyncChange;
  readonly incoming: OpaqueSyncChange;
}
export interface SyncResult {
  readonly records: readonly OpaqueSyncChange[];
  readonly conflicts: readonly SyncConflict[];
  readonly rejectedIds: readonly string[];
  readonly appliedIds: readonly string[];
}

const allowed = new Set<SyncKind>(['conversation', 'space', 'approved-memory', 'avatar-preference', 'attachment']);
function valid(change: OpaqueSyncChange): boolean {
  return Boolean(change) &&
    typeof change.id === 'string' && change.id.length >= 1 && change.id.length <= 160 &&
    /^[a-zA-Z0-9._-]+$/.test(change.id) &&
    typeof change.deviceId === 'string' && change.deviceId.length > 0 && change.deviceId.length <= 160 &&
    typeof change.changeId === 'string' && change.changeId.length > 0 && change.changeId.length <= 160 &&
    allowed.has(change.kind) &&
    ['personal', 'work'].includes(change.mode) &&
    Number.isSafeInteger(change.revision) && change.revision > 0 &&
    Number.isSafeInteger(change.baseRevision) && change.baseRevision >= 0 &&
    change.revision === change.baseRevision + 1 &&
    typeof change.deleted === 'boolean' &&
    (change.deleted ? change.encrypted === null :
      change.encrypted?.format === 'aldar-aesgcm-v1' &&
      change.encrypted.mode === change.mode &&
      typeof change.encrypted.iv === 'string' &&
      typeof change.encrypted.ciphertext === 'string' &&
      change.encrypted.ciphertext.length <= 16_000_000);
}
function sameChange(a: OpaqueSyncChange, b: OpaqueSyncChange): boolean {
  return a.changeId === b.changeId && a.deviceId === b.deviceId &&
    a.id === b.id && a.mode === b.mode && a.kind === b.kind &&
    a.revision === b.revision && a.baseRevision === b.baseRevision &&
    a.deleted === b.deleted &&
    JSON.stringify(a.encrypted) === JSON.stringify(b.encrypted);
}

/**
 * Advance only if incoming explicitly extends the latest local revision.
 * New, independent concurrent edits are conflicts, not last-writer-wins.
 * A deletion is a tombstone and remains in the dataset.
 */
export function reconcileOpaqueSync(
  mode: AldarMode,
  existing: readonly OpaqueSyncChange[],
  incoming: readonly OpaqueSyncChange[],
  allowedDeviceIds: ReadonlySet<string>,
): SyncResult {
  if (mode !== 'work' && mode !== 'personal') throw new Error('Invalid sync mode');
  const byId = new Map<string, OpaqueSyncChange>();
  const conflicts: SyncConflict[] = [];
  const rejectedIds: string[] = [];
  const appliedIds: string[] = [];
  for (const record of existing) {
    if (!valid(record) || record.mode !== mode || byId.has(record.id)) {
      throw new Error('Invalid local encrypted sync state');
    }
    byId.set(record.id, record);
  }
  for (const change of incoming) {
    if (!valid(change) || change.mode !== mode || !allowedDeviceIds.has(change.deviceId)) {
      rejectedIds.push(change?.changeId ?? '<invalid>');
      continue;
    }
    const local = byId.get(change.id);
    if (!local) {
      if (change.baseRevision !== 0) { rejectedIds.push(change.changeId); continue; }
      byId.set(change.id, change);
      appliedIds.push(change.changeId);
      continue;
    }
    if (local.mode !== change.mode || local.kind !== change.kind) {
      conflicts.push({ id: change.id, reason: local.mode !== change.mode ? 'mode-mismatch' : 'kind-mismatch', local, incoming: change });
    } else if (sameChange(local, change)) {
      // Idempotent retry: already applied.
    } else if (change.baseRevision === local.revision && change.revision === local.revision + 1) {
      byId.set(change.id, change);
      appliedIds.push(change.changeId);
    } else {
      conflicts.push({ id: change.id, reason: 'concurrent-edit', local, incoming: change });
    }
  }
  return { records: [...byId.values()], conflicts, rejectedIds, appliedIds };
}

/** No saved sync state may ever contain an executable command. */
export function queueOfflineChange(
  change: OpaqueSyncChange,
  authorizedLocalDeviceId: string,
): OpaqueSyncChange {
  if (!valid(change) || change.deviceId !== authorizedLocalDeviceId) {
    throw new Error('Refused unverified or nonlocal outbound sync change');
  }
  return change;
}
