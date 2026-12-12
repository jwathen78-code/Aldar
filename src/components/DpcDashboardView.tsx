import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CloudUpload,
  Download,
  FolderOpen,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import { AVATAR_ACCENTS, WALLPAPER_URL } from '../data/dpcPresets';
import type {
  AvatarState,
  DpcSection,
  DpcSystemState,
  ManagementAuthority,
  PolicyProposal,
} from '../types/dpc';
import { getPolicyVerificationState, verifyAuditChain } from '../utils/dpcEngine';
import { GoogleSignInButton } from './GoogleSignInButton';
import { HecateAvatar } from './HecateAvatar';
import { ToggleSwitch } from './ToggleSwitch';

interface DpcDashboardViewProps {
  state: DpcSystemState;
  avatarState: AvatarState;
  customImageUrl?: string | null;
  googleNeedsAuth: boolean;
  googleUserEmail: string | null;
  isGoogleSigningIn: boolean;
  driveBusy: boolean;
  onGoogleSignIn: () => void;
  onConfirmSaveBackupToDrive: (filename: string) => Promise<{ ok: boolean; message: string }>;
  onRestoreBackupFromDrive: () => Promise<{ ok: boolean; message: string } | null>;
  onNavigate: (section: DpcSection) => void;
  onChangeAuthority: (authority: ManagementAuthority) => void;
  onToggleKnoxLicense: (active: boolean) => void;
  onResolveProposal: (proposalId: string, decision: 'approved' | 'rejected') => void;
  onReconcile: () => void;
  onSimulateDrift: () => void;
  onToggleComponent: (
    key: keyof DpcSystemState['componentHealth']
  ) => void;
  onExportBackup: () => void;
  onImportBackup: (rawJson: string) => { ok: boolean; message: string };
  onDeprovision: () => void;
}

const AUTHORITY_OPTIONS: { id: ManagementAuthority; label: string }[] = [
  { id: 'device_owner', label: 'Device Owner' },
  { id: 'profile_owner', label: 'Profile Owner' },
  { id: 'device_admin', label: 'Device Admin' },
  { id: 'unprovisioned', label: 'Unprovisioned' },
];

