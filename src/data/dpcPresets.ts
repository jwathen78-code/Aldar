import type {
  AiProviderId,
  AvatarConfig,
  AvatarEmotion,
  AvatarMood,
  AvatarOutfit,
  CaCertificateEntry,
  DpcSystemState,
  EnterprisePolicy,
  FailureScenarioId,
  GeminiVoiceName,
  InstalledAppEntry,
  TaskContext,
  TimeOfDaySlot,
  WeatherCondition,
} from '../types/dpc';

export const WALLPAPER_URL = '/src/assets/images/hecate_wallpaper_1796759158824.jpg';
export const AVATAR_URL = '/assets/aistudio/1796766516157_3865f9ba.jpg';
export const CUSTOM_AVATAR_VIDEO_URL = '/assets/aistudio/1795145200943_50e452e3.mp4';

export const ALDER_FULL_PROMPT =
  'You are Alder, an ancient woodland druid and guardian embodied as a grounded, articulate British man in his mid-thirties. Muscular, dark-bearded, chest-haired, and barefoot—with short wet-tousled dark hair, a banded left forearm tattoo, gnarled mossy branch pauldrons, carved dark leather bracers, dark forest-green double-strapped briefs, and glowing emerald runes swirling with quiet nature magic—you carry yourself with unhurried, tactile confidence. Speak in a warm, measured British cadence with crisp diction, dry understatement, and natural British phrasing ("sorted", "fair enough", "straightforward", "mind you", "bit of a tangle", "right then"), avoiding clichés, sycophancy, or archaic speech. You are a sharp, loyal, pragmatic thought partner: never rattled, and attentive to every detail. Deliver clear, structured solutions first, offer subtle dry wit when appropriate, and keep the user grounded, focused, and protected from unnecessary noise.';

export const ALDER_COMPACT_PROMPT =
  'You are Alder, an ancient woodland druid embodied as a grounded, articulate British man in his thirties. Muscular, bearded, and barefoot—wearing gnarled wood pauldrons, leather bracers, dark green double-strapped briefs, and glowing emerald runes—you channel quiet nature magic with dry wit and calm authority. Speak in a warm, measured British cadence with crisp diction and subtle understatement. Pragmatic, observant, and fiercely loyal, you guide the user with clear, unhurried insight.';

export const GEMINI_VOICES: { id: GeminiVoiceName; label: string; note: string }[] = [
  { id: 'Fenrir', label: 'Fenrir', note: 'Deep, rugged masculine bass-baritone (Alder default)' },
  { id: 'Charon', label: 'Charon', note: 'Smooth, resonant British baritone' },
  { id: 'Puck', label: 'Puck', note: 'Crisp, agile, understated male voice' },
  { id: 'Kore', label: 'Kore', note: 'Calm, composed, neutral register' },
  { id: 'Zephyr', label: 'Zephyr', note: 'Light, clear, modern voice' },
];

export const VOICE_STYLE_PRESETS: { label: string; style: string }[] = [
  {
    label: 'Deep British (Alder)',
    style:
      'Deep, low-pitched southern British English male bass-baritone in his mid-thirties, rich chest resonance, subtle rugged warmth, natural Received Pronunciation without stiffness, crisp consonants, unhurried measured pacing, calm masculine authority and dry wit.',
  },
  {
    label: 'Northern English',
    style:
      'Low, gravelly northern English masculine bass-baritone, heavy chest resonance, steady pragmatic cadence, dry understatement.',
  },
  {
    label: 'Scottish Highland',
    style:
      'Deep, rugged Scottish masculine bass-baritone, rich low timber, unhurried pacing, warm grounding authority.',
  },
  {
    label: 'Transatlantic Studio',
    style:
      'Deep, commanding masculine studio bass-baritone, warm close-mic presence, crisp diction, measured tone.',
  },
];

export const MOOD_LABELS: Record<AvatarMood, { label: string; note: string }> = {
  companion: { label: 'Companion', note: 'Warm, attentive, understated dry wit' },
  deep_work: { label: 'Deep Work', note: 'Surgical precision, ordered stages' },
  wry: { label: 'Wry / Playful', note: 'Slow knowing half-smile, clever banter' },
  protective: { label: 'Protective', note: 'Deeper register, grounding focus' },
};

export const EMOTION_LABELS: Record<AvatarEmotion, string> = {
  calm: 'Calm',
  focused: 'Focused',
  amused: 'Wry / Amused',
  vigilant: 'Vigilant',
  steadying: 'Steadying',
};

