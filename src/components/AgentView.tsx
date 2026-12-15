import { useEffect, useRef, useState, type FormEvent, type MutableRefObject } from 'react';
import {
  ArrowUpRight,
  ExternalLink,
  FileText,
  FolderOpen,
  LogOut,
  Maximize2,
  Mic,
  MicOff,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Search,
  Send,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AI_PROVIDERS, AVATAR_ACCENTS, MOOD_LABELS, OUTFIT_LABELS } from '../data/dpcPresets';
import type {
  AgentMessage,
  AiProviderId,
  AvatarConfig,
  AvatarState,
  DpcSection,
  DpcSystemState,
} from '../types/dpc';
import type { ResolvedAvatarContext } from '../utils/avatarContextEngine';
import type { PickedDriveFile } from '../utils/googlePicker';
import { AlderDepthStage3D } from './AlderDepthStage3D';
import { AvatarStudioSection } from './AvatarStudioSection';
import { GoogleSignInButton } from './GoogleSignInButton';
import { HecateAvatar } from './HecateAvatar';
import { HecateAvatar3D } from './HecateAvatar3D';
import { ToggleSwitch } from './ToggleSwitch';
import { VoiceWaveform } from './VoiceWaveform';

interface AgentViewProps {
  state: DpcSystemState;
  resolvedContext: ResolvedAvatarContext;
  messages: AgentMessage[];
  avatarState: AvatarState;
  isSending: boolean;
  customGlbUrl: string | null;
  customImageUrl: string | null;
  customVideoUrl: string | null;
  customVoiceSampleUrl: string | null;
  modelError: string | null;
  audioLevelRef: MutableRefObject<number>;
  onSetAvatarState: (next: AvatarState) => void;
  onSetAccent: (accent: DpcSystemState['avatarAccent']) => void;
  onSetAvatarModel: (model: DpcSystemState['avatarModel']) => void;
  onToggleAvatarPaused: (paused: boolean) => void;
  onUpdateAvatarConfig: (patch: Partial<AvatarConfig>) => void;
  onUploadCustomModel: (file: File, kind: 'glb' | 'image' | 'video') => void;
  onRestoreBuiltInModel: () => void;
  onUploadVoiceSample: (file: File) => void;
  onClearVoiceSample: () => void;
  onCustomModelError: (err: string | null) => void;
  googleNeedsAuth: boolean;
  googleUserEmail: string | null;
  isGoogleSigningIn: boolean;
  driveBusy: boolean;
  driveError: string | null;
  pickedDriveFiles: PickedDriveFile[];
  onGoogleSignIn: () => void;
  onGoogleLogout: () => void;
  onPickDriveFiles: () => void;
  onPickCustomAvatarFromDrive: () => void;
  onLoadPickedFileAsAvatar: (file: PickedDriveFile) => void;
  onSendDriveFileToAgent: (file: PickedDriveFile) => void;
  onRemovePickedDriveFile: (id: string) => void;
  onSetProvider: (provider: AiProviderId) => void;
  onToggleMultiAgent: (enabled: boolean) => void;
  onToggleVoiceReply: (enabled: boolean) => void;
  onTestVoice: () => void;
  onSpeakMessage: (text: string) => void;
  onStopSpeaking: () => void;
  isSynthesizingVoice: boolean;
  onSendPrompt: (prompt: string) => Promise<void>;
  onNavigate: (section: DpcSection) => void;
  onAddMemory: (text: string) => void;
  onToggleMemory: (id: string, approved: boolean) => void;
  onRemoveMemory: (id: string) => void;
  onLaunchApp: (packageName: string) => void;
  onToggleAppDiscoverable: (packageName: string, next: boolean) => void;
  onToggleAppUninstallBlocked: (packageName: string, next: boolean) => void;
  onToggleAppSuspended: (packageName: string, suspend: boolean) => void;
}

const AVATAR_STATES: { id: AvatarState; label: string }[] = [
  { id: 'idle', label: 'Idle' },
  { id: 'listening', label: 'Listen' },
  { id: 'thinking', label: 'Think' },
  { id: 'acting', label: 'Propose' },
  { id: 'speaking', label: 'Speak' },
];

const QUICK_PROMPTS = [
  'Propose disabling the camera and blocking USB file transfer',
  'Propose switching Private DNS to Cloudflare',
  'Launch Expert RAW',
  'Propose suspending Discord',
];

