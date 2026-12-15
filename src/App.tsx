import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Activity,
  Download,
  FileText,
  FolderCode,
  GlobeLock,
  LayoutDashboard,
  Shield,
  Sparkles,
} from 'lucide-react';
import { AgentView } from './components/AgentView';
import { AndroidProjectView } from './components/AndroidProjectView';
import { AuditLogsView } from './components/AuditLogsView';
import { DpcDashboardView } from './components/DpcDashboardView';
import { PoliciesView } from './components/PoliciesView';
import { ReliabilityView } from './components/ReliabilityView';
import { SecurityManagementView } from './components/SecurityManagementView';
import { VpnDnsView } from './components/VpnDnsView';
import { validateGlbFile } from './rendering/avatarModelValidation';
import {
  AVATAR_URL,
  INITIAL_AVATAR_CONFIG,
  INITIAL_DPC_STATE,
  MOOD_LABELS,
  RELIABILITY_SCENARIOS,
  computeEntryHash,
} from './data/dpcPresets';
import type {
  AgentMessage,
  AiProviderId,
  AvatarConfig,
  AvatarState,
  DpcSection,
  DpcSystemState,
  FailureScenarioId,
  ManagementAuthority,
  VpnDnsConfig,
} from './types/dpc';
import { resolveAvatarContext } from './utils/avatarContextEngine';
import {
  DPC_STORAGE_KEY,
  appendAuditLog,
  formatTimestamp,
  parsePolicyBackup,
  queuePolicyProposal,
  reconcilePolicies,
  resolvePolicyProposal,
  runReliabilityScenario,
  serializePolicyBackup,
} from './utils/dpcEngine';
import {
  downloadDriveFileAsBlob,
  openGooglePicker,
  uploadJsonBackupToDrive,
  type PickedDriveFile,
} from './utils/googlePicker';
import {
  clearAccessToken,
  getAccessToken,
  googleSignIn,
  initAuth,
  logout,
} from './utils/googleWorkspaceAuth';

const NAV_ITEMS: {
  id: DpcSection;
  label: string;
  shortLabel: string;
  icon: typeof LayoutDashboard;
  mobile: boolean;
}[] = [
  { id: 'dashboard', label: 'DPC Dashboard', shortLabel: 'Dashboard', icon: LayoutDashboard, mobile: true },
  { id: 'policies', label: 'Policies', shortLabel: 'Policies', icon: Shield, mobile: true },
  { id: 'security', label: 'Security Management', shortLabel: 'Security', icon: Shield, mobile: false },
  { id: 'vpn', label: 'VPN & DNS', shortLabel: 'VPN', icon: GlobeLock, mobile: false },
  { id: 'agent', label: 'AI & Avatar', shortLabel: 'AI', icon: Sparkles, mobile: true },
  { id: 'audit', label: 'Audit & Logs', shortLabel: 'Audit', icon: FileText, mobile: false },
  { id: 'reliability', label: 'Reliability', shortLabel: 'Tests', icon: Activity, mobile: true },
  { id: 'android', label: 'Android APKs', shortLabel: 'APKs', icon: FolderCode, mobile: true },
];

const INITIAL_MESSAGES: AgentMessage[] = [
  {
    id: 'msg-welcome',
    role: 'model',
    provider: 'gemini',
    text: 'Right then. Alder here—the Hecate bridge on your S25 Ultra is up and steady. Everything at the OS policy layer stays under your authority; I can inspect status, open discoverable apps, or queue policy proposals for you to sign off. Where do you want to start?',
    timestamp: '08:00:22',
  },
];

function loadInitialState(): DpcSystemState {
  if (typeof window === 'undefined') return structuredClone(INITIAL_DPC_STATE);
  try {
    const raw = window.localStorage.getItem(DPC_STORAGE_KEY);
    if (!raw) return structuredClone(INITIAL_DPC_STATE);
    const parsed = JSON.parse(raw) as Partial<DpcSystemState>;
    if (!parsed || parsed.deviceModel !== 'SM-S938U' || !Array.isArray(parsed.policies)) {
      return structuredClone(INITIAL_DPC_STATE);
    }
    const validModels: DpcSystemState['avatarModel'][] = [
      '3d_relief',
      '3d_full',
      '3d_bust',
      'portrait_bust',
      'custom_video',
    ];
    const migratedModel = validModels.includes(parsed.avatarModel as DpcSystemState['avatarModel'])
      ? (parsed.avatarModel as DpcSystemState['avatarModel'])
      : '3d_relief';

    const savedAvatar = parsed.avatarConfig;
    const isOldDefaultVoice =
      savedAvatar?.voiceName === 'Charon' &&
      typeof savedAvatar?.voiceStyle === 'string' &&
      savedAvatar.voiceStyle.startsWith('Warm, resonant southern British English male');

    return {
      ...structuredClone(INITIAL_DPC_STATE),
      ...parsed,
      avatarModel: migratedModel,
      avatarConfig: {
        ...structuredClone(INITIAL_AVATAR_CONFIG),
        ...(savedAvatar ?? {}),
        ...(isOldDefaultVoice
          ? {
              voiceName: INITIAL_AVATAR_CONFIG.voiceName,
              voiceStyle: INITIAL_AVATAR_CONFIG.voiceStyle,
              voiceRate: INITIAL_AVATAR_CONFIG.voiceRate,
            }
          : {}),
        // Object URLs do not survive reloads; clear stale custom filenames gracefully
        customModelName: null,
        customModelKind: null,
        customVoiceSampleName: null,
      },
      vpn: { ...INITIAL_DPC_STATE.vpn, ...(parsed.vpn ?? {}) },
      componentHealth: {
        ...INITIAL_DPC_STATE.componentHealth,
        ...(parsed.componentHealth ?? {}),
      },
    };
  } catch {
    return structuredClone(INITIAL_DPC_STATE);
  }
}

