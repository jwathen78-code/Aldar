import assert from 'node:assert/strict';
import test from 'node:test';
import { CONNECTOR_CATALOG, preflightConnectorRequest, type ConnectorPreflight } from './registry.ts';

function denialReason(result: ConnectorPreflight): string {
  return result.accepted ? 'unexpected-permission' : result.reason;
}

const request = { manifestId: 'google-workspace', operationId: 'read-item',
  mode: 'work' as const, source: 'local-ui' as const };

test('all built-in connectors are unavailable until scopes, OAuth and native hosts exist', () => {
  assert.ok(CONNECTOR_CATALOG.every(c => c.state === 'unavailable'));
  assert.equal(preflightConnectorRequest(request).accepted, false);
  assert.equal(denialReason(preflightConnectorRequest(request)), 'not-connected');
});

test('untrusted AI, webhook and sync events cannot originate a connector proposal', () => {
  for (const source of ['model-response', 'remote-hook', 'sync', 'import'] as const) {
    const result = preflightConnectorRequest({ ...request, source });
    assert.deepEqual(result, { accepted: false, reason: 'external-origin' });
  }
});
test('unknown connector or operation cannot be invoked', () => {
  assert.equal(denialReason(preflightConnectorRequest({ ...request, manifestId: 'missing' })), 'unknown-connector');
  assert.equal(denialReason(preflightConnectorRequest({ ...request, operationId: 'shell' })), 'unknown-operation');
});
test('even verified registry metadata only produces a plan for native local authorization', () => {
  const verified = CONNECTOR_CATALOG.map(c => c.id === 'google-workspace' ?
    { ...c, state: 'connected-verified' as const } : c);
  const read = preflightConnectorRequest(request, verified);
  assert.deepEqual(read, { accepted: true, disposition: 'proposal-only',
    requiresFreshLocalApproval: false, requiredScopes: [] });
  const write = preflightConnectorRequest({ ...request, operationId: 'change-item' }, verified);
  assert.deepEqual(write, { accepted: true, disposition: 'proposal-only',
    requiresFreshLocalApproval: true, requiredScopes: [] });
});
