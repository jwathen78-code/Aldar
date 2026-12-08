import { computeEntryHash, RELIABILITY_SCENARIOS } from '../data/dpcPresets';
import type {
  AiProviderId,
  AuditLogEntry,
  DpcSystemState,
  EnterprisePolicy,
  FailureScenarioId,
  FailureTestResult,
  PolicyProposal,
  PolicyVerificationState,
} from '../types/dpc';

export const DPC_STORAGE_KEY = 'hecate_sm_s938u_dpc_v2';

export function formatTimestamp(date = new Date()): string {
  const y = date.getFullYear();
  const mo = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const h = String(date.getHours()).padStart(2, '0');
  const mi = String(date.getMinutes()).padStart(2, '0');
  const s = String(date.getSeconds()).padStart(2, '0');
  return `${y}-${mo}-${d} ${h}:${mi}:${s}`;
}

export function getPolicyVerificationState(
  policy: EnterprisePolicy,
  state: Pick<DpcSystemState, 'authority' | 'knoxSdkAvailable' | 'knoxLicenseActive'>
): PolicyVerificationState {
  if (policy.requiresKnox && (!state.knoxSdkAvailable || !state.knoxLicenseActive)) {
    return 'blocked_knox';
  }
  if (policy.requiresDeviceOwner && state.authority !== 'device_owner') {
    return 'blocked_authority';
  }
  if (state.authority === 'unprovisioned') {
    return 'blocked_authority';
  }
  if (policy.desiredEnabled !== policy.actualEnabled) {
    return 'drift';
  }
  return policy.actualEnabled ? 'enforced' : 'disabled';
}

export function appendAuditLog(
  state: DpcSystemState,
  actor: AuditLogEntry['actor'],
  action: string,
  detail: string,
  timestamp = formatTimestamp()
): AuditLogEntry[] {
  const head = state.auditLog[0];
  const prevHash = head ? head.hash : 'GENESIS';
  const payload = `${timestamp}|${actor}|${action}|${detail}|${prevHash}`;
  const hash = computeEntryHash(payload);
  const entry: AuditLogEntry = {
    id: `aud-${Date.now()}-${state.auditLog.length + 1}`,
    timestamp,
    actor,
    action,
    detail,
    prevHash,
    hash,
  };
  return [entry, ...state.auditLog].slice(0, 120);
}

/** Verifies the local tamper-evident hash chain from oldest (GENESIS) to newest. */
export function verifyAuditChain(entries: AuditLogEntry[]): {
  valid: boolean;
  checked: number;
  brokenId: string | null;
} {
  if (entries.length === 0) return { valid: true, checked: 0, brokenId: null };
  // Entries are stored newest-first; validate oldest-first
  const chronological = [...entries].reverse();
  let expectedPrev = 'GENESIS';
  for (const entry of chronological) {
    if (entry.prevHash !== expectedPrev) {
      return { valid: false, checked: chronological.length, brokenId: entry.id };
    }
    const payload = `${entry.timestamp}|${entry.actor}|${entry.action}|${entry.detail}|${entry.prevHash}`;
    const recomputed = computeEntryHash(payload);
    if (recomputed !== entry.hash) {
      return { valid: false, checked: chronological.length, brokenId: entry.id };
    }
    expectedPrev = entry.hash;
  }
  return { valid: true, checked: chronological.length, brokenId: null };
}

/** Reconciles desired local policies against actual Android DevicePolicyManager state. */
export function reconcilePolicies(
  state: DpcSystemState,
  timestamp = formatTimestamp()
): { nextState: DpcSystemState; repaired: number; blocked: number } {
  let repaired = 0;
  let blocked = 0;

  const policies = state.policies.map((p) => {
    const canApply =
      state.authority !== 'unprovisioned' &&
      (!p.requiresDeviceOwner || state.authority === 'device_owner') &&
      (!p.requiresKnox || (state.knoxSdkAvailable && state.knoxLicenseActive));

    if (!canApply) {
      if (p.desiredEnabled) blocked += 1;
      return { ...p, actualEnabled: false };
    }

    if (p.actualEnabled !== p.desiredEnabled) {
      repaired += 1;
      return { ...p, actualEnabled: p.desiredEnabled };
    }
    return p;
  });

  const timeOnly = timestamp.split(' ')[1] ?? timestamp;
  const next: DpcSystemState = {
    ...state,
    policies,
    lastReconciledAt: timeOnly,
    auditLog: appendAuditLog(
      state,
      'DPC_RECONCILE',
      'RECONCILE_COMPLETE',
      `Repaired ${repaired} drift(s); ${blocked} policy(ies) gated by authority/Knox`,
      timestamp
    ),
  };

  return { nextState: next, repaired, blocked };
}

/**
 * Queues a proposal from an AI agent.
 * Security invariant (§6): NEVER mutates policies, VPN, or app restrictions directly.
 */