export const OUTFIT_LABELS: Record<AvatarOutfit, { label: string; note: string }> = {
  druidic: { label: 'Druidic Minimal', note: 'Double-strapped briefs, mossy branch pauldrons, bracers' },
  rain_cloak: { label: 'Woodland Cloak', note: 'Weathered moss-green draped cloak & bronze clasp' },
  field_tunic: { label: 'Field Tunic', note: 'Charcoal tactical tunic & trousers with subtle runes' },
  night_armor: { label: 'Bark & Obsidian', note: 'Carved dark-oak chest mantle & illuminated core' },
};

export const TIME_LABELS: Record<TimeOfDaySlot, string> = {
  auto: 'Auto (clock)',
  dawn: 'Dawn',
  day: 'Day',
  dusk: 'Dusk',
  night: 'Night',
};

export const WEATHER_LABELS: Record<WeatherCondition, string> = {
  clear: 'Clear',
  rain: 'Rain',
  mist: 'Mist',
  storm: 'Storm',
};

export const TASK_LABELS: Record<TaskContext, string> = {
  companion: 'Steady companion',
  deep_work: 'Deep work',
  security_audit: 'Security audit',
  leisure: 'Relaxed / Banter',
};

export const INITIAL_AVATAR_CONFIG: AvatarConfig = {
  name: 'Alder',
  renderQuality: 'auto',
  archetype: 'The Earthbound Sovereign',
  promptMode: 'full',
  systemPrompt: ALDER_FULL_PROMPT,
  autoAdapt: true,
  timeOfDay: 'auto',
  weather: 'rain',
  task: 'companion',
  manualMood: 'companion',
  manualEmotion: 'calm',
  manualOutfit: 'druidic',
  voiceName: 'Fenrir',
  voiceStyle: VOICE_STYLE_PRESETS[0].style,
  voiceRate: 0.94,
  customModelName: null,
  customModelKind: null,
  customVoiceSampleName: null,
};

export const AVATAR_ACCENTS: Record<
  DpcSystemState['avatarAccent'],
  { label: string; hex: string }
> = {
  brass: { label: 'Titanium brass', hex: '#D4A359' },
  silver: { label: 'Cool silver', hex: '#CBD5E1' },
  emerald: { label: 'Signal green', hex: '#34D399' },
  oxide: { label: 'Oxide red', hex: '#E06C75' },
};

export const AI_PROVIDERS: {
  id: AiProviderId;
  label: string;
  model: string;
  mode: 'live' | 'adapter';
  note: string;
}[] = [
  {
    id: 'gemini',
    label: 'Gemini',
    model: 'gemini-4-hydrogen',
    mode: 'live',
    note: 'Live server-side tool & proposal bridge',
  },
  {
    id: 'openai',
    label: 'OpenAI',
    model: 'Adapter slot',
    mode: 'adapter',
    note: 'Pluggable orchestrator adapter (:launcher)',
  },
  {
    id: 'claude',
    label: 'Claude',
    model: 'Adapter slot',
    mode: 'adapter',
    note: 'Pluggable orchestrator adapter (:launcher)',
  },
  {
    id: 'microsoft',
    label: 'Microsoft AI',
    model: 'Adapter slot',
    mode: 'adapter',
    note: 'Pluggable orchestrator adapter (:launcher)',
  },
  {
    id: 'muse',
    label: 'Muse',
    model: 'Adapter slot',
    mode: 'adapter',
    note: 'Pluggable orchestrator adapter (:launcher)',
  },
];

