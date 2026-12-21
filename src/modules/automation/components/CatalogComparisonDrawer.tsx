import React from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Alert, Button, Drawer, Empty, List, Modal, Select, Space, Spin, Tabs, Tag, Typography, message } from 'antd';
import { ArrowRightOutlined, CheckCircleOutlined, CodeOutlined, CopyOutlined, FolderOpenOutlined, HistoryOutlined, LinkOutlined, ReloadOutlined, SearchOutlined } from '@ant-design/icons';
import CatalogTabGuide from './CatalogTabGuide';
import './CatalogComparisonDrawer.css';
import { toApiError } from '../../../config/http';
import { formatDateTime } from '../../../i18n/format';
import { useCatalogComparison } from '../hooks/useCatalogComparison';
import { compareCatalog, suggestCatalogCases } from '../utils/catalogComparison';
import type { AutomationEnvironment } from '../services/runnerService';

export default function CatalogComparisonDrawer({ projectId, onClose }: { projectId: string; onClose: () => void }) {
  const { t } = useTranslation();
  const [requestId, setRequestId] = React.useState<number>();
  const [connectionId, setConnectionId] = React.useState<number>();
  const [environment, setEnvironment] = React.useState<AutomationEnvironment>('local');
  const [selection, setSelection] = React.useState<Record<string, string>>({});
  const [reviewOpen, setReviewOpen] = React.useState(false);
  const [savedCount, setSavedCount] = React.useState(0);
  // Keep identifiers across network retries so lost responses cannot duplicate operations.
  const detectionAttempt = React.useRef<{ key: string; id: string }>(undefined);
  const assignmentAttempt = React.useRef<{ key: string; id: string }>(undefined);
  const { connections, request, details, assign } = useCatalogComparison(projectId, requestId);
  const connection = connections.data?.find(item => item.id === connectionId);
  React.useEffect(() => {
    if (connectionId == null && connections.data?.length === 1) setConnectionId(connections.data[0].id);
  }, [connections.data, connectionId]);
  React.useEffect(() => {
    if (connection && !connection.environments.includes(environment)) setEnvironment(connection.environments[0]);
  }, [connection, environment]);
  const catalog = details.data;
  const cases = catalog?.cases || [];
  const comparison = React.useMemo(() => compareCatalog(catalog?.references || [], cases), [catalog]);
  const busy = request.isPending || (Boolean(requestId) && details.isPending) || ['pending', 'running'].includes(catalog?.state || '');
  const selected = Object.entries(selection).map(([reference, caseId]) => ({ reference, item: cases.find(item => item.id === caseId) }))
    .filter(row => row.item && comparison.unassigned.includes(row.reference));
  const selectedIds = new Set(selected.map(row => row.item!.id));
  const selectCase = (reference: string, caseId?: string) => {
    setSavedCount(0);
    setSelection(previous => {
      const next = { ...previous };
      if (caseId) next[reference] = caseId; else delete next[reference];
      return next;
    });
  };
  const start = async () => {
    if (!connection?.runnerId || busy) return;
    const key = `${connection.runnerId}:${environment}`;
    if (detectionAttempt.current?.key !== key) detectionAttempt.current = { key, id: crypto.randomUUID() };
    try {
      const result = await request.mutateAsync({ runnerId: connection.runnerId, environment, requestId: detectionAttempt.current.id });
      setRequestId(result.id); setSelection({}); setSavedCount(0);
      detectionAttempt.current = undefined;
    } catch (error) { message.error(toApiError(error).message); }
  };
  const save = async () => {
    if (!catalog?.catalogHash || !selected.length) return;
    const assignments = selected.map(row => ({ caseId: row.item!.id, reference: row.reference, snapshot: row.item!.snapshot }));
    const key = JSON.stringify(assignments);
    if (assignmentAttempt.current?.key !== key) assignmentAttempt.current = { key, id: crypto.randomUUID() };
    try {
      const result = await assign.mutateAsync({ requestId: assignmentAttempt.current.id, catalogHash: catalog.catalogHash, assignments });
      setSavedCount(result.saved.length); setSelection({}); setReviewOpen(false); assignmentAttempt.current = undefined;
      message.success(t('workspace.automation.catalog.assigned', { count: result.saved.length }));
    } catch (error) { message.error(toApiError(error).message); }
  };
  const labels = (item: typeof cases[number]) => `${item.module} · ${item.functionality} · ${item.title}`;
  const catalogConnection = connections.data?.find(item => item.runnerId === catalog?.runnerId);
  return <>
    <Drawer open rootClassName="catalog-comparison" title={<div className="catalog-title"><span className="catalog-title-icon"><LinkOutlined /></span><div>{t('workspace.automation.catalog.title')}<div className="catalog-title-caption">{t('workspace.automation.catalog.title_caption')}</div></div></div>} onClose={() => { if (!assign.isPending) onClose(); }} closable={!assign.isPending} size="large"
      styles={{ wrapper: { width: 'min(1100px, 100vw)' } }}
      footer={<div className="catalog-footer">
        <div role="status" aria-live="polite"><strong>{selected.length ? t('workspace.automation.catalog.ready', { count: selected.length }) : t('workspace.automation.catalog.start')}</strong><div className="catalog-footer-caption">{t('workspace.automation.catalog.footer_caption', { selected: selected.length, unassigned: comparison.unassigned.length })}</div></div>
        <Button type="primary" icon={<CheckCircleOutlined />} disabled={!selected.length || selected.length > 200 || busy || assign.isPending || details.isFetching || details.isError} onClick={() => setReviewOpen(true)}>{t('workspace.automation.catalog.review_links')}</Button>
      </div>}>
      <div className="catalog-content">
        <div className="catalog-intro"><Typography.Paragraph>{t('workspace.automation.catalog.intro')}</Typography.Paragraph><div className="catalog-steps" aria-label={t('workspace.automation.catalog.steps_aria')}><span><b>1</b> {t('workspace.automation.catalog.step1')}</span><span><b>2</b> {t('workspace.automation.catalog.step2')}</span><span><b>3</b> {t('workspace.automation.catalog.step3')}</span></div></div>
        <section className="catalog-source" aria-labelledby="catalog-source-title">
        <h3 id="catalog-source-title"><FolderOpenOutlined /> {t('workspace.automation.catalog.detect_heading')}</h3>
        <p className="catalog-help">{t('workspace.automation.catalog.detect_help')}</p>
        {connections.isError ? <Alert type="error" showIcon title={t('workspace.automation.catalog.connections_error')} action={<Button onClick={() => void connections.refetch()}>{t('workspace.automation.catalog.retry')}</Button>} /> : connections.isLoading ? <Spin /> : !connections.data?.length ?
          <Alert type="info" showIcon title={t('workspace.automation.catalog.connect_title')} description={<Trans i18nKey="workspace.automation.catalog.connect_desc" components={{ cmd: <Typography.Text code /> }} />} /> : null}
        <div className="catalog-controls">
          <div className="catalog-field"><label>{t('workspace.automation.catalog.folder_label')}</label><Select aria-label={t('workspace.automation.catalog.connection_aria')} placeholder={t('workspace.automation.catalog.select_connection')} value={connectionId} disabled={busy || assign.isPending}
            options={connections.data?.map(item => ({ value: item.id, label: `${item.label}${!item.online ? t('workspace.automation.catalog.disconnected') : item.busy ? t('workspace.automation.catalog.busy') : ''}` }))}
            onChange={id => { setConnectionId(id); detectionAttempt.current = undefined; }} /></div>
          <div className="catalog-field"><label>{t('workspace.automation.catalog.environment')}</label><Select aria-label={t('workspace.automation.catalog.detect_env_aria')} value={environment} disabled={!connection || busy || assign.isPending}
            options={(connection?.environments || ['local']).map(value => ({ value, label: value === 'local' ? 'Local' : 'Test' }))} onChange={value => setEnvironment(value)} /></div>
          <Button type="primary" icon={<ReloadOutlined />} loading={busy}
            disabled={!connection?.online || !connection.compatible || connection.busy || assign.isPending}
            onClick={() => void start()}>{t('workspace.automation.catalog.fetch_compare')}</Button>
        </div>
        {connection && <div className="catalog-connection-status"><span className={`catalog-dot${connection.online ? ' is-online' : ''}`} />{connection.online ? t('workspace.automation.catalog.folder_connected') : t('workspace.automation.catalog.folder_disconnected')}<span>{t('workspace.automation.catalog.detect_only')}</span></div>}
        </section>
        {connection && !connection.online && <Alert type="info" showIcon title={t('workspace.automation.catalog.runner_offline')} description={<Trans i18nKey="workspace.automation.catalog.runner_offline_desc" components={{ cmd: <Typography.Text code /> }} />} />}
        {connection?.online && !connection.compatible && <Alert type="warning" showIcon title={t('workspace.automation.catalog.update_runner')} description={t('workspace.automation.catalog.update_runner_desc')} />}
        {connection?.busy && !busy && <Alert type="info" showIcon title={t('workspace.automation.catalog.runner_busy')} description={t('workspace.automation.catalog.runner_busy_desc')} />}
        {details.isError && <Alert type="error" showIcon title={t('workspace.automation.catalog.update_failed')} action={<Button onClick={() => void details.refetch()}>{t('workspace.automation.catalog.retry')}</Button>} />}
        {busy && <Alert type="info" showIcon icon={<Spin size="small" />} title={t('workspace.automation.catalog.detecting')} description={t('workspace.automation.catalog.detecting_desc')} />}
        {catalog?.state === 'failed' && <Alert type="error" showIcon title={t('workspace.automation.catalog.detect_failed')} description={catalog.error} />}
        {assign.isError && <Alert type="error" showIcon title={toApiError(assign.error).message}
          action={<Button disabled={details.isFetching} onClick={() => { setReviewOpen(false); setSelection({}); assignmentAttempt.current = undefined; void details.refetch(); }}>{t('workspace.automation.catalog.refresh_comparison')}</Button>} />}
        {!!savedCount && <Alert type="success" showIcon title={t('workspace.automation.catalog.saved_title', { count: savedCount })} description={t('workspace.automation.catalog.pending_desc', { count: comparison.unassigned.length })} />}
        {catalog?.state === 'completed' && <>
          <div className="catalog-results-heading"><div><h3>{t('workspace.automation.catalog.link_heading')}</h3><p className="catalog-help">{t('workspace.automation.catalog.link_help')}</p></div><Tag color="cyan">{t('workspace.automation.catalog.tests_detected', { count: catalog.references.length })}</Tag></div>
          <div className="catalog-detection-meta"><CheckCircleOutlined /> {t('workspace.automation.catalog.catalog_updated')}<span>{catalogConnection?.label || t('workspace.automation.catalog.selected_connection')} · {catalog.environment === 'local' ? 'Local' : 'Test'} · {t('workspace.automation.catalog.detected_at', { date: formatDateTime(catalog.finishedAt!, { year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }) })}</span></div>
          {!catalog.references.length && <Alert type="info" showIcon title={t('workspace.automation.catalog.no_tests')} description={t('workspace.automation.catalog.no_tests_desc')} />}
          <Tabs items={[
            { key: 'unassigned', label: t('workspace.automation.catalog.tab_unassigned', { count: comparison.unassigned.length }), icon: <LinkOutlined aria-hidden="true" />, children: <><CatalogTabGuide tab="unassigned" />
              <List dataSource={comparison.unassigned} locale={{ emptyText: <Empty description={t('workspace.automation.catalog.none_pending')} /> }} renderItem={reference => {
                const available = cases.filter(item => !selectedIds.has(item.id) || selection[reference] === item.id);
                const suggestions = suggestCatalogCases(reference, available);
                const separator = reference.indexOf('::');
                const chosenCase = cases.find(item => item.id === selection[reference]);
                const replacesReference = Boolean(chosenCase?.reference && chosenCase.reference !== reference);
                const displacesReference = replacesReference && comparison.registered.some(row => row.reference === chosenCase!.reference && row.cases.length === 1);
                return <List.Item className={`catalog-reference-card${selection[reference] ? ' is-selected' : ''}`}><div className="catalog-reference-content">
                  <div className="catalog-reference-heading"><div className="catalog-reference-name"><span className="catalog-test-icon"><CodeOutlined /></span><Typography.Text strong>{reference.slice(separator + 2)}</Typography.Text></div><Tag color={selection[reference] ? 'green' : 'gold'}>{selection[reference] ? t('workspace.automation.catalog.ready_tag') : t('workspace.automation.catalog.pending_tag')}</Tag></div>
                  <div className="catalog-reference-path">{reference.slice(0, separator)}</div>
                  {suggestions.length > 0 && <div className="catalog-suggestions"><Typography.Text type="secondary">{t('workspace.automation.catalog.suggested')}</Typography.Text><Space wrap>{suggestions.map(item =>
                    <Button key={item.id} size="small" icon={<LinkOutlined aria-hidden="true" />} title={labels(item)} onClick={() => selectCase(reference, item.id)}>{item.title}</Button>)}</Space></div>}
                  {!suggestions.length && <Typography.Text type="secondary">{t('workspace.automation.catalog.no_suggestions')}</Typography.Text>}
                  <div className="catalog-case-field"><label>{t('workspace.automation.catalog.link_to_case')}</label><Select aria-label={t('workspace.automation.catalog.case_for', { reference })} className="w-full" showSearch allowClear optionFilterProp="label" placeholder={t('workspace.automation.catalog.search_case')}
                    value={selection[reference]} options={available.map(item => ({ value: item.id, label: `${labels(item)}${item.reference ? t('workspace.automation.catalog.already_linked') : ''}` }))} onChange={id => selectCase(reference, id)} /></div>
                  {replacesReference && <Alert type="warning" showIcon title={t('workspace.automation.catalog.has_reference')} description={<><div className="break-all font-mono text-xs">{chosenCase!.reference}</div><div>{displacesReference ? t('workspace.automation.catalog.displaces') : t('workspace.automation.catalog.replaces')}</div></>} />}
                  {selection[reference] && <div className="catalog-selection-note"><CheckCircleOutlined /> {t('workspace.automation.catalog.pending_selection')}</div>}
                </div></List.Item>;
              }} /></> },
            { key: 'registered', label: t('workspace.automation.catalog.tab_registered', { count: comparison.registered.length }), icon: <CheckCircleOutlined aria-hidden="true" />, children: <><CatalogTabGuide tab="registered" />
              <List dataSource={comparison.registered} locale={{ emptyText: t('workspace.automation.catalog.no_registered') }} renderItem={row => <List.Item><div><div className="break-all font-mono text-sm">{row.reference}</div>{row.cases.map(item => <div key={item.id}>{labels(item)} <Tag>{item.status === 'automated' ? t('workspace.automation.catalog.status_automated') : item.status === 'obsolete' ? t('workspace.automation.catalog.status_obsolete') : t('workspace.automation.catalog.status_review')}</Tag></div>)}</div></List.Item>} /></> },
            { key: 'missing', label: t('workspace.automation.catalog.tab_missing', { count: comparison.missing.length }), icon: <SearchOutlined aria-hidden="true" />, children: <><CatalogTabGuide tab="missing" />
              <List dataSource={comparison.missing} locale={{ emptyText: t('workspace.automation.catalog.all_have_ref') }} renderItem={item => <List.Item><div>{labels(item)}<div className="break-all text-sm text-slate-500">{item.reference || t('workspace.automation.catalog.no_reference')}</div><Tag color="orange">{item.reference ? t('workspace.automation.catalog.not_in_catalog') : t('workspace.automation.catalog.missing_reference')}</Tag></div></List.Item>} /></> },
            { key: 'duplicates', label: t('workspace.automation.catalog.tab_duplicates', { count: comparison.duplicated.length }), icon: <CopyOutlined aria-hidden="true" />, children: <><CatalogTabGuide tab="duplicates" />
              <List dataSource={comparison.duplicated} locale={{ emptyText: t('workspace.automation.catalog.no_duplicates') }} renderItem={row => <List.Item><div><div className="break-all font-mono text-sm">{row.reference}</div><Tag color="red">{t('workspace.automation.catalog.dup_counts', { tests: row.catalogCount, cases: row.cases.length })}</Tag>{row.cases.map(item => <div key={item.id}>{labels(item)}</div>)}<Typography.Text type="secondary">{t('workspace.automation.catalog.dup_review')}</Typography.Text></div></List.Item>} /></> },
          ]} />
        </>}
      </div>
    </Drawer>
    <Modal rootClassName="catalog-review" centered title={<div className="catalog-title"><span className="catalog-title-icon"><CheckCircleOutlined aria-hidden="true" /></span><div>{t('workspace.automation.catalog.review_title')}<div className="catalog-title-caption">{t('workspace.automation.catalog.review_caption')}</div></div></div>} open={reviewOpen} onCancel={() => { if (!assign.isPending) setReviewOpen(false); }}
      onOk={() => void save()} okText={t('workspace.automation.catalog.save_links')} cancelText={t('common.cancel')} confirmLoading={assign.isPending} okButtonProps={{ disabled: !selected.length }}
      cancelButtonProps={{ disabled: assign.isPending }} mask={{ closable: !assign.isPending }} closable={!assign.isPending} width={900}
      footer={(_, { OkBtn, CancelBtn }) => <div className="catalog-review-footer"><div><strong>{t('workspace.automation.catalog.footer_ready', { count: selected.length })}</strong><span>{t('workspace.automation.catalog.changes_on_confirm')}</span></div><Space><CancelBtn /><OkBtn /></Space></div>}>
      <div className="catalog-review-intro"><Typography.Paragraph>{t('workspace.automation.catalog.review_intro')}</Typography.Paragraph><Tag color="cyan">Playwright</Tag></div>
      <div className="catalog-review-list">{selected.map(row => <article className="catalog-review-card" key={row.reference}>
        <div className="catalog-review-case"><span className="catalog-test-icon"><CodeOutlined aria-hidden="true" /></span><div><div className="catalog-review-context">{row.item!.module} · {row.item!.functionality}</div><h3>{row.item!.title}</h3></div><Tag color={row.item!.reference && row.item!.reference !== row.reference ? 'gold' : 'green'}>{row.item!.reference && row.item!.reference !== row.reference ? t('workspace.automation.catalog.replacement') : t('workspace.automation.catalog.new_link')}</Tag></div>
        {!!row.item!.reference && row.item!.reference !== row.reference && <Alert type="warning" showIcon title={t('workspace.automation.catalog.will_replace')} description={comparison.registered.some(item => item.reference === row.item!.reference && item.cases.length === 1) ? t('workspace.automation.catalog.replace_displaces') : t('workspace.automation.catalog.replace_drops')} />}
        <div className="catalog-review-references">
          <section className="catalog-review-reference is-before" aria-label={t('workspace.automation.catalog.ref_before_aria')}><div className="catalog-review-reference-label">{t('workspace.automation.catalog.ref_before_aria')} <Tag>{t('workspace.automation.catalog.current')}</Tag></div>{row.item!.reference ? <><code title={row.item!.reference}>{row.item!.reference.split('::')[0]}</code>{row.item!.reference.includes('::') && <p>{row.item!.reference.slice(row.item!.reference.indexOf('::') + 2)}</p>}</> : <p className="catalog-review-empty">{t('workspace.automation.catalog.no_ref_yet')}</p>}</section>
          <span className="catalog-review-arrow"><ArrowRightOutlined aria-hidden="true" /></span>
          <section className="catalog-review-reference is-after" aria-label={t('workspace.automation.catalog.ref_after_aria')}><div className="catalog-review-reference-label">{t('workspace.automation.catalog.ref_after_aria')} <Tag color="cyan">{t('workspace.automation.catalog.on_save')}</Tag></div><code title={row.reference}>{row.reference.split('::')[0]}</code>{row.reference.includes('::') && <p>{row.reference.slice(row.reference.indexOf('::') + 2)}</p>}</section>
        </div>
        <div className="catalog-review-summary"><h4>{t('workspace.automation.catalog.summary')}</h4><div className="catalog-review-properties">
          <div><span className="catalog-review-property-label">{t('workspace.automation.catalog.prop_status')}</span><div>{({ automated: t('workspace.automation.catalog.status_automated'), not_automated: t('workspace.automation.catalog.status_manual'), candidate: t('workspace.automation.catalog.status_candidate'), obsolete: t('workspace.automation.catalog.status_obsolete') }[row.item!.status] || row.item!.status)}{' → '}<strong>{t('workspace.automation.catalog.status_automated')}</strong></div></div>
          <div><span className="catalog-review-property-label">{t('workspace.automation.catalog.prop_tool')}</span><div>{row.item!.tool || t('workspace.automation.catalog.no_tool')}{' → '}<strong>Playwright</strong></div></div>
          <div><span className="catalog-review-property-label">{t('workspace.automation.catalog.prop_type')}</span><div><strong>{({ ui: 'UI', api: 'API', integration: t('workspace.automation.catalog.type_integration'), performance: t('workspace.automation.catalog.type_performance') }[row.item!.type] || row.item!.type || 'UI')}</strong></div></div>
        </div></div>
        <div className="catalog-review-history"><HistoryOutlined aria-hidden="true" /><div><strong>{t('workspace.automation.catalog.history_kept')}</strong><p>{t('workspace.automation.catalog.history_kept_desc')}</p></div></div>
      </article>)}</div>
    </Modal>
  </>;
}