export default function App() {
  const [section, setSection] = useState<DpcSection>('dashboard');
  const [state, setState] = useState<DpcSystemState>(loadInitialState);
  const [messages, setMessages] = useState<AgentMessage[]>(INITIAL_MESSAGES);
  const [avatarState, setAvatarState] = useState<AvatarState>('idle');
  const [isSending, setIsSending] = useState(false);
  const [isSynthesizingVoice, setIsSynthesizingVoice] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [customGlbUrl, setCustomGlbUrl] = useState<string | null>(null);
  const [customImageUrl, setCustomImageUrl] = useState<string | null>(null);
  const [customVideoUrl, setCustomVideoUrl] = useState<string | null>(null);
  const [customVoiceSampleUrl, setCustomVoiceSampleUrl] = useState<string | null>(null);
  const [modelError, setModelError] = useState<string | null>(null);
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [googleNeedsAuth, setGoogleNeedsAuth] = useState(true);
  const [isGoogleSigningIn, setIsGoogleSigningIn] = useState(false);
  const [driveBusy, setDriveBusy] = useState(false);
  const [driveError, setDriveError] = useState<string | null>(null);
  const [pickedDriveFiles, setPickedDriveFiles] = useState<PickedDriveFile[]>([]);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioLevelRef = useRef(0);
  const audioMeterRafRef = useRef(0);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const urlsRef = useRef({
    glb: null as string | null,
    image: null as string | null,
    video: null as string | null,
    voice: null as string | null,
  });

  const resolvedContext = useMemo(
    () => resolveAvatarContext(state.avatarConfig),
    [state.avatarConfig]
  );

  useEffect(() => {
    try {
      window.localStorage.setItem(DPC_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors in restricted browsing modes
    }
  }, [state]);

  useEffect(() => {
    const activeUrls = urlsRef.current;
    return () => {
      window.cancelAnimationFrame(audioMeterRafRef.current);
      audioLevelRef.current = 0;
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      if (audioCtxRef.current) {
        void audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
      if (activeUrls.glb) URL.revokeObjectURL(activeUrls.glb);
      if (activeUrls.image) URL.revokeObjectURL(activeUrls.image);
      if (activeUrls.video) URL.revokeObjectURL(activeUrls.video);
      if (activeUrls.voice) URL.revokeObjectURL(activeUrls.voice);
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(id);
  }, [toast]);

  useEffect(() => {
    const unsub = initAuth(
      (user) => {
        setGoogleUser(user);
        setGoogleNeedsAuth(false);
        setDriveError(null);
      },
      () => {
        setGoogleNeedsAuth(true);
      }
    );
    return () => unsub();
  }, []);

  const speakBrowserBritishFallback = useCallback((text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setAvatarState('idle');
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text.replace(/`/g, ''));
      utterance.lang = 'en-GB';
      utterance.pitch = 0.72;
      utterance.rate = 0.92;
      const voices = window.speechSynthesis.getVoices();
      const britishMale =
        voices.find(
          (v) =>
            v.lang.toLowerCase().startsWith('en-gb') &&
            /male|daniel|arthur|oliver|george|ryan|alfie|malcolm/i.test(v.name)
        ) ?? voices.find((v) => v.lang.toLowerCase().startsWith('en-gb'));
      if (britishMale) utterance.voice = britishMale;
      utterance.onstart = () => setAvatarState('speaking');
      utterance.onend = () => setAvatarState('idle');
      utterance.onerror = () => setAvatarState('idle');
      window.speechSynthesis.speak(utterance);
    } catch {
      setAvatarState('idle');
    }
  }, []);

  const speakText = useCallback(
    async (text: string, force = false) => {
      if (!force && !state.voiceReplyEnabled) return;
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      setIsSynthesizingVoice(true);
      try {
        const res = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text,
            voiceName: state.avatarConfig.voiceName,
            style: resolvedContext.ttsStyle,
          }),
        });
        if (!res.ok) {
          throw new Error(`TTS HTTP ${res.status}`);
        }
        const data = (await res.json()) as { audioBase64?: string; mimeType?: string };
        if (!data.audioBase64) throw new Error('Empty audio payload');

        const binary = window.atob(data.audioBase64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i += 1) {
          bytes[i] = binary.charCodeAt(i);
        }
        const blob = new Blob([bytes], { type: data.mimeType || 'audio/wav' });
        const url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        const rate = state.avatarConfig.voiceRate || 0.94;
        // Gently lower natural vocal pitch when rate is slightly unhurried (< 1.0)
        audio.preservesPitch = rate >= 1.0;
        audio.playbackRate = rate;
        audioRef.current = audio;

        // Connect Web Audio API low-shelf chest warmth + AnalyserNode for live waveform & 3D magic sync
        window.cancelAnimationFrame(audioMeterRafRef.current);
        audioLevelRef.current = 0;
        try {
          const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
          if (AudioCtx) {
            if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
              audioCtxRef.current = new AudioCtx();
            }
            const actx = audioCtxRef.current;
            if (actx.state === 'suspended') {
              await actx.resume();
            }
            const srcNode = actx.createMediaElementSource(audio);
            const warmthFilter = actx.createBiquadFilter();
            warmthFilter.type = 'lowshelf';
            warmthFilter.frequency.value = 165;
            warmthFilter.gain.value = 4.5;

            const analyser = actx.createAnalyser();
            analyser.fftSize = 128;
            srcNode.connect(warmthFilter);
            warmthFilter.connect(analyser);
            analyser.connect(actx.destination);
            const samples = new Uint8Array(analyser.frequencyBinCount);
            const pump = () => {
              if (!audioRef.current || audioRef.current.paused || audioRef.current.ended) {
                audioLevelRef.current = 0;
                return;
              }
              analyser.getByteTimeDomainData(samples);
              let sum = 0;
              for (let i = 0; i < samples.length; i += 1) {
                const v = (samples[i] - 128) / 128;
                sum += v * v;
              }
              audioLevelRef.current = Math.min(1, Math.sqrt(sum / samples.length) * 3.2);
              audioMeterRafRef.current = window.requestAnimationFrame(pump);
            };
            audio.onplay = () => {
              setAvatarState('speaking');
              audioMeterRafRef.current = window.requestAnimationFrame(pump);
            };
          } else {
            audio.onplay = () => setAvatarState('speaking');
          }
        } catch {
          audio.onplay = () => setAvatarState('speaking');
        }

        const cleanupAudio = () => {
          window.cancelAnimationFrame(audioMeterRafRef.current);
          audioLevelRef.current = 0;
          URL.revokeObjectURL(url);
          setAvatarState('idle');
        };
        audio.onended = cleanupAudio;
        audio.onerror = cleanupAudio;
        await audio.play();
      } catch {
        speakBrowserBritishFallback(text);
      } finally {
        setIsSynthesizingVoice(false);
      }
    },
    [
      state.voiceReplyEnabled,
      state.avatarConfig.voiceName,
      state.avatarConfig.voiceRate,
      resolvedContext.ttsStyle,
      speakBrowserBritishFallback,
    ]
  );

  const handleStopSpeaking = useCallback(() => {
    window.cancelAnimationFrame(audioMeterRafRef.current);
    audioLevelRef.current = 0;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setAvatarState('idle');
  }, []);

  const handleTestVoice = useCallback(() => {
    const speaker = state.avatarConfig.name.trim() || 'Alder';
    void speakText(
      `Right then. ${speaker} here. All system policies on your S25 Ultra are sorted and steady under your exclusive authority.`,
      true
    );
  }, [speakText, state.avatarConfig.name]);

  const handleUpdateAvatarConfig = useCallback((patch: Partial<AvatarConfig>) => {
    setState((prev) => ({
      ...prev,
      avatarConfig: { ...prev.avatarConfig, ...patch },
    }));
  }, []);

  const handleUploadCustomModel = useCallback(
    (file: File, kind: 'glb' | 'image' | 'video') => {
      setModelError(null);
      if (kind === 'glb') {
        void (async () => {
          const check = await validateGlbFile(file);
          if (!check.valid) {
            const msg = check.reason ?? 'Invalid or oversized .glb file.';
            setModelError(msg);
            showToast(msg);
            return;
          }
          const url = URL.createObjectURL(file);
          if (urlsRef.current.glb) URL.revokeObjectURL(urlsRef.current.glb);
          urlsRef.current.glb = url;
          setCustomGlbUrl(url);
          setState((prev) => ({
            ...prev,
            avatarModel: prev.avatarModel === '3d_bust' ? '3d_bust' : '3d_full',
            avatarConfig: {
              ...prev.avatarConfig,
              customModelName: file.name,
              customModelKind: 'glb',
            },
          }));
          showToast(`Loaded custom GLB asset: ${file.name}`);
        })();
        return;
      }
      const url = URL.createObjectURL(file);
      if (kind === 'image') {
        if (urlsRef.current.image) URL.revokeObjectURL(urlsRef.current.image);
        urlsRef.current.image = url;
        setCustomImageUrl(url);
        setState((prev) => ({
          ...prev,
          avatarModel: 'portrait_bust',
          avatarConfig: {
            ...prev.avatarConfig,
            customModelName: file.name,
            customModelKind: 'image',
          },
        }));
      } else {
        if (urlsRef.current.video) URL.revokeObjectURL(urlsRef.current.video);
        urlsRef.current.video = url;
        setCustomVideoUrl(url);
        setState((prev) => ({
          ...prev,
          avatarModel: 'custom_video',
          avatarConfig: {
            ...prev.avatarConfig,
            customModelName: file.name,
            customModelKind: 'video',
          },
        }));
      }
      showToast(`Loaded custom ${kind.toUpperCase()} asset: ${file.name}`);
    },
    [showToast]
  );

  const handleRestoreBuiltInModel = useCallback(() => {
    if (urlsRef.current.glb) {
      URL.revokeObjectURL(urlsRef.current.glb);
      urlsRef.current.glb = null;
    }
    if (urlsRef.current.image) {
      URL.revokeObjectURL(urlsRef.current.image);
      urlsRef.current.image = null;
    }
    if (urlsRef.current.video) {
      URL.revokeObjectURL(urlsRef.current.video);
      urlsRef.current.video = null;
    }
    setCustomGlbUrl(null);
    setCustomImageUrl(null);
    setCustomVideoUrl(null);
    setModelError(null);
    setState((prev) => ({
      ...prev,
      avatarModel: '3d_relief',
      avatarConfig: {
        ...prev.avatarConfig,
        customModelName: null,
        customModelKind: null,
      },
    }));
    showToast('Restored built-in Alder avatar');
  }, [showToast]);

  const handleUploadVoiceSample = useCallback(
    (file: File) => {
      if (urlsRef.current.voice) URL.revokeObjectURL(urlsRef.current.voice);
      const url = URL.createObjectURL(file);
      urlsRef.current.voice = url;
      setCustomVoiceSampleUrl(url);
      setState((prev) => ({
        ...prev,
        avatarConfig: { ...prev.avatarConfig, customVoiceSampleName: file.name },
      }));
      showToast(`Saved local voice clip: ${file.name}`);
    },
    [showToast]
  );

  const handleClearVoiceSample = useCallback(() => {
    if (urlsRef.current.voice) {
      URL.revokeObjectURL(urlsRef.current.voice);
      urlsRef.current.voice = null;
    }
    setCustomVoiceSampleUrl(null);
    setState((prev) => ({
      ...prev,
      avatarConfig: { ...prev.avatarConfig, customVoiceSampleName: null },
    }));
  }, []);

  const handleChangeAuthority = (authority: ManagementAuthority) => {
    setState((prev) => {
      const updated: DpcSystemState = {
        ...prev,
        authority,
        auditLog: appendAuditLog(
          prev,
          'OWNER',
          'AUTHORITY_CHANGED',
          `Management authority set to ${authority}`
        ),
      };
      return reconcilePolicies(updated).nextState;
    });
    showToast(`Authority updated to ${authority.replace('_', ' ')}`);
  };

  const handleToggleKnoxLicense = (active: boolean) => {
    setState((prev) => {
      const updated: DpcSystemState = {
        ...prev,
        knoxLicenseActive: active,
        auditLog: appendAuditLog(
          prev,
          'OWNER',
          'KNOX_LICENSE_UPDATED',
          `Samsung Knox Enterprise license ${active ? 'activated' : 'deactivated'}`
        ),
      };
      return reconcilePolicies(updated).nextState;
    });
    showToast(`Knox license ${active ? 'activated' : 'deactivated'}`);
  };

  const handleTogglePolicy = (policyKey: string, nextEnabled: boolean) => {
    setState((prev) => {
      const target = prev.policies.find((p) => p.key === policyKey);
      if (!target) return prev;
      const canApply =
        prev.authority !== 'unprovisioned' &&
        (!target.requiresDeviceOwner || prev.authority === 'device_owner') &&
        (!target.requiresKnox || (prev.knoxSdkAvailable && prev.knoxLicenseActive));

      return {
        ...prev,
        policies: prev.policies.map((p) =>
          p.key === policyKey
            ? { ...p, desiredEnabled: nextEnabled, actualEnabled: canApply ? nextEnabled : false }
            : p
        ),
        auditLog: appendAuditLog(
          prev,
          'OWNER',
          'POLICY_UPDATED',
          `${target.title} -> ${nextEnabled ? 'ENFORCED' : 'DISABLED'}`
        ),
      };
    });
  };

  const handleReconcile = () => {
    let repairedCount = 0;
    setState((prev) => {
      const res = reconcilePolicies(prev);
      repairedCount = res.repaired;
      return res.nextState;
    });
    showToast(
      repairedCount > 0
        ? `Reconciled ${repairedCount} drifted policy(ies) with Android DPM`
        : 'All desired policies match Android DPM state'
    );
  };

  const handleSimulateDrift = () => {
    setState((prev) => {
      const candidate = prev.policies.find(
        (p) => p.desiredEnabled && p.actualEnabled && p.systemEnforced
      );
      if (!candidate) return prev;
      return {
        ...prev,
        policies: prev.policies.map((p) =>
          p.key === candidate.key ? { ...p, actualEnabled: false } : p
        ),
        auditLog: appendAuditLog(
          prev,
          'DPC_RECONCILE',
          'DRIFT_DETECTED',
          `Simulated drift on ${candidate.key}: desired=true, actual=false`
        ),
      };
    });
    showToast('Simulated policy drift — click Reconcile to repair');
  };

  const handleResolveProposal = (proposalId: string, decision: 'approved' | 'rejected') => {
    setState((prev) => resolvePolicyProposal(prev, proposalId, decision));
    showToast(
      decision === 'approved'
        ? `Proposal ${proposalId} authorized by OWNER`
        : `Proposal ${proposalId} rejected`
    );
  };

  const handleToggleComponent = (key: keyof DpcSystemState['componentHealth']) => {
    setState((prev) => {
      const current = prev.componentHealth[key];
      const nextVal =
        key === 'cloudAi'
          ? current === 'connected'
            ? 'offline'
            : 'connected'
          : key === 'internet'
            ? current === 'online'
              ? 'offline'
              : 'online'
            : current === 'running'
              ? 'stopped'
              : 'running';

      return {
        ...prev,
        componentHealth: {
          ...prev.componentHealth,
          [key]: nextVal,
        },
        auditLog: appendAuditLog(
          prev,
          'RELIABILITY',
          'COMPONENT_STATE',
          `${key} -> ${nextVal} (OS-enforced policies unchanged)`
        ),
      };
    });
  };

  const handleExportBackup = () => {
    const json = serializePolicyBackup(state);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hecate-s25u-dpc-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Exported local JSON policy backup');
  };

  const handleImportBackup = useCallback(
    (rawJson: string): { ok: boolean; message: string } => {
      const parsed = parsePolicyBackup(rawJson);
      if (!parsed.ok) {
        return { ok: false, message: parsed.error };
      }
      const desiredMap = new Map(parsed.policies.map((p) => [p.key, p.desiredEnabled]));
      setState((prev) => {
        const updated: DpcSystemState = {
          ...prev,
          policies: prev.policies.map((p) =>
            desiredMap.has(p.key) ? { ...p, desiredEnabled: desiredMap.get(p.key)! } : p
          ),
          vpn: parsed.vpn ? { ...prev.vpn, ...parsed.vpn, independentOfAi: true } : prev.vpn,
          auditLog: appendAuditLog(
            prev,
            'OWNER',
            'BACKUP_RESTORED',
            `Restored ${parsed.policies.length} policy setting(s) from local JSON backup`
          ),
        };
        return reconcilePolicies(updated).nextState;
      });
      showToast(`Restored ${parsed.policies.length} policy settings`);
      return { ok: true, message: `Restored and reconciled ${parsed.policies.length} policies.` };
    },
    [showToast]
  );

  const handleGoogleSignIn = useCallback(async () => {
    setIsGoogleSigningIn(true);
    setDriveError(null);
    try {
      const result = await googleSignIn();
      setGoogleUser(result.user);
      setGoogleNeedsAuth(false);
      showToast(`Connected Google Drive as ${result.user.email || 'Google user'}`);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Google sign-in was cancelled or failed.';
      setDriveError(msg);
      showToast(msg);
    } finally {
      setIsGoogleSigningIn(false);
    }
  }, [showToast]);

  const handleGoogleLogout = useCallback(async () => {
    await logout();
    setGoogleUser(null);
    setGoogleNeedsAuth(true);
    setDriveError(null);
    showToast('Disconnected Google Drive session');
  }, [showToast]);

  const requireGoogleToken = useCallback(async (): Promise<string | null> => {
    const token = await getAccessToken();
    if (!token) {
      setGoogleNeedsAuth(true);
      setDriveError('Sign in with Google to open Google Drive Picker.');
      showToast('Sign in with Google required to access Drive Picker');
      return null;
    }
    return token;
  }, [showToast]);

  const classifyAvatarAssetKind = (
    name: string,
    mimeType: string
  ): 'glb' | 'image' | 'video' | null => {
    const lower = name.toLowerCase();
    if (lower.endsWith('.glb') || lower.endsWith('.gltf') || mimeType.includes('gltf')) {
      return 'glb';
    }
    if (
      lower.endsWith('.png') ||
      lower.endsWith('.jpg') ||
      lower.endsWith('.jpeg') ||
      lower.endsWith('.webp') ||
      mimeType.startsWith('image/')
    ) {
      return 'image';
    }
    if (lower.endsWith('.mp4') || lower.endsWith('.webm') || mimeType.startsWith('video/')) {
      return 'video';
    }
    return null;
  };

  const handlePickDriveFiles = useCallback(
    async (options?: { title?: string; mimeTypes?: string; allowMultiSelect?: boolean }) => {
      const token = await requireGoogleToken();
      if (!token) return;
      setDriveBusy(true);
      setDriveError(null);
      try {
        const docs = await openGooglePicker({
          accessToken: token,
          title: options?.title ?? 'Select files from Google Drive',
          mimeTypes: options?.mimeTypes,
          allowMultiSelect: options?.allowMultiSelect ?? true,
          includeUploadView: false,
        });
        if (docs.length > 0) {
          setPickedDriveFiles((prev) => {
            const existingIds = new Set(prev.map((f) => f.id));
            const fresh = docs.filter((d) => !existingIds.has(d.id));
            return [...fresh, ...prev];
          });
          showToast(`Selected ${docs.length} file(s) from Google Drive`);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Google Picker failed to open.';
        if (msg.includes('401') || msg.toLowerCase().includes('expired')) {
          clearAccessToken();
          setGoogleNeedsAuth(true);
        }
        setDriveError(msg);
        showToast(msg);
      } finally {
        setDriveBusy(false);
      }
    },
    [requireGoogleToken, showToast]
  );

  const handlePickCustomAvatarFromDrive = useCallback(async () => {
    const token = await requireGoogleToken();
    if (!token) return;
    setDriveBusy(true);
    setDriveError(null);
    setModelError(null);
    try {
      const docs = await openGooglePicker({
        accessToken: token,
        title: 'Select 3D Model (.glb/.gltf), Portrait, or Video Loop',
        allowMultiSelect: false,
        includeUploadView: true,
      });
      if (docs.length === 0) return;
      const doc = docs[0];
      const kind = classifyAvatarAssetKind(doc.name, doc.mimeType);
      if (!kind) {
        const unsupported = `Unsupported file "${doc.name}". Choose a .glb, .gltf, .png, .jpg, .webp, .mp4, or .webm file.`;
        setModelError(unsupported);
        showToast(unsupported);
        return;
      }
      const blob = await downloadDriveFileAsBlob(doc.id, token);
      const file = new File([blob], doc.name, { type: doc.mimeType || blob.type });
      handleUploadCustomModel(file, kind);
      setPickedDriveFiles((prev) => (prev.some((f) => f.id === doc.id) ? prev : [doc, ...prev]));
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Failed to load avatar asset from Google Drive.';
      if (msg.includes('401') || msg.toLowerCase().includes('expired')) {
        clearAccessToken();
        setGoogleNeedsAuth(true);
      }
      setModelError(msg);
      setDriveError(msg);
      showToast(msg);
    } finally {
      setDriveBusy(false);
    }
  }, [handleUploadCustomModel, requireGoogleToken, showToast]);

  const handleLoadPickedFileAsAvatar = useCallback(
    async (picked: PickedDriveFile) => {
      const kind = classifyAvatarAssetKind(picked.name, picked.mimeType);
      if (!kind) {
        showToast(`"${picked.name}" is not a supported avatar asset (.glb, image, or video).`);
        return;
      }
      const token = await requireGoogleToken();
      if (!token) return;
      setDriveBusy(true);
      setDriveError(null);
      setModelError(null);
      try {
        const blob = await downloadDriveFileAsBlob(picked.id, token);
        const file = new File([blob], picked.name, { type: picked.mimeType || blob.type });
        handleUploadCustomModel(file, kind);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to download Drive asset.';
        if (msg.includes('401') || msg.toLowerCase().includes('expired')) {
          clearAccessToken();
          setGoogleNeedsAuth(true);
        }
        setModelError(msg);
        setDriveError(msg);
        showToast(msg);
      } finally {
        setDriveBusy(false);
      }
    },
    [handleUploadCustomModel, requireGoogleToken, showToast]
  );

  const handleRestoreBackupFromDrive = useCallback(async (): Promise<{
    ok: boolean;
    message: string;
  } | null> => {
    const token = await requireGoogleToken();
    if (!token) return null;
    setDriveBusy(true);
    setDriveError(null);
    try {
      const docs = await openGooglePicker({
        accessToken: token,
        title: 'Select hecate-dpc-backup-v1 JSON from Google Drive',
        mimeTypes: 'application/json',
        allowMultiSelect: false,
      });
      if (docs.length === 0) return null;
      const doc = docs[0];
      const blob = await downloadDriveFileAsBlob(doc.id, token);
      const rawJson = await blob.text();
      const result = handleImportBackup(rawJson);
      setPickedDriveFiles((prev) => (prev.some((f) => f.id === doc.id) ? prev : [doc, ...prev]));
      return result;
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Failed to restore backup from Google Drive.';
      if (msg.includes('401') || msg.toLowerCase().includes('expired')) {
        clearAccessToken();
        setGoogleNeedsAuth(true);
      }
      setDriveError(msg);
      showToast(msg);
      return { ok: false, message: msg };
    } finally {
      setDriveBusy(false);
    }
  }, [handleImportBackup, requireGoogleToken, showToast]);

  const handleSaveBackupToDrive = useCallback(
    async (filename: string): Promise<{ ok: boolean; message: string }> => {
      const token = await requireGoogleToken();
      if (!token) {
        return { ok: false, message: 'Sign in with Google first to save to Drive.' };
      }
      setDriveBusy(true);
      setDriveError(null);
      try {
        const json = serializePolicyBackup(state);
        const created = await uploadJsonBackupToDrive(filename, json, token);
        setPickedDriveFiles((prev) => [created, ...prev]);
        setState((prev) => ({
          ...prev,
          auditLog: appendAuditLog(
            prev,
            'OWNER',
            'DRIVE_BACKUP_SAVED',
            `Uploaded policy snapshot ${created.name} to Google Drive`
          ),
        }));
        showToast(`Saved ${created.name} to Google Drive`);
        return { ok: true, message: `Saved ${created.name} to Google Drive.` };
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Failed to save backup to Google Drive.';
        if (msg.includes('401') || msg.toLowerCase().includes('expired')) {
          clearAccessToken();
          setGoogleNeedsAuth(true);
        }
        setDriveError(msg);
        showToast(msg);
        return { ok: false, message: msg };
      } finally {
        setDriveBusy(false);
      }
    },
    [requireGoogleToken, showToast, state]
  );

  const handleDeprovision = () => {
    setState((prev) => {
      const cleared: DpcSystemState = {
        ...prev,
        authority: 'unprovisioned',
        policies: prev.policies.map((p) => ({ ...p, actualEnabled: false })),
        vpn: { ...prev.vpn, alwaysOnEnabled: false, lockdownMode: false, status: 'disconnected' },
        auditLog: appendAuditLog(
          prev,
          'OWNER',
          'DEPROVISIONED',
          'Executed clearDeviceOwnerApp(com.hecate.dpc); management authority released'
        ),
      };
      return cleared;
    });
    showToast('Device Owner authority cleared');
  };

  const handleAddCertificate = (alias: string, subject: string, expires: string) => {
    const fpRaw = computeEntryHash(`${alias}|${subject}|${expires}`);
    const fingerprint = fpRaw.match(/.{1,2}/g)?.join(':') ?? fpRaw;
    setState((prev) => ({
      ...prev,
      certificates: [
        {
          id: `cert-${Date.now()}`,
          alias,
          subject,
          fingerprint,
          installedBy: 'OWNER',
          expires,
        },
        ...prev.certificates,
      ],
      auditLog: appendAuditLog(
        prev,
        'OWNER',
        'CA_CERT_INSTALLED',
        `Installed CA cert "${alias}" (${subject})`
      ),
    }));
    showToast(`Installed CA certificate ${alias}`);
  };

  const handleRevokeCertificate = (id: string) => {
    setState((prev) => {
      const target = prev.certificates.find((c) => c.id === id);
      if (!target) return prev;
      return {
        ...prev,
        certificates: prev.certificates.filter((c) => c.id !== id),
        auditLog: appendAuditLog(
          prev,
          'OWNER',
          'CA_CERT_REVOKED',
          `Revoked CA cert "${target.alias}"`
        ),
      };
    });
    showToast('CA certificate revoked');
  };

  const handleUpdateVpn = (patch: Partial<VpnDnsConfig>, auditDetail: string) => {
    setState((prev) => ({
      ...prev,
      vpn: { ...prev.vpn, ...patch, independentOfAi: true },
      auditLog: appendAuditLog(prev, 'VPN_MODULE', 'VPN_CONFIG_UPDATED', auditDetail),
    }));
  };

  const handleSimulateDropRecover = () => {
    setState((prev) => ({
      ...prev,
      vpn: {
        ...prev.vpn,
        status: prev.vpn.alwaysOnEnabled ? 'reconnecting' : 'disconnected',
        lastError: null,
      },
      auditLog: appendAuditLog(
        prev,
        'VPN_MODULE',
        'VPN_RECONNECT_START',
        'Network handoff detected; initiating independent tunnel restore'
      ),
    }));

    window.setTimeout(() => {
      setState((prev) => {
        if (!prev.vpn.alwaysOnEnabled) return prev;
        return {
          ...prev,
          vpn: { ...prev.vpn, status: 'connected', lastError: null },
          auditLog: appendAuditLog(
            prev,
            'VPN_MODULE',
            'VPN_RECONNECTED',
            `Restored ${prev.vpn.protocol} tunnel to ${prev.vpn.endpoint}`
          ),
        };
      });
      showToast('VPN tunnel restored');
    }, 600);
  };

  const handleSimulateTunnelError = () => {
    const errText = `Handshake timeout reaching ${state.vpn.endpoint}. ${
      state.vpn.lockdownMode
        ? 'Lockdown mode is blocking non-VPN traffic.'
        : 'Enable lockdown mode to block fallback traffic.'
    }`;
    setState((prev) => ({
      ...prev,
      vpn: { ...prev.vpn, status: 'error', lastError: errText },
      auditLog: appendAuditLog(prev, 'VPN_MODULE', 'VPN_ERROR', errText),
    }));
  };

  const handleRunScenario = (id: FailureScenarioId) => {
    setState((prev) => runReliabilityScenario(prev, id).nextState);
  };

  const handleRunAllScenarios = () => {
    setState((prev) => {
      let current = prev;
      for (const sc of RELIABILITY_SCENARIOS) {
        current = runReliabilityScenario(current, sc.id).nextState;
      }
      return current;
    });
    showToast('Executed all 9 reliability failure scenarios');
  };

  const handleLaunchApp = (packageName: string) => {
    setState((prev) => {
      const target = prev.installedApps.find((a) => a.packageName === packageName);
      if (!target || target.status === 'suspended') return prev;
      return {
        ...prev,
        installedApps: prev.installedApps.map((app) => {
          if (app.packageName === packageName) return { ...app, status: 'foreground' };
          if (app.status === 'foreground') return { ...app, status: 'running' };
          return app;
        }),
        auditLog: appendAuditLog(
          prev,
          'OWNER',
          'APP_LAUNCHED',
          `Brought ${target.label} (${target.packageName}) to foreground`
        ),
      };
    });
    showToast(`Launched ${packageName}`);
  };

  const handleSendPrompt = async (prompt: string) => {
    const nowTime = formatTimestamp().split(' ')[1] ?? '00:00:00';
    const userMsg: AgentMessage = {
      id: `msg-u-${Date.now()}`,
      role: 'user',
      provider: state.activeProvider,
      text: prompt,
      timestamp: nowTime,
    };
    setMessages((prev) => [...prev, userMsg]);

    if (state.componentHealth.cloudAi === 'offline') {
      setMessages((prev) => [
        ...prev,
        {
          id: `msg-off-${Date.now()}`,
          role: 'model',
          provider: state.activeProvider,
          text: 'Cloud AI link is currently toggled offline in DPC Dashboard. Local enterprise policies, VPN, and Private DNS remain fully enforced.',
          error: true,
          timestamp: nowTime,
        },
      ]);
      return;
    }

    setIsSending(true);
    setAvatarState('thinking');

    const deviceSnapshot = {
      deviceModel: state.deviceModel,
      authority: state.authority,
      knoxLicenseActive: state.knoxLicenseActive,
      multiAgentEnabled: state.multiAgentEnabled,
      policies: state.policies.map((p) => ({
        key: p.key,
        title: p.title,
        desiredEnabled: p.desiredEnabled,
        actualEnabled: p.actualEnabled,
        requiresDeviceOwner: p.requiresDeviceOwner,
        requiresKnox: p.requiresKnox,
      })),
      vpn: {
        alwaysOnEnabled: state.vpn.alwaysOnEnabled,
        lockdownMode: state.vpn.lockdownMode,
        status: state.vpn.status,
        privateDnsMode: state.vpn.privateDnsMode,
        privateDnsHost: state.vpn.privateDnsHost,
      },
      installedApps: state.installedApps
        .filter((a) => a.agentDiscoverable)
        .map((a) => ({
          packageName: a.packageName,
          label: a.label,
          status: a.status,
          uninstallBlocked: a.uninstallBlocked,
        })),
      approvedMemory: state.memory.filter((m) => m.approved).map((m) => m.text),
    };

    try {
      const res = await fetch('/api/agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt,
          provider: state.activeProvider,
          history: messages.slice(-8).map((m) => ({ role: m.role, text: m.text })),
          deviceSnapshot,
          persona: {
            name: state.avatarConfig.name || 'Alder',
            systemPrompt: state.avatarConfig.systemPrompt,
            moodDirective: resolvedContext.moodDirective,
            contextSummary: `Time: ${resolvedContext.timeOfDay}, Weather: ${resolvedContext.weather}, Task: ${state.avatarConfig.task}, Outfit: ${resolvedContext.outfit}, Emotion: ${resolvedContext.emotion}`,
          },
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        reply?: string;
        actions?: { name: string; args: Record<string, unknown> }[];
        error?: string;
      };

      if (!res.ok) {
        setAvatarState('idle');
        setMessages((prev) => [
          ...prev,
          {
            id: `msg-err-${Date.now()}`,
            role: 'model',
            provider: state.activeProvider,
            text: data.error || `Request failed with HTTP ${res.status}.`,
            error: true,
            timestamp: formatTimestamp().split(' ')[1] ?? nowTime,
          },
        ]);
        return;
      }

      const actions = Array.isArray(data.actions) ? data.actions : [];
      const createdProposalIds: string[] = [];

      if (actions.length > 0) {
        setAvatarState('acting');
        let next = state;
        for (const action of actions) {
          if (action.name === 'propose_dpc_policy') {
            const policyKey = String(action.args?.policyKey ?? '');
            const enabled = Boolean(action.args?.enabled);
            const rationale = String(
              action.args?.rationale ?? 'Requested via Hecate AI Launcher.'
            );
            const matched = next.policies.find((p) => p.key === policyKey);
            const label = matched ? matched.title : policyKey;
            const risk =
              policyKey === 'disable_camera' ||
              policyKey === 'disallow_debugging_features' ||
              policyKey === 'disallow_usb_file_transfer'
                ? 'high'
                : 'medium';
            const queued = queuePolicyProposal(next, {
              provider: next.activeProvider,
              actionType: 'policy_toggle',
              targetKey: policyKey,
              targetLabel: label,
              proposedValue: String(enabled),
              rationale,
              risk,
            });
            next = queued.nextState;
            createdProposalIds.push(queued.proposal.id);
          } else if (action.name === 'propose_vpn_dns_change') {
            const targetKey = String(action.args?.targetKey ?? 'privateDnsHost');
            const value = String(action.args?.value ?? '');
            const rationale = String(
              action.args?.rationale ?? 'Requested via Hecate AI Launcher.'
            );
            const label =
              targetKey === 'alwaysOnEnabled'
                ? 'Always-on VPN'
                : targetKey === 'lockdownMode'
                  ? 'VPN lockdown mode'
                  : 'Private DNS (DoT)';
            const queued = queuePolicyProposal(next, {
              provider: next.activeProvider,
              actionType: 'vpn_update',
              targetKey,
              targetLabel: label,
              proposedValue: value,
              rationale,
              risk: targetKey === 'alwaysOnEnabled' && value === 'false' ? 'high' : 'medium',
            });
            next = queued.nextState;
            createdProposalIds.push(queued.proposal.id);
          } else if (action.name === 'propose_app_restriction') {
            const pkg = String(action.args?.packageName ?? '');
            const op = String(action.args?.operation ?? 'suspend');
            const rationale = String(
              action.args?.rationale ?? 'Requested via Hecate AI Launcher.'
            );
            const matchedApp = next.installedApps.find((a) => a.packageName === pkg);
            const queued = queuePolicyProposal(next, {
              provider: next.activeProvider,
              actionType: 'app_restriction',
              targetKey: pkg,
              targetLabel: matchedApp ? `${matchedApp.label} (${pkg})` : pkg,
              proposedValue: op,
              rationale,
              risk: 'medium',
            });
            next = queued.nextState;
            createdProposalIds.push(queued.proposal.id);
          } else if (action.name === 'launch_installed_app') {
            const pkg = String(action.args?.packageName ?? '');
            const matchedApp = next.installedApps.find(
              (a) => a.packageName === pkg && a.agentDiscoverable && a.status !== 'suspended'
            );
            if (matchedApp) {
              next = {
                ...next,
                installedApps: next.installedApps.map((app) => {
                  if (app.packageName === pkg) return { ...app, status: 'foreground' };
                  if (app.status === 'foreground') return { ...app, status: 'running' };
                  return app;
                }),
                auditLog: appendAuditLog(
                  next,
                  'OWNER',
                  'APP_LAUNCHED',
                  `Launcher opened ${matchedApp.label} (${pkg}) via non-privileged intent`
                ),
              };
            }
          }
        }
        setState(next);
      }

      const replyText =
        data.reply ||
        (createdProposalIds.length > 0
          ? `Queued ${createdProposalIds.length} proposal(s) for OWNER authorization.`
          : 'Done.');

      setMessages((prev) => [
        ...prev,
        {
          id: `msg-m-${Date.now()}`,
          role: 'model',
          provider: state.activeProvider,
          text: replyText,
          proposalIds: createdProposalIds.length > 0 ? createdProposalIds : undefined,
          timestamp: formatTimestamp().split(' ')[1] ?? nowTime,
        },
      ]);

      if (state.voiceReplyEnabled) {
        speakText(replyText);
      } else {
        window.setTimeout(() => setAvatarState('idle'), 900);
      }
    } catch (err) {
      setAvatarState('idle');
      setMessages((prev) => [
        ...prev,
        {
          id: `msg-net-${Date.now()}`,
          role: 'model',
          provider: state.activeProvider,
          text: err instanceof Error ? err.message : 'Network error calling /api/agent.',
          error: true,
          timestamp: formatTimestamp().split(' ')[1] ?? nowTime,
        },
      ]);
    } finally {
      setIsSending(false);
    }
  };

  const handleSendDriveFileToAgent = async (picked: PickedDriveFile) => {
    const isTextLike =
      picked.mimeType.startsWith('text/') ||
      picked.mimeType === 'application/json' ||
      /\.(txt|md|json|csv|xml|kt|ts|tsx|log)$/i.test(picked.name);
    let snippet = '';
    if (isTextLike) {
      const token = await getAccessToken();
      if (token) {
        try {
          const blob = await downloadDriveFileAsBlob(picked.id, token);
          const text = await blob.text();
          snippet = `\n\nFile excerpt (${picked.name}):\n\`\`\`\n${text.slice(0, 2400)}\n\`\`\``;
        } catch {
          // Google Docs/Sheets native exports are not plain raw media; fall back to metadata
        }
      }
    }
    await handleSendPrompt(
      `Review this file I selected via Google Drive Picker: "${picked.name}" (${picked.mimeType}, Drive ID: ${picked.id}). Summarize what it is and how it relates to my S25 Ultra / Hecate setup.${snippet}`
    );
  };

  const pendingCount = state.proposals.filter((p) => p.status === 'pending').length;

  return (
    <div className="hecate-ambient-shell min-h-screen text-[#EEF1F6]">
      {/* Sticky Top Header (h-12 = 48px) */}
      <header className="sticky top-0 z-30 flex h-12 items-center justify-between border-b border-white/[0.08] bg-[#07090C]/90 px-4 backdrop-blur-md lg:px-6">
        <div className="flex items-center gap-2.5">
          {/* Geometric crescent brand mark */}
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <circle cx="12" cy="12" r="9.5" stroke="#D4A359" strokeWidth="1.5" />
            <path d="M14.6 6.2A6.2 6.2 0 0 0 14.6 17.8A4.9 4.9 0 0 1 14.6 6.2Z" fill="#D4A359" />
          </svg>
          <span className="font-display text-sm font-semibold tracking-[0.08em] text-[#EEF1F6]">
            HECATE
          </span>
          <span className="hidden font-mono text-[11px] text-[#647082] sm:inline">
            SM-S938U · Local DPC
          </span>
        </div>

        {/* Single primary CTA in header */}
        {pendingCount > 0 ? (
          <button
            type="button"
            onClick={() => setSection('dashboard')}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#D4A359] px-3 text-xs font-semibold text-[#07090C] transition-opacity hover:opacity-90"
          >
            Pending ({pendingCount})
          </button>
        ) : (
          <button
            type="button"
            onClick={handleExportBackup}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.02] px-3 text-xs font-medium text-[#EEF1F6] transition-colors hover:border-[#D4A359]/45 hover:bg-white/[0.05]"
          >
            <Download className="h-3.5 w-3.5 text-[#D4A359]" />
            Backup JSON
          </button>
        )}
      </header>

      <div className="mx-auto flex max-w-[1440px]">
        {/* Desktop Sidebar */}
        <aside className="hidden w-60 shrink-0 border-r border-white/[0.07] bg-[#07090C]/65 lg:block">
          <nav
            aria-label="Primary navigation"
            className="sticky top-12 flex h-[calc(100vh-3rem)] flex-col justify-between p-3"
          >
            <ul className="space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = section === item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => setSection(item.id)}
                      aria-current={active ? 'page' : undefined}
                      className={`relative flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                        active
                          ? 'bg-white/[0.07] text-[#EEF1F6] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)]'
                          : 'text-[#94A0B2] hover:bg-white/[0.04] hover:text-[#EEF1F6]'
                      }`}
                    >
                      {active && (
                        <span
                          aria-hidden="true"
                          className="absolute left-0 top-1.5 bottom-1.5 w-[2.5px] rounded-r-full bg-[#D4A359]"
                        />
                      )}
                      <span className="flex items-center gap-2.5">
                        <Icon
                          className={`h-4 w-4 ${active ? 'text-[#D4A359]' : 'text-[#647082]'}`}
                        />
                        {item.label}
                      </span>
                      {item.id === 'dashboard' && pendingCount > 0 && (
                        <span className="font-mono text-[11px] font-semibold text-[#D4A359]">
                          {pendingCount}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>

            <div className="space-y-3 border-t border-white/[0.07] pt-3">
              {/* Live Alder Avatar Mini-Card */}
              <button
                type="button"
                onClick={() => setSection('agent')}
                className="group flex w-full items-center gap-2.5 rounded-xl border border-white/[0.07] bg-[#0E1117] p-2 text-left transition-colors hover:border-[#D4A359]/40"
              >
                <div className="h-9 w-9 shrink-0 overflow-hidden rounded-full border border-[#34D399]/40 bg-[#050709]">
                  <img
                    src={customImageUrl || AVATAR_URL}
                    alt={state.avatarConfig.name || 'Alder'}
                    className={
                      customImageUrl
                        ? 'h-full w-full object-cover object-top'
                        : 'h-full w-full scale-[1.55] object-cover object-[50%_11%]'
                    }
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium text-[#EEF1F6] group-hover:text-[#D4A359]">
                    {state.avatarConfig.name || 'Alder'}
                  </p>
                  <p className="truncate font-mono text-[10px] text-[#94A0B2]">
                    {state.avatarConfig.voiceName} · {MOOD_LABELS[resolvedContext.mood].label}
                  </p>
                </div>
              </button>

              <div className="px-2 text-[11px] text-[#647082]">
                <p className="font-mono text-[#94A0B2]">OWNER ONLY</p>
                <p className="mt-0.5">No external UEM required</p>
              </div>
            </div>
          </nav>
        </aside>

        {/* Main workspace */}
        <main className="min-w-0 flex-1 px-4 py-6 pb-24 sm:px-6 lg:px-8 lg:pb-12">
          {section === 'dashboard' && (
            <DpcDashboardView
              state={state}
              avatarState={avatarState}
              customImageUrl={customImageUrl}
              googleNeedsAuth={googleNeedsAuth}
              googleUserEmail={googleUser?.email ?? null}
              isGoogleSigningIn={isGoogleSigningIn}
              driveBusy={driveBusy}
              onGoogleSignIn={() => void handleGoogleSignIn()}
              onConfirmSaveBackupToDrive={handleSaveBackupToDrive}
              onRestoreBackupFromDrive={handleRestoreBackupFromDrive}
              onNavigate={setSection}
              onChangeAuthority={handleChangeAuthority}
              onToggleKnoxLicense={handleToggleKnoxLicense}
              onResolveProposal={handleResolveProposal}
              onReconcile={handleReconcile}
              onSimulateDrift={handleSimulateDrift}
              onToggleComponent={handleToggleComponent}
              onExportBackup={handleExportBackup}
              onImportBackup={handleImportBackup}
              onDeprovision={handleDeprovision}
            />
          )}

          {section === 'policies' && (
            <PoliciesView
              state={state}
              onTogglePolicy={handleTogglePolicy}
              onReconcile={handleReconcile}
              onSimulateDrift={handleSimulateDrift}
              onAddCertificate={handleAddCertificate}
              onRevokeCertificate={handleRevokeCertificate}
            />
          )}

          {section === 'security' && <SecurityManagementView />}

          {section === 'vpn' && (
            <VpnDnsView
              state={state}
              onUpdateVpn={handleUpdateVpn}
              onSimulateDropRecover={handleSimulateDropRecover}
              onSimulateTunnelError={handleSimulateTunnelError}
            />
          )}

          {section === 'agent' && (
            <AgentView
              state={state}
              resolvedContext={resolvedContext}
              messages={messages}
              avatarState={avatarState}
              isSending={isSending}
              customGlbUrl={customGlbUrl}
              customImageUrl={customImageUrl}
              customVideoUrl={customVideoUrl}
              customVoiceSampleUrl={customVoiceSampleUrl}
              modelError={modelError}
              audioLevelRef={audioLevelRef}
              onSetAvatarState={setAvatarState}
              onSetAccent={(accent) => setState((prev) => ({ ...prev, avatarAccent: accent }))}
              onSetAvatarModel={(avatarModel) => setState((prev) => ({ ...prev, avatarModel }))}
              onToggleAvatarPaused={(avatarPaused) =>
                setState((prev) => ({ ...prev, avatarPaused }))
              }
              onUpdateAvatarConfig={handleUpdateAvatarConfig}
              onUploadCustomModel={handleUploadCustomModel}
              onRestoreBuiltInModel={handleRestoreBuiltInModel}
              onUploadVoiceSample={handleUploadVoiceSample}
              onClearVoiceSample={handleClearVoiceSample}
              onCustomModelError={setModelError}
              googleNeedsAuth={googleNeedsAuth}
              googleUserEmail={googleUser?.email ?? null}
              isGoogleSigningIn={isGoogleSigningIn}
              driveBusy={driveBusy}
              driveError={driveError}
              pickedDriveFiles={pickedDriveFiles}
              onGoogleSignIn={() => void handleGoogleSignIn()}
              onGoogleLogout={() => void handleGoogleLogout()}
              onPickDriveFiles={() => void handlePickDriveFiles()}
              onPickCustomAvatarFromDrive={() => void handlePickCustomAvatarFromDrive()}
              onLoadPickedFileAsAvatar={(file) => void handleLoadPickedFileAsAvatar(file)}
              onSendDriveFileToAgent={(file) => void handleSendDriveFileToAgent(file)}
              onRemovePickedDriveFile={(id) =>
                setPickedDriveFiles((prev) => prev.filter((f) => f.id !== id))
              }
              onSetProvider={(provider: AiProviderId) =>
                setState((prev) => ({ ...prev, activeProvider: provider }))
              }
              onToggleMultiAgent={(enabled) =>
                setState((prev) => ({ ...prev, multiAgentEnabled: enabled }))
              }
              onToggleVoiceReply={(enabled) =>
                setState((prev) => ({ ...prev, voiceReplyEnabled: enabled }))
              }
              onTestVoice={handleTestVoice}
              onSpeakMessage={(text) => void speakText(text, true)}
              onStopSpeaking={handleStopSpeaking}
              isSynthesizingVoice={isSynthesizingVoice}
              onSendPrompt={handleSendPrompt}
              onNavigate={setSection}
              onAddMemory={(text) =>
                setState((prev) => ({
                  ...prev,
                  memory: [
                    {
                      id: `mem-${Date.now()}`,
                      text,
                      approved: true,
                      createdAt: new Date().toISOString().slice(0, 10),
                    },
                    ...prev.memory,
                  ],
                  auditLog: appendAuditLog(prev, 'OWNER', 'MEMORY_ADDED', text),
                }))
              }
              onToggleMemory={(id, approved) =>
                setState((prev) => ({
                  ...prev,
                  memory: prev.memory.map((m) => (m.id === id ? { ...m, approved } : m)),
                }))
              }
              onRemoveMemory={(id) =>
                setState((prev) => ({
                  ...prev,
                  memory: prev.memory.filter((m) => m.id !== id),
                }))
              }
              onLaunchApp={handleLaunchApp}
              onToggleAppDiscoverable={(packageName, next) =>
                setState((prev) => ({
                  ...prev,
                  installedApps: prev.installedApps.map((a) =>
                    a.packageName === packageName ? { ...a, agentDiscoverable: next } : a
                  ),
                }))
              }
              onToggleAppUninstallBlocked={(packageName, next) =>
                setState((prev) => ({
                  ...prev,
                  installedApps: prev.installedApps.map((a) =>
                    a.packageName === packageName ? { ...a, uninstallBlocked: next } : a
                  ),
                  auditLog: appendAuditLog(
                    prev,
                    'OWNER',
                    'APP_UNINSTALL_POLICY',
                    `${packageName} uninstallBlocked=${next}`
                  ),
                }))
              }
              onToggleAppSuspended={(packageName, suspend) =>
                setState((prev) => ({
                  ...prev,
                  installedApps: prev.installedApps.map((a) =>
                    a.packageName === packageName
                      ? { ...a, status: suspend ? 'suspended' : 'stopped' }
                      : a
                  ),
                  auditLog: appendAuditLog(
                    prev,
                    'OWNER',
                    suspend ? 'APP_SUSPENDED' : 'APP_UNSUSPENDED',
                    packageName
                  ),
                }))
              }
            />
          )}

          {section === 'audit' && <AuditLogsView entries={state.auditLog} />}

          {section === 'reliability' && (
            <ReliabilityView
              state={state}
              onRunScenario={handleRunScenario}
              onRunAll={handleRunAllScenarios}
            />
          )}

          {section === 'android' && <AndroidProjectView />}
        </main>
      </div>

      {/* Mobile Bottom Navigation (h-14 = 56px; header 48px + nav 56px = 104px = 12.3% of 844px) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 grid h-14 grid-cols-5 border-t border-white/[0.08] bg-[#090B0E]/95 backdrop-blur-md lg:hidden"
      >
        {NAV_ITEMS.filter((i) => i.mobile).map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSection(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
                active ? 'text-[#D4A359]' : 'text-[#94A3B8]'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Subtle toast feedback */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-16 right-4 z-40 rounded-lg border border-white/15 bg-[#111419] px-4 py-2.5 text-xs text-[#ECEFF4] shadow-xl lg:bottom-5"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
