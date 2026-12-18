import { Typography } from 'antd';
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
      agendaTitle="Agenda del proyecto"
      agendaSubtitle="Visualiza y gestiona las actividades programadas del mes por tipo de evento."
      intro={
        <div className="flex min-w-0 flex-col gap-1">
          <Title level={2} className="!m-0 !font-bold !text-qa-text">
            Calendario
          </Title>
          <Text type="secondary" className="!text-qa-secondary">
            Organiza pruebas, reuniones con cliente, demos, inducciones y recordatorios del
            proyecto en una sola agenda.
          </Text>
          <ReadOnlyNote canCreateEvents={canCreateEvents} canEditEvents={canEditEvents} />
        </div>
      }
    />
  );
}
