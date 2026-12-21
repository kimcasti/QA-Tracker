import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { App, Button, Select } from 'antd';
import { toApiError } from '../../../config/http';
import { useJiraOAuth } from '../hooks/useJiraOAuth';
import { siteHost } from '../utils/jiraSite';
import type { JiraAuthorizeAction, JiraConnectionState } from '../utils/jiraConnectionState';

const touch = 'max-sm:!min-h-11 max-sm:!w-full';
const AUTHORIZE_LABEL_KEYS: Record<Exclude<JiraAuthorizeAction, null>, string> = {
  connect: 'settings.jira.oauth.connect',
  reconnect: 'settings.jira.oauth.reconnect',
  change: 'settings.jira.oauth.change',
  again: 'settings.jira.oauth.again',
  'connect-optional': 'settings.jira.oauth.connect_optional',
};

/** OAuth actions for the Jira card: site picker (pending), the single primary button and the authorize button. */
export function JiraOAuthConnection({ state, children }: { state: JiraConnectionState; children?: ReactNode }) {
  const { t } = useTranslation();
  const { status, start, select } = useJiraOAuth();
  const { message } = App.useApp();
  const [cloudId, setCloudId] = useState<string>();
  const [missingSite, setMissingSite] = useState(false);
  const pending = status.data?.pending ?? null;
  const sites = pending?.sites ?? [];
  // A single site is preselected, but it is still saved with the click.
  const selected = sites.some(site => site.id === cloudId) ? cloudId : sites.length === 1 ? sites[0].id : undefined;
  const busy = start.isPending || select.isPending;

  const authorize = async () => {
    try {
      const result = await start.mutateAsync();
      const url = new URL(result.authorizationUrl);
      if (url.origin !== 'https://auth.atlassian.com' || url.pathname !== '/authorize') throw new Error(t('settings.jira.oauth.invalid_url'));
      window.location.assign(url.href);
    } catch (error) { message.error(toApiError(error).message); }
  };
  const saveSite = async () => {
    if (!pending || !selected) { setMissingSite(true); return; }
    try { await select.mutateAsync({ selectionId: pending.selectionId, cloudId: selected }); message.success(t('settings.jira.oauth.site_connected')); }
    catch (error) { message.error(toApiError(error).message); }
  };

  const authorizeButton = state.authorize && <Button key="authorize" type={state.primary === 'authorize' ? 'primary' : 'default'} className={touch} disabled={select.isPending} loading={start.isPending} onClick={authorize}>{t(AUTHORIZE_LABEL_KEYS[state.authorize])}</Button>;

  if (state.kind === 'pending' && pending) return <div className="flex flex-col gap-4">
    <p className="m-0 text-qa-text">{t('settings.jira.oauth.choose_site')}</p>
    {state.keepsActiveConnection && state.site && <p className="m-0 text-sm text-qa-secondary [overflow-wrap:anywhere]">{t('settings.jira.oauth.keeps_active', { site: siteHost(state.site) })}</p>}
    <div className="flex flex-col gap-1">
      <label htmlFor="jira-site-select" className="font-semibold text-qa-text">{t('settings.jira.oauth.site_label')}</label>
      <Select id="jira-site-select" size="large" className="w-full max-sm:[&_.ant-select-selector]:!min-h-11" placeholder={t('settings.jira.oauth.site_placeholder')} status={missingSite && !selected ? 'error' : undefined} disabled={select.isPending}
        value={selected} onChange={value => { setCloudId(value); setMissingSite(false); }} options={sites.map(site => ({ value: site.id, label: `${site.name} · ${siteHost(site.url)}` }))} />
      {missingSite && !selected && <span role="alert" className="text-sm text-qa-text">{t('settings.jira.oauth.site_required')}</span>}
    </div>
    <div className="flex flex-wrap items-center gap-2">
      <Button type="primary" className={touch} loading={select.isPending} disabled={start.isPending} onClick={saveSite}>{t('settings.jira.oauth.save_site')}</Button>
      {authorizeButton}
    </div>
  </div>;

  if (!authorizeButton && !children) return null;
  return <div className="flex flex-wrap items-center gap-2" aria-busy={busy}>{authorizeButton}{children}</div>;
}
