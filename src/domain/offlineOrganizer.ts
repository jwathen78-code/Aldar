import type { AldarMode, ConversationRecord, SpaceRecord } from './workspaces.ts';

/** Reviewable, offline-only filing suggestions. Does not move any transcript. */
export interface OfflineFilingSuggestion {
  readonly conversationId: string;
  readonly mode: AldarMode;
  readonly targetSpaceId: string;
  readonly confidence: 'high' | 'medium';
  readonly evidence: readonly string[];
}
function words(s: string): Set<string> {
  return new Set((s.toLowerCase().normalize('NFKC').match(/[\p{L}\p{N}]{3,40}/gu) ?? [])
    .filter(x => !['the','and','for','with','from','this','that','was','are','you','its'].includes(x)));
}

/**
 * Suggest at most one existing Space for each unfiled conversation.
 * No external AI, no cross-mode data access, no write or hidden chat state.
 */
export function suggestSpacesOffline(
  activeMode: AldarMode,
  conversations: readonly ConversationRecord[],
  spaces: readonly SpaceRecord[],
  maxSuggestions = 30,
): readonly OfflineFilingSuggestion[] {
  if (!['personal','work'].includes(activeMode)) throw new Error('Invalid organizing mode');
  if (!Number.isSafeInteger(maxSuggestions) || maxSuggestions < 1 || maxSuggestions > 100)
    throw new Error('Invalid organizing limit');
  const allowedSpaces = spaces.filter(s => s.mode === activeMode);
  const suggestions: OfflineFilingSuggestion[] = [];
  for (const chat of conversations) {
    if (chat.mode !== activeMode || chat.archived || chat.spaceIds.length !== 0 ||
        chat.visibility !== 'visible' || chat.retention !== 'persistent') continue;
    const titleTokens = words(chat.title);
    // Never need to scan entire transcript for Space suggestions: title gives
    // a conservative, explainable opt-in filing match, and reduces data exposure.
    let match: { id: string; count: number; evidence: string[] } | null = null;
    for (const space of allowedSpaces) {
      const matched = [...words(space.name)].filter(t => titleTokens.has(t));
      if (matched.length === 0) continue;
      if (!match || matched.length > match.count ||
          (matched.length === match.count && space.id < match.id)) {
        match = { id: space.id, count: matched.length, evidence: matched };
      }
    }
    if (match !== null) {
      suggestions.push({
        conversationId: chat.id, mode: activeMode,
        targetSpaceId: match.id,
        confidence: match.count >= 2 ? 'high' : 'medium',
        evidence: match.evidence,
      });
    }
    if (suggestions.length >= maxSuggestions) break;
  }
  return suggestions;
}
