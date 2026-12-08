import { AlertTriangle, RefreshCw, ShieldCheck } from 'lucide-react';
import { AVATAR_ACCENTS } from '../data/dpcPresets';
import type { DpcSystemState, VpnDnsConfig } from '../types/dpc';
import { ToggleSwitch } from './ToggleSwitch';

interface VpnDnsViewProps {
  state: DpcSystemState;
  onUpdateVpn: (patch: Partial<VpnDnsConfig>, auditDetail: string) => void;
  onSimulateDropRecover: () => void;
  onSimulateTunnelError: () => void;
}

const DNS_PRESETS = [
  { host: 'dns.quad9.net', label: 'Quad9 Malware-Blocking (DoT)' },
  { host: 'one.one.one.one', label: 'Cloudflare 1.1.1.1 (DoT)' },
  { host: 'dns.adguard-dns.com', label: 'AdGuard DNS Filter (DoT)' },
  { host: 'off', label: 'Off (carrier / DHCP default)' },
];

export function VpnDnsView({
  state,
  onUpdateVpn,
  onSimulateDropRecover,
  onSimulateTunnelError,
}: VpnDnsViewProps) {
  const { vpn } = state;
  const accentHex = AVATAR_ACCENTS[state.avatarAccent].hex;
  const canEnforceAlwaysOn =
    state.authority === 'device_owner' || state.authority === 'profile_owner';

  const statusColor =
    vpn.status === 'connected'
      ? 'text-[#34D399]'
      : vpn.status === 'reconnecting'
        ? 'text-[#FBBF24]'
        : vpn.status === 'error'
          ? 'text-[#F87171]'
          : 'text-[#64748B]';

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-white/[0.08] pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.14em] text-[#94A3B8]">
            Independent Network Protection · Section 5
          </p>
          <h1 className="mt-1.5 font-display text-2xl font-semibold tracking-tight text-[#ECEFF4]">
            VPN & Private DNS
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-[#94A3B8]">
            Operates inside <span className="font-mono text-xs text-[#CBD5E1]">{vpn.vpnPackage}</span> via{' '}
            <span className="font-mono text-xs text-[#CBD5E1]">HecateVpnService</span>. Closing the AI avatar or launcher never disconnects VPN or DNS filtering.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onSimulateTunnelError}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#F87171]/35 px-3 text-xs font-medium text-[#F87171] hover:bg-[#F87171]/10"
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            Simulate tunnel error
          </button>
          <button
            type="button"
            onClick={onSimulateDropRecover}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#D4A359] px-3.5 text-xs font-semibold text-[#090B0E] hover:opacity-90"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Simulate drop & recover
          </button>
        </div>
      </div>

      {/* Failure banner if error */}
      {vpn.lastError && (
        <div
          role="alert"
          className="flex flex-col gap-2 rounded-xl border border-[#F87171]/40 bg-[#F87171]/10 p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5 text-xs text-[#FECACA]">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#F87171]" />
            <div>
              <p className="font-semibold text-[#ECEFF4]">VPN tunnel failure reported</p>
              <p className="mt-0.5">{vpn.lastError}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onSimulateDropRecover}
            className="h-8 shrink-0 rounded-lg border border-white/20 px-3 text-xs font-medium text-[#ECEFF4] hover:bg-white/10"
          >
            Recover tunnel
          </button>
        </div>
      )}

      {/* Authority notice if unprovisioned / device admin */}
      {!canEnforceAlwaysOn && (
        <div className="rounded-xl border border-[#FBBF24]/35 bg-[#FBBF24]/10 p-4 text-xs text-[#FDE68A]">
          Always-on VPN enforcement (<span className="font-mono">DPM.setAlwaysOnVpnPackage</span>) requires{' '}
          <strong>Device Owner</strong> or <strong>Profile Owner</strong> authority. Switch authority in DPC Dashboard to enable system lockdown.
        </div>
      )}

      {/* 2-column controls */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Always-On VPN module */}
        <section className="space-y-5 rounded-xl border border-white/[0.08] bg-[#111419] p-5">
          <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
            <div>
              <h2 className="font-display text-base font-semibold text-[#ECEFF4]">
                Always-on VPN module
              </h2>
              <p className="font-mono text-[11px] text-[#94A3B8]">
                DPM.setAlwaysOnVpnPackage({vpn.vpnPackage})
              </p>
            </div>
            <span className={`text-xs font-semibold capitalize ${statusColor}`}>
              {vpn.status}
            </span>
          </div>

          <div className="divide-y divide-white/[0.08]">
            <div className="flex items-center justify-between py-3">
              <div className="pr-4">
                <p className="text-sm font-medium text-[#ECEFF4]">Always-on VPN enforcement</p>
                <p className="text-xs text-[#94A3B8]">
                  Binds system network traffic to <span className="font-mono">HecateVpnService</span> on startup.
                </p>
              </div>
              <ToggleSwitch
                checked={vpn.alwaysOnEnabled}
                disabled={!canEnforceAlwaysOn}
                onChange={(next) =>
                  onUpdateVpn(
                    {
                      alwaysOnEnabled: next,
                      status: next ? 'connected' : 'disconnected',
                      lastError: null,
                    },
                    `Always-on VPN ${next ? 'enabled' : 'disabled'}`
                  )
                }
                label="Toggle always-on VPN"
                accentHex={accentHex}
              />
            </div>

            <div className="flex items-center justify-between py-3">
              <div className="pr-4">
                <p className="text-sm font-medium text-[#ECEFF4]">VPN lockdown mode</p>
                <p className="text-xs text-[#94A3B8]">
                  Blocks non-VPN traffic if the tunnel drops (subject to Android VPN lifecycle).
                </p>
              </div>
              <ToggleSwitch
                checked={vpn.lockdownMode}
                disabled={!canEnforceAlwaysOn || !vpn.alwaysOnEnabled}
                onChange={(next) =>
                  onUpdateVpn(
                    { lockdownMode: next },
                    `VPN lockdown mode ${next ? 'enabled' : 'disabled'}`
                  )
                }
                label="Toggle VPN lockdown mode"
                accentHex={accentHex}
              />
            </div>
          </div>

          <div className="grid gap-4 border-t border-white/[0.08] pt-4 sm:grid-cols-2">
            <div>
              <label htmlFor="vpn-protocol" className="block text-xs text-[#94A3B8]">
                Tunnel protocol
              </label>
              <select
                id="vpn-protocol"
                value={vpn.protocol}
                onChange={(e) =>
                  onUpdateVpn(
                    { protocol: e.target.value as VpnDnsConfig['protocol'] },
                    `VPN protocol set to ${e.target.value}`
                  )
                }
                className="mt-1.5 h-9 w-full rounded-lg border border-white/[0.12] bg-[#090B0E] px-3 text-xs text-[#ECEFF4] focus:border-[#D4A359] focus:outline-none"
              >
                <option value="WireGuard">WireGuard</option>
                <option value="IKEv2/IPsec">IKEv2/IPsec</option>
              </select>
            </div>
            <div>
              <label htmlFor="vpn-endpoint" className="block text-xs text-[#94A3B8]">
                Gateway endpoint
              </label>
              <input
                id="vpn-endpoint"
                type="text"
                value={vpn.endpoint}
                onChange={(e) =>
                  onUpdateVpn({ endpoint: e.target.value }, `VPN endpoint updated to ${e.target.value}`)
                }
                className="mt-1.5 h-9 w-full rounded-lg border border-white/[0.12] bg-[#090B0E] px-3 font-mono text-xs text-[#ECEFF4] focus:border-[#D4A359] focus:outline-none"
              />
            </div>
          </div>
        </section>

        {/* Independent Private DNS (DoT) */}
        <section className="space-y-5 rounded-xl border border-white/[0.08] bg-[#111419] p-5">
          <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
            <div>
              <h2 className="font-display text-base font-semibold text-[#ECEFF4]">
                Private DNS (DNS-over-TLS)
              </h2>
              <p className="font-mono text-[11px] text-[#94A3B8]">
                DPM.setGlobalPrivateDnsModeSpecifiedHost
              </p>
            </div>
            <span className="inline-flex items-center gap-1 text-xs text-[#34D399]">
              <ShieldCheck className="h-3.5 w-3.5" />
              AI-independent
            </span>
          </div>

          <div className="space-y-2" role="radiogroup" aria-label="Private DNS resolver">
            {DNS_PRESETS.map((preset) => {
              const selected =
                preset.host === 'off'
                  ? vpn.privateDnsMode === 'off'
                  : vpn.privateDnsMode === 'hostname' && vpn.privateDnsHost === preset.host;
              return (
                <button
                  key={preset.host}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() =>
                    onUpdateVpn(
                      preset.host === 'off'
                        ? { privateDnsMode: 'off' }
                        : { privateDnsMode: 'hostname', privateDnsHost: preset.host },
                      `Private DNS set to ${preset.host}`
                    )
                  }
                  className={`flex w-full items-center justify-between rounded-lg border px-3.5 py-2.5 text-left transition-colors ${
                    selected
                      ? 'border-[#D4A359] bg-[#D4A359]/10 text-[#ECEFF4]'
                      : 'border-white/[0.08] bg-[#090B0E] text-[#CBD5E1] hover:border-white/20'
                  }`}
                >
                  <div>
                    <p className="text-xs font-medium">{preset.label}</p>
                    <p className="font-mono text-[11px] text-[#94A3B8]">{preset.host}</p>
                  </div>
                  <span
                    className={`h-3.5 w-3.5 rounded-full border ${
                      selected ? 'border-[#D4A359] bg-[#D4A359]' : 'border-white/25'
                    }`}
                  />
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between border-t border-white/[0.08] pt-4">
            <div className="pr-4">
              <p className="text-sm font-medium text-[#ECEFF4]">Local tracker & telemetry filtering</p>
              <p className="text-xs text-[#94A3B8]">
                Uses local DoT / blocklist rules without routing DNS queries through cloud AI.
              </p>
            </div>
            <ToggleSwitch
              checked={vpn.blockTrackers}
              onChange={(next) =>
                onUpdateVpn(
                  { blockTrackers: next },
                  `DNS tracker blocking ${next ? 'enabled' : 'disabled'}`
                )
              }
              label="Toggle local tracker filtering"
              accentHex={accentHex}
            />
          </div>
        </section>
      </div>
    </div>
  );
}
