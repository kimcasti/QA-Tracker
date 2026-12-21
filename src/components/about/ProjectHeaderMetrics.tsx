import React from 'react';
import { useTranslation } from 'react-i18next';
import { AppstoreOutlined, BugOutlined, CheckSquareOutlined, FileTextOutlined } from '@ant-design/icons';
import { qaPalette, softSurface } from '../../theme/palette';

type ProjectHeaderMetricsProps = {
  functionalities: number;
  testCases: number;
  activeBugs: number;
  notes: number;
};

type Metric = {
  key: string;
  label: string;
  value: number;
  accent: string;
  icon: React.ReactNode;
};

/** Banda con los cuatro contadores del proyecto; lista de definiciones para lectores de pantalla. */
export function ProjectHeaderMetrics({
  functionalities,
  testCases,
  activeBugs,
  notes,
}: ProjectHeaderMetricsProps) {
  const { t } = useTranslation();
  const metrics: Metric[] = [
    { key: 'functionalities', label: t('project.about.metrics.functionalities'), value: functionalities, accent: qaPalette.primary, icon: <AppstoreOutlined /> },
    { key: 'testCases', label: t('project.about.metrics.test_cases'), value: testCases, accent: qaPalette.functionalityStatus.completed, icon: <CheckSquareOutlined /> },
    { key: 'activeBugs', label: t('project.about.health.active_bugs'), value: activeBugs, accent: qaPalette.functionalityStatus.failed, icon: <BugOutlined /> },
    { key: 'notes', label: t('project.about.meeting.notes_tab'), value: notes, accent: qaPalette.functionalityStatus.inProgress, icon: <FileTextOutlined /> },
  ];

  return (
    <dl className="m-0 grid grid-cols-2 gap-y-4 rounded-2xl bg-qa-card/70 px-2 py-4 md:grid-cols-4 md:px-0">
      {metrics.map(metric => (
        <div
          key={metric.key}
          className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2 gap-y-1 px-2 md:gap-x-3 md:border-l md:border-qa-border md:px-6 md:first:border-l-0"
        >
          <span
            aria-hidden="true"
            className="col-start-1 row-start-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-xl md:row-span-2"
            style={{ color: metric.accent, backgroundColor: softSurface(metric.accent) }}
          >
            {metric.icon}
          </span>
          <dt className="col-span-2 col-start-1 row-start-2 min-w-0 text-sm leading-5 text-qa-secondary md:col-span-1 md:col-start-2 md:self-start">
            {metric.label}
          </dt>
          <dd className="col-start-2 row-start-1 m-0 text-2xl font-bold leading-8 text-qa-text md:self-end">
            {metric.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
