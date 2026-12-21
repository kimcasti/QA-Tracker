import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, App, Button, Card, Popconfirm, Spin } from 'antd';
import { CheckCircleFilled, ClockCircleFilled, ExclamationCircleFilled, MinusCircleFilled } from '@ant-design/icons';
import { toApiError } from '../../../config/http';
import { localeFor } from '../../../i18n/format';
import { useJiraAccount } from '../hooks/useJiraAccount';
import { useJiraOAuth } from '../hooks/useJiraOAuth';
import { getJiraConnectionState, type JiraConnectionKind } from '../utils/jiraConnectionState';
import { siteHost } from '../utils/jiraSite';
import { JiraOAuthConnection } from './JiraOAuthConnection';

const TAGS: Partial<Record<JiraConnectionKind, { labelKey: string; icon: ReactNode; className: string }>> = {
  connected: { labelKey: 'settings.jira.account.tag_connected', icon: <CheckCircleFilled className="!text-qa-success" />, className: 'border-qa-success bg-qa-success/10' },
  saved: { labelKey: 'settings.jira.account.tag_connected', icon: <CheckCircleFilled className="!text-qa-success" />, className: 'border-qa-success bg-qa-success/10' },
  server: { labelKey: 'settings.jira.account.tag_connected', icon: <CheckCircleFilled className="!text-qa-success" />, className: 'border-qa-success bg-qa-success/10' },
  disconnected: { labelKey: 'settings.jira.account.tag_disconnected', icon: <MinusCircleFilled className="!text-qa-secondary" />, className: 'border-qa-border bg-qa-bg' },
  reconnect: { labelKey: 'settings.jira.account.tag_reconnect', icon: <ExclamationCircleFilled className="!text-qa-warning" />, className: 'border-qa-warning bg-qa-warning/15' },
  pending: { labelKey: 'settings.jira.account.tag_pending', icon: <ClockCircleFilled className="!text-qa-warning" />, className: 'border-qa-warning bg-qa-warning/15' },
};

const BODY_TEXT_KEYS: Partial<Record<JiraConnectionKind, string>> = {
  connected: 'settings.jira.account.body_connected',
  saved: 'settings.jira.account.body_connected',
  server: 'settings.jira.account.body_server',
  disconnected: 'settings.jira.account.body_disconnected',
  reconnect: 'settings.jira.account.body_reconnect',
};

export function JiraAccountSettings() {
  const { t } = useTranslation();
  const { status: account, disconnect } = useJiraAccount();
  const { status: oauth } = useJiraOAuth();
  const { message } = App.useApp();
  const state = getJiraConnectionState({ oauth: oauth.data, account: account.data, oauthFailed: oauth.isError, accountFailed: account.isError });
  const tag = TAGS[state.kind];
  const data = account.data;

  const disconnectButton = state.canDisconnect && <Popconfirm key="disconnect" title={t('settings.jira.account.disconnect_title')} description={t('settings.jira.account.disconnect_description')}
    okButtonProps={{ className: 'max-sm:!min-h-11' }} cancelButtonProps={{ className: 'max-sm:!min-h-11' }}
    onConfirm={async () => {
      try { await disconnect.mutateAsync(); message.success(t('settings.jira.account.disconnected')); }
      catch (error) { message.error(toApiError(error).message); }
    }}><Button type="text" danger className="!text-[color-mix(in_srgb,var(--color-qa-danger)_68%,black)] max-sm:!min-h-11 max-sm:!w-full" loading={disconnect.isPending}>{t('settings.jira.account.disconnect')}</Button></Popconfirm>;

  return <Card className="mb-6" styles={{ body: { minWidth: 0 } }}>
    <section aria-labelledby="jira-account-title" className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <h3 id="jira-account-title" className="m-0 text-base font-semibold text-qa-text">{t('settings.jira.account.title')}</h3>
        <span role="status" className="min-w-0">{tag && <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-medium text-qa-text ${tag.className}`}>{tag.icon}{t(tag.labelKey)}</span>}</span>
      </div>

      {state.kind === 'loading' && <div className="flex min-h-16 items-center"><Spin description={t('settings.jira.account.checking')} /></div>}

      {state.kind !== 'loading' && state.failed.length > 0 && <div className="flex flex-col gap-3">
        {state.failed.includes('oauth') && <Alert type="error" title={t('settings.jira.account.oauth_failed')} action={<Button onClick={() => oauth.refetch()}>{t('settings.jira.retry')}</Button>} />}
        {state.failed.includes('account') && <Alert type="error" title={toApiError(account.error).message} action={<Button onClick={() => account.refetch()}>{t('settings.jira.retry')}</Button>} />}
      </div>}

      {state.kind !== 'loading' && state.kind !== 'error' && <>
        {['connected', 'saved', 'server'].includes(state.kind) && <div className="min-w-0 [overflow-wrap:anywhere]">
          {state.kind === 'server' && <p className="m-0 text-sm text-qa-secondary">{t('settings.jira.account.server_connection')}</p>}
          {state.name && <p className="m-0 font-bold text-qa-text">{state.name}</p>}
          {state.site && <p className="m-0 text-qa-text">{siteHost(state.site)}</p>}
          {data?.validatedAt && <p className="m-0 mt-1 text-xs text-qa-secondary">{t('settings.jira.account.validated', { date: new Date(data.validatedAt).toLocaleString(localeFor()) })}</p>}
        </div>}
        {BODY_TEXT_KEYS[state.kind] && <p className="m-0 text-qa-text">{t(BODY_TEXT_KEYS[state.kind]!)}</p>}
        {state.oauthUnconfigured && <Alert type="info" title={t('settings.jira.account.oauth_pending_title')} description={t('settings.jira.account.oauth_pending_description')} />}
        {state.encryptionMissing && <Alert type="warning" title={t('settings.jira.account.encryption_title')} description={t('settings.jira.account.encryption_description')} />}
        <JiraOAuthConnection state={state}>{state.kind !== 'pending' && disconnectButton}</JiraOAuthConnection>
      </>}
    </section>
  </Card>;
}
