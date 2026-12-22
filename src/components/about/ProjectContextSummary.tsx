import React, { useId, useMemo, useState } from 'react';
import { Button, Card, Tooltip } from 'antd';
import { useTranslation } from 'react-i18next';
import {
  CheckCircleOutlined,
  CheckOutlined,
  DownOutlined,
  EditOutlined,
  PlusOutlined,
  ProfileOutlined,
  SafetyCertificateOutlined,
  UpOutlined,
} from '@ant-design/icons';
import type { ApplicationType, Project } from '../../types';
import { ICONS } from './ApplicationTypeSelect';
import { applicationTypeLabel, isApplicationType } from './projectAiContext';
import { designSystemLabel } from '../../services/designSystem';
import { DesignLibraryIcon } from './DesignLibraryIcon';
import { groupRequirements, splitRuleTitle } from './projectContextLines';

export type ContextSection = 'context' | 'requirements' | 'rules' | 'designSystem';

interface Props {
  project: Pick<Project, 'purpose' | 'coreRequirements' | 'businessRules' | 'applicationType' | 'designSystem'>;
  canEdit: boolean;
  onEdit: (section: ContextSection) => void;
}

const COLLAPSED_COUNT = 6;
const TOUCH_BUTTON = '!h-11 !min-h-11 sm:!h-8 sm:!min-h-8';

function splitLines(value?: string): string[] {
  return (value || '')
    .split(/\r\n|\r|\n/)
    .map(item => item.trim())
    .filter(Boolean);
}

function Collapsible({
  total,
  noun,
  children,
}: {
  total: number;
  noun: string;
  children: (limit: number) => React.ReactNode;
}) {
  const { t } = useTranslation();
  const listId = useId();
  const [expanded, setExpanded] = useState(false);
  const canCollapse = total > COLLAPSED_COUNT;
  const limit = canCollapse && !expanded ? COLLAPSED_COUNT : total;

  return (
    <>
      <div id={listId}>{children(limit)}</div>
      {canCollapse ? (
        <Button
          block
          aria-expanded={expanded}
          aria-controls={listId}
          onClick={() => setExpanded(value => !value)}
          icon={expanded ? <UpOutlined /> : <DownOutlined />}
          iconPlacement="end"
          className={`mt-4 ${TOUCH_BUTTON}`}
        >
          {expanded ? t('project.about.summary.show_less') : t('project.about.summary.show_more', { count: total - COLLAPSED_COUNT })}
          <span className="sr-only"> {noun}</span>
        </Button>
      ) : null}
    </>
  );
}

function ColumnHeader({
  id,
  title,
  count,
  icon,
  iconClassName,
  canEdit,
  onEdit,
  editLabel,
}: {
  id: string;
  title: string;
  count: number;
  icon: React.ReactNode;
  iconClassName: string;
  canEdit: boolean;
  onEdit: () => void;
  editLabel: string;
}) {
  const { t } = useTranslation();
  return (
    <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2 sm:flex-nowrap">
      <span
        aria-hidden="true"
        className={`order-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[18px] ${iconClassName}`}
      >
        {icon}
      </span>
      <h4
        id={id}
        className="order-3 m-0 min-w-0 basis-full break-words text-base font-semibold text-qa-text sm:order-2 sm:flex-1 sm:basis-auto"
      >
        {title}
        <span
          className="ml-2 inline-flex rounded-full bg-qa-accent-soft px-2 py-0.5 align-middle text-xs font-semibold text-qa-primary"
          aria-label={t('project.about.summary.total', { count })}
        >
          {count}
        </span>
      </h4>
      {canEdit && count > 0 ? (
        <Tooltip title={editLabel}>
          <Button
            icon={<EditOutlined />}
            onClick={onEdit}
            aria-label={editLabel}
            className={`order-2 ml-auto !h-11 !w-11 shrink-0 !p-0 sm:order-3 sm:!h-8 sm:!w-8`}
          />
        </Tooltip>
      ) : null}
    </div>
  );
}

function EmptyState({
  text,
  canEdit,
  onAdd,
  addLabel,
}: {
  text: string;
  canEdit: boolean;
  onAdd: () => void;
  addLabel: string;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col items-start gap-2">
      <p className="m-0 text-sm text-qa-secondary">{text}</p>
      {canEdit ? (
        <Button icon={<PlusOutlined />} onClick={onAdd} aria-label={addLabel} className={TOUCH_BUTTON}>
          {t('project.about.lines.add')}
        </Button>
      ) : null}
    </div>
  );
}

