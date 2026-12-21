import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Button, Collapse, Descriptions, Empty, Image, Space, Tag, Typography } from 'antd';
import { stripHtmlToText } from '../../../utils/evidenceRichText';
import type { AutomationJob } from '../services/runnerService';
import { formatDateTime, formatNumber, tr } from '../../../i18n/format';

const statuses: Record<string, { label: string; color: string; marker: string }> = {
  passed: { get label() { return tr('workspace.automation.results.status_passed'); }, color: 'green', marker: 'PASS' },
  failed: { get label() { return tr('workspace.automation.results.status_failed'); }, color: 'red', marker: 'FAIL' },
  skipped: { get label() { return tr('workspace.automation.results.status_skipped'); }, color: 'gold', marker: 'SKIP' },
  unknown: { get label() { return tr('workspace.automation.results.status_unknown'); }, color: 'default', marker: 'UNKNOWN' },
};
function timestamp(value?: string | null) {
  if (!value || !Number.isFinite(Date.parse(value))) return tr('workspace.automation.results.unavailable');
  return formatDateTime(value, { year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
}
function elapsed(job: AutomationJob) {
  const milliseconds = Date.parse(job.finishedAt || '') - Date.parse(job.startedAt || '');
  return Number.isFinite(milliseconds) && milliseconds >= 0
    ? tr('workspace.automation.results.seconds', { value: formatNumber(milliseconds / 1000, { maximumFractionDigits: 1 }) })
    : tr('workspace.automation.results.unavailable');
}

export function AutomationJobResults({ job, executionNumber }: { job: AutomationJob; executionNumber: number }) {
  const { t } = useTranslation();
  const [capture, setCapture] = useState<string>();
  const outcomes = job.outcomes || [];
  if (!outcomes.length) return <Empty description={t('workspace.automation.results.empty')} />;
  const counts = Object.entries(statuses).map(([status, info]) => ({
    ...info, status, count: outcomes.filter(result => result.status === status).length,
  }));
  const summary = [
    t('workspace.automation.results.sum_title', { n: executionNumber }),
    t('workspace.automation.results.sum_start', { value: timestamp(job.startedAt) }),
    t('workspace.automation.results.sum_end', { value: timestamp(job.finishedAt) }),
    t('workspace.automation.results.sum_elapsed', { value: elapsed(job) }),
    t('workspace.automation.results.sum_received', { received: outcomes.length, total: job.cases.length }),
    '',
    ...outcomes.map((result, index) =>
      `[${index + 1}/${outcomes.length}] ${(statuses[result.status] || statuses.unknown).marker}  ${result.automationReference}`),
    '',
    counts.filter(item => item.count).map(item => `${item.count} ${item.status}`).join(' · '),
  ].join('\n');

  return <Space orientation="vertical" size="middle" style={{ width: '100%', minWidth: 0 }}>
    <Image.PreviewGroup items={capture ? [capture] : []} preview={{
      open: Boolean(capture), onOpenChange: open => { if (!open) setCapture(undefined); },
    }} />
    <Space wrap>{counts.filter(item => item.count > 0).map(item =>
      <Tag key={item.status} color={item.color}>{item.label}: {item.count}</Tag>)}</Space>
    <div style={{ background: '#111827', color: '#e5e7eb', borderRadius: 8, padding: 16, minWidth: 0 }}>
      <Typography.Paragraph copyable={{ text: summary }} style={{ color: '#e5e7eb', marginBottom: 8 }}>
        {t('workspace.automation.results.summary_heading')}
      </Typography.Paragraph>
      <pre role="region" aria-label={t('workspace.automation.results.summary_aria')} tabIndex={0} style={{
        margin: 0, fontSize: 12, lineHeight: 1.8, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere',
        maxHeight: 280, overflowY: 'auto',
      }}>{summary}</pre>
    </div>
    <Typography.Text type="secondary">
      {t('workspace.automation.results.summary_note')}
    </Typography.Text>
    <Collapse bordered={false} expandIconPlacement="end" style={{ width: '100%', background: 'transparent' }} items={outcomes.map((result, index) => {
      const selected = job.cases.find(item => item.reference === result.automationReference);
      const status = statuses[result.status] || statuses.unknown;
      const separator = result.automationReference.indexOf('::');
      const file = separator >= 0 ? result.automationReference.slice(0, separator) : result.automationReference;
      const test = separator >= 0 ? result.automationReference.slice(separator + 2) : result.automationReference;
      const notes = result.notes ? stripHtmlToText(result.notes).trim() : '';
      return {
        key: result.automationReference,
        style: { marginBottom: 12, border: '1px solid var(--qa-color-border, #d9e5ef)', borderRadius: 14, overflow: 'hidden', background: '#fff' },
        styles: { header: { background: '#fff', padding: '12px 16px', alignItems: 'center' },
          body: { background: '#fff', padding: '16px', borderTop: '1px solid var(--qa-color-border, #d9e5ef)' } },
        label: <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '6px 14px' }}>
          <Typography.Text strong style={{ fontSize: 14, overflowWrap: 'anywhere' }}>
            {t('workspace.automation.results.case_title', { n: index + 1, title: selected?.title || test })}
          </Typography.Text>
          <Tag color={status.color} style={{ margin: 0, fontSize: 12 }}>{status.label}</Tag>
          {selected?.module && <Typography.Text type="secondary" style={{ fontSize: 12 }}>{selected.module}</Typography.Text>}
          {notes && <Typography.Text type="secondary" style={{ fontSize: 12 }}>{t('workspace.automation.results.diag_available')}</Typography.Text>}
          {result.evidenceImage && <Typography.Text type="secondary" style={{ fontSize: 12 }}>{t('workspace.automation.results.capture_attached')}</Typography.Text>}
        </div>,
        children: <Space orientation="vertical" size="middle" style={{ width: '100%', minWidth: 0 }}>
          <Descriptions size="small" column={1} items={[
            { key: 'module', label: t('workspace.automation.results.d_module'), children: selected?.module || t('workspace.automation.results.unavailable') },
            { key: 'file', label: t('workspace.automation.results.d_file'), children: <Typography.Text code style={{ overflowWrap: 'anywhere' }}>{file}</Typography.Text> },
            { key: 'test', label: t('workspace.automation.results.d_test'), children: <span style={{ overflowWrap: 'anywhere' }}>{test}</span> },
            { key: 'status', label: t('workspace.automation.results.d_status'), children: result.status },
          ]} />
          {notes ? <div style={{ width: '100%' }}>
            <Typography.Text strong>{t('workspace.automation.results.notes_heading')}</Typography.Text>
            <Typography.Paragraph copyable={{ text: notes }} style={{
              whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontFamily: 'monospace',
              maxHeight: 320, overflowY: 'auto', marginTop: 8, marginBottom: 0,
            }}>{notes}</Typography.Paragraph>
          </div> : <Alert type="info" showIcon title={t('workspace.automation.results.no_notes')} />}
          {result.evidenceImage && <Button size="small" onClick={() => setCapture(result.evidenceImage)}>
            {t('workspace.automation.results.view_capture')}
          </Button>}
        </Space>,
      };
    })} />
  </Space>;
}
