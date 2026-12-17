import type { JiraAccountStatus } from '../services/jiraAccountService';
import type { JiraOAuthStatus } from '../services/jiraOAuthService';

export type JiraConnectionKind = 'loading' | 'error' | 'pending' | 'connected' | 'server' | 'saved' | 'reconnect' | 'disconnected';
/** What the OAuth button does and how prominent it is. null means no OAuth button. */
export type JiraAuthorizeAction = 'connect' | 'reconnect' | 'change' | 'again' | 'connect-optional' | null;

export interface JiraConnectionInput {
  oauth?: JiraOAuthStatus; account?: JiraAccountStatus;
  oauthFailed?: boolean; accountFailed?: boolean;
}
export interface JiraConnectionState {
  kind: JiraConnectionKind;
  /** Endpoints whose last query failed; with previous data the state is kept and this drives the retry notice. */
  failed: Array<'oauth' | 'account'>;
  authorize: JiraAuthorizeAction;
  /** The only primary button, when one is needed. */
  primary: 'authorize' | 'save-site' | null;
  canDisconnect: boolean;
  oauthUnconfigured: boolean;
  encryptionMissing: boolean;
  /** Site of the active connection (pending: the one that stays active until saving). */
  site: string | null;
  name: string | null;
  /** Pending only: a connection exists and remains active until the new site is saved. */
  keepsActiveConnection: boolean;
}

const base = { failed: [], authorize: null, primary: null, canDisconnect: false, oauthUnconfigured: false, encryptionMissing: false, site: null, name: null, keepsActiveConnection: false } satisfies Omit<JiraConnectionState, 'kind'>;

/** Single decision point for the «Mi cuenta de Jira» card, from both endpoint responses. */
export function getJiraConnectionState({ oauth, account, oauthFailed, accountFailed }: JiraConnectionInput): JiraConnectionState {
  const failed = [oauthFailed && 'oauth', accountFailed && 'account'].filter(Boolean) as Array<'oauth' | 'account'>;
  // A failed background refresh keeps the previous data: only a failure without data is an error state.
  if ((oauthFailed && !oauth) || (accountFailed && !account)) return { ...base, kind: 'error', failed };
  if (!oauth || !account) return { ...base, kind: 'loading', failed };

  const canAuthorize = oauth.configured;
  const accountConnected = account.connected;
  const oauthActive = oauth.connected || (accountConnected && account.source === 'oauth');
  const site = (accountConnected ? account.site : null) ?? oauth.site ?? account.site ?? null;
  const name = account.accountName || account.email || oauth.accountName || null;
  const canDisconnect = accountConnected || (account.source === 'oauth' && Boolean(account.site));
  const common = { ...base, failed, site, name, canDisconnect, oauthUnconfigured: !oauth.configured, encryptionMissing: !account.canStore };

  if (oauth.pending) {
    return { ...common, kind: 'pending', authorize: canAuthorize ? 'again' : null, primary: 'save-site', keepsActiveConnection: oauthActive || accountConnected };
  }
  if (accountConnected && account.source === 'environment') {
    return { ...common, kind: 'server', authorize: canAuthorize ? 'connect-optional' : null };
  }
  if (accountConnected && account.source === 'saved') {
    return { ...common, kind: 'saved', authorize: canAuthorize ? 'change' : null };
  }
  if (oauthActive) {
    return { ...common, kind: 'connected', authorize: canAuthorize ? 'change' : null };
  }
  if (oauth.reconnect) {
    return { ...common, kind: 'reconnect', authorize: canAuthorize ? 'reconnect' : null, primary: canAuthorize ? 'authorize' : null };
  }
  return { ...common, kind: 'disconnected', authorize: canAuthorize ? 'connect' : null, primary: canAuthorize ? 'authorize' : null };
}
