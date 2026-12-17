import type { ReactNode } from 'react';
import { Alert, App, Button, Card, Popconfirm, Spin } from 'antd';
import { CheckCircleFilled, ClockCircleFilled, ExclamationCircleFilled, MinusCircleFilled } from '@ant-design/icons';
import { toApiError } from '../../../config/http';
import { useJiraAccount } from '../hooks/useJiraAccount';
import { useJiraOAuth } from '../hooks/useJiraOAuth';
import { getJiraConnectionState, type JiraConnectionKind } from '../utils/jiraConnectionState';
import { siteHost } from '../utils/jiraSite';
import { JiraOAuthConnection } from './JiraOAuthConnection';

const TAGS: Partial<Record<JiraConnectionKind, { label: string; icon: ReactNode; className: string }>> = {
  connected: { label: 'Conectada', icon: <CheckCircleFilled className="!text-qa-success" />, className: 'border-qa-success bg-qa-success/10' },
  saved: { label: 'Conectada', icon: <CheckCircleFilled className="!text-qa-success" />, className: 'border-qa-success bg-qa-success/10' },
  server: { label: 'Conectada', icon: <CheckCircleFilled className="!text-qa-success" />, className: 'border-qa-success bg-qa-success/10' },
  disconnected: { label: 'Sin conectar', icon: <MinusCircleFilled className="!text-qa-secondary" />, className: 'border-qa-border bg-qa-bg' },
  reconnect: { label: 'Necesita reconexión', icon: <ExclamationCircleFilled className="!text-qa-warning" />, className: 'border-qa-warning bg-qa-warning/15' },
  pending: { label: 'Falta elegir el sitio', icon: <ClockCircleFilled className="!text-qa-warning" />, className: 'border-qa-warning bg-qa-warning/15' },
};

const BODY_TEXT: Partial<Record<JiraConnectionKind, string>> = {
  connected: 'Todo listo. Puedes enviar reportes a Jira desde los proyectos que usen este sitio.',
  saved: 'Todo listo. Puedes enviar reportes a Jira desde los proyectos que usen este sitio.',
  server: 'Puedes conectar tu propia cuenta de Jira para crear los reportes con tu nombre.',
  disconnected: 'Conéctala para crear tickets y comentar en Jira con tu nombre. Nada se envía sin que lo confirmes.',
  reconnect: 'El acceso a Jira venció o se retiró. Vuelve a autorizar tu cuenta para seguir enviando reportes.',
};

export function JiraAccountSettings() {
  const { status: account, disconnect } = useJiraAccount();
  const { status: oauth } = useJiraOAuth();
  const { message } = App.useApp();
  const state = getJiraConnectionState({ oauth: oauth.data, account: account.data, oauthFailed: oauth.isError, accountFailed: account.isError });
  const tag = TAGS[state.kind];
  const data = account.data;

  const disconnectButton = state.canDisconnect && <Popconfirm key="disconnect" title="¿Desconectar tu cuenta de Jira?" description="Se eliminarán las credenciales guardadas en QA Tracker. Los tickets se conservan. Puedes retirar también el acceso desde tu cuenta de Atlassian."
    okButtonProps={{ className: 'max-sm:!min-h-11' }} cancelButtonProps={{ className: 'max-sm:!min-h-11' }}
    onConfirm={async () => {
      try { await disconnect.mutateAsync(); message.success('Cuenta de Jira desconectada'); }
      catch (error) { message.error(toApiError(error).message); }
    }}><Button type="text" danger className="!text-[color-mix(in_srgb,var(--color-qa-danger)_68%,black)] max-sm:!min-h-11 max-sm:!w-full" loading={disconnect.isPending}>Desconectar</Button></Popconfirm>;

  return <Card className="mb-6" styles={{ body: { minWidth: 0 } }}>
    <section aria-labelledby="jira-account-title" className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <h3 id="jira-account-title" className="m-0 text-base font-semibold text-qa-text">Mi cuenta de Jira</h3>
        <span role="status" className="min-w-0">{tag && <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-medium text-qa-text ${tag.className}`}>{tag.icon}{tag.label}</span>}</span>
      </div>

      {state.kind === 'loading' && <div className="flex min-h-16 items-center"><Spin description="Consultando la conexión…" /></div>}

      {state.kind !== 'loading' && state.failed.length > 0 && <div className="flex flex-col gap-3">
        {state.failed.includes('oauth') && <Alert type="error" title="No se pudo consultar la conexión OAuth" action={<Button onClick={() => oauth.refetch()}>Reintentar</Button>} />}
        {state.failed.includes('account') && <Alert type="error" title={toApiError(account.error).message} action={<Button onClick={() => account.refetch()}>Reintentar</Button>} />}
      </div>}

      {state.kind !== 'loading' && state.kind !== 'error' && <>
        {['connected', 'saved', 'server'].includes(state.kind) && <div className="min-w-0 [overflow-wrap:anywhere]">
          {state.kind === 'server' && <p className="m-0 text-sm text-qa-secondary">Conexión actual configurada en el servidor</p>}
          {state.name && <p className="m-0 font-bold text-qa-text">{state.name}</p>}
          {state.site && <p className="m-0 text-qa-text">{siteHost(state.site)}</p>}
          {data?.validatedAt && <p className="m-0 mt-1 text-xs text-qa-secondary">Validada: {new Date(data.validatedAt).toLocaleString()}</p>}
        </div>}
        {BODY_TEXT[state.kind] && <p className="m-0 text-qa-text">{BODY_TEXT[state.kind]}</p>}
        {state.oauthUnconfigured && <Alert type="info" title="OAuth pendiente de configuración" description="Falta registrar la aplicación en Atlassian y configurar sus credenciales en el backend." />}
        {state.encryptionMissing && <Alert type="warning" title="Falta configurar el cifrado en el servidor" description="El administrador debe habilitar el almacenamiento seguro antes de guardar una conexión." />}
        <JiraOAuthConnection state={state}>{state.kind !== 'pending' && disconnectButton}</JiraOAuthConnection>
      </>}
    </section>
  </Card>;
}
