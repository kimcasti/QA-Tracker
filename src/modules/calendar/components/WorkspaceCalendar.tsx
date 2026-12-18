import { Alert, Button, Segmented, Select, Skeleton, Switch, Typography } from 'antd';
import { useCallback, useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import dayjs from 'dayjs';
import { useSearchParams } from 'react-router-dom';
import { BugitoEmpty } from '../../../components/bugito/BugitoEmpty';
import { useParticipantDirectoryMembers } from '../../participant-directory/hooks/useParticipantDirectoryMembers';
import { useTestPlans } from '../../test-plans/hooks/useTestPlans';
import { useWorkspaceTestPlans } from '../../test-plans/hooks/useWorkspaceTestPlans';
import { useWorkspace } from '../../workspace/hooks/useWorkspace';
import type { WorkspaceCalendarViewProps } from '../types';
import { buildCalendarEntries } from '../utils/calendarEntries';
import type { DateRange } from '../utils/calendarViews';
import {
  CONFLICT_HELP_TEXT,
  computeEventConflicts,
  countEntriesWithConflicts,
} from '../utils/conflicts';
import { buildNameToIdMap } from '../utils/eventPeople';
import { getViewerTimeZone } from '../utils/eventTime';
import {
  EMPTY_FILTERS,
  TAB_QUERY_PARAM,
  withCalendarTab,
  buildCalendarProjects,
  buildPeopleFilterOptions,
  dropArchivedFromProjectFilter,
  filterCalendarEntries,
  getOrganizationProjects,
  hasActiveFilters,
  isMyEvent,
  parseCalendarTab,
  preselectProjectKey,
  type CalendarFilters,
  type CalendarTab,
} from '../utils/workspaceCalendar';
import { ProjectDot } from './AgendaPanel';
import { CalendarBoard } from './CalendarBoard';
import { CalendarGuide } from './CalendarGuide';
import { ReadOnlyNote } from './ReadOnlyNote';

const { Title, Text } = Typography;

const TAB_OPTIONS = [
  { label: 'Calendario del equipo', value: 'equipo' },
  { label: 'Mi calendario', value: 'mio' },
];

// En Ant Design 6 la caja del Select es el propio elemento raíz y su altura sale de esta variable CSS.
const TALL_SELECT_STYLE = { '--ant-select-height': '44px' } as CSSProperties;

function CalendarSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Cargando el calendario">
      <Skeleton active title paragraph={{ rows: 1 }} />
      <Skeleton.Button active block className="!h-11" />
      <Skeleton active paragraph={{ rows: 10 }} />
    </div>
  );
}

function CalendarError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <Alert
      type="error"
      showIcon
      title={message}
      action={
        <Button className="!h-11" onClick={onRetry}>
          Reintentar
        </Button>
      }
    />
  );
}

function emptyTextsFor(tab: CalendarTab, filtered: boolean, onlyConflicts: boolean) {
  if (onlyConflicts) {
    return {
      day: 'No hay cruces de horario este día con los filtros actuales.',
      week: 'No hay cruces de horario esta semana con los filtros actuales.',
      month: 'No hay cruces de horario este mes con los filtros actuales.',
    };
  }
  if (filtered) {
    return {
      day: 'Ningún evento de este día coincide con los filtros.',
      week: 'Ningún evento de esta semana coincide con los filtros.',
      month: 'Ningún evento de este mes coincide con los filtros.',
    };
  }
  if (tab === 'mio') {
    return {
      day: 'No tienes eventos asignados este día. Puedes mirar el calendario del equipo.',
      week: 'No tienes eventos asignados esta semana. Puedes mirar el calendario del equipo.',
      month: 'No tienes eventos asignados este mes. Puedes mirar el calendario del equipo.',
    };
  }
  return { day: 'Sin eventos este día.', week: 'Sin eventos esta semana.', month: 'Sin eventos este mes.' };
}