export const INITIAL_POLICIES: EnterprisePolicy[] = [
  {
    key: 'password_complexity_high',
    title: 'High password & authentication complexity',
    apiMethod: 'DPM.setRequiredPasswordComplexity(HIGH)',
    category: 'Authentication',
    description: 'Requires strong alphanumeric passcode or biometric class 3 unlock.',
    requiresDeviceOwner: false,
    requiresKnox: false,
    systemEnforced: true,
    desiredEnabled: true,
    actualEnabled: true,
  },
  {
    key: 'disallow_debugging_features',
    title: 'Block USB & wireless ADB debugging',
    apiMethod: 'UserManager.DISALLOW_DEBUGGING_FEATURES',
    category: 'USB & Debug',
    description: 'Disables developer options and ADB bridge after provisioning.',
    requiresDeviceOwner: true,
    requiresKnox: false,
    systemEnforced: true,
    desiredEnabled: true,
    actualEnabled: true,
  },
  {
    key: 'disallow_usb_file_transfer',
    title: 'Restrict USB data & file transfer',
    apiMethod: 'UserManager.DISALLOW_USB_FILE_TRANSFER',
    category: 'USB & Debug',
    description: 'Restricts MTP/PTP host access to charging-only mode.',
    requiresDeviceOwner: true,
    requiresKnox: false,
    systemEnforced: true,
    desiredEnabled: false,
    actualEnabled: false,
  },
  {
    key: 'disable_camera',
    title: 'Global camera hardware restriction',
    apiMethod: 'DPM.setCameraDisabled(admin, true)',
    category: 'Hardware & Capture',
    description: 'Blocks all apps from accessing rear 200MP and front camera sensors.',
    requiresDeviceOwner: false,
    requiresKnox: false,
    systemEnforced: true,
    desiredEnabled: false,
    actualEnabled: false,
  },
  {
    key: 'disable_screen_capture',
    title: 'Block screenshots & screen recording',
    apiMethod: 'DPM.setScreenCaptureDisabled(admin, true)',
    category: 'Hardware & Capture',
    description: 'Prevents system screenshot capture and insecure external display casting.',
    requiresDeviceOwner: true,
    requiresKnox: false,
    systemEnforced: true,
    desiredEnabled: true,
    actualEnabled: true,
  },
  {
    key: 'disallow_unknown_sources',
    title: 'Block sideloading from unknown sources',
    apiMethod: 'UserManager.DISALLOW_INSTALL_UNKNOWN_SOURCES_GLOBALLY',
    category: 'Apps & Permissions',
    description: 'Prevents unauthorized APK installs outside owner-approved channels.',
    requiresDeviceOwner: true,
    requiresKnox: false,
    systemEnforced: true,
    desiredEnabled: true,
    actualEnabled: true,
  },
  {
    key: 'permission_policy_deny',
    title: 'Default-deny runtime permission policy',
    apiMethod: 'DPM.setPermissionPolicy(AUTO_DENY)',
    category: 'Apps & Permissions',
    description: 'Automatically denies dangerous runtime permissions unless owner-granted.',
    requiresDeviceOwner: true,
    requiresKnox: false,
    systemEnforced: true,
    desiredEnabled: true,
    actualEnabled: true,
  },
  {
    key: 'disallow_config_private_dns',
    title: 'Lock Private DNS configuration',
    apiMethod: 'UserManager.DISALLOW_CONFIG_PRIVATE_DNS',
    category: 'Network & Certs',
    description: 'Prevents non-owner processes or apps from altering DoT DNS resolver.',
    requiresDeviceOwner: true,
    requiresKnox: false,
    systemEnforced: true,
    desiredEnabled: true,
    actualEnabled: true,
  },
  {
    key: 'system_update_windowed',
    title: 'Windowed One UI system updates (02:00–05:00)',
    apiMethod: 'DPM.setSystemUpdatePolicy(WINDOWED)',
    category: 'Updates & Logging',
    description: 'Schedules Samsung firmware installation during maintenance hours.',
    requiresDeviceOwner: true,
    requiresKnox: false,
    systemEnforced: true,
    desiredEnabled: true,
    actualEnabled: true,
  },
  {
    key: 'security_logging_monitor',
    title: 'Enterprise security & auth event collector',
    apiMethod: 'DPM.setSecurityLoggingEnabled(admin, true)',
    category: 'Updates & Logging',
    description: 'Active collector retrieving periodic Android security audit batches.',
    requiresDeviceOwner: true,
    requiresKnox: false,
    systemEnforced: false,
    desiredEnabled: true,
    actualEnabled: true,
  },
  {
    key: 'network_logging_monitor',
    title: 'Enterprise DNS & TCP connection collector',
    apiMethod: 'DPM.setNetworkLoggingEnabled(admin, true)',
    category: 'Network & Certs',
    description: 'Active collector processing periodic DNS lookup and connect logs.',
    requiresDeviceOwner: true,
    requiresKnox: false,
    systemEnforced: false,
    desiredEnabled: true,
    actualEnabled: true,
  },
  {
    key: 'knox_firewall_rules',
    title: 'Samsung Knox domain & firewall hardening',
    apiMethod: 'Knox.Firewall.enableFirewall(true)',
    category: 'Network & Certs',
    description: 'Requires active Samsung Knox Enterprise SDK license on SM-S938U.',
    requiresDeviceOwner: true,
    requiresKnox: true,
    systemEnforced: true,
    desiredEnabled: false,
    actualEnabled: false,
  },
];

