import test from 'node:test';
import assert from 'node:assert/strict';
import { createConversation, appendTurn } from './workspaces.ts';
import { searchOfflineConversations } from './offlineSearch.ts';

const date = '2026-12-09T12:00:00Z';
const personal = createConversation({
  id: 'personal-1', title: 'Garden planning and seeds', mode: 'personal',
  provider: 'gemini', createdAt: date,
}, []);
const work = createConversation({
  id: 'work-1', title: 'Client tax preparation', mode: 'work',
  provider: 'openai', createdAt: date,
}, []);
const privateTranscript = appendTurn(personal, 'personal', {
  id: 't1', text: 'Garden garden seedlings and compost',
  role: 'assistant', provider: 'gemini', createdAt: date,
});
const clientTranscript = appendTurn(work, 'work', {
  id: 't1', text: 'Tax return tax preparation and bookkeeping',
  role: 'assistant', provider: 'openai', createdAt: date,
});

test('offline search never leaks work transcript into personal mode', () => {
  assert.deepEqual(searchOfflineConversations('personal', [clientTranscript, privateTranscript],
    'tax return'), []);
  assert.deepEqual(searchOfflineConversations('work', [clientTranscript, privateTranscript],
    'garden'), []);
});
test('full text and title ranking works without a cloud provider', () => {
  const result = searchOfflineConversations('personal', [clientTranscript, privateTranscript],
    'garden seed');
  assert.deepEqual(result.map(x => x.id), ['personal-1']);
  assert.ok(result[0].score > 0);
});
test('filters by provider and avoids hidden/temporary or archived records', () => {
  assert.deepEqual(searchOfflineConversations('work', [clientTranscript], 'tax', { provider: 'gemini' }), []);
  assert.deepEqual(searchOfflineConversations('work', [{ ...clientTranscript, archived: true }], 'tax'), []);
  assert.equal(searchOfflineConversations('work', [{ ...clientTranscript, archived: true }],
    'tax', { includeArchived: true }).length, 1);
  assert.deepEqual(searchOfflineConversations('work',
    [{ ...clientTranscript, retention: 'temporary' as never }], 'tax'), []);
});
