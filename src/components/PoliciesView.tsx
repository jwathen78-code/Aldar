import { useState, type FormEvent } from 'react';
import { AlertTriangle, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { AVATAR_ACCENTS } from '../data/dpcPresets';
import type { DpcSystemState, PolicyCategory, PolicyVerificationState } from '../types/dpc';
import { getPolicyVerificationState } from '../utils/dpcEngine';
import { ToggleSwitch } from './ToggleSwitch';

interface PoliciesViewProps {
  state: DpcSystemState;
  onTogglePolicy: (policyKey: string, nextEnabled: boolean) => void;
  onReconcile: () => void;
  onSimulateDrift: () => void;
  onAddCertificate: (alias: string, subject: string, expires: string) => void;
  onRevokeCertificate: (id: string) => void;
}

const CATEGORIES: ('All' | PolicyCategory)[] = [
  'All',
  'Authentication',
  'Hardware & Capture',
  'Apps & Permissions',
  'USB & Debug',
  'Network & Certs',
  'Updates & Logging',
];

const STATUS_META: Record<PolicyVerificationState, { label: string; colorClass: string }> = {
  enforced: { label: 'Enforced', colorClass: 'text-[#34D399]' },
  disabled: { label: 'Disabled', colorClass: 'text-[#64748B]' },
  drift: { label: 'Drift detected', colorClass: 'text-[#FBBF24]' },
  blocked_authority: { label: 'Requires Device Owner', colorClass: 'text-[#F87171]' },
  blocked_knox: { label: 'Requires Knox license', colorClass: 'text-[#FBBF24]' },
};

export function PoliciesView({
  state,
  onTogglePolicy,
  onReconcile,
  onSimulateDrift,
  onAddCertificate,
  onRevokeCertificate,
}: PoliciesViewProps) {
  const [category, setCategory] = useState<'All' | PolicyCategory>('All');
  const [certAlias, setCertAlias] = useState('');
  const [certSubject, setCertSubject] = useState('');
  const [certExpires, setCertExpires] = useState('2029-12-31');
  const [certError, setCertError] = useState<string | null>(null);
  const [showCertForm, setShowCertForm] = useState(false);

  const accentHex = AVATAR_ACCENTS[state.avatarAccent].hex;
  const visible =
    category === 'All'
      ? state.policies
      : state.policies.filter((p) => p.category === category);

  const handleCertSubmit = (e: FormEvent) => {
    e.preventDefault();
    const alias = certAlias.trim();
    const subject = certSubject.trim();
    if (!alias || !subject) {
      setCertError('Both alias and certificate subject (CN=...) are required.');
      return;
    }
    if (!/^[a-zA-Z0-9._-]+$/.test(alias)) {
      setCertError('Alias may only contain letters, numbers, dots, dashes, and underscores.');
      return;
    }
    onAddCertificate(alias, subject, certExpires || '2029-12-31');
    setCertAlias('');
    setCertSubject('');
    setCertError(null);
    setShowCertForm(false);
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-white/[0.08] pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.14em] text-[#94A3B8]">
            Android Enterprise & Samsung Knox · Section 4
          </p>
          <h1 className="mt-1.5 font-display text-2xl font-semibold tracking-tight text-[#ECEFF4]">
            Enterprise Security Policies
          </h1>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Direct OWNER administration. Policies gated by <span className="font-mono text-xs text-[#CBD5E1]">Device Owner</span> or{' '}
            <span className="font-mono text-xs text-[#CBD5E1]">Knox SDK</span> reflect actual Android authorization checks.
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={onSimulateDrift}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/[0.12] px-3 text-xs font-medium text-[#CBD5E1] transition-colors hover:bg-white/[0.05]"
          >
            <AlertTriangle className="h-3.5 w-3.5 text-[#FBBF24]" />
            Simulate drift
          </button>
          <button
            type="button"
            onClick={onReconcile}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#D4A359] px-3.5 text-xs font-semibold text-[#090B0E] transition-opacity hover:opacity-90"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Reconcile with Android
          </button>
        </div>
      </div>

      {/* Category filter tabs */}
      <div
        className="flex flex-wrap gap-1 border-b border-white/[0.08] pb-3"
        role="tablist"
        aria-label="Policy categories"
      >
        {CATEGORIES.map((cat) => {
          const active = category === cat;
          return (
            <button
              key={cat}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setCategory(cat)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                active
                  ? 'bg-white/[0.10] text-[#ECEFF4]'
                  : 'text-[#94A3B8] hover:text-[#ECEFF4]'
              }`}
            >
              {cat}
            </button>
          );
        })}
      </div>

      {/* Flat hairline policy list */}
      <div className="divide-y divide-white/[0.08] border-b border-white/[0.08]">
        {visible.map((policy) => {
          const vState = getPolicyVerificationState(policy, state);
          const meta = STATUS_META[vState];
          const blocked = vState === 'blocked_authority' || vState === 'blocked_knox';

          return (
            <div
              key={policy.key}
              className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 space-y-1 pr-4">
                <div className="flex flex-wrap items-center gap-x-2 text-sm font-medium text-[#ECEFF4]">
                  <span>{policy.title}</span>
                  <span className="text-xs font-normal text-[#64748B]">·</span>
                  <span className={`text-xs font-medium ${meta.colorClass}`}>{meta.label}</span>
                </div>
                <p className="text-xs text-[#94A3B8]">{policy.description}</p>
                <p className="font-mono text-[11px] text-[#64748B]">
                  {policy.apiMethod} · {policy.systemEnforced ? 'System-enforced' : 'Active monitor'}
                  {policy.requiresDeviceOwner ? ' · Device Owner' : ''}
                  {policy.requiresKnox ? ' · Knox SDK' : ''}
                </p>
              </div>

              <div className="flex shrink-0 items-center justify-between gap-4 sm:justify-end">
                <span className="font-mono text-[11px] text-[#64748B]">
                  {policy.desiredEnabled ? 'desired: ON' : 'desired: OFF'}
                </span>
                <ToggleSwitch
                  checked={policy.desiredEnabled}
                  disabled={blocked}
                  onChange={(next) => onTogglePolicy(policy.key, next)}
                  label={`Toggle ${policy.title}`}
                  accentHex={accentHex}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* CA Certificate Administration */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#ECEFF4]">
              CA certificate administration
            </h2>
            <p className="text-xs text-[#94A3B8]">
              Managed via <span className="font-mono">DPM.installCaCert</span> / <span className="font-mono">uninstallCaCert</span> (OWNER only)
            </p>
          </div>
          <button
            type="button"
            disabled={state.authority === 'unprovisioned'}
            onClick={() => {
              setShowCertForm((v) => !v);
              setCertError(null);
            }}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.12] px-3 text-xs font-medium text-[#ECEFF4] hover:bg-white/[0.05] disabled:opacity-40"
          >
            <Plus className="h-3.5 w-3.5" />
            Install CA cert
          </button>
        </div>

        {showCertForm && (
          <form
            onSubmit={handleCertSubmit}
            className="grid gap-3 rounded-xl border border-white/[0.10] bg-[#111419] p-4 sm:grid-cols-3"
          >
            <div>
              <label htmlFor="cert-alias" className="block text-xs text-[#94A3B8]">
                Alias
              </label>
              <input
                id="cert-alias"
                type="text"
                value={certAlias}
                onChange={(e) => setCertAlias(e.target.value)}
                placeholder="home-lab-ca"
                className="mt-1 h-9 w-full rounded-lg border border-white/[0.12] bg-[#090B0E] px-3 font-mono text-xs text-[#ECEFF4] focus:border-[#D4A359] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="cert-subject" className="block text-xs text-[#94A3B8]">
                Subject DN
              </label>
              <input
                id="cert-subject"
                type="text"
                value={certSubject}
                onChange={(e) => setCertSubject(e.target.value)}
                placeholder="CN=Local Root CA, O=Owner"
                className="mt-1 h-9 w-full rounded-lg border border-white/[0.12] bg-[#090B0E] px-3 font-mono text-xs text-[#ECEFF4] focus:border-[#D4A359] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="cert-expires" className="block text-xs text-[#94A3B8]">
                Expires
              </label>
              <input
                id="cert-expires"
                type="date"
                value={certExpires}
                onChange={(e) => setCertExpires(e.target.value)}
                className="mt-1 h-9 w-full rounded-lg border border-white/[0.12] bg-[#090B0E] px-3 font-mono text-xs text-[#ECEFF4] focus:border-[#D4A359] focus:outline-none"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-3">
              {certError ? (
                <p className="text-xs text-[#F87171]">{certError}</p>
              ) : (
                <span className="text-xs text-[#64748B]">Appends SHA-256 fingerprint to owner audit log</span>
              )}
              <button
                type="submit"
                className="h-8 rounded-lg bg-[#D4A359] px-3.5 text-xs font-semibold text-[#090B0E]"
              >
                Install as OWNER
              </button>
            </div>
          </form>
        )}

        <div className="overflow-x-auto rounded-xl border border-white/[0.08] bg-[#111419]">
          <table className="w-full min-w-[600px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-white/[0.08] text-[#94A3B8]">
                <th className="px-4 py-3 font-medium">Alias</th>
                <th className="px-4 py-3 font-medium">Subject</th>
                <th className="px-4 py-3 font-medium">Fingerprint</th>
                <th className="px-4 py-3 font-medium">Expires</th>
                <th className="px-4 py-3 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {state.certificates.map((cert) => (
                <tr key={cert.id} className="text-[#CBD5E1]">
                  <td className="px-4 py-3 font-mono text-[#ECEFF4]">{cert.alias}</td>
                  <td className="px-4 py-3">{cert.subject}</td>
                  <td className="px-4 py-3 font-mono text-[#94A3B8]">{cert.fingerprint}</td>
                  <td className="px-4 py-3 font-mono tabular-nums text-[#94A3B8]">{cert.expires}</td>
                  <td className="px-4 py-3 text-right">
                    {cert.installedBy === 'OWNER' ? (
                      <button
                        type="button"
                        onClick={() => onRevokeCertificate(cert.id)}
                        className="inline-flex items-center gap-1 text-xs text-[#F87171] hover:underline"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Revoke
                      </button>
                    ) : (
                      <span className="text-[#64748B]">System</span>
                    )}
                  </td>
                </tr>
              ))}
              {state.certificates.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-[#64748B]">
                    No owner-installed CA certificates.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