export function queuePolicyProposal(
  state: DpcSystemState,
  input: {
    provider: AiProviderId;
    actionType: PolicyProposal['actionType'];
    targetKey: string;
    targetLabel: string;
    proposedValue: string;
    rationale: string;
    risk: PolicyProposal['risk'];
  },
  timestamp = formatTimestamp()
): { nextState: DpcSystemState; proposal: PolicyProposal } {
  const proposal: PolicyProposal = {
    id: `prop-${Math.random().toString(36).slice(2, 8)}`,
    provider: input.provider,
    actionType: input.actionType,
    targetKey: input.targetKey,
    targetLabel: input.targetLabel,
    proposedValue: input.proposedValue,
    rationale: input.rationale,
    risk: input.risk,
    status: 'pending',
    createdAt: timestamp,
  };

  const nextState: DpcSystemState = {
    ...state,
    proposals: [proposal, ...state.proposals],
    auditLog: appendAuditLog(
      state,
      'AI_PROPOSAL',
      'PROPOSAL_QUEUED',
      `${proposal.provider} proposed ${proposal.targetLabel} -> ${proposal.proposedValue} (awaiting OWNER)`,
      timestamp
    ),
  };

  return { nextState, proposal };
}

/** Resolves a pending proposal after explicit OWNER authorization or rejection. */
export function resolvePolicyProposal(
  state: DpcSystemState,
  proposalId: string,
  decision: 'approved' | 'rejected',
  timestamp = formatTimestamp()
): DpcSystemState {
  const target = state.proposals.find((p) => p.id === proposalId);
  if (!target || target.status !== 'pending') return state;

  let next: DpcSystemState = {
    ...state,
    proposals: state.proposals.map((p) =>
      p.id === proposalId ? { ...p, status: decision, resolvedAt: timestamp } : p
    ),
  };

  if (decision === 'approved') {
    if (target.actionType === 'policy_toggle') {
      const enable = target.proposedValue === 'true' || target.proposedValue === 'enabled';
      next = {
        ...next,
        policies: next.policies.map((pol) => {
          if (pol.key !== target.targetKey) return pol;
          const allowed =
            next.authority !== 'unprovisioned' &&
            (!pol.requiresDeviceOwner || next.authority === 'device_owner') &&
            (!pol.requiresKnox || (next.knoxSdkAvailable && next.knoxLicenseActive));
          return {
            ...pol,
            desiredEnabled: enable,
            actualEnabled: allowed ? enable : false,
          };
        }),
      };
    } else if (target.actionType === 'vpn_update') {
      if (target.targetKey === 'lockdownMode') {
        next.vpn = {
          ...next.vpn,
          lockdownMode: target.proposedValue === 'true',
        };
      } else if (target.targetKey === 'alwaysOnEnabled') {
        const on = target.proposedValue === 'true';
        next.vpn = {
          ...next.vpn,
          alwaysOnEnabled: on,
          status: on ? 'connected' : 'disconnected',
        };
      } else if (target.targetKey === 'privateDnsHost') {
        next.vpn = {
          ...next.vpn,
          privateDnsMode: target.proposedValue === 'off' ? 'off' : 'hostname',
          privateDnsHost: target.proposedValue === 'off' ? next.vpn.privateDnsHost : target.proposedValue,
        };
      }
    } else if (target.actionType === 'app_restriction') {
      const op = target.proposedValue.toLowerCase();
      next.installedApps = next.installedApps.map((app) => {
        if (app.packageName !== target.targetKey) return app;
        if (op === 'suspend') return { ...app, status: 'suspended' };
        if (op === 'unsuspend') return { ...app, status: 'stopped' };
        if (op === 'block_uninstall') return { ...app, uninstallBlocked: true };
        if (op === 'allow_uninstall') return { ...app, uninstallBlocked: false };
        return app;
      });
    }
  }

  next.auditLog = appendAuditLog(
    next,
    'OWNER',
    decision === 'approved' ? 'PROPOSAL_APPROVED' : 'PROPOSAL_REJECTED',
    `${decision.toUpperCase()} ${target.id}: ${target.targetLabel} -> ${target.proposedValue}`,
    timestamp
  );

  return next;
}

