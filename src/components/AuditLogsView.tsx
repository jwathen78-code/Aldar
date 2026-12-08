import { useState } from 'react';
import { Download, Search, ShieldAlert, ShieldCheck } from 'lucide-react';
import type { AuditLogEntry } from '../types/dpc';
import { verifyAuditChain } from '../utils/dpcEngine';

interface AuditLogsViewProps {
  entries: AuditLogEntry[];
}

const ACTORS: ('All' | AuditLogEntry['actor'])[] = [
  'All',
  'OWNER',
  'AI_PROPOSAL',
  'DPC_RECONCILE',
  'DPC_BOOT',
  'VPN_MODULE',
  'RELIABILITY',
];

export function AuditLogsView({ entries }: AuditLogsViewProps) {
  const [actorFilter, setActorFilter] = useState<'All' | AuditLogEntry['actor']>('All');
  const [query, setQuery] = useState('');
  const [verifiedSnapshot, setVerifiedSnapshot] = useState<{
    valid: boolean;
    checked: number;
    brokenId: string | null;
  } | null>(null);

  const liveChain = verifyAuditChain(entries);
  const shownStatus = verifiedSnapshot ?? liveChain;

  const filtered = entries.filter((entry) => {
    if (actorFilter !== 'All' && entry.actor !== actorFilter) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      entry.action.toLowerCase().includes(q) ||
      entry.detail.toLowerCase().includes(q) ||
      entry.hash.toLowerCase().includes(q)
    );
  });

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(entries, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hecate-dpc-audit-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-white/[0.08] pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.14em] text-[#94A3B8]">
            Tamper-Evident Local Ledger · Sections 6 & 8
          </p>
          <h1 className="mt-1.5 font-display text-2xl font-semibold tracking-tight text-[#ECEFF4]">
            Owner Audit History
          </h1>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Hash-chained locally in credential-protected storage. Every AI proposal, OWNER decision, drift reconciliation, and reliability test is recorded.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setVerifiedSnapshot(verifyAuditChain(entries))}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#D4A359] px-3.5 text-xs font-semibold text-[#090B0E] hover:opacity-90"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            Verify hash chain
          </button>
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/[0.12] px-3 text-xs font-medium text-[#ECEFF4] hover:bg-white/[0.05]"
          >
            <Download className="h-3.5 w-3.5" />
            Export JSON
          </button>
        </div>
      </div>

      {/* Verification banner */}
      <div
        className={`flex items-center gap-2.5 rounded-xl border px-4 py-3 text-xs ${
          shownStatus.valid
            ? 'border-[#34D399]/30 bg-[#34D399]/10 text-[#A7F3D0]'
            : 'border-[#F87171]/40 bg-[#F87171]/10 text-[#FECACA]'
        }`}
      >
        {shownStatus.valid ? (
          <ShieldCheck className="h-4 w-4 shrink-0 text-[#34D399]" />
        ) : (
          <ShieldAlert className="h-4 w-4 shrink-0 text-[#F87171]" />
        )}
        <span className="tabular-nums">
          {shownStatus.valid
            ? `Verified (${shownStatus.checked} entries linked cleanly from GENESIS to HEAD).`
            : `Integrity fault detected at entry ${shownStatus.brokenId}.`}
        </span>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-1" role="tablist" aria-label="Audit actors">
          {ACTORS.map((actor) => (
            <button
              key={actor}
              type="button"
              role="tab"
              aria-selected={actorFilter === actor}
              onClick={() => setActorFilter(actor)}
              className={`rounded-md px-2.5 py-1.5 font-mono text-[11px] transition-colors ${
                actorFilter === actor
                  ? 'bg-white/[0.12] text-[#ECEFF4]'
                  : 'text-[#94A3B8] hover:text-[#ECEFF4]'
              }`}
            >
              {actor}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-64">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#64748B]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search action, detail, hash…"
            aria-label="Search audit log"
            className="h-8 w-full rounded-lg border border-white/[0.12] bg-[#111419] pl-8 pr-3 text-xs text-[#ECEFF4] placeholder:text-[#475569] focus:border-[#D4A359] focus:outline-none"
          />
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-xl border border-white/[0.08] bg-[#111419]">
        <table className="w-full min-w-[720px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-white/[0.08] text-[#94A3B8]">
              <th className="px-4 py-3 font-medium">Timestamp</th>
              <th className="px-4 py-3 font-medium">Actor</th>
              <th className="px-4 py-3 font-medium">Action</th>
              <th className="px-4 py-3 font-medium">Detail</th>
              <th className="px-4 py-3 font-medium">Hash chain</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.06]">
            {filtered.map((entry) => (
              <tr key={entry.id} className="align-top text-[#CBD5E1]">
                <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] tabular-nums text-[#94A3B8]">
                  {entry.timestamp}
                </td>
                <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-[#D4A359]">
                  {entry.actor}
                </td>
                <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-[#ECEFF4]">
                  {entry.action}
                </td>
                <td className="px-4 py-3 text-xs text-[#CBD5E1]">{entry.detail}</td>
                <td className="whitespace-nowrap px-4 py-3 font-mono text-[10px] text-[#64748B]">
                  {entry.prevHash === 'GENESIS' ? 'GENESIS' : entry.prevHash.slice(0, 6)} →{' '}
                  <span className="text-[#94A3B8]">{entry.hash.slice(0, 8)}</span>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-[#64748B]">
                  No audit records match the current filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