type SpeechRecognitionCtor = new () => {
  lang: string;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

export function AgentView({
  state,
  resolvedContext,
  messages,
  avatarState,
  isSending,
  customGlbUrl,
  customImageUrl,
  customVideoUrl,
  customVoiceSampleUrl,
  modelError,
  audioLevelRef,
  onSetAvatarState,
  onSetAccent,
  onSetAvatarModel,
  onToggleAvatarPaused,
  onUpdateAvatarConfig,
  onUploadCustomModel,
  onRestoreBuiltInModel,
  onUploadVoiceSample,
  onClearVoiceSample,
  onCustomModelError,
  googleNeedsAuth,
  googleUserEmail,
  isGoogleSigningIn,
  driveBusy,
  driveError,
  pickedDriveFiles,
  onGoogleSignIn,
  onGoogleLogout,
  onPickDriveFiles,
  onPickCustomAvatarFromDrive,
  onLoadPickedFileAsAvatar,
  onSendDriveFileToAgent,
  onRemovePickedDriveFile,
  onSetProvider,
  onToggleMultiAgent,
  onToggleVoiceReply,
  onTestVoice,
  onSpeakMessage,
  onStopSpeaking,
  isSynthesizingVoice,
  onSendPrompt,
  onNavigate,
  onAddMemory,
  onToggleMemory,
  onRemoveMemory,
  onLaunchApp,
  onToggleAppDiscoverable,
  onToggleAppUninstallBlocked,
  onToggleAppSuspended,
}: AgentViewProps) {
  const [input, setInput] = useState('');
  const [listening, setListening] = useState(false);
  const [memoryInput, setMemoryInput] = useState('');
  const [appQuery, setAppQuery] = useState('');
  const [resetCamSignal, setResetCamSignal] = useState(0);
  const [stageExpanded, setStageExpanded] = useState(false);
  const recognitionRef = useRef<InstanceType<SpeechRecognitionCtor> | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  const accentHex = AVATAR_ACCENTS[state.avatarAccent].hex;
  const activeProviderMeta = AI_PROVIDERS.find((p) => p.id === state.activeProvider)!;
  const pendingCount = state.proposals.filter((p) => p.status === 'pending').length;

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages.length, isSending]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  const speechSupported =
    typeof window !== 'undefined' &&
    Boolean(
      (window as unknown as { SpeechRecognition?: SpeechRecognitionCtor }).SpeechRecognition ||
        (window as unknown as { webkitSpeechRecognition?: SpeechRecognitionCtor })
          .webkitSpeechRecognition
    );

  const toggleMic = () => {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      onSetAvatarState('idle');
      return;
    }
    const Ctor =
      (window as unknown as { SpeechRecognition?: SpeechRecognitionCtor }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: SpeechRecognitionCtor })
        .webkitSpeechRecognition;
    if (!Ctor) return;
    const rec = new Ctor();
    rec.lang = 'en-US';
    rec.interimResults = false;
    rec.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript?.trim();
      if (transcript) {
        setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    rec.onerror = () => {
      setListening(false);
      onSetAvatarState('idle');
    };
    rec.onend = () => {
      setListening(false);
      onSetAvatarState('idle');
    };
    recognitionRef.current = rec;
    setListening(true);
    onSetAvatarState('listening');
    rec.start();
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isSending) return;
    setInput('');
    await onSendPrompt(trimmed);
  };

  const handleMemorySubmit = (e: FormEvent) => {
    e.preventDefault();
    const text = memoryInput.trim();
    if (!text) return;
    onAddMemory(text);
    setMemoryInput('');
  };

  const filteredApps = state.installedApps.filter((app) => {
    const q = appQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      app.label.toLowerCase().includes(q) ||
      app.packageName.toLowerCase().includes(q) ||
      app.category.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-white/[0.08] pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.14em] text-[#94A3B8]">
            com.hecate.launcher · Proposal-Only AI Bridge · Section 7
          </p>
          <h1 className="mt-1.5 font-display text-2xl font-semibold tracking-tight text-[#ECEFF4]">
            Multi-AI Orchestrator & Avatar
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-[#94A3B8]">
            Decoupled 3D avatar renderer and interchangeable AI providers. Privileged DPC requests are submitted as{' '}
            <strong className="font-medium text-[#ECEFF4]">proposals</strong> and require explicit OWNER approval in the Dashboard.
          </p>
        </div>

        {pendingCount > 0 && (
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-[#D4A359] px-3.5 text-xs font-semibold text-[#090B0E] hover:opacity-90"
          >
            Review {pendingCount} pending proposal{pendingCount === 1 ? '' : 's'}
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Provider selector bar */}
      <div className="hecate-card flex flex-col gap-3 rounded-2xl p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="AI provider">
          {AI_PROVIDERS.map((prov) => {
            const active = state.activeProvider === prov.id;
            return (
              <button
                key={prov.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => onSetProvider(prov.id)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'border-[#D4A359] bg-[#D4A359]/15 text-[#ECEFF4]'
                    : 'border-white/[0.08] bg-[#07090C] text-[#94A3B8] hover:text-[#ECEFF4]'
                }`}
              >
                {prov.label}{' '}
                <span
                  className={`font-mono text-[10px] ${
                    prov.mode === 'live' ? 'text-[#34D399]' : 'text-[#64748B]'
                  }`}
                >
                  {prov.mode === 'live' ? 'Live' : 'Adapter'}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-4 text-xs text-[#94A3B8]">
          <span>Multi-agent collaboration</span>
          <ToggleSwitch
            checked={state.multiAgentEnabled}
            onChange={onToggleMultiAgent}
            label="Toggle multi-agent collaboration"
            accentHex={accentHex}
          />
        </div>
      </div>

      {/* Main 2-column flagship stage: Left Cinematic 3D Avatar / Right Live Proposal Chat */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Flagship Decoupled 3D Avatar stage */}
        <section className="hecate-card flex flex-col justify-between gap-4 rounded-2xl p-4 sm:p-5 lg:col-span-5">
          <div className="flex w-full items-start justify-between gap-2 text-left">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#D4A359]">
                {state.avatarConfig.name || 'Alder'} · {state.avatarConfig.archetype}
              </p>
              <p className="mt-0.5 text-xs text-[#94A3B8]">
                {state.avatarModel === '3d_relief'
                  ? 'Spatial 3D depth relief · Drag to shift perspective'
                  : state.avatarModel === '3d_full' || state.avatarModel === '3d_bust'
                    ? 'Full 360° orbitable 3D sculpt · Scroll to zoom'
                    : 'Isolated renderer process · Independent of DPC'}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {(state.avatarModel === '3d_relief' ||
                state.avatarModel === '3d_full' ||
                state.avatarModel === '3d_bust') && (
                <>
                  <button
                    type="button"
                    onClick={() => setResetCamSignal((n) => n + 1)}
                    aria-label="Reset 3D camera"
                    className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-white/[0.12] bg-[#07090C] text-[#94A3B8] hover:text-[#ECEFF4]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setStageExpanded(true)}
                    aria-label="Expand 3D avatar stage"
                    className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-white/[0.12] bg-[#07090C] text-[#94A3B8] hover:text-[#ECEFF4]"
                  >
                    <Maximize2 className="h-3.5 w-3.5" />
                  </button>
                </>
              )}
              {state.avatarModel !== 'portrait_bust' && (
                <button
                  type="button"
                  onClick={() => onToggleAvatarPaused(!state.avatarPaused)}
                  aria-label={state.avatarPaused ? 'Play avatar animation' : 'Pause avatar animation'}
                  className="inline-flex h-7 items-center gap-1 rounded-md border border-white/[0.12] bg-[#07090C] px-2 text-[11px] text-[#CBD5E1] hover:text-[#ECEFF4]"
                >
                  {state.avatarPaused ? (
                    <>
                      <Play className="h-3 w-3 text-[#34D399]" />
                      Play
                    </>
                  ) : (
                    <>
                      <Pause className="h-3 w-3 text-[#D4A359]" />
                      Pause
                    </>
                  )}
                </button>
              )}
            </div>
          </div>

          <div className="relative flex w-full flex-col items-center">
            {state.componentHealth.avatarEngine === 'stopped' ? (
              <div className="flex h-[430px] w-full flex-col items-center justify-center rounded-xl border border-white/10 bg-[#07090C] p-6 text-center">
                <p className="text-xs font-medium text-[#FBBF24]">Avatar process stopped</p>
                <p className="mt-1 text-[11px] text-[#64748B]">
                  Re-enable in DPC Dashboard · Enterprise policies remain enforced
                </p>
              </div>
            ) : state.avatarModel === '3d_relief' ? (
              <div className="relative h-[430px] w-full overflow-hidden rounded-xl">
                <AlderDepthStage3D
                  state={avatarState}
                  context={resolvedContext}
                  renderQuality={state.avatarConfig.renderQuality}
                  accentHex={accentHex}
                  paused={state.avatarPaused}
                  customImageUrl={customImageUrl}
                  audioLevelRef={audioLevelRef}
                  resetSignal={resetCamSignal}
                  className="h-full w-full"
                />
                {/* Crisp solid-gradient bottom HUD scrim (no backdrop-blur over WebGL) */}
                <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between bg-gradient-to-t from-[#050709]/95 via-[#050709]/55 to-transparent px-3.5 pb-3 pt-10">
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#ECEFF4]">
                      {MOOD_LABELS[resolvedContext.mood].label} · {resolvedContext.timeOfDay} · {resolvedContext.weather}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#94A3B8]">
                      {OUTFIT_LABELS[resolvedContext.outfit].label}
                      {resolvedContext.outfit !== 'druidic' && ' · '}
                      {resolvedContext.outfit !== 'druidic' && (
                        <button
                          type="button"
                          onClick={() => onSetAvatarModel('3d_full')}
                          className="pointer-events-auto text-[#D4A359] underline underline-offset-2 hover:text-[#f0c784]"
                        >
                          Inspect in 3D Sculpt
                        </button>
                      )}
                    </p>
                  </div>
                  <VoiceWaveform
                    state={avatarState}
                    accentHex={accentHex}
                    audioLevelRef={audioLevelRef}
                    bars={16}
                  />
                </div>
              </div>
            ) : state.avatarModel === '3d_full' || state.avatarModel === '3d_bust' ? (
              <div className="relative h-[430px] w-full overflow-hidden rounded-xl">
                <HecateAvatar3D
                  state={avatarState}
                  mode={state.avatarModel === '3d_bust' ? 'bust' : 'full'}
                  renderQuality={state.avatarConfig.renderQuality}
                  context={resolvedContext}
                  accentHex={accentHex}
                  paused={state.avatarPaused}
                  customGlbUrl={customGlbUrl}
                  audioLevelRef={audioLevelRef}
                  onCustomModelError={onCustomModelError}
                  resetSignal={resetCamSignal}
                  className="h-full w-full"
                />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between bg-gradient-to-t from-[#050709]/90 via-transparent to-transparent px-3.5 pb-3 pt-8">
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#CBD5E1]">
                    {OUTFIT_LABELS[resolvedContext.outfit].label} · {resolvedContext.emotion}
                  </p>
                  <VoiceWaveform
                    state={avatarState}
                    accentHex={accentHex}
                    audioLevelRef={audioLevelRef}
                    bars={14}
                  />
                </div>
              </div>
            ) : state.avatarModel === 'custom_video' ? (
              <HecateAvatar
                state={avatarState}
                size="stage"
                accentHex={accentHex}
                model="custom_video"
                customImageUrl={customImageUrl}
                customVideoUrl={customVideoUrl}
                paused={state.avatarPaused}
              />
            ) : (
              <div className="flex h-[320px] flex-col items-center justify-center gap-4">
                <HecateAvatar
                  state={avatarState}
                  size="lg"
                  accentHex={accentHex}
                  model="portrait_bust"
                  customImageUrl={customImageUrl}
                />
                <VoiceWaveform
                  state={avatarState}
                  accentHex={accentHex}
                  audioLevelRef={audioLevelRef}
                  bars={20}
                />
              </div>
            )}
          </div>

          <div className="w-full space-y-3.5 border-t border-white/[0.08] pt-3.5">
            {/* Avatar view switcher */}
            <div>
              <div className="grid grid-cols-5 gap-1 rounded-lg border border-white/[0.08] bg-[#07090C] p-1">
                {(
                  [
                    { id: '3d_relief', label: '3D Stage' },
                    { id: '3d_full', label: '3D Sculpt' },
                    { id: '3d_bust', label: '3D Bust' },
                    { id: 'portrait_bust', label: 'Emblem' },
                    { id: 'custom_video', label: 'Video' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onSetAvatarModel(opt.id)}
                    className={`rounded-md py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                      state.avatarModel === opt.id
                        ? 'bg-[#D4A359]/18 text-[#ECEFF4] ring-1 ring-inset ring-[#D4A359]/45'
                        : 'text-[#64748B] hover:text-[#CBD5E1]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Accent energy + Animation state preview in compact row */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#07090C] p-1">
                {AVATAR_STATES.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => onSetAvatarState(st.id)}
                    className={`rounded-md px-2 py-1 text-[10px] font-medium transition-colors ${
                      avatarState === st.id
                        ? 'bg-white/[0.12] text-[#ECEFF4]'
                        : 'text-[#64748B] hover:text-[#CBD5E1]'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                {(Object.keys(AVATAR_ACCENTS) as DpcSystemState['avatarAccent'][]).map((key) => {
                  const swatch = AVATAR_ACCENTS[key];
                  const selected = state.avatarAccent === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => onSetAccent(key)}
                      aria-label={`Set avatar accent to ${swatch.label}`}
                      className={`h-5 w-5 rounded-full border transition-transform ${
                        selected ? 'scale-110 border-white' : 'border-white/20 hover:scale-105'
                      }`}
                      style={{ backgroundColor: swatch.hex }}
                    />
                  );
                })}
              </div>
            </div>

            {/* Voice bar */}
            <div className="flex items-center justify-between gap-2 border-t border-white/[0.06] pt-3">
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#ECEFF4]">
                  {state.voiceReplyEnabled ? (
                    <Volume2 className="h-3.5 w-3.5 text-[#34D399]" />
                  ) : (
                    <VolumeX className="h-3.5 w-3.5 text-[#64748B]" />
                  )}
                  Auto-speak replies
                </span>
                <p className="truncate font-mono text-[10px] text-[#94A3B8]">
                  {state.avatarConfig.voiceName} · {MOOD_LABELS[resolvedContext.mood].label} ({state.avatarConfig.voiceRate.toFixed(2)}x)
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {avatarState === 'speaking' ? (
                  <button
                    type="button"
                    onClick={onStopSpeaking}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#F87171]/40 bg-[#F87171]/10 px-2.5 text-xs font-medium text-[#FECACA] hover:bg-[#F87171]/20"
                  >
                    <Square className="h-3 w-3 fill-current" />
                    Stop
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={isSynthesizingVoice}
                    onClick={onTestVoice}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.12] bg-[#07090C] px-2.5 text-xs font-medium text-[#ECEFF4] transition-colors hover:border-[#D4A359]/50 disabled:opacity-50"
                  >
                    <Volume2 className="h-3.5 w-3.5 text-[#D4A359]" />
                    {isSynthesizingVoice ? 'Speaking…' : 'Preview'}
                  </button>
                )}
                <ToggleSwitch
                  checked={state.voiceReplyEnabled}
                  onChange={onToggleVoiceReply}
                  label="Toggle conversational voice output"
                  accentHex={accentHex}
                />
              </div>
            </div>
          </div>
        </section>

        {/* Right: Live AI chat & proposal bridge */}
        <section className="hecate-card flex min-h-[600px] flex-col rounded-2xl lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] px-5 py-3.5">
            <div className="text-xs">
              <span className="font-medium text-[#ECEFF4]">Local action controller</span>
              <span className="mx-2 text-[#475569]">·</span>
              <span className="font-mono text-[#94A3B8]">
                {state.multiAgentEnabled
                  ? `${activeProviderMeta.label} + local verifier`
                  : activeProviderMeta.model}
              </span>
            </div>
            <span className="font-mono text-[11px] text-[#94A3B8]">
              {state.componentHealth.cloudAi === 'connected' ? 'Bridge ready' : 'Cloud AI offline'}
            </span>
          </div>

          {/* Messages */}
          <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4" style={{ maxHeight: 460 }}>
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.role === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                <div
                  className={`max-w-[88%] rounded-xl px-4 py-3 text-sm leading-relaxed ${
                    msg.role === 'user'
                      ? 'border border-[#D4A359]/35 bg-[#D4A359]/16 text-[#ECEFF4]'
                      : msg.error
                        ? 'border border-[#F87171]/35 bg-[#F87171]/10 text-[#FECACA]'
                        : 'border border-white/[0.08] bg-[#07090C] text-[#CBD5E1]'
                  }`}
                >
                  <p className="whitespace-pre-wrap">{msg.text}</p>

                  {msg.proposalIds && msg.proposalIds.length > 0 && (
                    <div className="mt-3 space-y-1.5 border-t border-white/[0.08] pt-2.5 text-xs">
                      {msg.proposalIds.map((pid) => {
                        const prop = state.proposals.find((p) => p.id === pid);
                        if (!prop) return null;
                        return (
                          <div
                            key={pid}
                            className="flex flex-wrap items-center justify-between gap-2"
                          >
                            <span className="font-mono text-[11px] text-[#D4A359]">
                              {prop.status === 'pending'
                                ? 'Queued for OWNER approval'
                                : prop.status === 'approved'
                                  ? 'Approved by OWNER'
                                  : 'Rejected by OWNER'}{' '}
                              · {prop.id} ({prop.targetLabel} → {prop.proposedValue})
                            </span>
                            {prop.status === 'pending' && (
                              <button
                                type="button"
                                onClick={() => onNavigate('dashboard')}
                                className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[#ECEFF4] underline decoration-[#D4A359] underline-offset-2"
                              >
                                Review in Dashboard
                                <ArrowUpRight className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
                <div className="mt-1 flex items-center gap-2 font-mono text-[10px] text-[#64748B]">
                  <span>
                    {msg.role === 'user'
                      ? 'OWNER'
                      : `${(state.avatarConfig.name || 'ALDER').toUpperCase()} (${msg.provider.toUpperCase()})`}{' '}
                    · {msg.timestamp}
                  </span>
                  {msg.role === 'model' && !msg.error && (
                    <button
                      type="button"
                      disabled={isSynthesizingVoice}
                      onClick={() => onSpeakMessage(msg.text)}
                      aria-label="Play message aloud"
                      className="inline-flex items-center gap-1 text-[#94A3B8] hover:text-[#D4A359] disabled:opacity-40"
                    >
                      <Volume2 className="h-3 w-3" />
                      Listen
                    </button>
                  )}
                </div>
              </div>
            ))}

            {isSending && (
              <div className="text-xs text-[#94A3B8]">
                Reasoning with {activeProviderMeta.label}…
              </div>
            )}
            <div ref={endRef} />
          </div>

          {/* Quick prompts */}
          <div className="flex flex-wrap gap-1.5 border-t border-white/[0.06] px-5 py-2.5">
            {QUICK_PROMPTS.map((qp) => (
              <button
                key={qp}
                type="button"
                disabled={isSending}
                onClick={() => onSendPrompt(qp)}
                className="rounded-md border border-white/[0.08] bg-[#090B0E] px-2.5 py-1 text-[11px] text-[#94A3B8] transition-colors hover:border-white/20 hover:text-[#ECEFF4] disabled:opacity-40"
              >
                {qp}
              </button>
            ))}
          </div>

          {/* Input composer */}
          <form
            onSubmit={handleSubmit}
            className="flex items-center gap-2 border-t border-white/[0.08] p-3.5"
          >
            {speechSupported && (
              <button
                type="button"
                onClick={toggleMic}
                aria-label={listening ? 'Stop voice input' : 'Start voice input'}
                className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                  listening
                    ? 'border-[#D4A359] bg-[#D4A359]/20 text-[#D4A359]'
                    : 'border-white/[0.12] bg-[#090B0E] text-[#94A3B8] hover:text-[#ECEFF4]'
                }`}
              >
                {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              </button>
            )}
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                state.activeProvider === 'gemini'
                  ? 'Ask Hecate to inspect status, launch an app, or propose a policy change…'
                  : `${activeProviderMeta.label} is an adapter slot — send to verify honest 501 response…`
              }
              aria-label="Message Hecate AI agent"
              className="h-10 min-w-0 flex-1 rounded-lg border border-white/[0.12] bg-[#090B0E] px-3.5 text-sm text-[#ECEFF4] placeholder:text-[#475569] focus:border-[#D4A359] focus:outline-none"
            />
            <button
              type="submit"
              disabled={isSending || !input.trim()}
              className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg bg-[#D4A359] px-4 text-xs font-semibold text-[#090B0E] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Send className="h-3.5 w-3.5" />
              Send
            </button>
          </form>
        </section>
      </div>

      {/* Avatar, Outfit, Mood, Custom Model & Voice Studio */}
      <AvatarStudioSection
        config={state.avatarConfig}
        resolvedContext={resolvedContext}
        accentHex={accentHex}
        modelError={modelError}
        customVoiceSampleUrl={customVoiceSampleUrl}
        isSynthesizingVoice={isSynthesizingVoice}
        googleNeedsAuth={googleNeedsAuth}
        googleUserEmail={googleUserEmail}
        isGoogleSigningIn={isGoogleSigningIn}
        driveBusy={driveBusy}
        onGoogleSignIn={onGoogleSignIn}
        onPickCustomAvatarFromDrive={onPickCustomAvatarFromDrive}
        onUpdateConfig={onUpdateAvatarConfig}
        onUploadCustomModel={onUploadCustomModel}
        onRestoreBuiltInModel={onRestoreBuiltInModel}
        onUploadVoiceSample={onUploadVoiceSample}
        onClearVoiceSample={onClearVoiceSample}
        onTestVoice={onTestVoice}
      />

      {/* Google Drive Picker Workspace Panel */}
      <section
        aria-label="Google Drive Picker"
        className="hecate-card space-y-4 rounded-2xl p-5"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-[#ECEFF4]">
              Google Drive Picker
            </h2>
            <p className="text-xs text-[#94A3B8]">
              Select files from your Google Drive with your explicit permission for Alder to inspect or load as an avatar asset.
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
            <div className="flex flex-wrap items-center gap-2">
              {googleUserEmail && (
                <span className="font-mono text-[11px] text-[#94A3B8]">
                  {googleUserEmail}
                </span>
              )}
              <button
                type="button"
                disabled={driveBusy}
                onClick={onPickDriveFiles}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#D4A359] px-3.5 text-xs font-semibold text-[#090B0E] transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                <FolderOpen className="h-3.5 w-3.5" />
                {driveBusy ? 'Opening Picker…' : 'Open Google Picker'}
              </button>
              <button
                type="button"
                onClick={onGoogleLogout}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/[0.12] px-3 text-xs font-medium text-[#CBD5E1] hover:bg-white/[0.05]"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign out
              </button>
            </div>
          )}
        </div>

        {driveError && (
          <div className="rounded-lg border border-[#F87171]/35 bg-[#F87171]/10 px-3.5 py-2.5 text-xs text-[#FECACA]">
            {driveError}
          </div>
        )}

        {pickedDriveFiles.length > 0 ? (
          <div className="divide-y divide-white/[0.06] rounded-xl border border-white/[0.08] bg-[#090B0E] px-4">
            {pickedDriveFiles.map((file) => {
              const lowerName = file.name.toLowerCase();
              const isAvatarAsset =
                lowerName.endsWith('.glb') ||
                lowerName.endsWith('.gltf') ||
                lowerName.endsWith('.png') ||
                lowerName.endsWith('.jpg') ||
                lowerName.endsWith('.jpeg') ||
                lowerName.endsWith('.webp') ||
                lowerName.endsWith('.mp4') ||
                lowerName.endsWith('.webm') ||
                file.mimeType.startsWith('image/') ||
                file.mimeType.startsWith('video/') ||
                file.mimeType.includes('gltf');

              return (
                <div
                  key={file.id}
                  className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <FileText className="h-4 w-4 shrink-0 text-[#D4A359]" />
                    <div className="min-w-0">
                      <a
                        href={file.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex max-w-full items-center gap-1 truncate text-xs font-medium text-[#ECEFF4] hover:text-[#D4A359]"
                      >
                        <span className="truncate">{file.name}</span>
                        <ExternalLink className="h-3 w-3 shrink-0" />
                      </a>
                      <p className="truncate font-mono text-[10px] text-[#64748B]">
                        {file.mimeType}
                        {file.sizeBytes ? ` · ${(file.sizeBytes / 1024).toFixed(1)} KB` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {isAvatarAsset && (
                      <button
                        type="button"
                        disabled={driveBusy}
                        onClick={() => onLoadPickedFileAsAvatar(file)}
                        className="inline-flex h-7 items-center gap-1 rounded-md border border-[#34D399]/35 bg-[#34D399]/10 px-2.5 text-[11px] font-medium text-[#34D399] hover:bg-[#34D399]/20 disabled:opacity-50"
                      >
                        Load as Avatar
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={isSending}
                      onClick={() => onSendDriveFileToAgent(file)}
                      className="inline-flex h-7 items-center gap-1 rounded-md border border-white/[0.12] px-2.5 text-[11px] font-medium text-[#ECEFF4] hover:border-[#D4A359]/50 disabled:opacity-50"
                    >
                      <Sparkles className="h-3 w-3 text-[#D4A359]" />
                      Send to {state.avatarConfig.name || 'Alder'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemovePickedDriveFile(file.id)}
                      aria-label={`Remove ${file.name} from selected Drive files`}
                      className="p-1.5 text-[#64748B] hover:text-[#F87171]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-xs text-[#64748B]">
            No Google Drive files selected yet. Sign in and open Google Picker to attach documents, JSON backups, or custom avatar assets.
          </p>
        )}
      </section>

      {/* Bottom: User-Approved Memory + Installed Apps Bridge */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* User-Approved Memory */}
        <section className="space-y-4 rounded-xl border border-white/[0.08] bg-[#111419] p-5 lg:col-span-5">
          <div>
            <h2 className="font-display text-base font-semibold text-[#ECEFF4]">
              User-approved memory
            </h2>
            <p className="text-xs text-[#94A3B8]">
              Only OWNER-approved notes are shared in the sanitized AI snapshot.
            </p>
          </div>

          <form onSubmit={handleMemorySubmit} className="flex gap-2">
            <input
              type="text"
              value={memoryInput}
              onChange={(e) => setMemoryInput(e.target.value)}
              placeholder="Add local preference note…"
              aria-label="New owner memory note"
              className="h-9 min-w-0 flex-1 rounded-lg border border-white/[0.12] bg-[#090B0E] px-3 text-xs text-[#ECEFF4] placeholder:text-[#475569] focus:border-[#D4A359] focus:outline-none"
            />
            <button
              type="submit"
              disabled={!memoryInput.trim()}
              className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg border border-white/[0.12] px-3 text-xs font-medium text-[#ECEFF4] hover:bg-white/[0.05] disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </button>
          </form>

          <div className="divide-y divide-white/[0.08]">
            {state.memory.map((item) => (
              <div key={item.id} className="flex items-start justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="text-xs text-[#ECEFF4]">{item.text}</p>
                  <p className="mt-1 font-mono text-[10px] text-[#64748B]">
                    {item.createdAt} · {item.approved ? 'Shared with AI' : 'Paused'}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <ToggleSwitch
                    checked={item.approved}
                    onChange={(next) => onToggleMemory(item.id, next)}
                    label={`Share memory note ${item.id}`}
                    accentHex={accentHex}
                  />
                  <button
                    type="button"
                    onClick={() => onRemoveMemory(item.id)}
                    aria-label="Delete memory note"
                    className="p-2 text-[#64748B] hover:text-[#F87171]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Installed Applications Bridge */}
        <section className="space-y-4 rounded-xl border border-white/[0.08] bg-[#111419] p-5 lg:col-span-7">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-base font-semibold text-[#ECEFF4]">
                Installed applications bridge
              </h2>
              <p className="text-xs text-[#94A3B8]">
                Control AI discovery (<span className="font-mono">QUERY_ALL_PACKAGES</span>) and OWNER package restrictions
              </p>
            </div>
            <div className="relative w-full sm:w-52">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#64748B]" />
              <input
                type="search"
                value={appQuery}
                onChange={(e) => setAppQuery(e.target.value)}
                placeholder="Filter packages…"
                aria-label="Filter installed applications"
                className="h-8 w-full rounded-lg border border-white/[0.12] bg-[#090B0E] pl-8 pr-3 text-xs text-[#ECEFF4] placeholder:text-[#475569] focus:border-[#D4A359] focus:outline-none"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[540px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-white/[0.08] text-[#94A3B8]">
                  <th className="py-2.5 pr-3 font-medium">App</th>
                  <th className="px-2 py-2.5 font-medium">State</th>
                  <th className="px-2 py-2.5 font-medium">AI Visible</th>
                  <th className="px-2 py-2.5 font-medium">Block Uninstall</th>
                  <th className="py-2.5 pl-2 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {filteredApps.map((app) => (
                  <tr key={app.packageName}>
                    <td className="py-2.5 pr-3">
                      <p className="font-medium text-[#ECEFF4]">{app.label}</p>
                      <p className="font-mono text-[10px] text-[#64748B]">{app.packageName}</p>
                    </td>
                    <td className="px-2 py-2.5 capitalize">
                      <span
                        className={
                          app.status === 'suspended'
                            ? 'text-[#F87171]'
                            : app.status === 'foreground'
                              ? 'text-[#34D399]'
                              : 'text-[#94A3B8]'
                        }
                      >
                        {app.status}
                      </span>
                    </td>
                    <td className="px-2 py-2.5">
                      <ToggleSwitch
                        checked={app.agentDiscoverable}
                        onChange={(next) => onToggleAppDiscoverable(app.packageName, next)}
                        label={`Allow AI discovery for ${app.label}`}
                        accentHex={accentHex}
                      />
                    </td>
                    <td className="px-2 py-2.5">
                      <ToggleSwitch
                        checked={app.uninstallBlocked}
                        onChange={(next) => onToggleAppUninstallBlocked(app.packageName, next)}
                        label={`Block uninstall for ${app.label}`}
                        accentHex={accentHex}
                      />
                    </td>
                    <td className="py-2.5 pl-2 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          disabled={app.status === 'suspended'}
                          onClick={() => onLaunchApp(app.packageName)}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-[#D4A359] hover:underline disabled:opacity-35"
                        >
                          <Play className="h-3 w-3" />
                          Launch
                        </button>
                        {app.packageName !== 'com.hecate.dpc' && (
                          <button
                            type="button"
                            onClick={() =>
                              onToggleAppSuspended(app.packageName, app.status !== 'suspended')
                            }
                            className="text-[11px] text-[#94A3B8] hover:text-[#ECEFF4]"
                          >
                            {app.status === 'suspended' ? 'Unsuspend' : 'Suspend'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Expanded 3D Avatar Theater Modal */}
      {stageExpanded && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Expanded 3D avatar theater"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/88 p-4"
        >
          <div className="hecate-card relative flex h-[84vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl p-4">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <p className="font-mono text-xs uppercase tracking-[0.14em] text-[#D4A359]">
                  {state.avatarConfig.name || 'Alder'} · {MOOD_LABELS[resolvedContext.mood].label} ·{' '}
                  {OUTFIT_LABELS[resolvedContext.outfit].label}
                </p>
                <p className="text-[11px] text-[#94A3B8]">
                  {resolvedContext.timeOfDay} · {resolvedContext.weather} · Drag to orbit, scroll to zoom
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onSetAvatarModel(state.avatarModel === '3d_relief' ? '3d_full' : '3d_relief')
                  }
                  className="inline-flex h-8 items-center rounded-lg border border-white/[0.14] bg-[#07090C] px-3 text-xs font-medium text-[#ECEFF4] hover:border-[#D4A359]/50"
                >
                  Switch to {state.avatarModel === '3d_relief' ? '3D Sculpt (360°)' : '3D Stage'}
                </button>
                <button
                  type="button"
                  onClick={() => setStageExpanded(false)}
                  aria-label="Close expanded view"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.14] bg-[#07090C] text-[#CBD5E1] hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-hidden rounded-xl">
              {state.avatarModel === '3d_relief' ? (
                <AlderDepthStage3D
                  state={avatarState}
                  context={resolvedContext}
                  renderQuality={state.avatarConfig.renderQuality}
                  accentHex={accentHex}
                  paused={state.avatarPaused}
                  customImageUrl={customImageUrl}
                  audioLevelRef={audioLevelRef}
                  resetSignal={resetCamSignal}
                  className="h-full w-full"
                />
              ) : (
                <HecateAvatar3D
                  state={avatarState}
                  mode={state.avatarModel === '3d_bust' ? 'bust' : 'full'}
                  renderQuality={state.avatarConfig.renderQuality}
                  context={resolvedContext}
                  accentHex={accentHex}
                  paused={state.avatarPaused}
                  customGlbUrl={customGlbUrl}
                  audioLevelRef={audioLevelRef}
                  onCustomModelError={onCustomModelError}
                  resetSignal={resetCamSignal}
                  className="h-full w-full"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
