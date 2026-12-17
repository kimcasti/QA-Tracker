import { useState, type ReactNode } from 'react';
import { App, Button, Select } from 'antd';
import { toApiError } from '../../../config/http';
import { useJiraOAuth } from '../hooks/useJiraOAuth';
import { siteHost } from '../utils/jiraSite';
import type { JiraAuthorizeAction, JiraConnectionState } from '../utils/jiraConnectionState';

const touch = 'max-sm:!min-h-11 max-sm:!w-full';
const AUTHORIZE_LABELS: Record<Exclude<JiraAuthorizeAction, null>, string> = {
  connect: 'Conectar con Jira',
  reconnect: 'Reconectar con Jira',
  change: 'Cambiar cuenta o sitio',
  again: 'Volver a autorizar',
  'connect-optional': 'Conectar mi cuenta de Jira',
};

/** OAuth actions for the Jira card: site picker (pending), the single primary button and the authorize button. */
export function JiraOAuthConnection({ state, children }: { state: JiraConnectionState; children?: ReactNode }) {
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
      if (url.origin !== 'https://auth.atlassian.com' || url.pathname !== '/authorize') throw new Error('La URL de autorización no es válida.');
      window.location.assign(url.href);
    } catch (error) { message.error(toApiError(error).message); }
  };
  const saveSite = async () => {
    if (!pending || !selected) { setMissingSite(true); return; }
    try { await select.mutateAsync({ selectionId: pending.selectionId, cloudId: selected }); message.success('Sitio de Jira conectado'); }
    catch (error) { message.error(toApiError(error).message); }
  };

  const authorizeButton = state.authorize && <Button key="authorize" type={state.primary === 'authorize' ? 'primary' : 'default'} className={touch} disabled={select.isPending} loading={start.isPending} onClick={authorize}>{AUTHORIZE_LABELS[state.authorize]}</Button>;

  if (state.kind === 'pending' && pending) return <div className="flex flex-col gap-4">
    <p className="m-0 text-qa-text">Elige el sitio de Jira donde están tus proyectos.</p>
    {state.keepsActiveConnection && state.site && <p className="m-0 text-sm text-qa-secondary [overflow-wrap:anywhere]">La conexión actual con {siteHost(state.site)} sigue activa hasta que guardes.</p>}
    <div className="flex flex-col gap-1">
      <label htmlFor="jira-site-select" className="font-semibold text-qa-text">Sitio de Jira</label>
      <Select id="jira-site-select" size="large" className="w-full max-sm:[&_.ant-select-selector]:!min-h-11" placeholder="Selecciona tu sitio de Jira" status={missingSite && !selected ? 'error' : undefined} disabled={select.isPending}
        value={selected} onChange={value => { setCloudId(value); setMissingSite(false); }} options={sites.map(site => ({ value: site.id, label: `${site.name} · ${siteHost(site.url)}` }))} />
      {missingSite && !selected && <span role="alert" className="text-sm text-qa-text">Elige un sitio para continuar.</span>}
    </div>
    <div className="flex flex-wrap items-center gap-2">
      <Button type="primary" className={touch} loading={select.isPending} disabled={start.isPending} onClick={saveSite}>Guardar sitio de Jira</Button>
      {authorizeButton}
    </div>
  </div>;

  if (!authorizeButton && !children) return null;
  return <div className="flex flex-wrap items-center gap-2" aria-busy={busy}>{authorizeButton}{children}</div>;
}
