import assert from 'node:assert/strict';
import test from 'node:test';
import { isAvatarQualityPreset, resolveAvatarGraphicsQuality } from './avatarQuality.ts';

const desktop = { pixelRatio: 2, viewportWidth: 1280, viewportHeight: 720,
  mobile: false, softwareRenderer: false };
const android = { ...desktop, mobile: true, pixelRatio: 3.5, viewportWidth: 1440, viewportHeight: 3120 };
test('auto prioritizes detailed desktop graphics and balanced mobile thermal load', () => {
  assert.equal(resolveAvatarGraphicsQuality('auto', desktop).selected, 'high');
  assert.equal(resolveAvatarGraphicsQuality('auto', android).selected, 'balanced');
});
test('ultra exposes 4K texture budgets, detailed shadows and up to 1.5m triangles', () => {
  const p = resolveAvatarGraphicsQuality('ultra', desktop);
  assert.equal(p.shadowMapSize, 2048);
  assert.equal(p.maxTextureSize, 4096);
  assert.equal(p.maxTriangles, 1_500_000);
});
test('software renderer always falls back to safe mode even if ultra is selected', () => {
  const p = resolveAvatarGraphicsQuality('ultra', { ...desktop, softwareRenderer: true });
  assert.equal(p.selected, 'battery');
  assert.equal(p.shadowMapSize, 0);
  assert.equal(p.antialias, false);
});
test('huge high-density Android screen caps pixel ratio to bounded GPU budget', () => {
  const p = resolveAvatarGraphicsQuality('ultra', android);
  assert.ok(p.pixelRatio <= Math.sqrt(6_000_000 / (1440 * 3120)));
});
test('unknown setting is rejected, so malicious synced settings cannot enable arbitrary modes', () => {
  assert.equal(isAvatarQualityPreset('extreme-secret'), false);
  assert.throws(() => resolveAvatarGraphicsQuality('invalid' as never, desktop));
});
