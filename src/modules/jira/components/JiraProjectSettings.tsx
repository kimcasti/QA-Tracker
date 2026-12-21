import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Button, Card, Select, Space, Typography, message } from 'antd';
import { toApiError } from '../../../config/http';
import { useJiraConfigure, useJiraProjects, useJiraStatus, useJiraTypes } from '../hooks/useJira';

export function JiraProjectSettings({ projectKey }: { projectKey: string }) {
  const { t } = useTranslation();
  const status = useJiraStatus(projectKey);
  const [showProjects, setShowProjects] = useState(false);
  const [projectId, setProjectId] = useState<string>();
  const [issueTypeId, setIssueTypeId] = useState<string>();
  const projects = useJiraProjects(projectKey, showProjects);
  const types = useJiraTypes(projectKey, showProjects ? projectId : undefined);
  const save = useJiraConfigure(projectKey);
  useEffect(() => {
    setShowProjects(false);
  }, [projectKey]);
  useEffect(() => {
    setProjectId(status.data?.destination?.projectId);
    setIssueTypeId(status.data?.destination?.issueTypeId);
  }, [status.data?.destination]);
  const error = status.error || (showProjects && (projects.error || types.error || save.error));
  return <Card title={t('settings.jira.project.title')} className="mb-8">
    <Space orientation="vertical" className="w-full" size="middle">
      {status.isLoading && <Typography.Text>{t('settings.jira.project.loading')}</Typography.Text>}
      {error && <Alert type="error" title={toApiError(error).message} action={<Button onClick={() => { void status.refetch(); if (showProjects) void projects.refetch(); if (projectId && showProjects) void types.refetch(); }}>{t('settings.jira.retry')}</Button>} />}
      {status.data && !status.data.configured && <Alert type="info" title={t('settings.jira.project.connect_title')} description={t('settings.jira.project.connect_description')} />}
      {status.data?.configured && <>
        <Typography.Text>{status.data.site}</Typography.Text>
        {status.data.destination && <Typography.Text strong>{t('settings.jira.project.saved_destination', { project: status.data.destination.projectKey, type: status.data.destination.issueTypeName })}</Typography.Text>}
        {!status.data.sendingEnabled && <Alert type="info" title={t('settings.jira.project.sending_disabled')} description={t('settings.jira.project.sending_disabled_description')} />}
        {!showProjects && <Button onClick={() => {
          setProjectId(status.data.destination?.projectId);
          setIssueTypeId(status.data.destination?.issueTypeId);
          save.reset();
          setShowProjects(true);
        }}>{status.data.destination ? t('settings.jira.project.edit') : t('settings.jira.project.check')}</Button>}
        {showProjects && projects.isFetching && <Typography.Text>{t('settings.jira.project.loading_projects')}</Typography.Text>}
        {showProjects && projects.data && <>
          <Typography.Text>{t('settings.jira.project.connected_account', { name: projects.data.accountName })}</Typography.Text>
          <Select disabled={save.isPending} aria-label={t('settings.jira.project.project_label')} className="w-full" showSearch optionFilterProp="label" placeholder={t('settings.jira.project.project_placeholder')} value={projectId} onChange={value => { setProjectId(value); setIssueTypeId(undefined); }} options={projects.data.projects.map(p => ({ value: p.id, label: `${p.key} · ${p.name}` }))} />
          {!projects.data.projects.length && <Typography.Text>{t('settings.jira.project.no_projects')}</Typography.Text>}
          <Select aria-label={t('settings.jira.project.type_label')} className="w-full" placeholder={t('settings.jira.project.type_placeholder')} value={issueTypeId} loading={types.isFetching} disabled={!projectId || save.isPending} onChange={setIssueTypeId} options={(types.data || []).map(type => ({ value: type.id, label: type.name }))} />
          <Button type="primary" disabled={!projectId || !issueTypeId || types.isFetching} loading={save.isPending} onClick={async () => {
            try { await save.mutateAsync({ projectId: projectId!, issueTypeId: issueTypeId! }); setShowProjects(false); message.success(t('settings.jira.project.saved')); } catch { /* Error shown above. */ }
          }}>{t('settings.jira.project.save')}</Button>
        </>}
        {showProjects && <Button disabled={save.isPending} onClick={() => {
          setShowProjects(false);
          setProjectId(status.data.destination?.projectId);
          setIssueTypeId(status.data.destination?.issueTypeId);
          save.reset();
        }}>{t('common.cancel')}</Button>}
      </>}
    </Space>
  </Card>;
}
