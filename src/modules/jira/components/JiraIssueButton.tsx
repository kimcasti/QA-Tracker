import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Button, Image, Modal, Space, Typography, message } from 'antd';
import { ArrowRightOutlined, FolderOutlined, LinkOutlined, SendOutlined } from '@ant-design/icons';
import { toApiError } from '../../../config/http';
import { JiraAccountNotice, JiraStatusNotices, getJiraAccountIssue } from './JiraConnectionNotices';
import { useJiraCreate, useJiraStatus } from '../hooks/useJira';
import type { JiraIssueDraft, JiraIssueResult } from '../services/jiraService';

export function JiraIssueButton({ projectKey, disabled, prepare, onCreated }: {
  projectKey: string; disabled?: boolean; prepare: () => Promise<JiraIssueDraft>; onCreated: (result: JiraIssueResult) => void;
}) {
  const { t } = useTranslation();
  const status = useJiraStatus(projectKey);
  const create = useJiraCreate(projectKey);
  const [draft, setDraft] = useState<JiraIssueDraft>();
  const [created, setCreated] = useState<JiraIssueResult>();
  const destination = status.data?.destination;
  const accountSite = status.data?.site;
  const accountIssue = getJiraAccountIssue(status, disabled);
  return <div className="mt-4">
    <JiraStatusNotices status={status} />
    {destination && <section aria-label={t('settings.jira.issue.destination_aria')}
      style={{ border: '1px solid #e2e8f0', borderRadius: 12, overflow: 'hidden', background: '#f8fafc' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '9px 12px',
        borderBottom: '1px solid #e2e8f0', color: '#475569', fontSize: 12, fontWeight: 600 }}>
        <SendOutlined style={{ color: '#64748b' }} /> {t('settings.jira.issue.destination_title')}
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
      <JiraAccountNotice issue={accountIssue} destination={destination} accountSite={accountSite} isFetching={status.isFetching} onRefetch={() => void status.refetch()} />
      {!accountIssue && <Button size="small" block disabled={disabled} style={{ marginTop: 2, fontSize: 12 }} onClick={async () => {
        try { setDraft(await prepare()); setCreated(undefined); create.reset(); } catch { message.error(t('settings.jira.issue.title_required')); }
      }}>{t('settings.jira.issue.preview')} <ArrowRightOutlined /></Button>}
      </div>
    </section>}
    <Modal title={t('settings.jira.issue.review_title')} open={Boolean(draft)} onCancel={() => { if (!create.isPending) setDraft(undefined); }} closable={!create.isPending} mask={{ closable: !create.isPending }} footer={<Space>
      <Button disabled={create.isPending} onClick={() => setDraft(undefined)}>{t('settings.jira.issue.close')}</Button>
      <Button type="primary" disabled={!status.data?.sendingEnabled || Boolean(created)} loading={create.isPending} onClick={async () => {
        if (!draft) return;
        try { const result = await create.mutateAsync(draft); setCreated(result); onCreated(result); } catch { /* Error shown in modal. */ }
      }}>{t('settings.jira.issue.create')}</Button>
    </Space>}>
      <Space orientation="vertical" className="w-full" size="middle">
        {!status.data?.sendingEnabled && <Alert type="info" title={t('settings.jira.issue.preview_only')} description={t('settings.jira.issue.preview_only_description')} />}
        <Typography.Text>{destination?.site} · {destination?.projectKey} · {destination?.issueTypeName}</Typography.Text>
        <Typography.Text strong>{draft?.title}</Typography.Text>
        <Typography.Paragraph className="whitespace-pre-wrap">{draft?.description || t('settings.jira.issue.no_description')}</Typography.Paragraph>
        {draft?.evidenceImage && <Image src={draft.evidenceImage} alt={t('settings.jira.issue.evidence_alt')} />}
        {create.error && <Alert type="error" title={toApiError(create.error).message} />}
        {created && <Alert type={created.warning ? 'warning' : 'success'} title={<a href={created.url} target="_blank" rel="noreferrer">{t('settings.jira.issue.open', { key: created.key })}</a>} description={created.warning || t('settings.jira.issue.link_saved')} />}
      </Space>
    </Modal>
  </div>;
}
