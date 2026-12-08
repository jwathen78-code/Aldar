import { Play, PlayCircle } from 'lucide-react';
import { RELIABILITY_SCENARIOS } from '../data/dpcPresets';
import type { DpcSystemState, FailureScenarioId, FailureTestResult } from '../types/dpc';

interface ReliabilityViewProps {
  state: DpcSystemState;
  onRunScenario: (id: FailureScenarioId) => void;
  onRunAll: () => void;
}

const MONITOR_LABELS: Record<
  FailureTestResult['activeMonitoringState'],
  { label: string; color: string }
> = {
  active: { label: 'Active', color: 'text-[#34D399]' },
  paused_until_wake: { label: 'Paused until wake', color: 'text-[#FBBF24]' },
  resumed_after_unlock: { label: 'Resumed after unlock', color: 'text-[#34D399]' },
};

const VPN_LABELS: Record<FailureTestResult['vpnState'], { label: string; color: string }> = {
  maintained: { label: 'Maintained', color: 'text-[#34D399]' },
  lockdown_blocking: { label: 'Lockdown blocking', color: 'text-[#FBBF24]' },
  reconnected: { label: 'Reconnected', color: 'text-[#34D399]' },
  not_enabled: { label: 'Not enabled', color: 'text-[#64748B]' },
};

export function ReliabilityView({
  state,
  onRunScenario,
  onRunAll,
}: ReliabilityViewProps) {
  const results = Object.values(state.reliabilityResults).filter(Boolean) as FailureTestResult[];
  const passedCount = results.filter((r) => r.passed).length;

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-white/[0.08] pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.14em] text-[#94A3B8]">
            Failure Isolation & Persistence Suite · Section 9
          </p>
          <h1 className="mt-1.5 font-display text-2xl font-semibold tracking-tight text-[#ECEFF4]">
            Reliability Testing
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-[#94A3B8]">
            Verifies all 9 required fault scenarios. Explicitly separates{' '}
            <strong className="font-medium text-[#ECEFF4]">OS-enforced Android DPM restrictions</strong>{' '}
            (which persist even when <span className="font-mono text-xs">com.hecate.dpc</span> stops) from{' '}
            <strong className="font-medium text-[#ECEFF4]">active monitoring collectors</strong>.
          </p>
        </div>

        <button
          type="button"
          onClick={onRunAll}
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-[#D4A359] px-4 text-xs font-semibold text-[#090B0E] hover:opacity-90"
        >
          <PlayCircle className="h-4 w-4" />
          Run all 9 tests
        </button>
      </div>

      {/* Summary strip */}
      <div className="grid grid-cols-3 divide-x divide-white/[0.08] border-b border-white/[0.08] pb-5">
        <div className="pr-4">
          <p className="text-xs text-[#94A3B8]">Scenarios executed</p>
          <p className="mt-1 font-display text-2xl font-semibold tabular-nums text-[#ECEFF4]">
            {results.length}
            <span className="text-base font-normal text-[#64748B]">/9</span>
          </p>
        </div>
        <div className="px-4">
          <p className="text-xs text-[#94A3B8]">Passed</p>
          <p className="mt-1 font-display text-2xl font-semibold tabular-nums text-[#34D399]">
            {passedCount}
          </p>
        </div>
        <div className="pl-4">
          <p className="text-xs text-[#94A3B8]">Warnings</p>
          <p className="mt-1 font-display text-2xl font-semibold tabular-nums text-[#FBBF24]">
            {results.length - passedCount}
          </p>
        </div>
      </div>

      {/* Scenario matrix */}
      <div className="overflow-x-auto rounded-xl border border-white/[0.08] bg-[#111419]">
        <table className="w-full min-w-[780px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-white/[0.08] text-[#94A3B8]">
              <th className="px-4 py-3 font-medium">Scenario</th>
              <th className="px-4 py-3 font-medium">OS-Enforced Policies</th>
              <th className="px-4 py-3 font-medium">Active Monitoring</th>
              <th className="px-4 py-3 font-medium">VPN State</th>
              <th className="px-4 py-3 font-medium">Outcome</th>
              <th className="px-4 py-3 text-right font-medium">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.06]">
            {RELIABILITY_SCENARIOS.map((sc) => {
              const res = state.reliabilityResults[sc.id];
              const monitorMeta = res ? MONITOR_LABELS[res.activeMonitoringState] : null;
              const vpnMeta = res ? VPN_LABELS[res.vpnState] : null;

              return (
                <tr key={sc.id} className="align-top">
                  <td className="px-4 py-3.5">
                    <p className="font-medium text-[#ECEFF4]">{sc.title}</p>
                    <p className="mt-0.5 text-[11px] text-[#94A3B8]">
                      {res ? res.summary : sc.description}
                    </p>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5 font-mono tabular-nums text-[#CBD5E1]">
                    {res
                      ? `${res.systemEnforcedSurvived}/${res.systemEnforcedTotal} persisted`
                      : '—'}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5">
                    {monitorMeta ? (
                      <span className={monitorMeta.color}>{monitorMeta.label}</span>
                    ) : (
                      <span className="text-[#64748B]">—</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5">
                    {vpnMeta ? (
                      <span className={vpnMeta.color}>{vpnMeta.label}</span>
                    ) : (
                      <span className="text-[#64748B]">—</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5 font-mono text-[11px]">
                    {res ? (
                      <span className={res.passed ? 'text-[#34D399]' : 'text-[#FBBF24]'}>
                        {res.passed ? 'PASS' : 'WARN'} · {res.testedAt}
                      </span>
                    ) : (
                      <span className="text-[#64748B]">Not run</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-right">
                    <button
                      type="button"
                      onClick={() => onRunScenario(sc.id)}
                      className="inline-flex h-7 items-center gap-1 rounded-md border border-white/[0.12] px-2.5 text-[11px] font-medium text-[#ECEFF4] hover:bg-white/[0.06]"
                    >
                      <Play className="h-3 w-3 text-[#D4A359]" />
                      Run test
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