export function DpcDashboardView({
  state,
  avatarState,
  customImageUrl,
  googleNeedsAuth,
  googleUserEmail,
  isGoogleSigningIn,
  driveBusy,
  onGoogleSignIn,
  onConfirmSaveBackupToDrive,
  onRestoreBackupFromDrive,
  onNavigate,
  onChangeAuthority,
  onToggleKnoxLicense,
  onResolveProposal,
  onReconcile,
  onSimulateDrift,
  onToggleComponent,
  onExportBackup,
  onImportBackup,
  onDeprovision,
}: DpcDashboardViewProps) {
  const [clock, setClock] = useState(() =>
    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })
  );
  const [confirmProposal, setConfirmProposal] = useState<PolicyProposal | null>(null);
  const [showRestore, setShowRestore] = useState(false);
  const [restoreText, setRestoreText] = useState('');
  const [restoreFeedback, setRestoreFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [showDeprovisionModal, setShowDeprovisionModal] = useState(false);
  const [driveBackupFilename, setDriveBackupFilename] = useState<string | null>(null);
  const [driveFeedback, setDriveFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => {
      setClock(
        new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })
      );
    }, 15000);
    return () => window.clearInterval(id);
  }, []);

  const accentHex = AVATAR_ACCENTS[state.avatarAccent].hex;
  const pendingProposals = state.proposals.filter((p) => p.status === 'pending');

  const systemPolicies = state.policies.filter((p) => p.systemEnforced);
  const enforcedSystemCount = systemPolicies.filter(
    (p) => getPolicyVerificationState(p, state) === 'enforced'
  ).length;
  const driftCount = state.policies.filter(
    (p) => getPolicyVerificationState(p, state) === 'drift'
  ).length;
  const chainStatus = verifyAuditChain(state.auditLog);
  const foregroundApp = state.installedApps.find((a) => a.status === 'foreground');

  const authorityLabel =
    AUTHORITY_OPTIONS.find((o) => o.id === state.authority)?.label ?? state.authority;

  const handleRestoreSubmit = () => {
    const result = onImportBackup(restoreText);
    setRestoreFeedback(result);
    if (result.ok) {
      setRestoreText('');
    }
  };

  const handleAuthorizeClick = (proposal: PolicyProposal) => {
    if (proposal.risk === 'high') {
      setConfirmProposal(proposal);
    } else {
      onResolveProposal(proposal.id, 'approved');
    }
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-white/[0.08] pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.14em] text-[#94A3B8]">
            {state.deviceModel} · {state.firmwareLabel} · OWNER ONLY
          </p>
          <h1 className="mt-1.5 font-display text-2xl font-semibold tracking-tight text-[#ECEFF4] sm:text-3xl">
            Local DPC Security Dashboard
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-[#94A3B8]">
            Standalone Android Enterprise controller (<span className="font-mono text-xs text-[#CBD5E1]">com.hecate.dpc</span>).
            Policies are registered directly with <span className="font-mono text-xs text-[#CBD5E1]">DevicePolicyManager</span> and operate
            without cloud AI, external UEM, or the launcher process.
          </p>
        </div>

        {/* Authority & Knox interactive simulation controls */}
        <div className="flex flex-col gap-3 sm:items-end">
          <div
            className="grid w-full grid-cols-2 gap-1 rounded-lg border border-white/[0.08] bg-[#111419] p-1 sm:grid-cols-4 lg:inline-flex lg:w-auto"
            role="group"
            aria-label="Android management authority"
          >
            {AUTHORITY_OPTIONS.map((opt) => {
              const active = state.authority === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeAuthority(opt.id)}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#D4A359] text-[#090B0E]'
                      : 'text-[#94A3B8] hover:text-[#ECEFF4]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-3 text-xs text-[#94A3B8]">
            <span>
              Knox SDK: <strong className="font-medium text-[#ECEFF4]">{state.knoxSdkAvailable ? 'Present' : 'Unavailable'}</strong>
              {' · '}License:{' '}
              <strong
                className={`font-medium ${
                  state.knoxLicenseActive ? 'text-[#34D399]' : 'text-[#FBBF24]'
                }`}
              >
                {state.knoxLicenseActive ? 'Active' : 'Inactive'}
              </strong>
            </span>
            <ToggleSwitch
              checked={state.knoxLicenseActive}
              onChange={onToggleKnoxLicense}
              label="Toggle Samsung Knox Enterprise license"
              accentHex={accentHex}
            />
          </div>
        </div>
      </div>

      {/* Unboxed 4-column hairline KPI strip */}
      <div className="grid grid-cols-2 divide-y divide-white/[0.08] border-b border-white/[0.08] pb-6 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
        <div className="py-2 pr-4 lg:py-0">
          <p className="text-xs text-[#94A3B8]">OS-enforced policies</p>
          <p className="mt-1 font-display text-2xl font-semibold tabular-nums text-[#ECEFF4]">
            {enforcedSystemCount}
            <span className="text-base font-normal text-[#64748B]">/{systemPolicies.length}</span>
          </p>
          <p className="mt-1 text-xs">
            {driftCount > 0 ? (
              <span className="text-[#FBBF24]">{driftCount} drift detected</span>
            ) : (
              <span className="text-[#34D399]">Synced · {authorityLabel}</span>
            )}
          </p>
        </div>

        <div className="py-2 pl-4 lg:px-6 lg:py-0">
          <p className="text-xs text-[#94A3B8]">Pending OWNER approvals</p>
          <p className="mt-1 font-display text-2xl font-semibold tabular-nums text-[#ECEFF4]">
            {pendingProposals.length}
          </p>
          <p className="mt-1 text-xs text-[#94A3B8]">
            {pendingProposals.length > 0 ? (
              <span className="text-[#FBBF24]">Awaiting authorization</span>
            ) : (
              'AI bridge idle · proposal-only'
            )}
          </p>
        </div>

        <div className="py-2 pr-4 pt-4 lg:px-6 lg:py-0">
          <p className="text-xs text-[#94A3B8]">Always-on VPN & DNS</p>
          <p className="mt-1 font-display text-2xl font-semibold text-[#ECEFF4]">
            {state.vpn.alwaysOnEnabled
              ? state.vpn.status === 'connected'
                ? 'Active'
                : state.vpn.status === 'error'
                  ? 'Fault'
                  : 'Recovering'
              : 'Disabled'}
          </p>
          <p className="mt-1 truncate font-mono text-xs text-[#94A3B8]">
            {state.vpn.privateDnsMode === 'hostname' ? state.vpn.privateDnsHost : 'DNS: off'}
            {state.vpn.lockdownMode ? ' · Lockdown' : ''}
          </p>
        </div>

        <div className="py-2 pl-4 pt-4 lg:py-0 lg:pl-6">
          <p className="text-xs text-[#94A3B8]">Audit hash chain</p>
          <p className="mt-1 font-display text-2xl font-semibold text-[#ECEFF4]">
            {chainStatus.valid ? 'Verified' : 'Broken'}
          </p>
          <p className="mt-1 text-xs tabular-nums">
            <span className={chainStatus.valid ? 'text-[#34D399]' : 'text-[#F87171]'}>
              {chainStatus.checked} chained entries
            </span>
          </p>
        </div>
      </div>

      {/* Pending OWNER Authorization Queue */}
      {pendingProposals.length > 0 && (
        <section
          aria-label="Pending owner policy proposals"
          className="rounded-xl border border-[#D4A359]/35 bg-[#111419] p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-3">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-[#D4A359]" />
              <h2 className="font-display text-base font-semibold text-[#ECEFF4]">
                Pending OWNER authorization ({pendingProposals.length})
              </h2>
            </div>
            <p className="text-xs text-[#94A3B8]">
              Submitted via <span className="font-mono">IHecateDpcBridge</span> · No change applied until authorized
            </p>
          </div>

          <div className="divide-y divide-white/[0.08]">
            {pendingProposals.map((prop) => (
              <div
                key={prop.id}
                className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-x-2 text-xs text-[#94A3B8]">
                    <span className="font-mono text-[#CBD5E1]">{prop.id}</span>
                    <span>·</span>
                    <span className="uppercase">{prop.provider}</span>
                    <span>·</span>
                    <span
                      className={
                        prop.risk === 'high'
                          ? 'text-[#F87171]'
                          : prop.risk === 'medium'
                            ? 'text-[#FBBF24]'
                            : 'text-[#34D399]'
                      }
                    >
                      {prop.risk} risk
                    </span>
                    <span>·</span>
                    <span className="tabular-nums">{prop.createdAt}</span>
                  </div>
                  <p className="text-sm font-medium text-[#ECEFF4]">
                    {prop.targetLabel}{' '}
                    <span className="font-mono text-xs text-[#D4A359]">→ {prop.proposedValue}</span>
                  </p>
                  <p className="text-xs text-[#94A3B8]">{prop.rationale}</p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onResolveProposal(prop.id, 'rejected')}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/[0.12] px-3 text-xs font-medium text-[#CBD5E1] transition-colors hover:bg-white/[0.05]"
                  >
                    <X className="h-3.5 w-3.5" />
                    Reject
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAuthorizeClick(prop)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#D4A359] px-3.5 text-xs font-semibold text-[#090B0E] transition-opacity hover:opacity-90"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Authorize
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Main 2-column balanced workspace */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Interactive S25 Ultra preview + component isolation controls */}
        <section className="hecate-card flex flex-col gap-5 rounded-2xl p-5 lg:col-span-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-semibold text-[#ECEFF4]">
                Device & process isolation
              </h2>
              <p className="text-xs text-[#94A3B8]">
                Stop optional components to verify OS policy persistence
              </p>
            </div>
            <span className="shrink-0 whitespace-nowrap font-mono text-xs text-[#94A3B8]">
              SM-S938U
            </span>
          </div>

          {/* S25 Ultra Titanium Hardware Frame */}
          <div className="relative mx-auto w-full max-w-[276px] rounded-[30px] bg-gradient-to-b from-[#3d424b] via-[#22262e] to-[#2e333c] p-[3px] shadow-[0_24px_60px_-14px_rgba(0,0,0,0.85)]">
            {/* Subtle hardware side keys */}
            <span aria-hidden="true" className="absolute -right-[2px] top-24 h-12 w-[2px] rounded-r bg-[#4a505c]" />
            <span aria-hidden="true" className="absolute -right-[2px] top-40 h-7 w-[2px] rounded-r bg-[#4a505c]" />
            <div className="relative aspect-[9/16] w-full overflow-hidden rounded-[27px] bg-[#040608] ring-1 ring-inset ring-white/10">
              <img
                src={WALLPAPER_URL}
                alt="Hecate S25 Ultra dark obsidian wallpaper"
                className="h-full w-full object-cover opacity-85"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-b from-[#050608]/75 via-[#050608]/25 to-[#050608]/92"
              />

              {/* Status bar */}
              <div className="absolute inset-x-0 top-0 flex items-center justify-between px-5 pt-3 font-mono text-[11px] text-[#ECEFF4]">
                <span className="tabular-nums">{clock}</span>
                <span className="h-2.5 w-2.5 rounded-full bg-[#090B0E] ring-1 ring-white/15" />
                <span className="text-[10px] text-[#CBD5E1]">
                  {state.componentHealth.internet === 'online' ? '5G' : 'OFFLINE'}
                  {state.vpn.alwaysOnEnabled ? ' · VPN' : ''}
                </span>
              </div>

              {/* Center clock & launcher/avatar status */}
              <div className="absolute inset-x-0 top-12 flex flex-col items-center px-4 text-center">
                <p className="font-display text-4xl font-semibold tracking-tight tabular-nums text-[#ECEFF4]">
                  {clock}
                </p>
                <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.14em] text-[#CBD5E1]">
                  {authorityLabel} · {enforcedSystemCount}/{systemPolicies.length} OS active
                </p>

                <div className="mt-6">
                  {state.componentHealth.launcherProcess === 'stopped' ? (
                    <div className="rounded-lg border border-white/15 bg-[#090B0E]/85 px-4 py-3 text-center">
                      <p className="text-xs font-medium text-[#ECEFF4]">One UI Home fallback</p>
                      <p className="mt-1 text-[11px] text-[#94A3B8]">
                        :launcher stopped · :dpc policies active
                      </p>
                    </div>
                  ) : state.componentHealth.avatarEngine === 'stopped' ? (
                    <div className="rounded-lg border border-white/15 bg-[#090B0E]/85 px-4 py-3 text-center">
                      <p className="text-xs font-medium text-[#FBBF24]">Avatar renderer stopped</p>
                      <p className="mt-1 text-[11px] text-[#94A3B8]">
                        Security & VPN unaffected
                      </p>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onNavigate('agent')}
                      className="group flex flex-col items-center focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#D4A359]"
                      aria-label="Open Hecate AI and Avatar console"
                    >
                      <HecateAvatar
                        state={avatarState}
                        size="md"
                        accentHex={accentHex}
                        model="portrait_bust"
                        customImageUrl={customImageUrl}
                        paused={state.avatarPaused}
                      />
                      <span className="mt-2 font-mono text-[10px] uppercase tracking-[0.14em] text-[#D4A359] transition-opacity group-hover:opacity-100">
                        {state.componentHealth.cloudAi === 'connected'
                          ? `Tap to speak with ${state.avatarConfig.name || 'Alder'}`
                          : 'Cloud AI offline'}
                      </span>
                    </button>
                  )}
                </div>
              </div>

              {/* Bottom phone tray */}
              <div className="absolute inset-x-0 bottom-0 space-y-2 p-4">
                <div className="flex items-center justify-between border-t border-white/15 pt-2.5 text-[11px]">
                  <span className="text-[#94A3B8]">Foreground</span>
                  <span className="truncate font-medium text-[#ECEFF4]">
                    {foregroundApp ? foregroundApp.label : 'Hecate Launcher'}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[#94A3B8]">Local DPC</span>
                  <span
                    className={
                      state.componentHealth.dpcProcess === 'running'
                        ? 'text-[#34D399]'
                        : 'text-[#FBBF24]'
                    }
                  >
                    {state.componentHealth.dpcProcess === 'running'
                      ? 'Running'
                      : 'Stopped (OS enforced)'}
                  </span>
                </div>
                <div className="pt-1.5 flex justify-center">
                  <span aria-hidden="true" className="h-[3px] w-20 rounded-full bg-white/30" />
                </div>
              </div>
            </div>
          </div>

          {/* Independent process toggles */}
          <div className="divide-y divide-white/[0.08] border-t border-white/[0.08] pt-2">
            {(
              [
                {
                  key: 'avatarEngine',
                  label: '3D Avatar renderer',
                  active: state.componentHealth.avatarEngine === 'running',
                  offText: 'Terminated',
                },
                {
                  key: 'launcherProcess',
                  label: ':launcher process',
                  active: state.componentHealth.launcherProcess === 'running',
                  offText: 'One UI fallback',
                },
                {
                  key: 'cloudAi',
                  label: 'Cloud AI link',
                  active: state.componentHealth.cloudAi === 'connected',
                  offText: 'Disconnected',
                },
                {
                  key: 'dpcProcess',
                  label: ':dpc background process',
                  active: state.componentHealth.dpcProcess === 'running',
                  offText: 'Stopped (DPM active)',
                },
              ] as const
            ).map((row) => (
              <div key={row.key} className="flex items-center justify-between py-2">
                <div>
                  <p className="text-xs font-medium text-[#ECEFF4]">{row.label}</p>
                  <p className="text-[11px] text-[#94A3B8]">
                    {row.active ? 'Running normally' : row.offText}
                  </p>
                </div>
                <ToggleSwitch
                  checked={row.active}
                  onChange={() => onToggleComponent(row.key)}
                  label={`Toggle ${row.label}`}
                  accentHex={accentHex}
                />
              </div>
            ))}
          </div>
        </section>

        {/* Right: Boot & Recovery, Storage Split, Backup/Restore & Deprovisioning */}
        <div className="flex flex-col gap-6 lg:col-span-7">
          {/* Direct Boot & Storage Diagnostics */}
          <section className="hecate-card rounded-2xl p-5">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/[0.08] pb-4">
              <div>
                <h2 className="font-display text-base font-semibold text-[#ECEFF4]">
                  Boot, storage & policy reconciliation
                </h2>
                <p className="mt-0.5 text-xs text-[#94A3B8]">
                  Direct Boot pre-unlock split + WorkManager 6-hour verification
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onSimulateDrift}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.12] px-3 text-xs font-medium text-[#CBD5E1] transition-colors hover:bg-white/[0.05]"
                >
                  <AlertTriangle className="h-3.5 w-3.5 text-[#FBBF24]" />
                  Simulate drift
                </button>
                <button
                  type="button"
                  onClick={onReconcile}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#D4A359] px-3 text-xs font-semibold text-[#090B0E] transition-opacity hover:opacity-90"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Reconcile now
                </button>
              </div>
            </div>

            <dl className="mt-4 grid gap-4 sm:grid-cols-2">
              <div className="border-b border-white/[0.06] pb-3">
                <dt className="text-xs text-[#94A3B8]">Last boot lifecycle event</dt>
                <dd className="mt-1 font-mono text-xs text-[#ECEFF4]">{state.lastBootEvent}</dd>
              </div>
              <div className="border-b border-white/[0.06] pb-3">
                <dt className="text-xs text-[#94A3B8]">Last DPM reconciliation</dt>
                <dd className="mt-1 font-mono text-xs tabular-nums text-[#ECEFF4]">
                  {state.lastReconciledAt} ·{' '}
                  <span className={driftCount === 0 ? 'text-[#34D399]' : 'text-[#FBBF24]'}>
                    {driftCount === 0 ? '0 drift' : `${driftCount} drift`}
                  </span>
                </dd>
              </div>
              <div className="border-b border-white/[0.06] pb-3 sm:border-b-0 sm:pb-0">
                <dt className="flex items-center gap-1.5 text-xs text-[#94A3B8]">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#34D399]" />
                  Device-protected storage (Direct Boot)
                </dt>
                <dd className="mt-1 text-xs text-[#CBD5E1]">
                  Minimal flags only: desired lockdown state, boot timestamp, recovery markers. No credentials stored pre-unlock.
                </dd>
              </div>
              <div>
                <dt className="flex items-center gap-1.5 text-xs text-[#94A3B8]">
                  <Lock className="h-3.5 w-3.5 text-[#D4A359]" />
                  Credential-protected storage (AES-256-GCM)
                </dt>
                <dd className="mt-1 text-xs text-[#CBD5E1]">
                  EncryptedSharedPreferences backed by Android Keystore after <span className="font-mono">USER_UNLOCKED</span>. Holds policy map, audit chain, and owner keys.
                </dd>
              </div>
            </dl>
          </section>

          {/* Quick section summary rows */}
          <section className="hecate-card rounded-2xl p-5">
            <h2 className="font-display text-base font-semibold text-[#ECEFF4]">
              Standalone owner verification
            </h2>
            <div className="mt-3 divide-y divide-white/[0.08]">
              <div className="flex items-center justify-between py-3 text-xs">
                <div>
                  <p className="font-medium text-[#ECEFF4]">Enterprise policies & CA certificates</p>
                  <p className="text-[#94A3B8]">
                    {state.policies.length} rules configured · {state.certificates.length} owner CA certs installed
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('policies')}
                  className="font-medium text-[#D4A359] hover:underline"
                >
                  Inspect
                </button>
              </div>
              <div className="flex items-center justify-between py-3 text-xs">
                <div>
                  <p className="font-medium text-[#ECEFF4]">Independent VPN & Private DNS</p>
                  <p className="text-[#94A3B8]">
                    {state.vpn.protocol} · {state.vpn.endpoint} · Independent of AI/launcher
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('vpn')}
                  className="font-medium text-[#D4A359] hover:underline"
                >
                  Configure
                </button>
              </div>
              <div className="flex items-center justify-between py-3 text-xs">
                <div>
                  <p className="font-medium text-[#ECEFF4]">Reliability test matrix (§9)</p>
                  <p className="text-[#94A3B8]">
                    {Object.keys(state.reliabilityResults).length}/9 failure scenarios executed
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('reliability')}
                  className="font-medium text-[#D4A359] hover:underline"
                >
                  Run tests
                </button>
              </div>
              <div className="flex items-center justify-between py-3 text-xs">
                <div>
                  <p className="font-medium text-[#ECEFF4]">Multi-module Android Studio source</p>
                  <p className="text-[#94A3B8]">
                    Separate :dpc, :launcher, and :bridge-contract AIDL modules
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('android')}
                  className="font-medium text-[#D4A359] hover:underline"
                >
                  Browse APKs
                </button>
              </div>
            </div>
          </section>

          {/* Local Backup, Restore & Authorized Deprovisioning */}
          <section className="hecate-card rounded-2xl p-5">
            <h2 className="font-display text-base font-semibold text-[#ECEFF4]">
              Local backup, restore & deprovisioning
            </h2>
            <p className="mt-1 text-xs text-[#94A3B8]">
              Export or restore the local JSON policy snapshot without external cloud servers. Deprovisioning requires explicit OWNER confirmation.
            </p>

            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={onExportBackup}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/[0.12] px-3.5 text-xs font-medium text-[#ECEFF4] transition-colors hover:bg-white/[0.05]"
              >
                <Download className="h-3.5 w-3.5" />
                Export JSON backup
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowRestore((v) => !v);
                  setRestoreFeedback(null);
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/[0.12] px-3.5 text-xs font-medium text-[#ECEFF4] transition-colors hover:bg-white/[0.05]"
              >
                <Upload className="h-3.5 w-3.5" />
                Restore JSON
              </button>
              <button
                type="button"
                disabled={state.authority === 'unprovisioned'}
                onClick={() => setShowDeprovisionModal(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#F87171]/35 px-3.5 text-xs font-medium text-[#F87171] transition-colors hover:bg-[#F87171]/10 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Deprovision Device Owner
              </button>
            </div>

            {/* Optional Google Drive Backup & Picker Restore */}
            <div className="mt-4 flex flex-col gap-3 rounded-xl border border-white/[0.08] bg-[#090B0E] p-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs font-medium text-[#ECEFF4]">
                  Google Drive policy backup (optional)
                </p>
                <p className="mt-0.5 text-[11px] text-[#94A3B8]">
                  {googleNeedsAuth
                    ? 'Sign in with Google to save snapshots to Drive or restore a JSON backup via Google Picker.'
                    : `Connected${googleUserEmail ? ` as ${googleUserEmail}` : ''} · Saving writes only the files you confirm.`}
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
                  <button
                    type="button"
                    disabled={driveBusy}
                    onClick={() => {
                      setDriveFeedback(null);
                      setDriveBackupFilename(
                        `hecate-s25u-dpc-backup-${new Date().toISOString().slice(0, 10)}.json`
                      );
                    }}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#D4A359]/45 bg-[#D4A359]/12 px-3 text-xs font-medium text-[#ECEFF4] hover:bg-[#D4A359]/22 disabled:opacity-50"
                  >
                    <CloudUpload className="h-3.5 w-3.5 text-[#D4A359]" />
                    Save to Drive
                  </button>
                  <button
                    type="button"
                    disabled={driveBusy}
                    onClick={() => {
                      setDriveFeedback(null);
                      void onRestoreBackupFromDrive().then((res) => {
                        if (res) setDriveFeedback(res);
                      });
                    }}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.12] px-3 text-xs font-medium text-[#ECEFF4] hover:bg-white/[0.05] disabled:opacity-50"
                  >
                    <FolderOpen className="h-3.5 w-3.5 text-[#34D399]" />
                    Restore from Drive
                  </button>
                </div>
              )}
            </div>

            {driveFeedback && (
              <p
                className={`mt-2 text-xs ${
                  driveFeedback.ok ? 'text-[#34D399]' : 'text-[#F87171]'
                }`}
              >
                {driveFeedback.message}
              </p>
            )}

            {showRestore && (
              <div className="mt-4 space-y-2.5 border-t border-white/[0.08] pt-4">
                <label htmlFor="dpc-restore-json" className="block text-xs font-medium text-[#CBD5E1]">
                  Paste <span className="font-mono">hecate-dpc-backup-v1</span> JSON
                </label>
                <textarea
                  id="dpc-restore-json"
                  rows={4}
                  value={restoreText}
                  onChange={(e) => setRestoreText(e.target.value)}
                  placeholder='{"schema":"hecate-dpc-backup-v1","policies":[...]}'
                  className="w-full rounded-lg border border-white/[0.12] bg-[#090B0E] p-3 font-mono text-xs text-[#ECEFF4] placeholder:text-[#475569] focus:border-[#D4A359] focus:outline-none"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {restoreFeedback ? (
                    <p
                      className={`text-xs ${
                        restoreFeedback.ok ? 'text-[#34D399]' : 'text-[#F87171]'
                      }`}
                    >
                      {restoreFeedback.message}
                    </p>
                  ) : (
                    <span className="text-xs text-[#64748B]">Validated locally before applying</span>
                  )}
                  <button
                    type="button"
                    onClick={handleRestoreSubmit}
                    className="inline-flex h-8 items-center rounded-lg bg-[#D4A359] px-3 text-xs font-semibold text-[#090B0E]"
                  >
                    Apply backup
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>

      {/* High-risk proposal OWNER confirmation dialog */}
      {confirmProposal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-prop-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-xl border border-white/[0.14] bg-[#111419] p-6 shadow-2xl">
            <p className="font-mono text-xs uppercase tracking-[0.14em] text-[#F87171]">
              OWNER biometric / passcode gate
            </p>
            <h3 id="confirm-prop-title" className="mt-1.5 font-display text-lg font-semibold text-[#ECEFF4]">
              Authorize high-impact policy change?
            </h3>
            <p className="mt-2 text-sm text-[#CBD5E1]">
              {confirmProposal.targetLabel}{' '}
              <span className="font-mono text-xs text-[#D4A359]">
                → {confirmProposal.proposedValue}
              </span>
            </p>
            <p className="mt-1.5 text-xs text-[#94A3B8]">{confirmProposal.rationale}</p>
            <p className="mt-3 text-xs text-[#94A3B8]">
              Proposed by <span className="font-mono uppercase text-[#CBD5E1]">{confirmProposal.provider}</span> · On-device this invokes <span className="font-mono">BiometricPrompt</span> before writing to <span className="font-mono">DevicePolicyManager</span>.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmProposal(null)}
                className="h-9 rounded-lg border border-white/[0.12] px-3.5 text-xs font-medium text-[#CBD5E1] hover:bg-white/[0.05]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onResolveProposal(confirmProposal.id, 'approved');
                  setConfirmProposal(null);
                }}
                className="h-9 rounded-lg bg-[#D4A359] px-4 text-xs font-semibold text-[#090B0E] hover:opacity-90"
              >
                Confirm as OWNER
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Deprovisioning confirmation dialog */}
      {showDeprovisionModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="deprovision-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-xl border border-[#F87171]/35 bg-[#111419] p-6 shadow-2xl">
            <p className="font-mono text-xs uppercase tracking-[0.14em] text-[#F87171]">
              Authorized deprovisioning
            </p>
            <h3 id="deprovision-title" className="mt-1.5 font-display text-lg font-semibold text-[#ECEFF4]">
              Clear Device Owner authority?
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-[#94A3B8]">
              This simulates <span className="font-mono text-[#CBD5E1]">dpm.clearDeviceOwnerApp(&quot;com.hecate.dpc&quot;)</span>.
              Management authority drops to <strong className="text-[#ECEFF4]">Unprovisioned</strong> and all Device Owner restrictions are released. Export a JSON backup first if you plan to re-provision.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowDeprovisionModal(false)}
                className="h-9 rounded-lg border border-white/[0.12] px-3.5 text-xs font-medium text-[#CBD5E1] hover:bg-white/[0.05]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeprovision();
                  setShowDeprovisionModal(false);
                }}
                className="h-9 rounded-lg bg-[#F87171] px-4 text-xs font-semibold text-[#090B0E] hover:opacity-90"
              >
                Deprovision now
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Google Drive upload explicit confirmation dialog */}
      {driveBackupFilename && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="drive-upload-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-xl border border-white/[0.14] bg-[#111419] p-6 shadow-2xl">
            <p className="font-mono text-xs uppercase tracking-[0.14em] text-[#D4A359]">
              Confirm Google Drive write
            </p>
            <h3 id="drive-upload-title" className="mt-1.5 font-display text-lg font-semibold text-[#ECEFF4]">
              Save policy backup to Google Drive?
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-[#94A3B8]">
              This will create a new JSON file in your Google Drive account
              {googleUserEmail ? (
                <>
                  {' '}
                  (<span className="font-mono text-[#CBD5E1]">{googleUserEmail}</span>)
                </>
              ) : null}
              :
            </p>
            <p className="mt-2 rounded-lg border border-white/[0.08] bg-[#090B0E] px-3 py-2 font-mono text-xs text-[#ECEFF4]">
              {driveBackupFilename}
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={driveBusy}
                onClick={() => setDriveBackupFilename(null)}
                className="h-9 rounded-lg border border-white/[0.12] px-3.5 text-xs font-medium text-[#CBD5E1] hover:bg-white/[0.05]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={driveBusy}
                onClick={() => {
                  const fname = driveBackupFilename;
                  void onConfirmSaveBackupToDrive(fname).then((res) => {
                    setDriveFeedback(res);
                    setDriveBackupFilename(null);
                  });
                }}
                className="h-9 rounded-lg bg-[#D4A359] px-4 text-xs font-semibold text-[#090B0E] hover:opacity-90 disabled:opacity-50"
              >
                {driveBusy ? 'Saving…' : 'Confirm upload to Drive'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