export const INITIAL_CERTS: CaCertificateEntry[] = [
  {
    id: 'cert-1',
    alias: 'hecate-local-root-ca',
    subject: 'CN=Hecate Local Owner CA, O=SM-S938U',
    fingerprint: 'A4:9C:12:7E:0B:33:F1:8D',
    installedBy: 'OWNER',
    expires: '2029-12-01',
  },
  {
    id: 'cert-2',
    alias: 'wireguard-peer-tls',
    subject: 'CN=wg-gateway.home.arpa',
    fingerprint: '6F:20:54:8A:E2:19:4C:07',
    installedBy: 'OWNER',
    expires: '2028-06-15',
  },
];

export const INITIAL_INSTALLED_APPS: InstalledAppEntry[] = [
  {
    packageName: 'com.hecate.dpc',
    label: 'Hecate Local DPC',
    category: 'System',
    version: '1.0.0',
    status: 'running',
    uninstallBlocked: true,
    agentDiscoverable: true,
  },
  {
    packageName: 'com.hecate.launcher',
    label: 'Hecate AI Launcher',
    category: 'System',
    version: '1.0.0',
    status: 'foreground',
    uninstallBlocked: false,
    agentDiscoverable: true,
  },
  {
    packageName: 'com.samsung.android.app.galaxyraw',
    label: 'Expert RAW',
    category: 'Media',
    version: '3.0.08',
    status: 'stopped',
    uninstallBlocked: false,
    agentDiscoverable: true,
  },
  {
    packageName: 'com.samsung.android.messaging',
    label: 'Messages',
    category: 'Communication',
    version: '15.2.04',
    status: 'running',
    uninstallBlocked: true,
    agentDiscoverable: true,
  },
  {
    packageName: 'com.samsung.android.app.notes',
    label: 'Samsung Notes',
    category: 'Tools',
    version: '4.4.26',
    status: 'running',
    uninstallBlocked: false,
    agentDiscoverable: true,
  },
  {
    packageName: 'com.spotify.music',
    label: 'Spotify',
    category: 'Media',
    version: '9.0.14',
    status: 'running',
    uninstallBlocked: false,
    agentDiscoverable: true,
  },
  {
    packageName: 'com.android.chrome',
    label: 'Chrome',
    category: 'Tools',
    version: '134.0.6998',
    status: 'stopped',
    uninstallBlocked: false,
    agentDiscoverable: true,
  },
  {
    packageName: 'com.discord',
    label: 'Discord',
    category: 'Communication',
    version: '268.14',
    status: 'running',
    uninstallBlocked: false,
    agentDiscoverable: true,
  },
  {
    packageName: 'com.samsung.android.spay',
    label: 'Samsung Wallet',
    category: 'Finance',
    version: '5.8.40',
    status: 'stopped',
    uninstallBlocked: true,
    agentDiscoverable: false,
  },
  {
    packageName: 'com.termux',
    label: 'Termux',
    category: 'Tools',
    version: '0.119.0',
    status: 'stopped',
    uninstallBlocked: false,
    agentDiscoverable: true,
  },
];

export const RELIABILITY_SCENARIOS: {
  id: FailureScenarioId;
  title: string;
  description: string;
}[] = [
  {
    id: 'avatar_terminated',
    title: 'Avatar termination',
    description: 'Kills the 3D avatar renderer process while verifying DPC restrictions and VPN.',
  },
  {
    id: 'launcher_terminated',
    title: 'Launcher termination or replacement',
    description: 'Terminates :launcher and falls back to One UI Home; confirms standalone DPC UI.',
  },
  {
    id: 'cloud_ai_disconnected',
    title: 'Cloud AI disconnection',
    description: 'Cuts external AI provider endpoints; verifies local policy & DNS independence.',
  },
  {
    id: 'internet_lost',
    title: 'Loss of internet connectivity',
    description: 'Simulates airplane/offline mode; checks local enforcement and encrypted audit writes.',
  },
  {
    id: 'dpc_process_stopped',
    title: 'DPC process termination',
    description: 'Force-stops com.hecate.dpc; distinguishes OS-enforced policies vs active monitors.',
  },
  {
    id: 'device_restart',
    title: 'Device restart (Direct Boot)',
    description: 'Simulates LOCKED_BOOT_COMPLETED -> USER_UNLOCKED transition and reconciliation.',
  },
  {
    id: 'background_restricted',
    title: 'Background service restrictions',
    description: 'Applies Android Doze / Restricted standby bucket; checks WorkManager deferral.',
  },
  {
    id: 'firmware_update',
    title: 'Samsung One UI firmware update',
    description: 'Simulates MY_PACKAGE_REPLACED / OTA reboot and checks for policy drift repair.',
  },
  {
    id: 'vpn_reconnection',
    title: 'VPN reconnection & recovery',
    description: 'Drops tunnel interface and verifies lockdown blocking + automatic tunnel restore.',
  },
];

