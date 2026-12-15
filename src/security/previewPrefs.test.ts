import test from 'node:test';
import assert from 'node:assert/strict';
import { parseVisualPreferences, serializeVisualPreferences } from './previewPrefs.ts';

test('visual preference projection discards secrets, DPC policies and transcripts', () => {
  const raw = {
    renderQuality: 'ultra', avatarModel: '3d_full', avatarAccent: 'emerald',
    password: 'DO-NOT-STORE',
    memory: [{ text: 'PRIVATE-MEMORY' }],
    policy: { owner: 'fake' },
  } as const;
  const out = serializeVisualPreferences(raw);
  assert.equal(out.includes('DO-NOT-STORE'), false);
  assert.equal(out.includes('PRIVATE-MEMORY'), false);
  assert.equal(out.includes('fake'), false);
  assert.deepEqual(parseVisualPreferences(out), {
    renderQuality: 'ultra', avatarModel: '3d_full', avatarAccent: 'emerald',
  });
});
test('unsafe and malformed persisted values fail closed', () => {
  assert.equal(parseVisualPreferences('not-json'), null);
  assert.equal(parseVisualPreferences(JSON.stringify({
    renderQuality: 'system-admin', avatarModel: '3d_full', avatarAccent: 'emerald',
  })), null);
  assert.equal(parseVisualPreferences(JSON.stringify({
    renderQuality: 'ultra', avatarModel: 'other', avatarAccent: 'emerald',
  })), null);
});
