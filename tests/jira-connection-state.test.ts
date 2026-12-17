import test from 'node:test';
import assert from 'node:assert/strict';
import { getJiraConnectionState } from '../src/modules/jira/utils/jiraConnectionState';
import type { JiraAccountStatus } from '../src/modules/jira/services/jiraAccountService';
import type { JiraOAuthStatus } from '../src/modules/jira/services/jiraOAuthService';

const oauth = (patch: Partial<JiraOAuthStatus> = {}): JiraOAuthStatus => ({ configured: true, connected: false, reconnect: false, site: null, accountName: null, pending: null, ...patch });
const account = (patch: Partial<JiraAccountStatus> = {}): JiraAccountStatus => ({ connected: false, source: null, canStore: true, site: null, email: null, cloudId: null, accountName: null, validatedAt: null, ...patch });
const pending = { selectionId: 7, sites: [{ id: 'c1', name: 'Clínica Demo', url: 'https://clinica-demo.atlassian.net' }] };
const connectedOAuth = { oauth: oauth({ connected: true, site: 'https://clinica-demo.atlassian.net', accountName: 'Ana Prueba' }), account: account({ connected: true, source: 'oauth', site: 'https://clinica-demo.atlassian.net', accountName: 'Ana Prueba' }) };

test('loading while any endpoint has no data, without actions', () => {
  for (const input of [{}, { oauth: oauth() }, { account: account() }]) {
    const state = getJiraConnectionState(input);
    assert.equal(state.kind, 'loading');
    assert.equal(state.authorize, null);
    assert.equal(state.primary, null);
    assert.equal(state.canDisconnect, false);
  }
});

test('a failed query of either endpoint is an error state that names the failing endpoint', () => {
  assert.deepEqual(getJiraConnectionState({ account: account(), oauthFailed: true }).failed, ['oauth']);
  assert.deepEqual(getJiraConnectionState({ oauth: oauth(), accountFailed: true }).failed, ['account']);
  const both = getJiraConnectionState({ oauthFailed: true, accountFailed: true });
  assert.equal(both.kind, 'error');
  assert.deepEqual(both.failed, ['oauth', 'account']);
  assert.equal(both.primary, null);
});

test('not connected: a single primary connect button', () => {
  const state = getJiraConnectionState({ oauth: oauth(), account: account() });
  assert.equal(state.kind, 'disconnected');
  assert.equal(state.authorize, 'connect');
  assert.equal(state.primary, 'authorize');
  assert.equal(state.canDisconnect, false);
});

test('connected through OAuth: change account is secondary and disconnect is offered', () => {
  const state = getJiraConnectionState(connectedOAuth);
  assert.equal(state.kind, 'connected');
  assert.equal(state.authorize, 'change');
  assert.equal(state.primary, null);
  assert.equal(state.canDisconnect, true);
  assert.equal(state.name, 'Ana Prueba');
  assert.equal(state.site, 'https://clinica-demo.atlassian.net');
});

test('connected according to the OAuth endpoint alone is still connected', () => {
  assert.equal(getJiraConnectionState({ oauth: oauth({ connected: true }), account: account() }).kind, 'connected');
});

test('expired access: reconnect is the primary action and disconnect stays when a saved OAuth account exists', () => {
  const state = getJiraConnectionState({ oauth: oauth({ reconnect: true }), account: account({ source: 'oauth', site: 'https://clinica-demo.atlassian.net' }) });
  assert.equal(state.kind, 'reconnect');
  assert.equal(state.authorize, 'reconnect');
  assert.equal(state.primary, 'authorize');
  assert.equal(state.canDisconnect, true);
  assert.equal(getJiraConnectionState({ oauth: oauth({ reconnect: true }), account: account() }).canDisconnect, false);
});

test('pending site comes first: save is the only primary and re-authorizing is secondary', () => {
  const state = getJiraConnectionState({ oauth: oauth({ pending }), account: account() });
  assert.equal(state.kind, 'pending');
  assert.equal(state.primary, 'save-site');
  assert.equal(state.authorize, 'again');
  assert.equal(state.keepsActiveConnection, false);
});

test('pending with an active connection says the current one stays active', () => {
  const state = getJiraConnectionState({ ...connectedOAuth, oauth: { ...connectedOAuth.oauth, pending } });
  assert.equal(state.kind, 'pending');
  assert.equal(state.keepsActiveConnection, true);
  assert.equal(state.site, 'https://clinica-demo.atlassian.net');
});

test('reconnect plus pending: pending wins and no connection is reported as active', () => {
  const state = getJiraConnectionState({ oauth: oauth({ reconnect: true, pending }), account: account({ source: 'oauth', site: 'https://clinica-demo.atlassian.net' }) });
  assert.equal(state.kind, 'pending');
  assert.equal(state.keepsActiveConnection, false);
  assert.equal(state.primary, 'save-site');
});

