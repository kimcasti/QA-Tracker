import { useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Typography } from 'antd';
import { GuideLauncher } from '../../../components/guides/GuideLauncher';
import { jiraAccountGuide } from '../../../components/guides/jiraAccountGuide';
import { AssistantExtensionCard } from '../../assistant/components/AssistantExtensionCard';
import { ASSISTANT_EXTENSION_CARD_ID } from '../../assistant/extensionRelease';
import { useJiraAccount } from '../hooks/useJiraAccount';
import { useJiraOAuth } from '../hooks/useJiraOAuth';
import { JiraAccountSettings } from './JiraAccountSettings';

export default function PersonalIntegrationsPage() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const showExtension = params.get('ver') === 'extension';
  // La tarjeta de Jira crece al cargar y empujaría la de la extensión: se desplaza cuando ya respondió.
  const { status: account } = useJiraAccount();
  const { status: oauth } = useJiraOAuth();
  const jiraSettled = !account.isPending && !oauth.isPending;
  useEffect(() => {
    if (!showExtension || !jiraSettled) return;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    document.getElementById(ASSISTANT_EXTENSION_CARD_ID)?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
  }, [showExtension, jiraSettled]);
  return <main className="min-h-screen bg-slate-50 px-4 py-10"><div className="mx-auto max-w-2xl space-y-5">
    <Link to="/">{t('settings.jira.personal.back')}</Link>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <Typography.Title level={2} className="!mb-0">{t('settings.jira.personal.title')}</Typography.Title>
      <GuideLauncher guide={jiraAccountGuide} text={t('settings.jira.personal.how_to')} autoOpen={!showExtension} />
    </div>
    <JiraAccountSettings />
    <Typography.Paragraph type="secondary" className="!mt-6">{t('settings.jira.personal.note')}</Typography.Paragraph>
    <AssistantExtensionCard />
  </div></main>;
}