/** Calendario de todos los proyectos de la organización activa. */
export function WorkspaceCalendar({ canCreateEvents, canEditEvents }: WorkspaceCalendarViewProps) {
  const workspaceQuery = useWorkspace();
  const workspace = workspaceQuery.data;
  const membership = workspace?.memberships?.[0];
  const organizationDocumentId = membership?.organization?.documentId;
  const organizationName = membership?.organization?.name;
  const userId = workspace?.user?.id !== undefined ? String(workspace.user.id) : undefined;

  const [searchParams, setSearchParams] = useSearchParams();
  const tab = parseCalendarTab(searchParams.get(TAB_QUERY_PARAM));
  const [filters, setFilters] = useState<CalendarFilters>(EMPTY_FILTERS);
  const [onlyConflicts, setOnlyConflicts] = useState(false);
  const [year, setYear] = useState(() => dayjs().year());
  const viewerTimeZone = useMemo(() => getViewerTimeZone(), []);

  const calendarProjects = useMemo(
    () => buildCalendarProjects(getOrganizationProjects(workspace?.projects ?? [], organizationDocumentId)),
    [workspace?.projects, organizationDocumentId],
  );
  const projectsByKey = useMemo(
    () => new Map(calendarProjects.map(project => [project.key, project])),
    [calendarProjects],
  );
  const activeProjects = useMemo(() => calendarProjects.filter(project => !project.archived), [calendarProjects]);
  const hasArchivedProjects = calendarProjects.some(project => project.archived);
  const projectsToQuery = filters.includeArchived ? calendarProjects : activeProjects;

  const plansQuery = useWorkspaceTestPlans({
    organizationDocumentId,
    projectDocumentIds: projectsToQuery.map(project => project.documentId),
    year,
  });
  const { save: savePlan, delete: deletePlan } = useTestPlans();
  const directory = useParticipantDirectoryMembers(Boolean(organizationDocumentId), organizationDocumentId);
  const members = useMemo(() => directory.data ?? [], [directory.data]);
  const nameToId = useMemo(() => buildNameToIdMap(members), [members]);

  const allEntries = useMemo(
    () => buildCalendarEntries(plansQuery.data ?? [], viewerTimeZone, projectsByKey),
    [plansQuery.data, viewerTimeZone, projectsByKey],
  );
  const tabEntries = useMemo(
    () => (tab === 'mio' ? allEntries.filter(entry => isMyEvent(entry.plan, userId, nameToId)) : allEntries),
    [tab, allEntries, userId, nameToId],
  );
  const filteredEntries = useMemo(
    () => filterCalendarEntries(tabEntries, filters, { applyPeople: tab === 'equipo', nameToId }),
    [tabEntries, filters, tab, nameToId],
  );
  // Los cruces salen de todos los eventos cargados, antes de pestaña y filtros: filtrar no esconde un cruce.
  const conflicts = useMemo(() => computeEventConflicts(allEntries, members), [allEntries, members]);
  const entries = useMemo(
    () => (onlyConflicts ? filteredEntries.filter(entry => conflicts.has(entry.plan.id)) : filteredEntries),
    [onlyConflicts, filteredEntries, conflicts],
  );
  const peopleOptions = useMemo(() => buildPeopleFilterOptions(members, allEntries), [members, allEntries]);
  const filtersActive = hasActiveFilters(filters, { people: tab === 'equipo' });

  const handleTabChange = (value: string | number) => {
    setSearchParams(previous => withCalendarTab(previous, value === 'mio' ? 'mio' : 'equipo'), { replace: true });
  };

  const handleArchivedToggle = (checked: boolean) =>
    setFilters(previous => ({
      ...previous,
      includeArchived: checked,
      projectKeys: checked ? previous.projectKeys : dropArchivedFromProjectFilter(previous.projectKeys, calendarProjects),
    }));

  const handleVisibleYearChange = useCallback((next: number) => setYear(next), []);

  if (workspaceQuery.isLoading) return <CalendarSkeleton />;
  if (workspaceQuery.isError || !workspace) {
    return (
      <CalendarError
        message="No se pudo cargar el calendario del workspace."
        onRetry={() => void workspaceQuery.refetch()}
      />
    );
  }
  if (calendarProjects.length === 0) {
    return (
      <BugitoEmpty
        pose="explorando"
        description="Esta organización aún no tiene proyectos. Cuando crees uno, sus eventos aparecerán aquí."
      />
    );
  }
  if (plansQuery.isError && !plansQuery.data) {
    return (
      <CalendarError
        message="No se pudieron cargar los eventos del calendario."
        onRetry={() => void plansQuery.refetch()}
      />
    );
  }
  if (plansQuery.isLoading) return <CalendarSkeleton />;

  const projectOptions = (filters.includeArchived ? calendarProjects : activeProjects).map(project => ({
    value: project.key,
    label: project.name,
    project,
  }));

  const renderToolbar = (visibleRange: DateRange) => {
    const conflictCount = countEntriesWithConflicts(filteredEntries, conflicts, visibleRange);
    return (
      <div className="flex min-w-0 flex-col gap-3">
        <Segmented
          size="large"
          value={tab}
          options={TAB_OPTIONS}
          onChange={handleTabChange}
          className="w-full max-w-full max-sm:!text-sm sm:w-auto sm:self-start max-sm:[&_.ant-segmented-item]:flex-auto max-sm:[&_.ant-segmented-item-label]:!px-2 [&_.ant-segmented-item-label]:!flex [&_.ant-segmented-item-label]:!min-h-11 [&_.ant-segmented-item-label]:items-center [&_.ant-segmented-item-label]:justify-center [&_.ant-segmented-item-label]:whitespace-nowrap"
        />
        <div className="grid min-w-0 grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          <Select<string[]>
            mode="multiple"
            allowClear
            showSearch
            optionFilterProp="label"
            maxTagCount="responsive"
            placeholder="Todos los proyectos"
            aria-label="Filtrar por proyecto"
            className="w-full"
            style={TALL_SELECT_STYLE}
            value={filters.projectKeys}
            options={projectOptions}
            optionRender={option => (
              <span className="flex min-w-0 items-center gap-2">
                <ProjectDot marker={option.data.project.marker} />
                <span className="min-w-0 truncate">{option.data.project.name}</span>
                {option.data.project.archived && <span className="shrink-0 text-xs text-qa-secondary">Archivado</span>}
              </span>
            )}
            onChange={projectKeys => setFilters(previous => ({ ...previous, projectKeys }))}
          />
          {tab === 'equipo' && (
            <Select<string[]>
              mode="multiple"
              allowClear
              showSearch
              optionFilterProp="label"
              maxTagCount="responsive"
              placeholder="Todas las personas"
              aria-label="Filtrar por persona"
              className="w-full"
              style={TALL_SELECT_STYLE}
              value={filters.personValues}
              options={peopleOptions}
              onChange={personValues => setFilters(previous => ({ ...previous, personValues }))}
            />
          )}
          <div className="flex min-h-11 flex-wrap items-center gap-x-4 gap-y-2">
            {hasArchivedProjects && (
              <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-qa-text">
                <Switch checked={filters.includeArchived} onChange={handleArchivedToggle} />
                Incluir archivados
              </label>
            )}
            {(conflictCount > 0 || onlyConflicts) && (
              <div className="flex min-w-0 flex-col">
                <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-qa-text">
                  <Switch checked={onlyConflicts} onChange={setOnlyConflicts} />
                  Solo cruces ({conflictCount})
                </label>
                <span className="text-xs text-qa-secondary">{CONFLICT_HELP_TEXT}</span>
              </div>
            )}
            {(filtersActive || onlyConflicts) && (
              <Button
                className="!h-11"
                onClick={() => {
                  setFilters(EMPTY_FILTERS);
                  setOnlyConflicts(false);
                }}
              >
                Limpiar filtros
              </Button>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <CalendarBoard
      scope="workspace"
      entries={entries}
      workspace={{
        organizationDocumentId: organizationDocumentId as string,
        projects: calendarProjects,
        preselectedProjectKey: preselectProjectKey(calendarProjects, filters.projectKeys),
      }}
      canCreateEvents={canCreateEvents && activeProjects.length > 0}
      canEditEvents={canEditEvents}
      onSave={savePlan}
      onDelete={deletePlan}
      onVisibleYearChange={handleVisibleYearChange}
      agendaTitle={tab === 'mio' ? 'Mi agenda' : 'Agenda del equipo'}
      agendaSubtitle={
        tab === 'mio'
          ? 'Eventos en los que eres responsable o participante, de todos tus proyectos.'
          : 'Todos los eventos de los proyectos de la organización a los que tienes acceso.'
      }
      emptyTexts={emptyTextsFor(tab, filtersActive, onlyConflicts)}
      conflicts={conflicts}
      toolbar={renderToolbar}
      headerActions={<CalendarGuide roleCode={membership?.role?.code} userId={userId} />}
      intro={
        <div className="flex min-w-0 flex-col gap-1">
          <Title level={2} className="!m-0 !font-bold !text-qa-text">
            Calendario
          </Title>
          <Text type="secondary" className="!text-qa-secondary">
            Eventos de todos los proyectos{organizationName ? ` de ${organizationName}` : ''} en una
            sola agenda.
          </Text>
          <ReadOnlyNote canCreateEvents={canCreateEvents} canEditEvents={canEditEvents} />
        </div>
      }
    />
  );
}