export function ProjectContextSummary({ project, canEdit, onEdit }: Props) {
  const { t } = useTranslation();
  const uid = useId();
  const titleId = `${uid}-title`;
  const typeId = `${uid}-type`;
  const purposeId = `${uid}-purpose`;
  const designSystemId = `${uid}-design-system`;
  const requirementsId = `${uid}-requirements`;
  const rulesId = `${uid}-rules`;

  const requirements = useMemo(() => project.coreRequirements ?? [], [project.coreRequirements]);
  const rules = useMemo(() => splitLines(project.businessRules), [project.businessRules]);
  const grouped = useMemo(() => groupRequirements(requirements), [requirements]);
  const purpose = (project.purpose || '').trim();
  const typeLabel = isApplicationType(project.applicationType)
    ? applicationTypeLabel(project.applicationType)
    : '';

  const requirementItem = (text: string, badge?: string, key?: string) => (
    <li key={key ?? text} className="flex items-start gap-3 py-3 first:pt-0">
      <span
        aria-hidden="true"
        className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-qa-accent-soft text-qa-accent"
      >
        <CheckOutlined className="text-[10px]" />
      </span>
      <span className="min-w-0 break-words text-sm leading-6 text-qa-text">
        {text}
        {badge ? (
          <span className="ml-2 inline-block rounded-full bg-qa-accent-soft px-2 py-0.5 align-middle text-xs font-medium text-qa-primary">
            {badge}
          </span>
        ) : null}
      </span>
    </li>
  );

  const hasCommon = grouped.common.length > 0;

  const ruleNodes = rules.map((rule, index) => {
    const { title, detail } = splitRuleTitle(rule);
    return (
      <li key={`${index}-${rule}`} className="break-words border-l-2 border-qa-primary pl-3">
        {title ? (
          <>
            <span className="block text-sm font-semibold text-qa-text">{title}</span>
            <span className="block text-sm leading-6 text-qa-secondary">{detail}</span>
          </>
        ) : (
          <span className="block text-sm leading-6 text-qa-text">{detail}</span>
        )}
      </li>
    );
  });

  return (
    <section aria-labelledby={titleId}>
      <Card variant="borderless" className="rounded-[28px] qa-surface-card qa-flat-surface" styles={{ body: { padding: 24 } }}>
        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <div
              aria-hidden="true"
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-qa-border bg-qa-accent-soft text-qa-primary shadow-sm"
            >
              <ProfileOutlined className="text-2xl" />
            </div>
            <div className="min-w-0">
              <h3 id={titleId} className="m-0 text-lg font-semibold text-qa-text">
                {t('project.about.summary.title')}
              </h3>
              <p className="m-0 text-sm text-qa-secondary">
                {t('project.about.summary.subtitle')}
              </p>
            </div>
          </div>
          {canEdit ? (
            <Button icon={<EditOutlined />} onClick={() => onEdit('context')} className={TOUCH_BUTTON}>
              {t('project.about.summary.edit_context')}
            </Button>
          ) : null}
        </div>

        <div className="space-y-6">
          <div className="grid gap-5 lg:grid-cols-[200px_minmax(0,1fr)] lg:gap-8">
            <div className="min-w-0">
              <h4 id={typeId} className="m-0 mb-2 text-sm font-semibold text-qa-text">
                {t('project.about.summary.application_type')}
              </h4>
              {typeLabel ? (
                <p
                  aria-labelledby={typeId}
                  className="m-0 inline-flex items-center gap-1.5 rounded-full border border-qa-border bg-qa-card px-3 py-1 text-sm font-medium text-qa-text"
                >
                  {ICONS[project.applicationType as ApplicationType]}
                  {typeLabel}
                </p>
              ) : (
                <p aria-labelledby={typeId} className="m-0 text-sm text-qa-secondary">
                  {t('project.about.app_type.undefined')}
                </p>
              )}
              <div className="mt-4">
                <h4 id={designSystemId} className="m-0 mb-2 text-sm font-semibold text-qa-text">
                  {t('project.about.summary.design_system')}
                </h4>
                {project.designSystem ? (
                  <p aria-labelledby={designSystemId} className="m-0 flex items-center gap-2 break-words text-sm font-medium text-qa-text">
                    <DesignLibraryIcon library={project.designSystem.library} />
                    <span className="min-w-0">{designSystemLabel(project.designSystem)}</span>
                  </p>
                ) : (
                  <p aria-labelledby={designSystemId} className="m-0 text-sm text-qa-secondary">
                    {t('project.about.design_system.none_defined')}
                  </p>
                )}
              </div>
            </div>

            <div className="min-w-0">
              <h4 id={purposeId} className="m-0 mb-2 text-sm font-semibold text-qa-text">
                {t('project.about.summary.purpose')}
              </h4>
              {purpose ? (
                <p className="m-0 whitespace-pre-line break-words text-[15px] leading-7 text-qa-text">
                  {purpose}
                </p>
              ) : (
                <p className="m-0 text-sm text-qa-secondary">{t('project.about.summary.no_purpose')}</p>
              )}
            </div>
          </div>

          <div className="grid items-start gap-6 border-t border-qa-border pt-6 lg:grid-cols-2 lg:gap-0">
            <div className="min-w-0 lg:pr-8" role="group" aria-labelledby={requirementsId}>
              <ColumnHeader
                id={requirementsId}
                title={t('project.about.health.core_requirements')}
                count={requirements.length}
                icon={<CheckCircleOutlined />}
                iconClassName="bg-qa-accent-soft text-qa-primary"
                canEdit={canEdit}
                onEdit={() => onEdit('requirements')}
                editLabel={t('project.about.summary.edit_requirements')}
              />
              {requirements.length === 0 ? (
                <EmptyState
                  text={t('project.about.summary.no_requirements')}
                  canEdit={canEdit}
                  onAdd={() => onEdit('requirements')}
                  addLabel={t('project.about.summary.add_requirements')}
                />
              ) : (
                <Collapsible total={requirements.length} noun={t('project.about.summary.requirements_noun')}>
                  {limit => {
                    if (!hasCommon) {
                      return (
                        <ul className="m-0 list-none divide-y divide-qa-border p-0">
                          {grouped.specific
                            .slice(0, limit)
                            .map((text, index) => requirementItem(text, undefined, `${index}-${text}`))}
                        </ul>
                      );
                    }
                    const common = grouped.common.slice(0, limit);
                    const specific = grouped.specific.slice(0, Math.max(0, limit - grouped.common.length));
                    return (
                      <>
                        {common.length > 0 ? (
                          <div>
                            <h5 id={`${requirementsId}-common`} className="m-0 mb-2 text-xs font-semibold text-qa-secondary">
                              {t('project.about.summary.common_blocks')}
                            </h5>
                            <ul
                              aria-labelledby={`${requirementsId}-common`}
                              className="m-0 list-none divide-y divide-qa-border p-0"
                            >
                              {common.map((item, index) =>
                                requirementItem(item.text, item.blockLabel, `c-${index}-${item.blockId}`),
                              )}
                            </ul>
                          </div>
                        ) : null}
                        {specific.length > 0 ? (
                          <div className="mt-4">
                            <h5 id={`${requirementsId}-specific`} className="m-0 mb-2 text-xs font-semibold text-qa-secondary">
                              {t('project.about.summary.project_specific')}
                            </h5>
                            <ul
                              aria-labelledby={`${requirementsId}-specific`}
                              className="m-0 list-none divide-y divide-qa-border p-0"
                            >
                              {specific.map((text, index) => requirementItem(text, undefined, `s-${index}-${text}`))}
                            </ul>
                          </div>
                        ) : null}
                      </>
                    );
                  }}
                </Collapsible>
              )}
            </div>

            <div className="min-w-0 border-t border-qa-border pt-6 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0" role="group" aria-labelledby={rulesId}>
              <ColumnHeader
                id={rulesId}
                title={t('project.about.health.business_rules')}
                count={rules.length}
                icon={<SafetyCertificateOutlined />}
                iconClassName="bg-qa-primary text-white"
                canEdit={canEdit}
                onEdit={() => onEdit('rules')}
                editLabel={t('project.about.summary.edit_rules')}
              />
              {rules.length === 0 ? (
                <EmptyState
                  text={t('project.about.summary.no_rules')}
                  canEdit={canEdit}
                  onAdd={() => onEdit('rules')}
                  addLabel={t('project.about.summary.add_rules')}
                />
              ) : (
                <Collapsible total={rules.length} noun={t('project.about.summary.rules_noun')}>
                  {limit => <ul className="m-0 list-none space-y-4 p-0">{ruleNodes.slice(0, limit)}</ul>}
                </Collapsible>
              )}
            </div>
          </div>
        </div>
      </Card>
    </section>
  );
}

export default ProjectContextSummary;
