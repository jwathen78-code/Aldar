import assert from 'node:assert/strict';
import test from 'node:test';
import { assessGlbModelStats, morphIndex, validateGlbFile } from './avatarModelValidation.ts';
import { resolveAvatarGraphicsQuality } from './avatarQuality.ts';

const quality = resolveAvatarGraphicsQuality('high', {
  pixelRatio: 2, viewportWidth: 1080, viewportHeight: 1920,
  mobile: false, softwareRenderer: false,
});
test('GLB header validates magic/version/declared length without parsing untrusted plugins', async () => {
  const header = new ArrayBuffer(20);
  const view = new DataView(header);
  view.setUint32(0, 0x46546c67, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, 20, true);
  const correct = new File([header], 'alder.glb');
  const bogus = new File([header], 'plugin.exe');
  assert.equal((await validateGlbFile(correct)).valid, true);
  assert.equal((await validateGlbFile(bogus)).valid, false);
  view.setUint32(8, 1000, true);
  assert.equal((await validateGlbFile(new File([header], 'bad.glb'))).valid, false);
});
test('GPU model budgets accept detailed avatars but reject runaway meshes', () => {
  assert.equal(assessGlbModelStats({
    triangles: 400_000, meshes: 20, bones: 150, morphTargets: 52, pbrMaterials: 14,
  }, quality).valid, true);
  assert.equal(assessGlbModelStats({
    triangles: 5_000_000, meshes: 20, bones: 150, morphTargets: 52, pbrMaterials: 14,
  }, quality).valid, false);
});
test('common speech blendshapes resolve case-insensitively', () => {
  assert.equal(morphIndex({ jawOpen: 10, eyeBlinkLeft: 19 },
    ['viseme_aa', 'jawopen']), 10);
  assert.equal(morphIndex({ neutral: 0 }, ['mouthOpen']), null);
});
