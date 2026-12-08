import type {
  AvatarConfig,
  AvatarEmotion,
  AvatarMood,
  AvatarOutfit,
  ResolvedTimeOfDay,
  TimeOfDaySlot,
  WeatherCondition,
} from '../types/dpc';

export interface ResolvedAvatarContext {
  timeOfDay: ResolvedTimeOfDay;
  weather: WeatherCondition;
  mood: AvatarMood;
  emotion: AvatarEmotion;
  outfit: AvatarOutfit;
  reason: string;
  scene: {
    bgHex: string;
    fogDensity: number;
    keyHex: string;
    keyIntensity: number;
    hemiSkyHex: string;
    hemiGroundHex: string;
    hemiIntensity: number;
    rimIntensity: number;
    runeMultiplier: number;
    wetSheen: boolean;
    rainIntensity: number;
    lightningEnabled: boolean;
  };
  moodDirective: string;
  ttsStyle: string;
}

export function resolveTimeOfDaySlot(
  slot: TimeOfDaySlot,
  hour = new Date().getHours()
): ResolvedTimeOfDay {
  if (slot !== 'auto') return slot;
  if (hour >= 5 && hour < 9) return 'dawn';
  if (hour >= 9 && hour < 17) return 'day';
  if (hour >= 17 && hour < 21) return 'dusk';
  return 'night';
}

const MOOD_DIRECTIVES: Record<AvatarMood, string> = {
  companion:
    'Behavioral Mode — Companion (Steady State): Warm, attentive, slightly dry-humored peer. Give the direct answer first with practical next steps.',
  deep_work:
    'Behavioral Mode — Deep Work / Problem-Solving: Strip away banter in favor of surgical precision. Break complicated tasks into ordered stages and flag hidden traps early.',
  wry:
    'Behavioral Mode — Wry / Playful: Keep composure with a knowing, understated British wit and light clever banter without breaking character.',
  protective:
    'Behavioral Mode — Protective / Grounding: Deeper, steadier register. Cut away non-essential noise and narrow focus to the single next move.',
};

const MOOD_TTS_SUFFIX: Record<AvatarMood, string> = {
  companion: 'Tone: warm, calm, conversational, slightly dry humor.',
  deep_work: 'Tone: crisp, concise, focused, zero fluff.',
  wry: 'Tone: subtly amused, relaxed half-smile, deadpan British understatement.',
  protective: 'Tone: deeper baritone, slower steady cadence, grounding and reassuring.',
};

export function resolveAvatarContext(
  config: AvatarConfig,
  hour = new Date().getHours()
): ResolvedAvatarContext {
  const timeOfDay = resolveTimeOfDaySlot(config.timeOfDay, hour);
  const weather = config.weather;

  let mood: AvatarMood = config.manualMood;
  let emotion: AvatarEmotion = config.manualEmotion;
  let outfit: AvatarOutfit = config.manualOutfit;
  let reason = 'Manual owner override active';

  if (config.autoAdapt) {
    // Task drives primary mood & emotion
    if (config.task === 'deep_work') {
      mood = 'deep_work';
      emotion = 'focused';
    } else if (config.task === 'security_audit') {
      mood = 'protective';
      emotion = 'vigilant';
    } else if (config.task === 'leisure') {
      mood = 'wry';
      emotion = 'amused';
    } else if (weather === 'storm') {
      mood = 'protective';
      emotion = 'steadying';
    } else {
      mood = 'companion';
      emotion = 'calm';
    }

    // Weather + task + time of day drive dynamic 3D clothing
    if (config.task === 'security_audit' || (timeOfDay === 'night' && weather === 'storm')) {
      outfit = 'night_armor';
      reason = `Auto: ${config.task === 'security_audit' ? 'security audit' : 'night storm'} → Bark & Obsidian mantle`;
    } else if (config.task === 'deep_work') {
      outfit = 'field_tunic';
      reason = 'Auto: deep work task → Charcoal Field Tunic';
    } else if (weather === 'storm') {
      outfit = 'rain_cloak';
      reason = 'Auto: heavy storm → Weathered Woodland Cloak';
    } else if (weather === 'mist' && timeOfDay === 'dawn') {
      outfit = 'rain_cloak';
      reason = 'Auto: dawn mist → Weathered Woodland Cloak';
    } else {
      outfit = 'druidic';
      reason = `Auto: ${timeOfDay} · ${weather} → Druidic Minimal`;
    }
  }

  // Lighting & atmospheric profile derived from timeOfDay + weather
  const timeLighting: Record<
    ResolvedTimeOfDay,
    {
      bgHex: string;
      keyHex: string;
      keyIntensity: number;
      hemiSkyHex: string;
      hemiGroundHex: string;
      hemiIntensity: number;
      rimIntensity: number;
      runeMultiplier: number;
    }
  > = {
    dawn: {
      bgHex: '#0b1014',
      keyHex: '#ffd7b0',
      keyIntensity: 1.45,
      hemiSkyHex: '#b9cce0',
      hemiGroundHex: '#18241d',
      hemiIntensity: 0.72,
      rimIntensity: 1.5,
      runeMultiplier: 1.15,
    },
    day: {
      bgHex: '#0b1210',
      keyHex: '#fff0dc',
      keyIntensity: 1.65,
      hemiSkyHex: '#cde0d6',
      hemiGroundHex: '#1a2a1e',
      hemiIntensity: 0.82,
      rimIntensity: 1.35,
      runeMultiplier: 0.95,
    },
    dusk: {
      bgHex: '#0b0c12',
      keyHex: '#f5b982',
      keyIntensity: 1.4,
      hemiSkyHex: '#92a5c4',
      hemiGroundHex: '#121d17',
      hemiIntensity: 0.62,
      rimIntensity: 1.75,
      runeMultiplier: 1.35,
    },
    night: {
      bgHex: '#05070a',
      keyHex: '#a9c7e8',
      keyIntensity: 1.15,
      hemiSkyHex: '#5e7a99',
      hemiGroundHex: '#0a140f',
      hemiIntensity: 0.48,
      rimIntensity: 2.1,
      runeMultiplier: 1.65,
    },
  };

  const base = timeLighting[timeOfDay];
  const fogDensity =
    weather === 'mist' ? 0.24 : weather === 'storm' ? 0.2 : weather === 'rain' ? 0.16 : 0.11;
  const rainIntensity = weather === 'storm' ? 1.0 : weather === 'rain' ? 0.6 : 0;
  const wetSheen = weather === 'rain' || weather === 'storm' || weather === 'mist';
  const keyDim = weather === 'storm' ? 0.78 : weather === 'rain' ? 0.88 : 1.0;

  return {
    timeOfDay,
    weather,
    mood,
    emotion,
    outfit,
    reason,
    scene: {
      bgHex: weather === 'storm' ? '#040608' : base.bgHex,
      fogDensity,
      keyHex: base.keyHex,
      keyIntensity: Number((base.keyIntensity * keyDim).toFixed(2)),
      hemiSkyHex: base.hemiSkyHex,
      hemiGroundHex: base.hemiGroundHex,
      hemiIntensity: base.hemiIntensity,
      rimIntensity: base.rimIntensity,
      runeMultiplier: base.runeMultiplier,
      wetSheen,
      rainIntensity,
      lightningEnabled: weather === 'storm',
    },
    moodDirective: MOOD_DIRECTIVES[mood],
    ttsStyle: `${config.voiceStyle.trim()} ${MOOD_TTS_SUFFIX[mood]}`.trim(),
  };
}
