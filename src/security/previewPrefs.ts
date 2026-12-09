import type { AvatarQualityPreset } from '../rendering/avatarQuality';
import { isAvatarQualityPreset } from '../rendering/avatarQuality';

export const PREVIEW_UI_STORAGE_KEY = 'aldar.preview.visual.preferences.v1';
/** This is a harmless visual preference allowlist, NOT encrypted memory. */
export interface PreviewVisualPreferences {
  readonly renderQuality: AvatarQualityPreset;
  readonly avatarModel: '3d_relief' | '3d_full' | '3d_bust' | 'portrait_bust' | 'custom_video';
  readonly avatarAccent: 'emerald' | 'amber' | 'violet' | 'ice' | 'rose';
}
const ALLOWED_MODELS = new Set([
  '3d_relief', '3d_full', '3d_bust', 'portrait_bust', 'custom_video',
]);
const ALLOWED_ACCENTS = new Set(['emerald', 'amber', 'violet', 'ice', 'rose']);

export function parseVisualPreferences(raw: string | null): PreviewVisualPreferences | null {
  if (!raw || raw.length > 2048) return null;
  try {
    const obj = JSON.parse(raw) as Record<string, unknown>;
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
    if (!isAvatarQualityPreset(obj.renderQuality) ||
        typeof obj.avatarModel !== 'string' || !ALLOWED_MODELS.has(obj.avatarModel) ||
        typeof obj.avatarAccent !== 'string' || !ALLOWED_ACCENTS.has(obj.avatarAccent)) return null;
    return {
      renderQuality: obj.renderQuality,
      avatarModel: obj.avatarModel as PreviewVisualPreferences['avatarModel'],
      avatarAccent: obj.avatarAccent as PreviewVisualPreferences['avatarAccent'],
    };
  } catch { return null; }
}
export function serializeVisualPreferences(value: PreviewVisualPreferences): string {
  // Intentional explicit projection prevents accidental inclusion of memory,
  // credentials, policy snapshots or conversation text in localStorage.
  const validated = parseVisualPreferences(JSON.stringify({
    renderQuality: value.renderQuality,
    avatarModel: value.avatarModel,
    avatarAccent: value.avatarAccent,
  }));
  if (!validated) throw new Error('Invalid visual preferences');
  return JSON.stringify(validated);
}
