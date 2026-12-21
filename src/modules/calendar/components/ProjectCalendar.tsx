import { Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { useMemo } from 'react';
import { useTestPlans } from '../../test-plans/hooks/useTestPlans';
import type { ProjectCalendarViewProps } from '../types';
import { buildCalendarEntries } from '../utils/calendarEntries';
import { getViewerTimeZone } from '../utils/eventTime';
import { CalendarBoard } from './CalendarBoard';
import { ReadOnlyNote } from './ReadOnlyNote';

const { Title, Text } = Typography;

/** Calendario de un proyecto. */
export function ProjectCalendar({ projectId, canCreateEvents, canEditEvents }: ProjectCalendarViewProps) {
  const { t } = useTranslation();
  const { data: plansData, save: savePlan, delete: deletePlan } = useTestPlans(projectId);
  const entries = useMemo(
    () => buildCalendarEntries(Array.isArray(plansData) ? plansData : [], getViewerTimeZone()),
    [plansData],
  );

  return (
    <CalendarBoard
      scope="project"
      entries={entries}
      projectId={projectId}
      canCreateEvents={canCreateEvents}
      canEditEvents={canEditEvents}
      onSave={savePlan}
      onDelete={deletePlan}
      agendaTitle={t('workspace.calendar.project.agenda_title')}
      agendaSubtitle={t('workspace.calendar.project.agenda_subtitle')}
      intro={
        <div className="flex min-w-0 flex-col gap-1">
          <Title level={2} className="!m-0 !font-bold !text-qa-text">
            {t('workspace.calendar.project.title')}
          </Title>
          <Text type="secondary" className="!text-qa-secondary">
            {t('workspace.calendar.project.intro')}
          </Text>
          <ReadOnlyNote canCreateEvents={canCreateEvents} canEditEvents={canEditEvents} />
        </div>
      }
    />
  );
}
