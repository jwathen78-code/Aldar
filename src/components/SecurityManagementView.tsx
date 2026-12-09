import { useState } from 'react';
import { SECURITY_CAPABILITIES, type Platform } from '../security/managementCapabilities';

/**
 * Honest capabilities screen: no OS management occurs from a React/browser
 * component. Real policy changes require a separately authenticated native
 * Android DPC / elevated Windows agent, approved scopes and verified results.
 */
export function SecurityManagementView() {
  const [platform, setPlatform] = useState<Platform>('android');
  const entries = SECURITY_CAPABILITIES.filter(item => item.platform === platform);

  return (
    <section className="space-y-5" aria-label="Security management capabilities">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold text-[#ECEFF4]">Security Management</h1>
        <p className="text-sm text-[#94A3B8]">
          Capability catalog only. No live device connection, Group Policy,
          enrollment authorization, Knox license, or OS administrator permissions
          have been verified. This screen cannot modify system policies.
        </p>
      </div>

      <div className="flex gap-2" role="group" aria-label="Choose operating system">
        {(['android', 'windows'] as const).map(value => (
          <button
            key={value}
            type="button"
            aria-pressed={platform === value}
            onClick={() => setPlatform(value)}
            className={
              'rounded-lg border px-4 py-2 text-sm font-medium ' +
              (platform === value
                ? 'border-[#D4A359] bg-[#D4A359]/10 text-[#F5D49C]'
                : 'border-white/10 text-[#CBD5E1] hover:bg-white/5')
            }
          >
            {value === 'android' ? 'Android / Knox' : 'Windows / Group Policy'}
          </button>
        ))}
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {entries.map(item => (
          <article key={item.id} className="rounded-xl border border-white/10 bg-[#0D1216] p-4">
            <p className="text-xs uppercase tracking-wide text-[#D4A359]">
              {item.domain.replace(/-/g, ' ')} · {item.status.replace(/-/g, ' ')}
            </p>
            <h2 className="mt-2 font-semibold text-[#ECEFF4]">{item.title}</h2>
            <p className="mt-2 text-xs text-[#AAB6C5]">{item.controlBoundary}</p>
            <p className="mt-2 text-xs text-[#64748B]">
              Requires: {item.authority.replace(/-/g, ' ')}
            </p>
          </article>
        ))}
      </div>

      <p className="text-xs text-[#94A3B8]">
        All requested changes will require an authenticated local Aldar session,
        genuine platform privileges and approved native APIs. A connected AI or
        remote instance cannot grant itself authority.
      </p>
    </section>
  );
}
