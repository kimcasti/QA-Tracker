import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Alert, Button, Card, Collapse, Empty, Input, Modal, Progress, Select, Space, Table, Tabs, Tag, Typography } from 'antd';
import { CheckCircleFilled, CloseCircleFilled, SearchOutlined } from '@ant-design/icons';
import { toApiError } from '../../../config/http';
import { tr } from '../../../i18n/format';
import { AutomationJobResults } from './AutomationJobResults';
import { useAutomationRunner } from '../hooks/useAutomationRunner';
import { runnerReferenceProblem, runnerService, type AutomationEnvironment, type AutomationJob, type RunnerCase } from '../services/runnerService';

interface Props {
  runId: string;
  hasUnsavedChanges: boolean;
  onResults: (job: AutomationJob) => Promise<void>;
}
const stateLabel = (state: AutomationJob['state']) => tr(`workspace.automation.run.state_${state}`);
function errorMessage(error: unknown) {
  return toApiError(error).message || tr('workspace.automation.run.contact_failed');
}
function JobResults({ runId, jobId, executionNumber }: { runId: string; jobId: number; executionNumber: number }) {
  const { t } = useTranslation();
  const query = useQuery({ queryKey: ['automation-job-results', runId, jobId],
    queryFn: () => runnerService.details(runId, jobId), staleTime: Infinity });
  if (query.isPending) return <Typography.Text>{t('workspace.automation.run.loading_results')}</Typography.Text>;
  if (query.isError) return <Alert type="error" title={errorMessage(query.error)}
    action={<Button onClick={() => void query.refetch()}>{t('workspace.automation.run.retry')}</Button>} />;
  return <AutomationJobResults job={query.data} executionNumber={executionNumber} />;
}
function JobProgress({ runId, job }: { runId: string; job: AutomationJob }) {
  const { t } = useTranslation();
  const { data } = useQuery({ queryKey: ['automation-job-results', runId, job.id],
    queryFn: () => runnerService.details(runId, job.id), staleTime: Infinity, enabled: job.state === 'completed' });
  const outcomes = data?.outcomes || [];
  const passed = job.state === 'completed' && outcomes.length > 0 && outcomes.length === job.cases.length && outcomes.every(item => item.status === 'passed');
  const failed = outcomes.some(item => item.status === 'failed');
  const interrupted = job.state === 'interrupted';
  const label = interrupted ? stateLabel('interrupted') : failed ? t('workspace.automation.run.with_failures') : passed ? t('workspace.automation.run.passed') : stateLabel(job.state);
  return <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px 12px',
    padding: '10px 12px', marginBottom: 12, border: '1px solid #d9e5ef', borderRadius: 10, background: '#f7fafc' }}>
    <Progress style={{ flex: '1 1 140px', minWidth: 0, margin: 0 }}
      percent={job.cases.length ? Math.round(job.completedCount / job.cases.length * 100) : 0}
      showInfo={false} size="small" strokeLinecap="round"
      strokeColor={{ '0%': '#00a9ee', '100%': interrupted || failed ? '#f3b56a' : passed ? '#93e58d' : '#38c5d5' }}
      status={job.state === 'running' ? 'active' : 'normal'} />
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#5d748b' }}>
      {job.completedCount}/{job.cases.length} {label}
      {passed && <CheckCircleFilled style={{ color: '#52c878', fontSize: 16 }} />}
      {(failed || interrupted) && <CloseCircleFilled style={{ color: '#df8950', fontSize: 16 }} />}
    </span>
  </div>;
}
export function RunAutomationButton({ runId, hasUnsavedChanges, onResults }: Props) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [connectionKey, setConnectionKey] = useState<string>();
  const [environment, setEnvironment] = useState<AutomationEnvironment>('local');
  const [selected, setSelected] = useState<string[]>([]);
  const [caseSearch, setCaseSearch] = useState('');
  const [caseResultFilter, setCaseResultFilter] = useState<'all' | 'latestFailed'>('all');
  const [casePage, setCasePage] = useState(1);
  const [refreshError, setRefreshError] = useState('');
  const [selectedJobId, setSelectedJobId] = useState<string>();
  const [section, setSection] = useState<string>();
  const requestId = useRef(crypto.randomUUID());
  const refreshed = useRef(new Set<number>());
  const submitting = useRef(false);
  const { inspection, enqueue } = useAutomationRunner(runId, open);
  const data = inspection.data;
  const jobs = [...(data?.jobs || [])].sort((a, b) => b.id - a.id);
  const latestFinishedJob = jobs.find(job => job.state === 'completed' || job.state === 'interrupted');
  const latestJobResults = useQuery({
    queryKey: ['automation-job-results', runId, latestFinishedJob?.id],
    queryFn: () => runnerService.details(runId, latestFinishedJob!.id),
    enabled: open && caseResultFilter === 'latestFailed' && Boolean(latestFinishedJob),
    staleTime: Infinity, retry: false,
  });
  const filteringLatest = caseResultFilter === 'latestFailed';
  const latestResultsUnavailable = filteringLatest && Boolean(latestFinishedJob) &&
    (latestJobResults.isPending || latestJobResults.isError);
  const totalJobs = data?.totalJobs ?? jobs.length;
  const activeJobKey = jobs.some(job => String(job.id) === selectedJobId) ? selectedJobId : jobs[0] && String(jobs[0].id);
  const hasExecutedTests = data?.jobs.some(job => job.state === 'completed' || job.state === 'interrupted');
  const automationTitle = hasExecutedTests ? t('workspace.automation.run.title_consult') : t('workspace.automation.run.title_run');
  const connections = data?.connections
    ? data.connections.map(item => ({ ...item, key: `connection:${item.id}` }))
    : (data?.runners || []).map(item => ({ ...item, key: `runner:${item.id}`, runnerId: item.id, isOwnConnection: false }));
  const connection = connections.find(item => item.key === connectionKey);
  const runner = data?.runners.find(item => item.id === connection?.runnerId);
  const supportedEnvironments = runner?.environments || ['local'];
  const environmentAvailable = supportedEnvironments.includes(environment);
  const active = data?.jobs.find(job => ['pending', 'running'].includes(job.state));
  const problem = (item: RunnerCase) => runnerReferenceProblem(item.reference, runner, data?.duplicateReferences);
  const selectedCases = data?.cases.filter(item => selected.includes(item.caseId)) || [];
  const search = caseSearch.trim().toLocaleLowerCase();
  const failedReferences = new Set((latestJobResults.data?.outcomes || [])
    .filter(outcome => outcome.status === 'failed').map(outcome => outcome.automationReference));
  const latestFailedCases = new Map((latestJobResults.data?.cases || [])
    .filter(item => failedReferences.has(item.reference)).map(item => [item.caseId, item.reference]));
  const filteredCases = (data?.cases || []).filter(item =>
    item.title.toLocaleLowerCase().includes(search) && (!filteringLatest ||
      (!latestResultsUnavailable && latestFailedCases.get(item.caseId) === item.reference)));
  const visibleCaseIds = new Set(filteredCases.map(item => item.caseId));
  const hiddenSelectedCount = selected.filter(id => !visibleCaseIds.has(id)).length;
  const invalid = selectedCases.some(item => problem(item));
  const blocked = !data?.canRun || !runner?.online || runner.busy || Boolean(active) || !selected.length ||
    selectedCases.length !== selected.length || invalid || !environmentAvailable || hasUnsavedChanges || inspection.isError || latestResultsUnavailable;

  useEffect(() => {
    setCaseSearch(''); setCaseResultFilter('all'); setCasePage(1);
  }, [runId]);

  useEffect(() => {
    if (!open || !data || hasUnsavedChanges) return;
    for (const job of data.jobs) {
      if (job.state !== 'completed' || refreshed.current.has(job.id)) continue;
      refreshed.current.add(job.id);
      void onResults(job).catch(error => {
        refreshed.current.delete(job.id);
        setRefreshError(errorMessage(error));
      });
    }
  }, [data, open, onResults, hasUnsavedChanges]);

  const submit = async () => {
    if (blocked || submitting.current) return;
    submitting.current = true;
    try {
      const job = await enqueue.mutateAsync({ runnerId: runner!.id, caseIds: selected, requestId: requestId.current, environment });
      setSelectedJobId(String(job.id));
      setSection('history');
      requestId.current = crypto.randomUUID();
      setSelected([]);
    } catch { /* Mutation error is rendered below; keep request id for safe retry. */ }
    finally { submitting.current = false; }
  };
  return <>
    <Button onClick={() => { setSelectedJobId(undefined); setSection(undefined); setOpen(true); }}>{automationTitle}</Button>
    <Modal title={automationTitle} open={open} onCancel={() => setOpen(false)}
      width="min(1400px, 94vw)" style={{ top: 24, paddingBottom: 24 }}
      styles={{ body: { maxHeight: 'calc(100dvh - 160px)', overflowY: 'auto' } }}
      footer={<Space><Button onClick={() => setOpen(false)}>{t('workspace.automation.run.close')}</Button>
        <Button type="primary" loading={enqueue.isPending} disabled={blocked} onClick={() => void submit()}>
          {t('workspace.automation.run.run_cases', { count: selected.length })}
        </Button></Space>}>
      <Space orientation="vertical" style={{ width: '100%' }} size="middle">
        {(section || (jobs.length ? 'history' : 'cases')) === 'cases' && <Typography.Paragraph>
          {t('workspace.automation.run.select_hint')}
        </Typography.Paragraph>}
        {hasUnsavedChanges && <Alert type="warning" title={t('workspace.automation.run.save_draft')} />}
        {(inspection.isError || enqueue.isError || refreshError) && <Alert type="error"
          title={refreshError || errorMessage(enqueue.error || inspection.error)} />}
        <Tabs activeKey={section || (jobs.length ? 'history' : 'cases')} onChange={setSection} tabBarGutter={32}
          items={[{ key: 'cases', label: t('workspace.automation.run.tab_cases'), children: <Space orientation="vertical" size="middle" style={{ width: '100%' }}>
        <Select aria-label={t('workspace.automation.run.runner_aria')} placeholder={t('workspace.automation.run.select_connection')} style={{ width: '100%' }}
          loading={inspection.isLoading}
          value={connection?.key} onChange={key => { setConnectionKey(key); setSelected([]); requestId.current = crypto.randomUUID(); }}
          options={connections.map(item => ({ value: item.key,
            label: item.label + (item.isOwnConnection ? t('workspace.automation.run.own_connection') : '') +
              (!item.online ? t('workspace.automation.run.runner_offline') : item.busy ? t('workspace.automation.run.busy') : t('workspace.automation.run.available')),
            disabled: !item.online || item.busy }))} />
        <Space orientation="vertical" style={{ width: '100%' }}>
          <Typography.Text strong>{t('workspace.automation.run.environment')}</Typography.Text>
          <Select aria-label={t('workspace.automation.run.environment')} value={environment} style={{ width: '100%' }}
            disabled={Boolean(active) || enqueue.isPending}
            onChange={value => { setEnvironment(value); requestId.current = crypto.randomUUID(); }}
            options={[{ value: 'local', label: 'Local' }, { value: 'test', label: 'Test' }]} />
          {runner && !environmentAvailable && <Alert type="warning"
            title={t('workspace.automation.run.env_unavailable')} />}
        </Space>
        {data && connections.some(item => !item.online) && <Typography.Paragraph type="secondary">
          {t('workspace.automation.run.offline_hint')}
        </Typography.Paragraph>}
        {data && !data.runners.some(item => item.online) && <Alert type="info"
          title={t('workspace.automation.run.no_runners')} />}
        <Card className="rounded-2xl shadow-sm border-slate-100"
          title={<div className="flex flex-col gap-1 py-2">
            <span className="text-slate-800 font-bold">{t('workspace.automation.run.tab_cases')}</span>
            <span className="text-xs text-slate-400 font-normal whitespace-normal">{t('workspace.automation.run.select_to_run')}</span>
          </div>}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
          <Input aria-label={t('workspace.automation.run.search')} placeholder={t('workspace.automation.run.search')}
            allowClear prefix={<SearchOutlined aria-hidden="true" />} value={caseSearch}
            style={{ flex: '1 1 240px', minWidth: 0 }}
            onChange={event => { setCaseSearch(event.target.value); setCasePage(1); }} />
          <Select aria-label={t('workspace.automation.run.filter_aria')} value={caseResultFilter}
            style={{ width: 280, maxWidth: '100%' }}
            onChange={value => { setCaseResultFilter(value); setCasePage(1); }}
            options={[{ label: t('workspace.automation.run.filter_all'), value: 'all' },
              { label: t('workspace.automation.run.filter_failed'), value: 'latestFailed' }]} />
        </div>
        <Typography.Paragraph type="secondary" style={{ fontSize: 12 }}>
          {t('workspace.automation.run.showing', { shown: filteredCases.length, total: data?.cases.length || 0, selected: selected.length })}
          {hiddenSelectedCount > 0 ? t('workspace.automation.run.outside_filter', { count: hiddenSelectedCount }) : ''}
        </Typography.Paragraph>
        {filteringLatest && latestFinishedJob && latestJobResults.isError && <Alert type="error"
          title={t('workspace.automation.run.latest_failed_error')}
          action={<Button onClick={() => void latestJobResults.refetch()}>{t('workspace.automation.run.retry')}</Button>} />}
        <Table<RunnerCase> rowKey="caseId" className="executive-table [&_thead_th]:whitespace-nowrap"
          tableLayout="fixed" loading={inspection.isLoading || (filteringLatest && Boolean(latestFinishedJob) && latestJobResults.isPending)} scroll={{ x: 1000 }}
          dataSource={filteredCases} pagination={{ pageSize: 8, current: casePage, onChange: setCasePage }}
          rowSelection={{ preserveSelectedRowKeys: true, selectedRowKeys: selected, onChange: keys => {
            setSelected(keys.map(String)); requestId.current = crypto.randomUUID();
          }, getCheckboxProps: row => ({ disabled: Boolean(problem(row)) || Boolean(active) }) }}
          locale={{ emptyText: filteringLatest && !latestFinishedJob
            ? t('workspace.automation.run.empty_no_finished')
            : search || filteringLatest ? t('workspace.automation.run.empty_filters')
              : t('workspace.automation.run.empty_run') }}
          columns={[
            { title: t('workspace.automation.run.col_case'), dataIndex: 'title', width: '32%', render: (title: string) => <Typography.Text strong>{title}</Typography.Text> },
            { title: t('workspace.automation.run.col_module'), dataIndex: 'module', width: 150, render: (module: string) => <Tag variant="filled">{module || t('workspace.automation.run.no_module')}</Tag> },
            { title: t('workspace.automation.run.col_reference'), dataIndex: 'reference', render: (ref: string) => <Typography.Text type="secondary" style={{ fontFamily: 'monospace', fontSize: 12, overflowWrap: 'anywhere' }}>{ref || t('workspace.automation.run.no_reference')}</Typography.Text> },
            { title: t('workspace.automation.run.col_link'), width: 180, render: (_, row) => problem(row) ? <Tag color="red">{problem(row)}</Tag> : <Tag color="green">{t('workspace.automation.run.valid')}</Tag> },
          ]} />
        </Card>
        </Space> }, { key: 'history', label: t('workspace.automation.run.tab_history'), children: jobs.length > 0 ? <Tabs activeKey={activeJobKey} onChange={setSelectedJobId}
          tabBarGutter={32} destroyOnHidden style={{ minWidth: 0 }}
          items={jobs.map((job, index) => ({
            key: String(job.id), label: t('workspace.automation.run.run_label', { n: totalJobs - index }),
            children: <Card className="rounded-2xl shadow-sm border-slate-100"
              title={<div className="flex flex-col gap-1 py-2">
                <span className="text-slate-800 font-bold">{t('workspace.automation.run.run_title', { n: totalJobs - index, state: stateLabel(job.state) })}</span>
                <span className="text-xs text-slate-400 font-normal whitespace-normal">{t('workspace.automation.run.run_subtitle')}</span>
              </div>}>
          <JobProgress runId={runId} job={job} />
          <Typography.Paragraph>{t('workspace.automation.run.environment_label')} <Tag>{job.environment === 'test' ? 'Test' : 'Local'}</Tag></Typography.Paragraph>
          {job.message && <Alert type="warning" title={job.message} />}
          {job.state === 'completed' && <Collapse ghost defaultActiveKey={['results']} items={[{
            key: 'results', label: t('workspace.automation.run.view_results'),
            children: <JobResults runId={runId} jobId={job.id} executionNumber={totalJobs - index} />,
          }]} />}
        </Card>,
          }))} /> : <Empty description={t('workspace.automation.run.no_runs')} /> }]} />
      </Space>
    </Modal>
  </>;
}
