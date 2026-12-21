import React from 'react';
import { Progress } from 'antd';
import { WarningOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { qaPalette, softSurface } from '../../theme/palette';

type ProjectProgressHealthProps = {
  documentationScore: number;
  notes: number;
  functionalities: number;
  testCases: number;
  activeBugs: number;
  coreRequirements: number;
  businessRules: number;
};

/** Franja plana de la pestaña Contexto: progreso documental y salud QA rápida. */
export function ProjectProgressHealth({
  documentationScore,
  notes,
  functionalities,
  testCases,
  activeBugs,
  coreRequirements,
  businessRules,
}: ProjectProgressHealthProps) {
  const { t } = useTranslation();
  const health = [
    { label: t('project.about.health.active_bugs'), value: activeBugs },
    { label: t('project.about.health.core_requirements'), value: coreRequirements },
    { label: t('project.about.health.business_rules'), value: businessRules },
  ];

  return (
    <section
      aria-label={t('project.about.health.section_label')}
      className="grid divide-y divide-qa-border rounded-2xl bg-qa-card lg:grid-cols-2 lg:divide-x lg:divide-y-0"
    >
      <div className="min-w-0 p-5">
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <h3 className="m-0 text-base font-semibold text-qa-text">{t('project.about.health.progress_title')}</h3>
          <span className="text-base font-bold text-qa-primary">{documentationScore}%</span>
        </div>
        <Progress
          percent={documentationScore}
          showInfo={false}
          strokeColor={qaPalette.accent}
          railColor={softSurface(qaPalette.primary)}
          size={{ height: 8 }}
        />
        <p className="m-0 mt-3 text-sm leading-6 text-qa-secondary">
          {t('project.about.health.progress_summary', { notes, functionalities, testCases })}
        </p>
      </div>

      <div className="min-w-0 p-5">
        <div className="mb-3 flex items-center gap-2">
          <WarningOutlined aria-hidden="true" style={{ color: qaPalette.functionalityStatus.failed }} />
          <h3 className="m-0 text-base font-semibold text-qa-text">{t('project.about.health.quick_title')}</h3>
        </div>
        <dl className="m-0 grid grid-cols-3 gap-4">
          {health.map(item => (
            <div key={item.label} className="flex min-w-0 flex-col-reverse justify-end gap-1">
              <dt className="min-w-0 break-words text-sm leading-5 text-qa-secondary">{item.label}</dt>
              <dd className="m-0 text-2xl font-bold leading-8 text-qa-text">{item.value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
