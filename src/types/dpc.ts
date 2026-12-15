import type { AvatarQualityPreset } from '../rendering/avatarQuality';

export type DpcSection =
  | 'dashboard'
  | 'policies'
  | 'security'
  | 'vpn'
  | 'agent'
  | 'audit'
  | 'reliability'
  | 'android';

export type ManagementAuthority =
  | 'device_owner'
  | 'profile_owner'
  | 'device_admin'
  | 'unprovisioned';

export type PolicyCategory =
  | 'Authentication'
  | 'Hardware & Capture'
  | 'Apps & Permissions'
  | 'USB & Debug'
  | 'Network & Certs'
  | 'Updates & Logging';

export type PolicyVerificationState =
  | 'enforced'
  | 'disabled'
  | 'drift'
  | 'blocked_authority'
  | 'blocked_knox';

export interface EnterprisePolicy {
  key: string;
  title: string;
  apiMethod: string;
  category: PolicyCategory;
  description: string;
  requiresDeviceOwner: boolean;
  requiresKnox: boolean;
  /** True = enforced by Android OS framework even when DPC process stops. False = active monitoring. */
  systemEnforced: boolean;
  desiredEnabled: boolean;
  actualEnabled: boolean;
}

export interface VpnDnsConfig {
  alwaysOnEnabled: boolean;
  lockdownMode: boolean;
  vpnPackage: string;
  protocol: 'WireGuard' | 'IKEv2/IPsec';
  endpoint: string;
  status: 'connected' | 'reconnecting' | 'disconnected' | 'error';
  lastError: string | null;
  privateDnsMode: 'hostname' | 'opportunistic' | 'off';
  privateDnsHost: string;
  blockTrackers: boolean;
  independentOfAi: true;
}

export interface CaCertificateEntry {
  id: string;
  alias: string;
  subject: string;
  fingerprint: string;
  installedBy: 'OWNER' | 'SYSTEM';
  expires: string;
}

export type AiProviderId = 'gemini' | 'openai' | 'claude' | 'microsoft' | 'muse';

export type AvatarState = 'idle' | 'listening' | 'thinking' | 'acting' | 'speaking';

export type ProposalStatus = 'pending' | 'approved' | 'rejected';

export interface PolicyProposal {
  id: string;
  provider: AiProviderId;
  actionType: 'policy_toggle' | 'vpn_update' | 'app_restriction';
  targetKey: string;
  targetLabel: string;
  proposedValue: string;
  rationale: string;
  risk: 'high' | 'medium' | 'low';
  status: ProposalStatus;
  createdAt: string;
  resolvedAt?: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actor: 'OWNER' | 'AI_PROPOSAL' | 'DPC_BOOT' | 'DPC_RECONCILE' | 'VPN_MODULE' | 'RELIABILITY';
  action: string;
  detail: string;
  prevHash: string;
  hash: string;
}

export interface MemoryItem {
  id: string;
  text: string;
  approved: boolean;
  createdAt: string;
}

export interface InstalledAppEntry {
  packageName: string;
  label: string;
  category: 'System' | 'Communication' | 'Media' | 'Tools' | 'Finance';
  version: string;
  status: 'foreground' | 'running' | 'stopped' | 'suspended';
  uninstallBlocked: boolean;
  agentDiscoverable: boolean;
}

export type FailureScenarioId =
  | 'avatar_terminated'
  | 'launcher_terminated'
  | 'cloud_ai_disconnected'
  | 'internet_lost'
  | 'dpc_process_stopped'
  | 'device_restart'
  | 'background_restricted'
  | 'firmware_update'
  | 'vpn_reconnection';

export interface FailureTestResult {
  id: FailureScenarioId;
  title: string;
  summary: string;
  systemEnforcedSurvived: number;
  systemEnforcedTotal: number;
  activeMonitoringState: 'active' | 'paused_until_wake' | 'resumed_after_unlock';
  vpnState: 'maintained' | 'lockdown_blocking' | 'reconnected' | 'not_enabled';
  passed: boolean;
  testedAt: string;
}

export interface AgentMessage {
  id: string;
  role: 'user' | 'model';
  provider: AiProviderId;
  text: string;
  proposalIds?: string[];
  error?: boolean;
  timestamp: string;
}

export type AvatarMood = 'companion' | 'deep_work' | 'wry' | 'protective';

export type AvatarEmotion = 'calm' | 'focused' | 'amused' | 'vigilant' | 'steadying';

export type AvatarOutfit = 'druidic' | 'rain_cloak' | 'field_tunic' | 'night_armor';

export type TimeOfDaySlot = 'auto' | 'dawn' | 'day' | 'dusk' | 'night';

export type ResolvedTimeOfDay = 'dawn' | 'day' | 'dusk' | 'night';

export type WeatherCondition = 'clear' | 'rain' | 'mist' | 'storm';

export type TaskContext = 'companion' | 'deep_work' | 'security_audit' | 'leisure';

export type GeminiVoiceName = 'Charon' | 'Fenrir' | 'Puck' | 'Kore' | 'Zephyr';

export interface AvatarConfig {
  name: string;
  /** Adaptive PBR renderer quality with explicit Ultra mode on capable GPUs. */
  renderQuality: AvatarQualityPreset;
  archetype: string;
  promptMode: 'full' | 'compact' | 'custom';
  systemPrompt: string;
  autoAdapt: boolean;
  timeOfDay: TimeOfDaySlot;
  weather: WeatherCondition;
  task: TaskContext;
  manualMood: AvatarMood;
  manualEmotion: AvatarEmotion;
  manualOutfit: AvatarOutfit;
  voiceName: GeminiVoiceName;
  voiceStyle: string;
  voiceRate: number;
  customModelName: string | null;
  customModelKind: 'glb' | 'image' | 'video' | null;
  customVoiceSampleName: string | null;
}

export interface DpcSystemState {
  deviceModel: string;
  firmwareLabel: string;
  authority: ManagementAuthority;
  knoxSdkAvailable: boolean;
  knoxLicenseActive: boolean;
  directBootReady: boolean;
  userUnlocked: boolean;
  lastReconciledAt: string;
  lastBootEvent: string;
  policies: EnterprisePolicy[];
  vpn: VpnDnsConfig;
  certificates: CaCertificateEntry[];
  installedApps: InstalledAppEntry[];
  proposals: PolicyProposal[];
  auditLog: AuditLogEntry[];
  memory: MemoryItem[];
  activeProvider: AiProviderId;
  multiAgentEnabled: boolean;
  voiceReplyEnabled: boolean;
  avatarAccent: 'brass' | 'silver' | 'emerald' | 'oxide';
  avatarModel: '3d_relief' | '3d_full' | '3d_bust' | 'portrait_bust' | 'custom_video';
  avatarPaused: boolean;
  avatarConfig: AvatarConfig;
  reliabilityResults: Partial<Record<FailureScenarioId, FailureTestResult>>;
  componentHealth: {
    dpcProcess: 'running' | 'stopped';
    launcherProcess: 'running' | 'stopped';
    avatarEngine: 'running' | 'stopped';
    cloudAi: 'connected' | 'offline';
    internet: 'online' | 'offline';
  };
}
