/** Select descriptive GLB clips without tying their names to one model vendor. */
export type AvatarAnimationState = 'idle' | 'listening' | 'thinking' | 'acting' | 'speaking';
const CLIP_PATTERNS: Record<AvatarAnimationState, readonly RegExp[]> = {
  idle: [/idle/i, /breath/i, /relax/i, /rest/i, /stand/i],
  listening: [/listen/i, /attention/i, /focus/i, /idle/i],
  thinking: [/think/i, /ponder/i, /consider/i, /idle/i],
  acting: [/spell/i, /cast/i, /magic/i, /gesture/i, /action/i, /idle/i],
  speaking: [/talk/i, /speak/i, /dialog/i, /chat/i, /idle/i],
};
export function chooseAvatarAnimationClip(
  names: readonly string[], state: AvatarAnimationState,
): number | null {
  if (names.length === 0) return null;
  for (const pattern of CLIP_PATTERNS[state]) {
    const index = names.findIndex(name => pattern.test(name));
    if (index >= 0) return index;
  }
  return names.findIndex(name => /idle|rest|stand/i.test(name)) >= 0
    ? names.findIndex(name => /idle|rest|stand/i.test(name))
    : 0;
}
