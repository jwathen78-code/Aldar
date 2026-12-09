import test from 'node:test';
import assert from 'node:assert/strict';
import { chooseAvatarAnimationClip } from './animationSelection.ts';

const clips = ['IdleBreathing', 'TalkLoop', 'SpellCast', 'Listening', 'Pondering'];
test('rigged avatar chooses semantic animation clips per assistant state', () => {
  assert.equal(chooseAvatarAnimationClip(clips, 'idle'), 0);
  assert.equal(chooseAvatarAnimationClip(clips, 'speaking'), 1);
  assert.equal(chooseAvatarAnimationClip(clips, 'acting'), 2);
  assert.equal(chooseAvatarAnimationClip(clips, 'listening'), 3);
  assert.equal(chooseAvatarAnimationClip(clips, 'thinking'), 4);
});
test('models with only idle clip remain animated without inventing clips', () => {
  assert.equal(chooseAvatarAnimationClip(['idle'], 'acting'), 0);
  assert.equal(chooseAvatarAnimationClip([], 'speaking'), null);
});
