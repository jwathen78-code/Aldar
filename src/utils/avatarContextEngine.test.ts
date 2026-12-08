import assert from 'node:assert/strict';
import test from 'node:test';
import { INITIAL_AVATAR_CONFIG } from '../data/dpcPresets';
import { resolveAvatarContext, resolveTimeOfDaySlot } from './avatarContextEngine';

test('resolveTimeOfDaySlot maps local hours accurately and respects explicit override', () => {
  assert.equal(resolveTimeOfDaySlot('auto', 6), 'dawn');
  assert.equal(resolveTimeOfDaySlot('auto', 13), 'day');
  assert.equal(resolveTimeOfDaySlot('auto', 19), 'dusk');
  assert.equal(resolveTimeOfDaySlot('auto', 23), 'night');
  assert.equal(resolveTimeOfDaySlot('dawn', 23), 'dawn');
});

test('auto-adapt switches outfit, mood, and weather lighting based on task and weather', () => {
  const deepWork = resolveAvatarContext(
    { ...INITIAL_AVATAR_CONFIG, autoAdapt: true, task: 'deep_work', weather: 'clear', timeOfDay: 'day' },
    12
  );
  assert.equal(deepWork.mood, 'deep_work');
  assert.equal(deepWork.emotion, 'focused');
  assert.equal(deepWork.outfit, 'field_tunic');
  assert.equal(deepWork.scene.rainIntensity, 0);

  const storm = resolveAvatarContext(
    { ...INITIAL_AVATAR_CONFIG, autoAdapt: true, task: 'companion', weather: 'storm', timeOfDay: 'day' },
    14
  );
  assert.equal(storm.mood, 'protective');
  assert.equal(storm.emotion, 'steadying');
  assert.equal(storm.outfit, 'rain_cloak');
  assert.equal(storm.scene.rainIntensity, 1);
  assert.equal(storm.scene.lightningEnabled, true);

  const audit = resolveAvatarContext(
    { ...INITIAL_AVATAR_CONFIG, autoAdapt: true, task: 'security_audit', weather: 'mist', timeOfDay: 'night' },
    22
  );
  assert.equal(audit.outfit, 'night_armor');
  assert.equal(audit.emotion, 'vigilant');
  assert.ok(audit.scene.runeMultiplier > 1.5);
});

test('manual override takes precedence when autoAdapt is false', () => {
  const manual = resolveAvatarContext(
    {
      ...INITIAL_AVATAR_CONFIG,
      autoAdapt: false,
      task: 'deep_work',
      weather: 'storm',
      manualMood: 'wry',
      manualEmotion: 'amused',
      manualOutfit: 'druidic',
    },
    22
  );
  assert.equal(manual.mood, 'wry');
  assert.equal(manual.emotion, 'amused');
  assert.equal(manual.outfit, 'druidic');
});
