import { Button, Card, Typography } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { Dayjs } from 'dayjs';
import dayjs from 'dayjs';
import { useSearchParams } from 'react-router-dom';
import { useMediaQuery } from '../../../hooks/useMediaQuery';
import { CalendarEventType } from '../../../types';
import { labelCalendarEventType } from '../../../i18n/labels';
import { tr } from '../../../i18n/format';
import type { TestPlan } from '../../../types';
import type { CalendarEntry, CalendarScope, WorkspaceBoardContext } from '../types';
import { groupEntriesForDays } from '../utils/agenda';
import {
  MODE_QUERY_PARAM,
  calendarModeToParam,
  filterEntriesByRange,
  formatPeriodEventsLabel,
  getPeriodRange,
  getWeekDays,
  parseCalendarMode,
  shiftPeriod,
  todayKey,
  type CalendarMode,
  type DateRange,
} from '../utils/calendarViews';
import type { ConflictMap } from '../utils/conflicts';
import { capitalize, monthName, formatEventCount, formatLongDay, formatMonthYear } from '../utils/dateFormats';
import { getViewerTimeZone } from '../utils/eventTime';
import { filterEntriesTouchingRange } from '../utils/timeGrid';
import { AgendaPanel, EventDot } from './AgendaPanel';
import { AgendaView } from './AgendaView';
import { CalendarHeader } from './CalendarHeader';
import { DayGroupList } from './DayGroupList';
import { EventFormModal } from './EventFormModal';
import { MonthGrid } from './MonthGrid';
import { ProjectLegend } from './ProjectLegend';
import { TimeGrid } from './TimeGrid';

const { Title, Text } = Typography;

const ALL_EVENT_TYPES = Object.values(CalendarEventType);

interface ModalSession {
  key: number;
  editing: CalendarEntry | null;
  date?: Dayjs;
  time?: string;
}

export interface CalendarEmptyTexts {
  day: string;
  week: string;
  month: string;
}

export interface CalendarBoardProps {
  scope: CalendarScope;
  /** Eventos ya localizados, ordenados y filtrados. */
  entries: CalendarEntry[];
  projectId?: string;
  workspace?: WorkspaceBoardContext;
  canCreateEvents: boolean;
  canEditEvents: boolean;
  onSave: (plan: TestPlan) => Promise<unknown>;
  onDelete: (id: string) => Promise<unknown>;
  /** Cabecera de la página (título y texto), a la izquierda del botón «Nuevo evento». */
  intro: ReactNode;
  /** Botones extra de la cabecera, a la izquierda de «Nuevo evento». */
  headerActions?: ReactNode;
  /** Controles bajo la cabecera, sobre la agenda (pestañas y filtros). Con función, recibe el periodo visible. */
  toolbar?: ReactNode | ((visibleRange: DateRange) => ReactNode);
  agendaTitle: string;
  agendaSubtitle: string;
  emptyTexts?: CalendarEmptyTexts;
  /** Cruces de horario por evento (solo el calendario del workspace). */
  conflicts?: ConflictMap;
  onVisibleYearChange?: (year: number) => void;
}

const defaultEmptyTexts = (): CalendarEmptyTexts => ({
  day: tr('workspace.calendar.empty_day'),
  week: tr('workspace.calendar.empty_week'),
  month: tr('workspace.calendar.empty_month'),
});

