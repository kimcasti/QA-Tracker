import { Link } from 'react-router-dom';
import { Typography } from 'antd';
import { GuideLauncher } from '../../../components/guides/GuideLauncher';
import { jiraAccountGuide } from '../../../components/guides/jiraAccountGuide';
import { JiraAccountSettings } from './JiraAccountSettings';

export default function PersonalIntegrationsPage() {
  return <main className="min-h-screen bg-slate-50 px-4 py-10"><div className="mx-auto max-w-2xl space-y-5">
    <Link to="/">← Volver a proyectos</Link>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <Typography.Title level={2} className="!mb-0">Mis integraciones</Typography.Title>
      <GuideLauncher guide={jiraAccountGuide} text="¿Cómo conecto Jira?" autoOpen />
    </div>
    <JiraAccountSettings />
    <Typography.Paragraph type="secondary" className="!mt-6">El proyecto de Jira donde se crean los tickets se elige en Configuración → Integraciones de cada proyecto. Lo hace un Owner o QA Lead.</Typography.Paragraph>
  </div></main>;
}
