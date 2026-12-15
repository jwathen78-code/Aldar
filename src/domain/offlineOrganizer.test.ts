import test from 'node:test';
import assert from 'node:assert/strict';
import { createConversation, createSpace } from './workspaces.ts';
import { suggestSpacesOffline } from './offlineOrganizer.ts';

const at = '2026-12-09T12:00:00Z';
const spacePersonal = createSpace({ id: 'garden-space', name: 'Garden Plans', mode: 'personal', createdAt: at }, []);
const spaceWork = createSpace({ id: 'tax-space', name: 'Tax Returns', mode: 'work', createdAt: at }, []);
const chat = createConversation({ id: 'garden-chat', title: 'Garden Plans 2027', mode: 'personal',
  provider: 'local', createdAt: at }, []);
const workChat = createConversation({ id: 'tax-chat', title: 'Tax Returns 2026', mode: 'work',
  provider: 'gemini', createdAt: at }, []);
test('offline filing suggestions are separate for Work and Personal', () => {
  const suggestions = suggestSpacesOffline('personal', [chat, workChat], [spacePersonal, spaceWork]);
  assert.deepEqual(suggestions.map(s => s.targetSpaceId), ['garden-space']);
  assert.equal(suggestions[0].confidence, 'high');
  assert.deepEqual(suggestSpacesOffline('work', [chat, workChat], [spacePersonal, spaceWork])
    .map(s => s.targetSpaceId), ['tax-space']);
});
test('already-filed and archived chats cannot be moved without review', () => {
  assert.deepEqual(suggestSpacesOffline('personal', [
    { ...chat, spaceIds: ['garden-space'] }, { ...chat, archived: true },
  ], [spacePersonal]), []);
});
test('no cross-mode suggestions even if a title matches a private Space', () => {
  assert.deepEqual(suggestSpacesOffline('personal',
    [{ ...chat, title: 'Tax Returns 2026' }], [spaceWork]), []);
});
