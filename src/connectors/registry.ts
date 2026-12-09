import type { AldarMode } from '../domain/workspaces.ts';

/**
 * Portable manifest/plan layer, NOT network execution or OAuth.
 * Native adapters own signed manifests, OAuth scope checks, token storage and
 * the current device's verified local MFA and approval.
 */
export type ConnectorTransport = 'oauth-api' | 'native-sdk' | 'openapi' | 'mcp-tool' | 'webhook-read-only';
export type ConnectorPlatform = 'android' | 'windows';
export type ConnectorOperationType = 'read' | 'write';
export type ConnectorState = 'unavailable' | 'not-connected' | 'connected-verified';

export interface ConnectorOperation {
  readonly id: string;
  readonly title: string;
  readonly type: ConnectorOperationType;
  readonly requiresFreshLocalApproval: boolean;
  readonly requiredScopes: readonly string[];
}
export interface ConnectorManifest {
  readonly id: string;
  readonly vendor: string;
  readonly title: string;
  readonly transports: readonly ConnectorTransport[];
  readonly platforms: readonly ConnectorPlatform[];
  readonly operations: readonly ConnectorOperation[];
  readonly version: number;
  readonly state: ConnectorState;
  /** Only the native signed-registry installer may assert a verified state. */
  readonly source: 'built-in-metadata';
}
export interface ConnectorRequest {
  readonly manifestId: string;
  readonly operationId: string;
  readonly mode: AldarMode;
  readonly source: 'local-ui' | 'model-response' | 'remote-hook' | 'sync' | 'import';
}
export type ConnectorPreflight =
  | { readonly accepted: false; readonly reason: 'unknown-connector' | 'unknown-operation' | 'external-origin' | 'not-connected' | 'invalid-mode' }
  | { readonly accepted: true; readonly disposition: 'proposal-only'; readonly requiresFreshLocalApproval: boolean;
      readonly requiredScopes: readonly string[] };

/** Catalog entries are discoverable examples, not working API integrations. */
export const CONNECTOR_CATALOG: readonly ConnectorManifest[] = [
  {
    id: 'google-workspace', vendor: 'Google', title: 'Google Workspace and Google APIs',
    transports: ['oauth-api'], platforms: ['android', 'windows'],
    operations: [{ id: 'read-item', title: 'Read authorized Workspace item',
      type: 'read', requiredScopes: [], requiresFreshLocalApproval: false },
      { id: 'change-item', title: 'Edit an authorized Workspace item',
        type: 'write', requiredScopes: [], requiresFreshLocalApproval: true }],
    version: 1, state: 'unavailable', source: 'built-in-metadata',
  },
  {
    id: 'microsoft-graph', vendor: 'Microsoft', title: 'Microsoft Graph and Microsoft 365',
    transports: ['oauth-api'], platforms: ['android', 'windows'],
    operations: [{ id: 'read-item', title: 'Read authorized Graph resource',
      type: 'read', requiredScopes: [], requiresFreshLocalApproval: false },
      { id: 'change-item', title: 'Edit an authorized Graph resource',
        type: 'write', requiredScopes: [], requiresFreshLocalApproval: true }],
    version: 1, state: 'unavailable', source: 'built-in-metadata',
  },
  {
    id: 'adobe-services', vendor: 'Adobe', title: 'Adobe API services',
    transports: ['oauth-api'], platforms: ['android', 'windows'],
    operations: [{ id: 'read-item', title: 'Read authorized Adobe resource',
      type: 'read', requiredScopes: [], requiresFreshLocalApproval: false }],
    version: 1, state: 'unavailable', source: 'built-in-metadata',
  },
  {
    id: 'generic-openapi', vendor: 'External', title: 'Custom approved OpenAPI connector',
    transports: ['openapi'], platforms: ['android', 'windows'],
    operations: [], version: 1, state: 'unavailable', source: 'built-in-metadata',
  },
  {
    id: 'generic-mcp', vendor: 'External', title: 'Custom approved MCP connector',
    transports: ['mcp-tool'], platforms: ['android', 'windows'],
    operations: [], version: 1, state: 'unavailable', source: 'built-in-metadata',
  },
] as const;

/** Never executes an external tool or treats AI/model output as local approval. */
export function preflightConnectorRequest(
  request: ConnectorRequest,
  registry: readonly ConnectorManifest[] = CONNECTOR_CATALOG,
): ConnectorPreflight {
  if (request.mode !== 'personal' && request.mode !== 'work') {
    return { accepted: false, reason: 'invalid-mode' };
  }
  if (request.source !== 'local-ui') {
    return { accepted: false, reason: 'external-origin' };
  }
  const manifest = registry.find(m => m.id === request.manifestId);
  if (!manifest) return { accepted: false, reason: 'unknown-connector' };
  const operation = manifest.operations.find(o => o.id === request.operationId);
  if (!operation) return { accepted: false, reason: 'unknown-operation' };
  if (manifest.state !== 'connected-verified' ||
      manifest.source !== 'built-in-metadata' ||
      manifest.version !== 1) {
    return { accepted: false, reason: 'not-connected' };
  }
  return { accepted: true, disposition: 'proposal-only',
    requiresFreshLocalApproval: operation.requiresFreshLocalApproval || operation.type === 'write',
    requiredScopes: operation.requiredScopes };
}
