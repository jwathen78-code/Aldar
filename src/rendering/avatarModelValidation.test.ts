import assert from 'node:assert/strict';
import test from 'node:test';
import { assessGlbModelStats, morphIndex, validateGlbFile } from './avatarModelValidation.ts';
import { resolveAvatarGraphicsQuality } from './avatarQuality.ts';

const quality = resolveAvatarGraphicsQuality('high', {
  pixelRatio: 2, viewportWidth: 1080, viewportHeight: 1920,
  mobile: false, softwareRenderer: false,
});
function glb(document: object): File {
  const bytes = new TextEncoder().encode(JSON.stringify(document));
  const jsonLength = Math.ceil(bytes.length / 4) * 4;
  const buffer = new ArrayBuffer(20 + jsonLength);
  const view = new DataView(buffer);
  view.setUint32(0, 0x46546c67, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, buffer.byteLength, true);
  view.setUint32(12, jsonLength, true);
  view.setUint32(16, 0x4e4f534a, true);
  const target = new Uint8Array(buffer, 20);
  target.fill(32);
  target.set(bytes);
  return new File([buffer], 'avatar.glb');
}

test('self-contained GLB v2 JSON chunk is accepted, spoofed file rejected', async () => {
  const correct = glb({ asset: { version: '2.0' }, scenes: [], nodes: [] });
  assert.equal((await validateGlbFile(correct)).valid, true);
  const renamed = new File([await correct.arrayBuffer()], 'plugin.exe');
  assert.equal((await validateGlbFile(renamed)).valid, false);
  const bad = new Uint8Array(await correct.arrayBuffer());
  new DataView(bad.buffer).setUint32(8, 1000, true);
  assert.equal((await validateGlbFile(new File([bad], 'bad.glb'))).valid, false);
});

test('imported GLB with external image or buffer URI is rejected', async () => {
  for (const doc of [
    { asset: { version: '2.0' }, images: [{ uri: 'https://attacker.example/secret.png' }] },
    { asset: { version: '2.0' }, buffers: [{ uri: '../../private-file.bin' }] },
  ]) {
    const result = await validateGlbFile(glb(doc));
    assert.equal(result.valid, false);
    assert.match(result.reason ?? '', /external/);
  }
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
  assert.equal(morphIndex({ jawOpen: 10, eyeBlinkLeft: 19 }, ['viseme_aa', 'jawopen']), 10);
  assert.equal(morphIndex({ neutral: 0 }, ['mouthOpen']), null);
});