/** Cabecera de vistas, cuadrículas, paneles de agenda y formulario: los comparten el calendario de un proyecto y el del workspace. */
export function CalendarBoard({
  scope,
  entries,
  projectId,
  workspace,
  canCreateEvents,
  canEditEvents,
  onSave,
  onDelete,
  intro,
  headerActions,
  toolbar,
  agendaTitle,
  agendaSubtitle,
  emptyTexts = defaultEmptyTexts(),
  conflicts,
  onVisibleYearChange,
}: CalendarBoardProps) {
  const { t } = useTranslation();
  const viewerTimeZone = useMemo(() => getViewerTimeZone(), []);

  const [searchParams, setSearchParams] = useSearchParams();
  const mode = parseCalendarMode(searchParams.get(MODE_QUERY_PARAM));
  const [modalSession, setModalSession] = useState<ModalSession | null>(null);
  const [selectedDate, setSelectedDate] = useState<Dayjs>(() => dayjs());
  const isMdUp = useMediaQuery('(min-width: 768px)');
  const dayPanelRef = useRef<HTMLDivElement>(null);

  const { eventsByDay, eventsByMonth } = useMemo(() => {
    const byDay = new Map<string, CalendarEntry[]>();
    const byMonth = new Map<string, CalendarEntry[]>();
    entries.forEach(entry => {
      const dayKey = entry.local.date;
      const monthKey = entry.local.date.slice(0, 7);
      byDay.set(dayKey, [...(byDay.get(dayKey) ?? []), entry]);
      byMonth.set(monthKey, [...(byMonth.get(monthKey) ?? []), entry]);
    });
    return { eventsByDay: byDay, eventsByMonth: byMonth };
  }, [entries]);

  const getDayEvents = (date: Dayjs) => eventsByDay.get(date.format('YYYY-MM-DD')) ?? [];
  const getMonthEvents = (date: Dayjs) => eventsByMonth.get(date.format('YYYY-MM')) ?? [];

  const visibleYear = selectedDate.year();
  useEffect(() => {
    onVisibleYearChange?.(visibleYear);
  }, [visibleYear, onVisibleYearChange]);

  const isYearMode = mode === 'year';
  const range = useMemo(() => getPeriodRange(selectedDate, mode), [selectedDate, mode]);
  const periodEvents = useMemo(() => filterEntriesByRange(entries, range), [entries, range]);
  // La rejilla recibe también la continuación de lo que empezó el día anterior; contadores y leyenda siguen por fecha de inicio.
  const gridEntries = useMemo(() => filterEntriesTouchingRange(entries, range), [entries, range]);
  const weekDays = useMemo(() => getWeekDays(selectedDate), [selectedDate]);
  const today = todayKey();
  const selectedDayEvents = getDayEvents(selectedDate);
  const selectedMonthEvents = getMonthEvents(selectedDate);

  const setMode = (next: CalendarMode) => {
    setSearchParams(
      previous => {
        const params = new URLSearchParams(previous);
        const value = calendarModeToParam(next);
        if (value) params.set(MODE_QUERY_PARAM, value);
        else params.delete(MODE_QUERY_PARAM);
        return params;
      },
      { replace: true },
    );
  };

  const closeEventModal = () => setModalSession(null);

  const openNewEventModal = (date?: Dayjs, time?: string) => {
    if (!canCreateEvents) return;
    setModalSession({ key: Date.now(), editing: null, date: date ?? dayjs(), time });
  };

  const openEditEventModal = (entry: CalendarEntry) => {
    setModalSession({ key: Date.now(), editing: entry });
  };

  const scrollToDayPanel = () => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    dayPanelRef.current?.scrollIntoView({
      block: 'nearest',
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
    });
  };

  const handleGridSelect = (date: Dayjs, source: string) => {
    setSelectedDate(date);
    if (source === 'month' && isYearMode) setMode('month');
  };

  const periodEmptyText = mode === 'day' ? emptyTexts.day : mode === 'week' ? emptyTexts.week : emptyTexts.month;

  const renderPeriodView = () => {
    switch (mode) {
      case 'week':
      case 'day': {
        const isGrid = mode === 'day' || isMdUp;
        return (
          <div className="flex min-w-0 flex-col gap-3">
            {(isGrid ? gridEntries : periodEvents).length === 0 && (
              <p className="m-0 rounded-2xl border border-qa-border bg-qa-card p-4 text-sm text-qa-secondary">
                {periodEmptyText}
              </p>
            )}
            {isGrid ? (
              <TimeGrid
                days={mode === 'day' ? [selectedDate] : weekDays}
                entries={gridEntries}
                scope={scope}
                conflicts={conflicts}
                canCreateEvents={canCreateEvents}
                onOpenEvent={openEditEventModal}
                onCreateAt={(date, time) => openNewEventModal(date, time ?? undefined)}
              />
            ) : (
              <DayGroupList
                groups={groupEntriesForDays(weekDays, periodEvents)}
                scope={scope}
                today={today}
                conflicts={conflicts}
                emptyDayText={t('workspace.calendar.empty_day_short')}
                onOpenEvent={openEditEventModal}
                onAddEvent={canCreateEvents ? date => openNewEventModal(dayjs(date)) : undefined}
              />
            )}
          </div>
        );
      }
      case 'agenda':
        return (
          <AgendaView
            entries={periodEvents}
            scope={scope}
            selectedDate={selectedDate}
            today={today}
            conflicts={conflicts}
            emptyText={emptyTexts.month}
            onOpenEvent={openEditEventModal}
          />
        );
      default:
        return (
          <div className="grid grid-cols-1 gap-4 2xl:grid-cols-[minmax(0,1fr)_320px]">
            <div className="order-1 min-w-0 md:order-2 2xl:order-1">
              <MonthGrid
                scope={scope}
                mode={isYearMode ? 'year' : 'month'}
                isMdUp={isMdUp}
                selectedDate={selectedDate}
                getDayEvents={getDayEvents}
                getMonthEvents={getMonthEvents}
                conflicts={conflicts}
                onSelect={handleGridSelect}
                onOpenEvent={openEditEventModal}
                onShowMore={date => {
                  setSelectedDate(date);
                  scrollToDayPanel();
                }}
              />
            </div>
            <div className="order-2 flex min-w-0 flex-col gap-4 md:order-1 2xl:order-2">
              <AgendaPanel
                scope={scope}
                panelRef={dayPanelRef}
                title={isYearMode ? capitalize(formatMonthYear(selectedDate)) : formatLongDay(selectedDate)}
                subtitle={formatEventCount(isYearMode ? selectedMonthEvents.length : selectedDayEvents.length)}
                entries={isYearMode ? selectedMonthEvents : selectedDayEvents}
                showDate={isYearMode}
                emptyText={isYearMode ? emptyTexts.month : emptyTexts.day}
                conflicts={conflicts}
                onOpenEvent={openEditEventModal}
                onAdd={canCreateEvents && !isYearMode ? () => openNewEventModal(selectedDate) : undefined}
              />
              {!isMdUp && !isYearMode && (
                <AgendaPanel
                  scope={scope}
                  title={t('workspace.calendar.all_events_of', { month: monthName(selectedDate.month()) })}
                  entries={selectedMonthEvents}
                  showDate
                  emptyText={emptyTexts.month}
                  conflicts={conflicts}
                  onOpenEvent={openEditEventModal}
                />
              )}
            </div>
          </div>
        );
    }
  };

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        {intro}
        <div className="flex flex-wrap items-center gap-2">
          {headerActions}
          {canCreateEvents && (
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => openNewEventModal()}
              className="rounded-lg h-10 px-6"
            >
              {t('workspace.calendar.new_event')}
            </Button>
          )}
        </div>
      </div>
      {typeof toolbar === 'function' ? toolbar(range) : toolbar}

      <Card
        className="rounded-2xl shadow-sm !border-qa-border p-0 overflow-hidden"
        classNames={{ body: '!p-0' }}
      >
        <div className="border-b border-qa-border bg-qa-card p-4 sm:p-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0">
              <Title level={4} className="!m-0">
                {agendaTitle}
              </Title>
              <Text type="secondary">{agendaSubtitle}</Text>
            </div>
            <div className="flex min-w-0 flex-col gap-2 lg:items-end">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-qa-secondary">
                {formatPeriodEventsLabel(selectedDate, mode)}
              </div>
              {scope === 'workspace' ? (
                <ProjectLegend entries={periodEvents} />
              ) : (
                <div className="flex flex-wrap gap-2 lg:justify-end">
                  {ALL_EVENT_TYPES.map(type => {
                    const count = periodEvents.filter(item => item.plan.eventType === type).length;
                    return (
                      <span
                        key={type}
                        className={`inline-flex items-center gap-1.5 rounded-full border border-qa-border bg-qa-card px-3 py-1 text-xs ${
                          count === 0 ? 'text-qa-secondary' : 'text-qa-text'
                        }`}
                      >
                        <EventDot type={type} />
                        <span>{labelCalendarEventType(type)}</span>
                        <span className="font-semibold">{count}</span>
                      </span>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
        <div className="flex min-w-0 flex-col gap-4 p-3 sm:p-4">
          <CalendarHeader
            mode={mode}
            date={selectedDate}
            onModeChange={setMode}
            onDateChange={setSelectedDate}
            onToday={() => setSelectedDate(dayjs())}
            onPrevious={() => setSelectedDate(shiftPeriod(selectedDate, mode, -1))}
            onNext={() => setSelectedDate(shiftPeriod(selectedDate, mode, 1))}
          />
          <div key={mode === 'year' ? 'month' : mode} className="qa-view-enter min-w-0">
            {renderPeriodView()}
          </div>
        </div>
      </Card>

      {modalSession && (
        <EventFormModal
          key={modalSession.key}
          scope={scope}
          projectId={projectId}
          workspace={workspace}
          editing={modalSession.editing}
          initialDate={modalSession.date}
          initialTime={modalSession.time}
          canCreateEvents={canCreateEvents}
          canEditEvents={canEditEvents}
          viewerTimeZone={viewerTimeZone}
          onClose={closeEventModal}
          onSave={onSave}
          onDelete={onDelete}
        />
      )}
    </div>
  );
}
