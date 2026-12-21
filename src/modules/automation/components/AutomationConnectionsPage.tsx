import { useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { BugitoEmpty } from '../../../components/bugito/BugitoEmpty';
import { GuideLauncher } from '../../../components/guides/GuideLauncher';
import { automationConnectionsGuide } from '../../../components/guides/automationConnectionsGuide';
import { Link, useSearchParams } from 'react-router-dom';
import { Alert, App, Button, Card, Checkbox, Form, Input, Popconfirm, Select, Space, Spin, Typography } from 'antd';
import { useProjects } from '../../projects/hooks/useProjects';
import { getActiveProjects } from '../../projects/utils/projectArchive';
import { AccessDeniedState } from '../../../components/system/AccessDeniedState';
import { toApiError } from '../../../config/http';
import { useWorkspaceAccess } from '../../workspace/hooks/useWorkspaceAccess';
import { useConnections } from '../hooks/useConnections';
import { localeFor } from '../../../i18n/format';

export default function AutomationConnectionsPage() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const projects = useProjects();
  const { list, approve, revoke } = useConnections();
  const { message } = App.useApp();
  const access = useWorkspaceAccess();
  const [confirmed, setConfirmed] = useState(false);
  const errorMessage = (error: unknown) => toApiError(error).message || t('workspace.automation.connections.op_failed');
  // Autorizar una conexión exige rol de ingeniería (la API lo rechaza con 403 para Manager y Viewer).
  if (access.isLoading) return <main className="flex min-h-dvh items-center justify-center bg-qa-bg"><Spin /></main>;
  if (access.isSuccess && !access.canManageAutomation) return <main className="flex min-h-dvh items-center justify-center bg-qa-bg px-4">
    <AccessDeniedState
      title={t('workspace.automation.connections.denied_title')}
      description={t('workspace.automation.connections.denied_desc')}
      action={<Link to="/"><Button type="primary">{t('workspace.automation.connections.back_to_projects')}</Button></Link>} />
  </main>;
  return <main className="min-h-screen bg-slate-50 px-4 py-10">
    <div className="mx-auto max-w-2xl space-y-5">
      <Link to="/">{t('workspace.automation.connections.back_to_projects_arrow')}</Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Typography.Title level={2} className="!mb-0">{t('workspace.automation.connections.title')}</Typography.Title>
        <GuideLauncher guide={automationConnectionsGuide} autoOpen />
      </div>
      <Card title={t('workspace.automation.connections.card_connect')}>
        {approve.isSuccess ? <Alert type="success" showIcon title={t('workspace.automation.connections.authorized')} description={t('workspace.automation.connections.authorized_desc')} /> : <>
          <Typography.Paragraph><Trans i18nKey="workspace.automation.connections.run_intro" components={{ cmd: <Typography.Text code /> }} /></Typography.Paragraph>
          <Form layout="vertical" initialValues={{ code: params.get('code') || '' }} onFinish={async values => {
            try { await approve.mutateAsync({ code: values.code.trim().toUpperCase().replace(/\s/g, ''), projectKey: values.projectKey }); }
            catch (error) { message.error(errorMessage(error)); }
          }}>
            <Form.Item name="code" label={t('workspace.automation.connections.code_label')} rules={[{ required: true }, { pattern: /^[a-fA-F0-9]{16}$/, message: t('workspace.automation.connections.code_pattern') }]}><Input maxLength={16} autoComplete="off" /></Form.Item>
            <Form.Item name="projectKey" label={t('workspace.automation.connections.project_label')} rules={[{ required: true, message: t('workspace.automation.connections.select_project_required') }]}>
              <Select loading={projects.isLoading} showSearch optionFilterProp="label" placeholder={t('workspace.automation.connections.select_project')} options={getActiveProjects(projects.data || []).map(project => ({ value: project.id, label: `${project.name} · ${project.id}` }))} />
            </Form.Item>
            {projects.isError && <Alert type="error" title={t('workspace.automation.connections.projects_error')} action={<Button onClick={() => projects.refetch()}>{t('workspace.automation.connections.retry')}</Button>} />}
            <Typography.Paragraph type="secondary">{t('workspace.automation.connections.permission')}</Typography.Paragraph>
            <Checkbox checked={confirmed} onChange={event => setConfirmed(event.target.checked)}>{t('workspace.automation.connections.confirm_check')}</Checkbox>
            <div className="mt-4"><Button type="primary" htmlType="submit" disabled={!confirmed} loading={approve.isPending}>{t('workspace.automation.connections.authorize')}</Button></div>
          </Form>
        </>}
      </Card>
      <Card title={t('workspace.automation.connections.active_title')}>
        {list.isLoading ? <Spin /> : list.isError ? <Alert type="error" title={t('workspace.automation.connections.load_error')} action={<Button onClick={() => list.refetch()}>{t('workspace.automation.connections.retry')}</Button>} /> : !list.data?.length ? <BugitoEmpty pose="computadora" description={t('workspace.automation.connections.none')} /> : <Space orientation="vertical" className="w-full" size="middle">{list.data.map(connection => <div key={connection.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div><Typography.Text strong>{connection.label}</Typography.Text><div>{connection.projectName} · {connection.projectKey}</div><Typography.Text type="secondary">{t('workspace.automation.connections.expires', { date: new Date(connection.expiresAt).toLocaleDateString(localeFor()) })}</Typography.Text></div>
          <Popconfirm title={t('workspace.automation.connections.revoke_title')} description={t('workspace.automation.connections.revoke_desc')} onConfirm={async () => { try { await revoke.mutateAsync(connection.id); message.success(t('workspace.automation.connections.revoked')); } catch (error) { message.error(errorMessage(error)); } }}><Button danger loading={revoke.isPending}>{t('workspace.automation.connections.revoke')}</Button></Popconfirm>
        </div>)}</Space>}
      </Card>
    </div>
  </main>;
}
