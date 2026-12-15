/** Portable graphics quality policy for the Aldar real-time 3D avatar. */
export type AvatarQualityPreset = 'auto' | 'battery' | 'balanced' | 'high' | 'ultra';
export const AVATAR_QUALITY_PRESETS: readonly AvatarQualityPreset[] =
  ['auto', 'battery', 'balanced', 'high', 'ultra'] as const;

export interface AvatarGpuEnvironment {
  readonly pixelRatio: number;
  readonly viewportWidth: number;
  readonly viewportHeight: number;
  readonly mobile: boolean;
  readonly softwareRenderer: boolean;
}
export interface AvatarGraphicsProfile {
  readonly selected: Exclude<AvatarQualityPreset, 'auto'>;
  readonly pixelRatio: number;
  readonly maxAnisotropy: number;
  readonly shadowMapSize: number;
  readonly antialias: boolean;
  readonly maxTextureSize: number;
  readonly maxTriangles: number;
  readonly frameCap: number;
}
export function isAvatarQualityPreset(v: unknown): v is AvatarQualityPreset {
  return typeof v === 'string' && AVATAR_QUALITY_PRESETS.includes(v as AvatarQualityPreset);
}
export function resolveAvatarGraphicsQuality(
  requested: AvatarQualityPreset,
  environment: AvatarGpuEnvironment,
): AvatarGraphicsProfile {
  if (!isAvatarQualityPreset(requested)) throw new Error('Invalid avatar render preset');
  const selected: Exclude<AvatarQualityPreset, 'auto'> = environment.softwareRenderer
    ? 'battery'
    : requested === 'auto'
      ? environment.mobile ? 'balanced' : 'high'
      : requested;
  const tier = {
    battery: { maxDpr: 1, shadow: 0, aniso: 1, texture: 512, triangles: 125_000, frames: 30 },
    balanced: { maxDpr: 1.5, shadow: 512, aniso: 4, texture: 1024, triangles: 350_000, frames: 45 },
    high: { maxDpr: 2, shadow: 1024, aniso: 8, texture: 2048, triangles: 750_000, frames: 60 },
    ultra: { maxDpr: 2.5, shadow: 2048, aniso: 16, texture: 4096, triangles: 1_500_000, frames: 60 },
  }[selected];
  // Render target guard prevents a high-DPI phone or 4K desktop allocating
  // excessive GPU memory even when the user selects Ultra.
  const w = Math.max(1, environment.viewportWidth || 1);
  const h = Math.max(1, environment.viewportHeight || 1);
  const baseDpr = Math.max(1, Math.min(Number.isFinite(environment.pixelRatio)
    ? environment.pixelRatio : 1, tier.maxDpr));
  const maxPixels = selected === 'ultra' ? 6_000_000 : selected === 'high' ? 3_600_000 : 2_000_000;
  const pixelRatio = Math.max(0.75, Math.min(baseDpr, Math.sqrt(maxPixels / (w * h))));
  return {
    selected, pixelRatio, maxAnisotropy: tier.aniso, shadowMapSize: tier.shadow,
    antialias: !environment.softwareRenderer,
    maxTextureSize: tier.texture, maxTriangles: tier.triangles, frameCap: tier.frames,
  };
}
export function captureAvatarGpuEnvironment(
  width: number, height: number, softwareRenderer: boolean,
): AvatarGpuEnvironment {
  return {
    pixelRatio: typeof window === 'undefined' ? 1 : window.devicePixelRatio,
    viewportWidth: width, viewportHeight: height,
    mobile: typeof navigator === 'undefined' ? false :
      /android|iphone|ipad|ipod/i.test(navigator.userAgent),
    softwareRenderer,
  };
}
