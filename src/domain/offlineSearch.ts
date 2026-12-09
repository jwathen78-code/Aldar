import type { AldarMode, ConversationRecord, ConversationProvider } from './workspaces.ts';

/** Offline, memory-only search. Call only on records decrypted inside the active mode. */
export interface OfflineSearchOptions {
  readonly provider?: ConversationProvider;
  readonly spaceId?: string;
  readonly includeArchived?: boolean;
  readonly limit?: number;
}
export interface OfflineSearchHit {
  readonly id: string;
  readonly title: string;
  readonly score: number;
  readonly provider: ConversationProvider;
  readonly createdAt: string;
  readonly spaceIds: readonly string[];
}
function tokenize(text: string): string[] {
  return (text.toLowerCase().normalize('NFKC').match(/[\p{L}\p{N}]{2,40}/gu) ?? [])
    .slice(0, 2000);
}
/**
 * Never searches all modes: callers must supply activeMode and it filters
 * BEFORE considering any private text. Search indexes are not persisted.
 */
export function searchOfflineConversations(
  activeMode: AldarMode, records: readonly ConversationRecord[],
  query: string, opts: OfflineSearchOptions = {},
): readonly OfflineSearchHit[] {
  if (activeMode !== 'personal' && activeMode !== 'work') throw new Error('Unknown search mode');
  if (query.length > 512 || (opts.limit !== undefined && (!Number.isSafeInteger(opts.limit) ||
      opts.limit < 1 || opts.limit > 100))) throw new Error('Invalid local search query');
  const terms = [...new Set(tokenize(query))].slice(0, 12);
  if (terms.length === 0) return [];
  const hits: OfflineSearchHit[] = [];
  for (const record of records) {
    if (record.mode !== activeMode ||
        record.visibility !== 'visible' || record.retention !== 'persistent' ||
        (!opts.includeArchived && record.archived) ||
        (opts.provider && record.provider !== opts.provider) ||
        (opts.spaceId && !record.spaceIds.includes(opts.spaceId))) continue;
    const titleTokens = tokenize(record.title);
    const bodyTokens = record.turns.flatMap(t => tokenize(t.text));
    const titleFrequency = new Map<string, number>();
    const bodyFrequency = new Map<string, number>();
    for (const token of titleTokens) titleFrequency.set(token, (titleFrequency.get(token) ?? 0) + 1);
    for (const token of bodyTokens) bodyFrequency.set(token, (bodyFrequency.get(token) ?? 0) + 1);
    let score = 0;
    for (const term of terms) {
      score += Math.min(8, titleFrequency.get(term) ?? 0) * 5;
      score += Math.min(20, bodyFrequency.get(term) ?? 0);
    }
    if (score > 0) hits.push({ id: record.id, title: record.title, score,
      provider: record.provider, createdAt: record.createdAt, spaceIds: record.spaceIds });
  }
  return hits.sort((a, b) => b.score - a.score ||
    b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id)).slice(0, opts.limit ?? 30);
}