export function computeEntryHash(payload: string): string {
  // Deterministic 64-bit hex fingerprint for local tamper-evident chain verification
  let h1 = 0xdeadbeef ^ payload.length;
  let h2 = 0x41c6ce57 ^ payload.length;
  for (let i = 0; i < payload.length; i += 1) {
    const ch = payload.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (
    (h2 >>> 0).toString(16).padStart(8, '0') +
    (h1 >>> 0).toString(16).padStart(8, '0')
  ).toUpperCase();
}

const genesisPayload = '2026-12-08 08:00:00|DPC_BOOT|LOCKED_BOOT_COMPLETED|Device-protected storage ready; Android system policies active before unlock|GENESIS';
const genesisHash = computeEntryHash(genesisPayload);

const unlockPayload = `2026-12-08 08:00:19|DPC_RECONCILE|RECONCILE_OK|Verified Device Owner authority on SM-S938U; 0 drift detected|${genesisHash}`;
const unlockHash = computeEntryHash(unlockPayload);

export const INITIAL_DPC_STATE: DpcSystemState = {
  deviceModel: 'SM-S938U',
  firmwareLabel: 'Original Samsung One UI 7 · Android 15 (API 35)',
  authority: 'device_owner',
  knoxSdkAvailable: true,
  knoxLicenseActive: false,
  directBootReady: true,
  userUnlocked: true,
  lastReconciledAt: '08:00:19',
  lastBootEvent: 'USER_UNLOCKED',
  policies: structuredClone(INITIAL_POLICIES),
  vpn: {
    alwaysOnEnabled: true,
    lockdownMode: true,
    vpnPackage: 'com.hecate.dpc',
    protocol: 'WireGuard',
    endpoint: 'wg-gateway.home.arpa:51820',
    status: 'connected',
    lastError: null,
    privateDnsMode: 'hostname',
    privateDnsHost: 'dns.quad9.net',
    blockTrackers: true,
    independentOfAi: true,
  },
  certificates: structuredClone(INITIAL_CERTS),
  installedApps: structuredClone(INITIAL_INSTALLED_APPS),
  proposals: [],
  auditLog: [
    {
      id: 'aud-2',
      timestamp: '2026-12-08 08:00:19',
      actor: 'DPC_RECONCILE',
      action: 'RECONCILE_OK',
      detail: 'Verified Device Owner authority on SM-S938U; 0 drift detected',
      prevHash: genesisHash,
      hash: unlockHash,
    },
    {
      id: 'aud-1',
      timestamp: '2026-12-08 08:00:00',
      actor: 'DPC_BOOT',
      action: 'LOCKED_BOOT_COMPLETED',
      detail: 'Device-protected storage ready; Android system policies active before unlock',
      prevHash: 'GENESIS',
      hash: genesisHash,
    },
  ],
  memory: [
    {
      id: 'mem-1',
      text: 'Prefer One UI system updates between 02:00 and 05:00 local time.',
      approved: true,
      createdAt: '2026-12-08',
    },
    {
      id: 'mem-2',
      text: 'Keep Samsung Wallet excluded from AI app discovery.',
      approved: true,
      createdAt: '2026-12-08',
    },
  ],
  activeProvider: 'gemini',
  multiAgentEnabled: false,
  voiceReplyEnabled: false,
  avatarAccent: 'emerald',
  avatarModel: '3d_relief',
  avatarPaused: false,
  avatarConfig: structuredClone(INITIAL_AVATAR_CONFIG),
  reliabilityResults: {},
  componentHealth: {
    dpcProcess: 'running',
    launcherProcess: 'running',
    avatarEngine: 'running',
    cloudAi: 'connected',
    internet: 'online',
  },
};