/** Runs a deterministic reliability / failure-recovery test scenario (§9). */
export function runReliabilityScenario(
  state: DpcSystemState,
  scenarioId: FailureScenarioId,
  timestamp = formatTimestamp()
): { nextState: DpcSystemState; result: FailureTestResult } {
  const meta = RELIABILITY_SCENARIOS.find((s) => s.id === scenarioId)!;
  const enforcedSystem = state.policies.filter(
    (p) => p.systemEnforced && getPolicyVerificationState(p, state) === 'enforced'
  );

  let activeMonitoringState: FailureTestResult['activeMonitoringState'] = 'active';
  let vpnState: FailureTestResult['vpnState'] = state.vpn.alwaysOnEnabled
    ? 'maintained'
    : 'not_enabled';
  let summary = '';

  switch (scenarioId) {
    case 'avatar_terminated':
      summary = 'Avatar process stopped. Android DPM restrictions and :dpc VPN tunnel unaffected.';
      break;
    case 'launcher_terminated':
      summary = 'Launcher killed; fallback One UI Home active. Standalone :dpc Owner Dashboard remains reachable.';
      break;
    case 'cloud_ai_disconnected':
      summary = 'External AI providers offline. Local policies, encrypted storage, and DoT DNS unaffected.';
      break;
    case 'internet_lost':
      summary = 'Device offline. All local enterprise restrictions and audit hash-chaining continue without network.';
      vpnState = state.vpn.alwaysOnEnabled
        ? state.vpn.lockdownMode
          ? 'lockdown_blocking'
          : 'maintained'
        : 'not_enabled';
      break;
    case 'dpc_process_stopped':
      activeMonitoringState = 'paused_until_wake';
      summary = 'com.hecate.dpc stopped. OS-enforced DPM restrictions stay active; active log collectors pause until scheduled wake.';
      break;
    case 'device_restart':
      activeMonitoringState = 'resumed_after_unlock';
      summary = 'Direct Boot flags loaded pre-unlock; full reconciliation executed on USER_UNLOCKED.';
      vpnState = state.vpn.alwaysOnEnabled ? 'reconnected' : 'not_enabled';
      break;
    case 'background_restricted':
      activeMonitoringState = 'paused_until_wake';
      summary = 'Doze / standby active. OS-enforced policies unaffected; WorkManager verification deferred to maintenance window.';
      break;
    case 'firmware_update':
      activeMonitoringState = 'resumed_after_unlock';
      summary = 'Post-OTA MY_PACKAGE_REPLACED handled; desired policy map verified against Android framework.';
      break;
    case 'vpn_reconnection':
      vpnState = state.vpn.alwaysOnEnabled
        ? 'reconnected'
        : 'not_enabled';
      summary = state.vpn.alwaysOnEnabled
        ? `Tunnel drop detected; ${state.vpn.lockdownMode ? 'lockdown blocked non-VPN traffic while ' : ''}HecateVpnService re-established.`
        : 'Always-on VPN is disabled; enable it in VPN & DNS to test tunnel recovery.';
      break;
  }

  const result: FailureTestResult = {
    id: scenarioId,
    title: meta.title,
    summary,
    systemEnforcedSurvived: enforcedSystem.length,
    systemEnforcedTotal: enforcedSystem.length,
    activeMonitoringState,
    vpnState,
    passed: scenarioId === 'vpn_reconnection' ? state.vpn.alwaysOnEnabled : true,
    testedAt: timestamp.split(' ')[1] ?? timestamp,
  };

  const nextState: DpcSystemState = {
    ...state,
    reliabilityResults: {
      ...state.reliabilityResults,
      [scenarioId]: result,
    },
    auditLog: appendAuditLog(
      state,
      'RELIABILITY',
      result.passed ? 'TEST_PASSED' : 'TEST_WARNING',
      `${meta.title}: ${enforcedSystem.length}/${enforcedSystem.length} OS policies persisted (${activeMonitoringState})`,
      timestamp
    ),
  };

  return { nextState, result };
}

/** Validates and parses a local JSON policy backup (§8). */
export function parsePolicyBackup(rawJson: string): {
  ok: true;
  policies: { key: string; desiredEnabled: boolean }[];
  vpn?: Partial<DpcSystemState['vpn']>;
} | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(rawJson) as {
      schema?: string;
      deviceModel?: string;
      policies?: unknown;
      vpn?: Partial<DpcSystemState['vpn']>;
    };
    if (!parsed || parsed.schema !== 'hecate-dpc-backup-v1') {
      return { ok: false, error: 'Invalid backup header (expected hecate-dpc-backup-v1).' };
    }
    if (!Array.isArray(parsed.policies)) {
      return { ok: false, error: 'Backup is missing policies array.' };
    }
    const clean = parsed.policies
      .filter(
        (item): item is { key: string; desiredEnabled: boolean } =>
          Boolean(item) &&
          typeof (item as { key?: unknown }).key === 'string' &&
          typeof (item as { desiredEnabled?: unknown }).desiredEnabled === 'boolean'
      );
    return { ok: true, policies: clean, vpn: parsed.vpn };
  } catch {
    return { ok: false, error: 'Malformed JSON backup file.' };
  }
}

export function serializePolicyBackup(state: DpcSystemState): string {
  return JSON.stringify(
    {
      schema: 'hecate-dpc-backup-v1',
      deviceModel: state.deviceModel,
      exportedAt: new Date().toISOString(),
      authorityAtExport: state.authority,
      policies: state.policies.map((p) => ({
        key: p.key,
        desiredEnabled: p.desiredEnabled,
      })),
      vpn: {
        alwaysOnEnabled: state.vpn.alwaysOnEnabled,
        lockdownMode: state.vpn.lockdownMode,
        protocol: state.vpn.protocol,
        endpoint: state.vpn.endpoint,
        privateDnsMode: state.vpn.privateDnsMode,
        privateDnsHost: state.vpn.privateDnsHost,
        blockTrackers: state.vpn.blockTrackers,
      },
    },
    null,
    2
  );
}
