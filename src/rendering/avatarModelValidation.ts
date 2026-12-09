import type { AvatarGraphicsProfile } from './avatarQuality';

/**
 * Mesh/asset safety and quality checks. A highly detailed GLB is still untrusted
 * media, never an executable plugin. Native hosts should also sandbox decoders.
 */
export interface AvatarAssetAssessment {
  readonly valid: boolean;
  readonly reason: string | null;
}
export interface GlbModelStatistics {
  readonly triangles: number;
  readonly meshes: number;
  readonly bones: number;
  readonly morphTargets: number;
  readonly pbrMaterials: number;
}
/** Upper bound for a local, self-contained binary glTF download. */
export const MAX_GLB_BYTES = 96 * 1024 * 1024;

export async function validateGlbFile(file: File): Promise<AvatarAssetAssessment> {
  if (!/\.glb$/i.test(file.name)) return {
    valid: false, reason: 'Use a self-contained .glb model (not scripts or external .gltf resources).',
  };
  if (file.size < 20 || file.size > MAX_GLB_BYTES) return {
    valid: false, reason: 'GLB file must be between 20 bytes and 96 MB.',
  };
  try {
    const header = new DataView(await file.slice(0, 12).arrayBuffer());
    const magic = header.getUint32(0, true);
    const version = header.getUint32(4, true);
    const reported = header.getUint32(8, true);
    if (magic !== 0x46546c67 || version !== 2 || reported !== file.size) {
      return { valid: false, reason: 'Invalid GLB v2 signature or length.' };
    }
    const chunkHeader = new DataView(await file.slice(12, 20).arrayBuffer());
    if (chunkHeader.byteLength !== 8) return {
      valid: false, reason: 'GLB is missing its JSON chunk header.',
    };
    const jsonLength = chunkHeader.getUint32(0, true);
    const jsonType = chunkHeader.getUint32(4, true);
    if (jsonType !== 0x4e4f534a || jsonLength === 0 ||
        jsonLength > 16 * 1024 * 1024 || 20 + jsonLength > file.size) {
      return { valid: false, reason: 'GLB contains an invalid or oversized JSON chunk.' };
    }
    const jsonText = new TextDecoder('utf-8', { fatal: true }).decode(
      await file.slice(20, 20 + jsonLength).arrayBuffer());
    const decoded: unknown = JSON.parse(jsonText);
    if (!decoded || typeof decoded !== 'object') {
      return { valid: false, reason: 'Invalid GLB scene description.' };
    }
    const document = decoded as Record<string, unknown>;
    const buffers = Array.isArray(document.buffers) ? document.buffers : [];
    const images = Array.isArray(document.images) ? document.images : [];
    const resources = [...buffers, ...images];
    for (const item of resources) {
      if (!item || typeof item !== 'object') continue;
      const uri = (item as { uri?: unknown }).uri;
      if (uri === undefined) continue; // BufferView-backed embedded GLB resource
      if (typeof uri !== 'string' || !/^data:(image\\/(png|jpeg|webp)|application\\/octet-stream);base64,/i.test(uri)) {
        return { valid: false, reason: 'GLB references external or unsupported resources.' };
      }
    }
    return { valid: true, reason: null };
  } catch {
    return { valid: false, reason: 'Cannot read GLB file header.' };
  }
}

export function assessGlbModelStats(
  stats: GlbModelStatistics,
  graphics: AvatarGraphicsProfile,
): AvatarAssetAssessment {
  if (!Number.isFinite(stats.triangles) || stats.triangles <= 0 ||
      !Number.isFinite(stats.meshes) || stats.meshes <= 0) {
    return { valid: false, reason: 'Avatar model has no valid mesh geometry.' };
  }
  if (stats.meshes > 200 || stats.bones > 300 || stats.triangles > graphics.maxTriangles) {
    return { valid: false, reason:
      `This avatar is too large for the ${graphics.selected} graphics profile. ` +
      'Optimize its polygons or select a higher quality profile on a capable GPU.' };
  }
  return { valid: true, reason: null };
}

export function morphIndex(
  dict: Record<string, number> | undefined,
  names: readonly string[],
): number | null {
  if (!dict) return null;
  for (const name of names) {
    const match = Object.entries(dict).find(([label, index]) =>
      label.toLowerCase() === name.toLowerCase() &&
      Number.isSafeInteger(index) && index >= 0);
    if (match) return match[1];
  }
  return null;
}