test('server connection: informative, OAuth offered as optional and never primary', () => {
  const state = getJiraConnectionState({ oauth: oauth(), account: account({ connected: true, source: 'environment', site: 'https://clinica-demo.atlassian.net', email: 'qa@demo.test' }) });
  assert.equal(state.kind, 'server');
  assert.equal(state.authorize, 'connect-optional');
  assert.equal(state.primary, null);
  assert.equal(state.canDisconnect, true);
  assert.equal(state.name, 'qa@demo.test');
});

test('saved token: connected with change action', () => {
  const state = getJiraConnectionState({ oauth: oauth(), account: account({ connected: true, source: 'saved', site: 'https://clinica-demo.atlassian.net', email: 'qa@demo.test' }) });
  assert.equal(state.kind, 'saved');
  assert.equal(state.authorize, 'change');
  assert.equal(state.primary, null);
});

test('OAuth not configured: no OAuth button anywhere, notice raised, disconnect kept for a connected account', () => {
  const none = getJiraConnectionState({ oauth: oauth({ configured: false }), account: account() });
  assert.equal(none.kind, 'disconnected');
  assert.equal(none.oauthUnconfigured, true);
  assert.equal(none.authorize, null);
  assert.equal(none.primary, null);
  const connected = getJiraConnectionState({ oauth: oauth({ configured: false, connected: true }), account: account({ connected: true, source: 'oauth', site: 'https://clinica-demo.atlassian.net' }) });
  assert.equal(connected.kind, 'connected');
  assert.equal(connected.authorize, null);
  assert.equal(connected.canDisconnect, true);
  const expired = getJiraConnectionState({ oauth: oauth({ configured: false, reconnect: true }), account: account() });
  assert.equal(expired.kind, 'reconnect');
  assert.equal(expired.primary, null);
  const server = getJiraConnectionState({ oauth: oauth({ configured: false }), account: account({ connected: true, source: 'environment' }) });
  assert.equal(server.authorize, null);
});

test('missing encryption is flagged independently of the state', () => {
  assert.equal(getJiraConnectionState({ oauth: oauth(), account: account({ canStore: false }) }).encryptionMissing, true);
  assert.equal(getJiraConnectionState(connectedOAuth).encryptionMissing, false);
});

test('at most one primary action in every combination', () => {
  const kinds = [true, false];
  for (const configured of kinds) for (const connected of kinds) for (const reconnect of kinds) for (const hasPending of kinds) for (const source of [null, 'saved', 'environment', 'oauth'] as const) for (const accConnected of kinds) {
    const state = getJiraConnectionState({ oauth: oauth({ configured, connected, reconnect, pending: hasPending ? pending : null }), account: account({ connected: accConnected, source, site: 'https://clinica-demo.atlassian.net' }) });
    const primaries = [state.primary].filter(Boolean);
    assert.ok(primaries.length <= 1);
    if (state.primary === 'authorize') assert.ok(configured);
  }
});

test('a failed refresh with previous data keeps the state and reports which endpoint failed', () => {
  const oauthFailed = getJiraConnectionState({ ...connectedOAuth, oauthFailed: true });
  assert.equal(oauthFailed.kind, 'connected');
  assert.deepEqual(oauthFailed.failed, ['oauth']);
  assert.equal(oauthFailed.name, 'Ana Prueba');
  assert.equal(oauthFailed.canDisconnect, true);
  const accountFailed = getJiraConnectionState({ ...connectedOAuth, accountFailed: true });
  assert.equal(accountFailed.kind, 'connected');
  assert.deepEqual(accountFailed.failed, ['account']);
  const both = getJiraConnectionState({ ...connectedOAuth, oauthFailed: true, accountFailed: true });
  assert.equal(both.kind, 'connected');
  assert.deepEqual(both.failed, ['oauth', 'account']);
});

test('a failure only counts as error when the failing endpoint has no data', () => {
  const oauthNoData = getJiraConnectionState({ account: connectedOAuth.account, oauthFailed: true });
  assert.equal(oauthNoData.kind, 'error');
  assert.deepEqual(oauthNoData.failed, ['oauth']);
  const accountNoData = getJiraConnectionState({ oauth: connectedOAuth.oauth, accountFailed: true });
  assert.equal(accountNoData.kind, 'error');
  assert.deepEqual(accountNoData.failed, ['account']);
  // oauth failed but has data, account failed without data: error
  const mixed = getJiraConnectionState({ oauth: connectedOAuth.oauth, oauthFailed: true, accountFailed: true });
  assert.equal(mixed.kind, 'error');
  assert.deepEqual(mixed.failed, ['oauth', 'account']);
  // failed with data while the other endpoint is still loading: no stale actions
  const loading = getJiraConnectionState({ oauth: connectedOAuth.oauth, oauthFailed: true });
  assert.equal(loading.kind, 'loading');
  assert.equal(loading.authorize, null);
});
