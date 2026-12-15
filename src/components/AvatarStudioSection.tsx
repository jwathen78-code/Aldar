import { useRef, useState } from 'react';
import {
  Box,
  CloudRain,
  Film,
  FolderOpen,
  Image as ImageIcon,
  Mic,
  Play,
  RotateCcw,
  Shirt,
  Square,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import {
  ALDER_COMPACT_PROMPT,
  ALDER_FULL_PROMPT,
  EMOTION_LABELS,
  GEMINI_VOICES,
  INITIAL_AVATAR_CONFIG,
  MOOD_LABELS,
  OUTFIT_LABELS,
  TASK_LABELS,
  TIME_LABELS,
  VOICE_STYLE_PRESETS,
  WEATHER_LABELS,
} from '../data/dpcPresets';
import type {
  AvatarConfig,
  AvatarEmotion,
  AvatarMood,
  AvatarOutfit,
  TaskContext,
  TimeOfDaySlot,
  WeatherCondition,
} from '../types/dpc';
import type { ResolvedAvatarContext } from '../utils/avatarContextEngine';
import { GoogleSignInButton } from './GoogleSignInButton';
import { ToggleSwitch } from './ToggleSwitch';

type StudioTab = 'context' | 'model' | 'voice';

interface AvatarStudioSectionProps {
  config: AvatarConfig;
  resolvedContext: ResolvedAvatarContext;
  accentHex: string;
  modelError: string | null;
  customVoiceSampleUrl: string | null;
  isSynthesizingVoice: boolean;
  googleNeedsAuth: boolean;
  googleUserEmail: string | null;
  isGoogleSigningIn: boolean;
  driveBusy: boolean;
  onGoogleSignIn: () => void;
  onPickCustomAvatarFromDrive: () => void;
  onUpdateConfig: (patch: Partial<AvatarConfig>) => void;
  onUploadCustomModel: (file: File, kind: 'glb' | 'image' | 'video') => void;
  onRestoreBuiltInModel: () => void;
  onUploadVoiceSample: (file: File) => void;
  onClearVoiceSample: () => void;
  onTestVoice: () => void;
}

export function AvatarStudioSection({
  config,
  resolvedContext,
  accentHex,
  modelError,
  customVoiceSampleUrl,
  isSynthesizingVoice,
  googleNeedsAuth,
  googleUserEmail,
  isGoogleSigningIn,
  driveBusy,
  onGoogleSignIn,
  onPickCustomAvatarFromDrive,
  onUpdateConfig,
  onUploadCustomModel,
  onRestoreBuiltInModel,
  onUploadVoiceSample,
  onClearVoiceSample,
  onTestVoice,
}: AvatarStudioSectionProps) {
  const [tab, setTab] = useState<StudioTab>('context');
  const [playingSample, setPlayingSample] = useState(false);

  const glbInputRef = useRef<HTMLInputElement | null>(null);
  const imgInputRef = useRef<HTMLInputElement | null>(null);
  const vidInputRef = useRef<HTMLInputElement | null>(null);
  const voiceInputRef = useRef<HTMLInputElement | null>(null);
  const sampleAudioRef = useRef<HTMLAudioElement | null>(null);

  const toggleSamplePlayback = () => {
    if (!customVoiceSampleUrl) return;
    if (playingSample && sampleAudioRef.current) {
      sampleAudioRef.current.pause();
      sampleAudioRef.current.currentTime = 0;
      setPlayingSample(false);
      return;
    }
    const audio = new Audio(customVoiceSampleUrl);
    sampleAudioRef.current = audio;
    audio.onended = () => setPlayingSample(false);
    audio.onerror = () => setPlayingSample(false);
    setPlayingSample(true);
    void audio.play().catch(() => setPlayingSample(false));
  };

  return (
    <section
      aria-label="Avatar studio — context, custom model, and voice"
      className="hecate-card rounded-2xl"
    >
      {/* Header + 3 hairline tabs */}
      <div className="flex flex-col gap-3 border-b border-white/[0.08] px-5 pt-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="pb-3 sm:pb-3.5">
          <h2 className="font-display text-base font-semibold text-[#ECEFF4]">
            Avatar, Outfit & Voice Studio
          </h2>
          <p className="mt-0.5 text-xs text-[#94A3B8]">
            {config.name} · {config.archetype} — live weather lighting, 3D attire swaps, custom models, and voice direction
          </p>
        </div>

        <div className="flex gap-5" role="tablist" aria-label="Avatar studio sections">
          {(
            [
              { id: 'context', label: 'Context & Mood', icon: CloudRain },
              { id: 'model', label: 'Custom Model', icon: Box },
              { id: 'voice', label: 'Voice & Persona', icon: Mic },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-1.5 border-b-2 pb-3 text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'border-[#D4A359] text-[#ECEFF4]'
                    : 'border-transparent text-[#94A3B8] hover:text-[#ECEFF4]'
                }`}
              >
                <Icon className={`h-3.5 w-3.5 ${active ? 'text-[#D4A359]' : 'text-[#64748B]'}`} />
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab 1: Context, Mood, Emotion & 3D Outfit */}
      {tab === 'context' && (
        <div className="space-y-6 p-5">
          <div className="flex flex-col gap-3 border-b border-white/[0.08] pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-medium text-[#ECEFF4]">
                Auto-adapt to time of day, weather & task
              </p>
              <p className="mt-0.5 font-mono text-[11px] text-[#34D399]">
                {resolvedContext.reason}
              </p>
            </div>
            <ToggleSwitch
              checked={config.autoAdapt}
              onChange={(autoAdapt) => onUpdateConfig({ autoAdapt })}
              label="Auto-adapt avatar mood, emotion, and outfit"
              accentHex={accentHex}
            />
          </div>

          {/* Environment & Task Inputs */}
          <div className="grid gap-5 lg:grid-cols-3">
            <div>
              <p className="mb-2 text-xs font-medium text-[#CBD5E1]">
                Time of day{' '}
                <span className="font-mono text-[10px] text-[#64748B]">
                  ({resolvedContext.timeOfDay})
                </span>
              </p>
              <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5 lg:grid-cols-3">
                {(Object.keys(TIME_LABELS) as TimeOfDaySlot[]).map((slot) => {
                  const active = config.timeOfDay === slot;
                  return (
                    <button
                      key={slot}
                      type="button"
                      onClick={() => onUpdateConfig({ timeOfDay: slot })}
                      className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                        active
                          ? 'border-[#D4A359] bg-[#D4A359]/15 text-[#ECEFF4]'
                          : 'border-white/[0.08] bg-[#090B0E] text-[#94A3B8] hover:text-[#ECEFF4]'
                      }`}
                    >
                      {slot === 'auto' ? 'Auto' : TIME_LABELS[slot]}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-medium text-[#CBD5E1]">Weather atmosphere</p>
              <div className="grid grid-cols-4 gap-1.5">
                {(Object.keys(WEATHER_LABELS) as WeatherCondition[]).map((w) => {
                  const active = config.weather === w;
                  return (
                    <button
                      key={w}
                      type="button"
                      onClick={() => onUpdateConfig({ weather: w })}
                      className={`rounded-lg border px-2 py-1.5 text-[11px] font-medium transition-colors ${
                        active
                          ? 'border-[#34D399] bg-[#34D399]/15 text-[#ECEFF4]'
                          : 'border-white/[0.08] bg-[#090B0E] text-[#94A3B8] hover:text-[#ECEFF4]'
                      }`}
                    >
                      {WEATHER_LABELS[w]}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-medium text-[#CBD5E1]">Active task</p>
              <div className="grid grid-cols-2 gap-1.5">
                {(Object.keys(TASK_LABELS) as TaskContext[]).map((t) => {
                  const active = config.task === t;
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => onUpdateConfig({ task: t })}
                      className={`rounded-lg border px-2.5 py-1.5 text-left text-[11px] font-medium transition-colors ${
                        active
                          ? 'border-[#D4A359] bg-[#D4A359]/15 text-[#ECEFF4]'
                          : 'border-white/[0.08] bg-[#090B0E] text-[#94A3B8] hover:text-[#ECEFF4]'
                      }`}
                    >
                      {TASK_LABELS[t]}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 3D Clothing / Outfit Swap */}
          <div className="border-t border-white/[0.08] pt-5">
            <div className="mb-2.5 flex items-center justify-between">
              <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#CBD5E1]">
                <Shirt className="h-3.5 w-3.5 text-[#D4A359]" />
                3D Clothing / Attire
              </p>
              <span className="font-mono text-[10px] text-[#64748B]">
                {config.autoAdapt ? 'Click any outfit to override manually' : 'Manual override'}
              </span>
            </div>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {(Object.keys(OUTFIT_LABELS) as AvatarOutfit[]).map((outfitKey) => {
                const meta = OUTFIT_LABELS[outfitKey];
                const active = resolvedContext.outfit === outfitKey;
                return (
                  <button
                    key={outfitKey}
                    type="button"
                    onClick={() =>
                      onUpdateConfig({
                        autoAdapt: false,
                        manualOutfit: outfitKey,
                        manualMood: resolvedContext.mood,
                        manualEmotion: resolvedContext.emotion,
                      })
                    }
                    className={`rounded-lg border p-3 text-left transition-colors ${
                      active
                        ? 'border-[#D4A359] bg-[#D4A359]/12'
                        : 'border-white/[0.08] bg-[#090B0E] hover:border-white/20'
                    }`}
                  >
                    <p className="text-xs font-medium text-[#ECEFF4]">{meta.label}</p>
                    <p className="mt-1 text-[11px] leading-snug text-[#94A3B8]">{meta.note}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Behavioral Mood & Emotion Expression */}
          <div className="grid gap-5 border-t border-white/[0.08] pt-5 lg:grid-cols-2">
            <div>
              <p className="mb-2 text-xs font-medium text-[#CBD5E1]">Behavioral mood</p>
              <div className="grid grid-cols-2 gap-1.5">
                {(Object.keys(MOOD_LABELS) as AvatarMood[]).map((m) => {
                  const active = resolvedContext.mood === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() =>
                        onUpdateConfig({
                          autoAdapt: false,
                          manualMood: m,
                          manualEmotion: resolvedContext.emotion,
                          manualOutfit: resolvedContext.outfit,
                        })
                      }
                      className={`rounded-lg border px-3 py-2 text-left transition-colors ${
                        active
                          ? 'border-[#D4A359] bg-[#D4A359]/12'
                          : 'border-white/[0.08] bg-[#090B0E] hover:border-white/20'
                      }`}
                    >
                      <p className="text-xs font-medium text-[#ECEFF4]">{MOOD_LABELS[m].label}</p>
                      <p className="mt-0.5 text-[10px] text-[#94A3B8]">{MOOD_LABELS[m].note}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-medium text-[#CBD5E1]">Emotion & posture kinematics</p>
              <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5 lg:grid-cols-3">
                {(Object.keys(EMOTION_LABELS) as AvatarEmotion[]).map((em) => {
                  const active = resolvedContext.emotion === em;
                  return (
                    <button
                      key={em}
                      type="button"
                      onClick={() =>
                        onUpdateConfig({
                          autoAdapt: false,
                          manualMood: resolvedContext.mood,
                          manualEmotion: em,
                          manualOutfit: resolvedContext.outfit,
                        })
                      }
                      className={`rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors ${
                        active
                          ? 'border-[#34D399] bg-[#34D399]/15 text-[#ECEFF4]'
                          : 'border-white/[0.08] bg-[#090B0E] text-[#94A3B8] hover:text-[#ECEFF4]'
                      }`}
                    >
                      {EMOTION_LABELS[em]}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Replace Built-In Avatar with Custom Model */}
      {tab === 'model' && (
        <div className="space-y-5 p-5">
          <div className="flex flex-col gap-3 border-b border-white/[0.08] pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-medium text-[#ECEFF4]">
                Active avatar asset:{' '}
                <span className="font-mono text-[#D4A359]">
                  {config.customModelName
                    ? `${config.customModelName} (${config.customModelKind?.toUpperCase()})`
                    : 'Built-in Alder (procedural 3D + portrait)'}
                </span>
              </p>
              <p className="mt-0.5 text-xs text-[#94A3B8]">
                Uploaded files load locally inside your browser session and are never uploaded to external servers.
              </p>
            </div>
            {config.customModelName && (
              <button
                type="button"
                onClick={onRestoreBuiltInModel}
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-white/[0.14] bg-[#090B0E] px-3 text-xs font-medium text-[#ECEFF4] hover:border-white/30"
              >
                <RotateCcw className="h-3.5 w-3.5 text-[#D4A359]" />
                Restore built-in Alder
              </button>
            )}
          </div>

          <div className="rounded-xl border border-white/[0.08] bg-[#090B0E] p-4">
            <p className="text-xs font-medium text-[#ECEFF4]">3D graphics quality</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {(['auto', 'battery', 'balanced', 'high', 'ultra'] as const).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => onUpdateConfig({ renderQuality: preset })}
                  aria-pressed={(config.renderQuality || 'auto') === preset}
                  className={`rounded-lg border px-3 py-1.5 text-xs capitalize transition-colors ${
                    (config.renderQuality || 'auto') === preset
                      ? 'border-[#D4A359] bg-[#D4A359]/15 text-[#ECEFF4]'
                      : 'border-white/10 text-[#94A3B8] hover:border-white/30'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#94A3B8]">
              Ultra targets crisp shading, shadows, and higher resolution on capable GPUs with a thermal safety cap. Self-contained rigged .glb avatars automatically crossfade state clips and animate jaw morphs when speaking.
            </p>
          </div>

          {modelError && (
            <div className="rounded-lg border border-[#F87171]/35 bg-[#F87171]/10 px-3.5 py-2.5 text-xs text-[#FECACA]">
              {modelError}
            </div>
          )}

          <div className="flex flex-col gap-3 rounded-xl border border-white/[0.08] bg-[#090B0E] p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-medium text-[#ECEFF4]">
                Import avatar asset from Google Drive
              </p>
              <p className="mt-0.5 text-[11px] text-[#94A3B8]">
                {googleNeedsAuth
                  ? 'Sign in with Google to pick .glb/.gltf 3D models, portraits, or video loops via Google Picker.'
                  : `Signed in${googleUserEmail ? ` as ${googleUserEmail}` : ''} — select a .glb, portrait image, or video loop with your permission.`}
              </p>
            </div>
            {googleNeedsAuth ? (
              <div className="shrink-0">
                <GoogleSignInButton
                  onClick={onGoogleSignIn}
                  disabled={isGoogleSigningIn}
                />
              </div>
            ) : (
              <button
                type="button"
                disabled={driveBusy}
                onClick={onPickCustomAvatarFromDrive}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-[#D4A359]/45 bg-[#D4A359]/12 px-3.5 text-xs font-medium text-[#ECEFF4] transition-colors hover:bg-[#D4A359]/22 disabled:opacity-50"
              >
                <FolderOpen className="h-3.5 w-3.5 text-[#D4A359]" />
                {driveBusy ? 'Loading Drive asset…' : 'Pick from Google Drive'}
              </button>
            )}
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            {/* Custom .glb / .gltf */}
            <div className="flex flex-col justify-between gap-4 rounded-lg border border-white/[0.08] bg-[#090B0E] p-4">
              <div>
                <div className="flex items-center gap-2 text-xs font-medium text-[#ECEFF4]">
                  <Box className="h-4 w-4 text-[#D4A359]" />
                  3D Model (.glb / .gltf)
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-[#94A3B8]">
                  Replaces the 3D scene mesh via Three.js GLTFLoader. Auto-scaled, grounded on the forest stone plinth, with embedded animation clips or idle breathing.
                </p>
              </div>
              <input
                ref={glbInputRef}
                type="file"
                accept=".glb,.gltf,model/gltf-binary,model/gltf+json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onUploadCustomModel(file, 'glb');
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => glbInputRef.current?.click()}
                className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-white/[0.14] text-xs font-medium text-[#ECEFF4] hover:bg-white/[0.05]"
              >
                <Upload className="h-3.5 w-3.5" />
                Upload .GLB / .GLTF
              </button>
            </div>

            {/* Custom Portrait Image */}
            <div className="flex flex-col justify-between gap-4 rounded-lg border border-white/[0.08] bg-[#090B0E] p-4">
              <div>
                <div className="flex items-center gap-2 text-xs font-medium text-[#ECEFF4]">
                  <ImageIcon className="h-4 w-4 text-[#34D399]" />
                  Portrait Image (.png / .jpg / .webp)
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-[#94A3B8]">
                  Replaces the circular bust emblem on the S25 Ultra lockscreen preview and the Bust view inside the AI console.
                </p>
              </div>
              <input
                ref={imgInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onUploadCustomModel(file, 'image');
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => imgInputRef.current?.click()}
                className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-white/[0.14] text-xs font-medium text-[#ECEFF4] hover:bg-white/[0.05]"
              >
                <Upload className="h-3.5 w-3.5" />
                Upload Portrait
              </button>
            </div>

            {/* Custom Video Loop */}
            <div className="flex flex-col justify-between gap-4 rounded-lg border border-white/[0.08] bg-[#090B0E] p-4">
              <div>
                <div className="flex items-center gap-2 text-xs font-medium text-[#ECEFF4]">
                  <Film className="h-4 w-4 text-[#CBD5E1]" />
                  Video Loop (.mp4 / .webm)
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-[#94A3B8]">
                  Replaces the animated motion loop in Video view. Playback rate automatically reacts to Idle, Listening, Thinking, and Speaking states.
                </p>
              </div>
              <input
                ref={vidInputRef}
                type="file"
                accept="video/mp4,video/webm"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onUploadCustomModel(file, 'video');
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => vidInputRef.current?.click()}
                className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-white/[0.14] text-xs font-medium text-[#ECEFF4] hover:bg-white/[0.05]"
              >
                <Upload className="h-3.5 w-3.5" />
                Upload Video Loop
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: Custom Voice & Persona System Prompt */}
      {tab === 'voice' && (
        <div className="grid gap-6 p-5 lg:grid-cols-12">
          {/* Voice Configuration */}
          <div className="space-y-4 lg:col-span-6">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-[#ECEFF4]">Synthesized voice model</p>
              <button
                type="button"
                disabled={isSynthesizingVoice}
                onClick={onTestVoice}
                className="inline-flex h-7 items-center gap-1.5 rounded-md border border-white/[0.14] bg-[#090B0E] px-2.5 text-[11px] font-medium text-[#ECEFF4] hover:border-white/25 disabled:opacity-50"
              >
                <Volume2 className="h-3.5 w-3.5 text-[#D4A359]" />
                {isSynthesizingVoice ? 'Synthesizing…' : 'Test voice'}
              </button>
            </div>

            <div className="grid gap-1.5 sm:grid-cols-2">
              {GEMINI_VOICES.map((v) => {
                const active = config.voiceName === v.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => onUpdateConfig({ voiceName: v.id })}
                    className={`rounded-lg border px-3 py-2 text-left transition-colors ${
                      active
                        ? 'border-[#D4A359] bg-[#D4A359]/12'
                        : 'border-white/[0.08] bg-[#090B0E] hover:border-white/20'
                    }`}
                  >
                    <p className="text-xs font-medium text-[#ECEFF4]">{v.label}</p>
                    <p className="mt-0.5 text-[10px] text-[#94A3B8]">{v.note}</p>
                  </button>
                );
              })}
            </div>

            <div>
              <p className="mb-1.5 text-xs font-medium text-[#CBD5E1]">Accent & style presets</p>
              <div className="flex flex-wrap gap-1.5">
                {VOICE_STYLE_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => onUpdateConfig({ voiceStyle: preset.style })}
                    className="rounded-md border border-white/[0.08] bg-[#090B0E] px-2.5 py-1 text-[11px] text-[#CBD5E1] hover:border-[#D4A359]/60 hover:text-[#ECEFF4]"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              <textarea
                rows={3}
                value={config.voiceStyle}
                onChange={(e) => onUpdateConfig({ voiceStyle: e.target.value })}
                aria-label="Voice accent and style direction"
                className="mt-2 w-full rounded-lg border border-white/[0.12] bg-[#090B0E] p-2.5 text-xs text-[#ECEFF4] focus:border-[#D4A359] focus:outline-none"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="voice-rate-slider" className="text-[#CBD5E1]">
                  Speech playback rate
                </label>
                <span className="font-mono tabular-nums text-[#D4A359]">
                  {config.voiceRate.toFixed(2)}x
                </span>
              </div>
              <input
                id="voice-rate-slider"
                type="range"
                min="0.8"
                max="1.25"
                step="0.05"
                value={config.voiceRate}
                onChange={(e) => onUpdateConfig({ voiceRate: Number(e.target.value) })}
                className="mt-1.5 w-full accent-[#D4A359]"
              />
            </div>

            {/* Custom voice reference clip */}
            <div className="rounded-lg border border-white/[0.08] bg-[#090B0E] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-medium text-[#ECEFF4]">Custom voice reference clip</p>
                  <p className="mt-0.5 text-[10px] text-[#64748B]">
                    Stored locally for reference. Live speech replies use the selected voice model & style prompt above.
                  </p>
                </div>
                <input
                  ref={voiceInputRef}
                  type="file"
                  accept="audio/wav,audio/mpeg,audio/ogg,audio/mp4,.wav,.mp3,.ogg,.m4a"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) onUploadVoiceSample(file);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => voiceInputRef.current?.click()}
                  className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md border border-white/[0.14] px-2.5 text-[11px] font-medium text-[#ECEFF4] hover:bg-white/[0.05]"
                >
                  <Upload className="h-3 w-3" />
                  Upload clip
                </button>
              </div>
              {config.customVoiceSampleName && (
                <div className="mt-2.5 flex items-center justify-between border-t border-white/[0.06] pt-2.5 text-xs">
                  <span className="truncate font-mono text-[11px] text-[#34D399]">
                    {config.customVoiceSampleName}
                  </span>
                  <div className="flex items-center gap-2">
                    {customVoiceSampleUrl && (
                      <button
                        type="button"
                        onClick={toggleSamplePlayback}
                        className="inline-flex items-center gap-1 text-[11px] text-[#ECEFF4] hover:text-[#D4A359]"
                      >
                        {playingSample ? (
                          <>
                            <Square className="h-3 w-3" />
                            Stop
                          </>
                        ) : (
                          <>
                            <Play className="h-3 w-3" />
                            Play
                          </>
                        )}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        sampleAudioRef.current?.pause();
                        setPlayingSample(false);
                        onClearVoiceSample();
                      }}
                      aria-label="Remove custom voice clip"
                      className="text-[#64748B] hover:text-[#F87171]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Persona & System Prompt */}
          <div className="space-y-4 lg:col-span-6">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-[#ECEFF4]">Persona & system prompt</p>
              <button
                type="button"
                onClick={() =>
                  onUpdateConfig({
                    name: INITIAL_AVATAR_CONFIG.name,
                    archetype: INITIAL_AVATAR_CONFIG.archetype,
                    promptMode: 'full',
                    systemPrompt: ALDER_FULL_PROMPT,
                    voiceName: INITIAL_AVATAR_CONFIG.voiceName,
                    voiceStyle: INITIAL_AVATAR_CONFIG.voiceStyle,
                    voiceRate: INITIAL_AVATAR_CONFIG.voiceRate,
                  })
                }
                className="inline-flex items-center gap-1 text-[11px] text-[#94A3B8] hover:text-[#ECEFF4]"
              >
                <RotateCcw className="h-3 w-3" />
                Reset to Alder
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="avatar-name-input" className="mb-1 block text-[11px] text-[#94A3B8]">
                  Avatar name
                </label>
                <input
                  id="avatar-name-input"
                  type="text"
                  maxLength={32}
                  value={config.name}
                  onChange={(e) => onUpdateConfig({ name: e.target.value })}
                  className="h-9 w-full rounded-lg border border-white/[0.12] bg-[#090B0E] px-3 text-xs text-[#ECEFF4] focus:border-[#D4A359] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="avatar-archetype-input" className="mb-1 block text-[11px] text-[#94A3B8]">
                  Archetype subtitle
                </label>
                <input
                  id="avatar-archetype-input"
                  type="text"
                  maxLength={48}
                  value={config.archetype}
                  onChange={(e) => onUpdateConfig({ archetype: e.target.value })}
                  className="h-9 w-full rounded-lg border border-white/[0.12] bg-[#090B0E] px-3 text-xs text-[#ECEFF4] focus:border-[#D4A359] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-[11px] text-[#94A3B8]">Prompt template</span>
                <span className="font-mono text-[10px] tabular-nums text-[#64748B]">
                  {config.systemPrompt.length} chars
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1 rounded-lg border border-white/[0.08] bg-[#090B0E] p-1">
                {(
                  [
                    { id: 'full', label: 'Full Alder' },
                    { id: 'compact', label: '500-Char' },
                    { id: 'custom', label: 'Custom' },
                  ] as const
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => {
                      if (mode.id === 'full') {
                        onUpdateConfig({ promptMode: 'full', systemPrompt: ALDER_FULL_PROMPT });
                      } else if (mode.id === 'compact') {
                        onUpdateConfig({
                          promptMode: 'compact',
                          systemPrompt: ALDER_COMPACT_PROMPT,
                        });
                      } else {
                        onUpdateConfig({ promptMode: 'custom' });
                      }
                    }}
                    className={`rounded-md py-1 text-[11px] font-medium transition-colors ${
                      config.promptMode === mode.id
                        ? 'bg-white/[0.12] text-[#ECEFF4]'
                        : 'text-[#64748B] hover:text-[#CBD5E1]'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
            </div>

            <textarea
              rows={7}
              value={config.systemPrompt}
              onChange={(e) =>
                onUpdateConfig({ promptMode: 'custom', systemPrompt: e.target.value })
              }
              aria-label="Avatar persona system prompt"
              className="w-full rounded-lg border border-white/[0.12] bg-[#090B0E] p-3 text-xs leading-relaxed text-[#ECEFF4] focus:border-[#D4A359] focus:outline-none"
            />
          </div>
        </div>
      )}
    </section>
  );
}
