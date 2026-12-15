/**
 * Phase 2 shared Personal/Work + Spaces domain. No storage or authentication
 * claims: native hosts must verify MFA and encrypt records before persistence.
 * Nothing in this module dispatches commands or reads operating-system state.
 */
export type AldarMode = 'personal' | 'work';
export type ConversationProvider = 'local' | 'gemini' | 'openai' | 'claude' | 'microsoft' | 'muse' | 'import' | 'other';
export type ConversationTurnRole = 'user' | 'assistant' | 'tool-result';

export interface SpaceRecord {
  readonly id: string;
  readonly mode: AldarMode;
  readonly name: string;
  readonly parentId: string | null;
  readonly createdAt: string;
}

export interface ConversationTurn {
  readonly id: string;
  readonly role: ConversationTurnRole;
  readonly text: string;
  readonly provider: ConversationProvider;
  readonly createdAt: string;
  /** A tool result is transcript data, not an executable directive. */
  readonly executable: false;
}

export interface ConversationRecord {
  readonly id: string;
  readonly mode: AldarMode;
  readonly spaceIds: readonly string[];
  readonly title: string;
  readonly provider: ConversationProvider;
  readonly createdAt: string;
  readonly turns: readonly ConversationTurn[];
  /** All conversations are first-class visible, persistent history records. */
  readonly visibility: 'visible';
  readonly retention: 'persistent';
  readonly archived: boolean;
  readonly imported: boolean;
}

export function requireMode(mode: unknown): asserts mode is AldarMode {
  if (mode !== 'personal' && mode !== 'work') throw new Error('Unknown Aldar mode');
}

function requireText(value: string, field: string): void {
  if (!value || value.trim().length === 0) throw new Error(`Missing ${field}`);
}

function requireUniqueIds(ids: readonly string[]): void {
  if (new Set(ids).size !== ids.length) throw new Error('Duplicate Space reference');
}

export function createSpace(
  params: { id: string; mode: AldarMode; name: string; parentId?: string | null; createdAt: string },
  existing: readonly SpaceRecord[],
): SpaceRecord {
  requireMode(params.mode);
  requireText(params.id, 'Space ID');
  requireText(params.name, 'Space title');
  if (existing.some(s => s.id === params.id)) throw new Error('Space ID already exists');
  if (params.parentId != null) {
    const parent = existing.find(s => s.id === params.parentId);
    if (!parent || parent.mode !== params.mode) throw new Error('Cross-mode or missing Space parent');
  }
  return { id: params.id, mode: params.mode, name: params.name.trim(),
    parentId: params.parentId ?? null, createdAt: params.createdAt };
}

export function assertSpacesBelongToMode(
  mode: AldarMode, spaceIds: readonly string[], spaces: readonly SpaceRecord[],
): void {
  requireMode(mode);
  requireUniqueIds(spaceIds);
  for (const id of spaceIds) {
    const s = spaces.find(item => item.id === id);
    if (!s || s.mode !== mode) throw new Error('Space is missing or outside the active mode');
  }
}

export function createConversation(
  params: {
    id: string; mode: AldarMode; title: string; provider: ConversationProvider;
    createdAt: string; spaceIds?: readonly string[]; imported?: boolean;
  },
  spaces: readonly SpaceRecord[],
): ConversationRecord {
  requireMode(params.mode);
  requireText(params.id, 'Conversation ID');
  requireText(params.title, 'Conversation title');
  const spaceIds = [...(params.spaceIds ?? [])];
  assertSpacesBelongToMode(params.mode, spaceIds, spaces);
  return {
    id: params.id, mode: params.mode, title: params.title.trim(),
    provider: params.provider, createdAt: params.createdAt,
    spaceIds, turns: [], visibility: 'visible', retention: 'persistent',
    archived: false, imported: params.imported === true,
  };
}

/** No provider or imported tool output can be marked executable. */
export function appendTurn(
  conversation: ConversationRecord,
  mode: AldarMode,
  turn: Omit<ConversationTurn, 'executable'>,
): ConversationRecord {
  if (conversation.mode !== mode) throw new Error('Cross-mode conversation access denied');
  requireText(turn.id, 'Turn ID');
  if (conversation.turns.some(existing => existing.id === turn.id)) throw new Error('Duplicate turn ID');
  if (!['user', 'assistant', 'tool-result'].includes(turn.role)) throw new Error('Invalid turn role');
  // Imported material is inert; it never produces actions directly.
  return { ...conversation, turns: [...conversation.turns, { ...turn, executable: false }] };
}

/** Does not duplicate a transcript or leak it to the other mode. */
export function assignConversationToSpaces(
  conversation: ConversationRecord,
  activeMode: AldarMode,
  requestedIds: readonly string[],
  spaces: readonly SpaceRecord[],
): ConversationRecord {
  if (conversation.mode !== activeMode) throw new Error('Cross-mode conversation access denied');
  assertSpacesBelongToMode(activeMode, requestedIds, spaces);
  return { ...conversation, spaceIds: [...requestedIds] };
}

export function listModeConversations(
  activeMode: AldarMode,
  records: readonly ConversationRecord[],
  options: { spaceId?: string; includeArchived?: boolean } = {},
): ConversationRecord[] {
  requireMode(activeMode);
  return records.filter(record =>
    record.mode === activeMode &&
    record.visibility === 'visible' &&
    record.retention === 'persistent' &&
    (options.includeArchived || !record.archived) &&
    (!options.spaceId || record.spaceIds.includes(options.spaceId)),
  );
}

/**
 * Explicit storage boundary for native adapters:
 * records are per-mode envelopes and may not be persisted or synced without
 * their own encryption keys and mode-specific DB namespace.
 */
export interface ModeStorageEnvelope {
  readonly schemaVersion: 1;
  readonly mode: AldarMode;
  readonly records: readonly ConversationRecord[];
}
export function makeModeStorageEnvelope(
  mode: AldarMode, records: readonly ConversationRecord[],
): ModeStorageEnvelope {
  requireMode(mode);
  if (records.some(r => r.mode !== mode || r.visibility !== 'visible' || r.retention !== 'persistent')) {
    throw new Error('Mixed-mode, hidden or temporary records forbidden');
  }
  const ids = records.map(r => r.id);
  if (new Set(ids).size !== ids.length) throw new Error('Duplicate conversation ID');
  return { schemaVersion: 1, mode, records: [...records] };
}
