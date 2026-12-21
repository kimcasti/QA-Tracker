import { Alert, Button, Space, Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { toApiError } from '../../../config/http';
import { normalizeSite, siteHost } from '../utils/jiraSite';
import type { JiraDestination, JiraStatus } from '../services/jiraService';

const INTEGRATIONS_PATH = '/settings/integrations';

type StatusQuery = { data?: JiraStatus; error: unknown; isFetching: boolean; refetch: () => unknown };

/** Account problem that blocks sending: no account connected, or connected to another site. */
export function getJiraAccountIssue(status: Pick<StatusQuery, 'data'>, disabled?: boolean): 'missing' | 'other-site' | undefined {
  const destination = status.data?.destination;
  if (!destination || disabled || !status.data) return undefined;
  if (!status.data.configured) return 'missing';
  const accountSite = status.data.site;
  return accountSite && normalizeSite(accountSite) !== normalizeSite(destination.site) ? 'other-site' : undefined;
}

/** Load errors (403 as quiet text), and the missing-destination hint. */
export function JiraStatusNotices({ status }: { status: StatusQuery }) {
  const { t } = useTranslation();
  const forbidden = Boolean(status.error) && toApiError(status.error).status === 403;
  return <>
    {status.error && forbidden && <Typography.Text type="secondary">{toApiError(status.error).message}</Typography.Text>}
    {status.error && !forbidden && <Alert type="error" title={toApiError(status.error).message} action={<Button onClick={() => void status.refetch()}>{t('settings.jira.retry')}</Button>} />}
    {status.data && !status.data.destination && <Typography.Text type="secondary">{t('settings.jira.notices.no_destination')}</Typography.Text>}
  </>;
}

/** Warning for a missing account or one connected to a different site than the project destination. */
export function JiraAccountNotice({ issue, destination, accountSite, isFetching, onRefetch }: {
  issue?: 'missing' | 'other-site'; destination: JiraDestination; accountSite: string | null | undefined; isFetching: boolean; onRefetch: () => void;
}) {
  const { t } = useTranslation();
  const actions = <Space wrap>
    <Button size="small" type="primary" href={INTEGRATIONS_PATH} target="_blank" rel="noopener noreferrer">{t('settings.jira.notices.open_integrations')}</Button>
    <Button size="small" loading={isFetching} onClick={onRefetch}>{t('settings.jira.notices.already_connected')}</Button>
  </Space>;
  if (issue === 'missing') return <Alert type="warning" showIcon title={t('settings.jira.notices.missing_title')}
    description={<div style={{ overflowWrap: 'anywhere' }}>
      <div>{t('settings.jira.notices.missing_description')}</div>
      <div style={{ marginTop: 8 }}>{actions}</div>
    </div>} />;
  if (issue === 'other-site') return <Alert type="warning" showIcon title={t('settings.jira.notices.other_site_title')}
    description={<div style={{ overflowWrap: 'anywhere' }}>
      <div>{t('settings.jira.notices.other_site_description', { destination: siteHost(destination.site), account: siteHost(accountSite ?? '') })}</div>
      <div style={{ marginTop: 8 }}>{actions}</div>
    </div>} />;
  return null;
}
