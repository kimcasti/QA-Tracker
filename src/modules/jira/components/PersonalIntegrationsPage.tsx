import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Typography } from 'antd';
import { GuideLauncher } from '../../../components/guides/GuideLauncher';
import { jiraAccountGuide } from '../../../components/guides/jiraAccountGuide';
import { JiraAccountSettings } from './JiraAccountSettings';

export default function PersonalIntegrationsPage() {
  const { t } = useTranslation();
  return <main className="min-h-screen bg-slate-50 px-4 py-10"><div className="mx-auto max-w-2xl space-y-5">
    <Link to="/">{t('settings.jira.personal.back')}</Link>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <Typography.Title level={2} className="!mb-0">{t('settings.jira.personal.title')}</Typography.Title>
      <GuideLauncher guide={jiraAccountGuide} text={t('settings.jira.personal.how_to')} autoOpen />
    </div>
    <JiraAccountSettings />
    <Typography.Paragraph type="secondary" className="!mt-6">{t('settings.jira.personal.note')}</Typography.Paragraph>
  </div></main>;
}
