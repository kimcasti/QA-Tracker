import { useState } from 'react';
import { Alert, Button, Image, Modal, Space, Typography, message } from 'antd';
import { ArrowRightOutlined, FolderOutlined, LinkOutlined, SendOutlined } from '@ant-design/icons';
import { toApiError } from '../../../config/http';
import { useJiraCreate, useJiraStatus } from '../hooks/useJira';
import type { JiraIssueDraft, JiraIssueResult } from '../services/jiraService';

const INTEGRATIONS_PATH = '/settings/integrations';
const normalizeSite = (site: string) => {
  try { return new URL(site).origin.toLowerCase(); } catch { return site.trim().replace(/\/+$/, '').toLowerCase(); }
};
const siteHost = (site: string) => {
  try { return new URL(site).host; } catch { return site.replace(/^https?:\/\//, '').replace(/\/+$/, ''); }
};

export function JiraIssueButton({ projectKey, disabled, prepare, onCreated }: {
  projectKey: string; disabled?: boolean; prepare: () => Promise<JiraIssueDraft>; onCreated: (result: JiraIssueResult) => void;
}) {
  const status = useJiraStatus(projectKey);
  const create = useJiraCreate(projectKey);
  const [draft, setDraft] = useState<JiraIssueDraft>();
  const [created, setCreated] = useState<JiraIssueResult>();
  const destination = status.data?.destination;
  const forbidden = Boolean(status.error) && toApiError(status.error).status === 403;
  const accountSite = status.data?.site;
  const accountIssue = !destination || disabled || !status.data ? undefined
    : !status.data.configured ? 'missing'
    : accountSite && normalizeSite(accountSite) !== normalizeSite(destination.site) ? 'other-site' : undefined;
  const accountActions = <Space wrap>
    <Button size="small" type="primary" href={INTEGRATIONS_PATH} target="_blank" rel="noopener noreferrer">Abrir Mis integraciones</Button>
    <Button size="small" loading={status.isFetching} onClick={() => void status.refetch()}>Ya la conecté</Button>
  </Space>;
  return <div className="mt-4">
    {status.error && forbidden && <Typography.Text type="secondary">{toApiError(status.error).message}</Typography.Text>}
    {status.error && !forbidden && <Alert type="error" title={toApiError(status.error).message} action={<Button onClick={() => void status.refetch()}>Reintentar</Button>} />}
    {status.data && !destination && <Typography.Text type="secondary">Configura el destino de Jira en Configuración, pestaña Integraciones.</Typography.Text>}
    {destination && <section aria-label="Destino del reporte para Jira"
      style={{ border: '1px solid #e2e8f0', borderRadius: 12, overflow: 'hidden', background: '#f8fafc' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '9px 12px',
        borderBottom: '1px solid #e2e8f0', color: '#475569', fontSize: 12, fontWeight: 600 }}>
        <SendOutlined style={{ color: '#64748b' }} /> Destino del reporte
        <span style={{ marginLeft: 'auto', color: '#64748b', fontSize: 11, fontWeight: 400 }}>Jira</span>
      </div>
      <div style={{ padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, fontSize: 12, color: '#64748b' }}>
          <FolderOutlined />
          <div style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
            <Typography.Text strong style={{ fontSize: 12 }}>
              {destination.projectKey}{destination.projectName && destination.projectName !== destination.projectKey ? ` · ${destination.projectName}` : ''}
            </Typography.Text>
            <span style={{ display: 'block', fontSize: 11, marginTop: 2 }}>{destination.issueTypeName}</span>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, fontSize: 12, color: '#64748b' }}>
          <LinkOutlined />
          <Typography.Link href={destination.site} target="_blank" rel="noopener noreferrer"
            style={{ fontSize: 12, overflowWrap: 'anywhere', minWidth: 0 }}>
            {destination.site.replace(/^https?:\/\//, '').replace(/\/$/, '')}
          </Typography.Link>
        </div>
      {accountIssue === 'missing' && <Alert type="warning" showIcon title="Conecta tu cuenta de Jira"
        description={<div style={{ overflowWrap: 'anywhere' }}>
          <div>Cada persona crea los reportes con su propia cuenta de Jira. Conéctala una vez en Mis integraciones y vuelve a esta pantalla.</div>
          <div style={{ marginTop: 8 }}>{accountActions}</div>
        </div>} />}
      {accountIssue === 'other-site' && <Alert type="warning" showIcon title="Tu cuenta de Jira está en otro sitio"
        description={<div style={{ overflowWrap: 'anywhere' }}>
          <div>{`Este proyecto envía los reportes a ${siteHost(destination.site)} y tu cuenta está conectada a ${siteHost(accountSite ?? '')}. Reconéctala con el sitio del proyecto en Mis integraciones.`}</div>
          <div style={{ marginTop: 8 }}>{accountActions}</div>
        </div>} />}
      {!accountIssue && <Button size="small" block disabled={disabled} style={{ marginTop: 2, fontSize: 12 }} onClick={async () => {
        try { setDraft(await prepare()); setCreated(undefined); create.reset(); } catch { message.error('Escribe el título del bug para revisar el reporte.'); }
      }}>Vista previa del reporte <ArrowRightOutlined /></Button>}
      </div>
    </section>}
    <Modal title="Revisar reporte para Jira" open={Boolean(draft)} onCancel={() => { if (!create.isPending) setDraft(undefined); }} closable={!create.isPending} mask={{ closable: !create.isPending }} footer={<Space>
      <Button disabled={create.isPending} onClick={() => setDraft(undefined)}>Cerrar</Button>
      <Button type="primary" disabled={!status.data?.sendingEnabled || Boolean(created)} loading={create.isPending} onClick={async () => {
        if (!draft) return;
        try { const result = await create.mutateAsync(draft); setCreated(result); onCreated(result); } catch { /* Error shown in modal. */ }
      }}>Crear en Jira</Button>
    </Space>}>
      <Space orientation="vertical" className="w-full" size="middle">
        {!status.data?.sendingEnabled && <Alert type="info" title="Solo vista previa: envío deshabilitado" description="No se creará ningún ticket hasta que apruebes y se habilite la prueba." />}
        <Typography.Text>{destination?.site} · {destination?.projectKey} · {destination?.issueTypeName}</Typography.Text>
        <Typography.Text strong>{draft?.title}</Typography.Text>
        <Typography.Paragraph className="whitespace-pre-wrap">{draft?.description || 'Sin descripción adicional.'}</Typography.Paragraph>
        {draft?.evidenceImage && <Image src={draft.evidenceImage} alt="Captura que se adjuntará al reporte" />}
        {create.error && <Alert type="error" title={toApiError(create.error).message} />}
        {created && <Alert type={created.warning ? 'warning' : 'success'} title={<a href={created.url} target="_blank" rel="noreferrer">{created.key}: abrir en Jira</a>} description={created.warning || 'Enlace guardado en QA Tracker.'} />}
      </Space>
    </Modal>
  </div>;
}
