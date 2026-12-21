import { Calendar, Tooltip } from 'antd';
import { useTranslation } from 'react-i18next';
import type { Dayjs } from 'dayjs';
import dayjs from 'dayjs';
import type { CalendarEntry, CalendarScope } from '../types';
import { conflictIconLabel, formatConflictSummary, type ConflictMap } from '../utils/conflicts';
import { monthShort, formatEventCount, formatTimeLabel } from '../utils/dateFormats';
import { buildEventAriaLabel } from '../utils/eventLabels';
import { distinctMarkEntries } from '../utils/workspaceCalendar';
import { EventMark } from './AgendaPanel';
import { ConflictIcon } from './ConflictIcon';
import { EventTooltipContent } from './EventTooltipContent';

const MAX_CELL_EVENTS = 3;

/** Cuadrícula de mes o de año (el `Calendar` de Ant Design sin su cabecera: la pone `CalendarHeader`). */
export function MonthGrid({
  scope,
  mode,
  isMdUp,
  selectedDate,
  getDayEvents,
  getMonthEvents,
  conflicts,
  onSelect,
  onOpenEvent,
  onShowMore,
}: {
  scope: CalendarScope;
  mode: 'month' | 'year';
  isMdUp: boolean;
  selectedDate: Dayjs;
  getDayEvents: (date: Dayjs) => CalendarEntry[];
  getMonthEvents: (date: Dayjs) => CalendarEntry[];
  conflicts?: ConflictMap;
  /** `source` es la celda pulsada: en el año, pulsar un mes pasa a la vista de mes. */
  onSelect: (date: Dayjs, source: string) => void;
  onOpenEvent: (entry: CalendarEntry) => void;
  onShowMore: (date: Dayjs) => void;
}) {
  const { t } = useTranslation();
  const renderDesktopDateCell = (date: Dayjs) => {
    const listData = getDayEvents(date);

    if (listData.length === 0) return null;

    const visibleCount = listData.length > MAX_CELL_EVENTS ? MAX_CELL_EVENTS - 1 : listData.length;

    return (
      <ul className="m-0 list-none space-y-0.5 p-0">
        {listData.slice(0, visibleCount).map(entry => {
          const { plan, local } = entry;
          const eventConflicts = conflicts?.get(plan.id);
          const summary = eventConflicts ? formatConflictSummary(eventConflicts) : undefined;
          return (
            <li key={plan.id}>
              <Tooltip title={<EventTooltipContent entry={entry} scope={scope} conflictSummary={summary} />}>
                <button
                  type="button"
                  aria-label={buildEventAriaLabel(entry, scope, summary)}
                  className="flex w-full items-center gap-1.5 rounded-md px-1.5 py-0 text-left text-[11px] font-medium leading-5 text-qa-text hover:bg-qa-accent-soft"
                  onClick={event => {
                    event.stopPropagation();
                    onOpenEvent(entry);
                  }}
                >
                  <EventMark entry={entry} scope={scope} />
                  {summary && <ConflictIcon />}
                  <span className="min-w-0 truncate">
                    {local.time ? `${formatTimeLabel(local.time)} · ` : ''}
                    {plan.title}
                  </span>
                </button>
              </Tooltip>
            </li>
          );
        })}
        {listData.length > MAX_CELL_EVENTS && (
          <li>
            <button
              type="button"
              className="px-1.5 py-0 text-[11px] font-semibold leading-5 text-qa-primary hover:underline"
              onClick={event => {
                event.stopPropagation();
                onShowMore(date);
              }}
            >
              {t('workspace.calendar.more_events', { count: listData.length - visibleCount })}
            </button>
          </li>
        )}
      </ul>
    );
  };

  const renderDesktopMonthCell = (date: Dayjs) => {
    const listData = getMonthEvents(date);

    if (listData.length === 0) return null;

    return (
      <div className="flex flex-col gap-1 px-1.5">
        <span className="text-xs font-semibold text-qa-text">{formatEventCount(listData.length)}</span>
        <span className="flex flex-wrap items-center gap-1">
          {distinctMarkEntries(listData, scope).map(entry => (
            <EventMark key={scope === 'workspace' ? entry.project?.key : entry.plan.eventType} entry={entry} scope={scope} />
          ))}
        </span>
      </div>
    );
  };

  const renderMobileCell = (date: Dayjs, type: string) => {
    const isMonthCell = type === 'month';
    const unit = isMonthCell ? 'month' : 'day';
    const listData = isMonthCell ? getMonthEvents(date) : getDayEvents(date);
    const isSelected = date.isSame(selectedDate, unit);
    const isToday = date.isSame(dayjs(), unit);
    const isOtherMonth = !isMonthCell && !date.isSame(selectedDate, 'month');
    const stateClass = isSelected
      ? 'bg-qa-primary font-semibold text-white'
      : isToday
        ? 'border border-qa-primary font-semibold text-qa-primary'
        : isOtherMonth
          ? 'text-qa-muted'
          : 'text-qa-text';
    const dotEntries = isMonthCell ? [] : distinctMarkEntries(listData, scope).slice(0, MAX_CELL_EVENTS);
    const hasConflict = !isMonthCell && listData.some(entry => conflicts?.has(entry.plan.id));

    return (
      <div
        className={`mx-auto flex h-11 w-full max-w-11 flex-col items-center justify-center rounded-full text-sm ${stateClass}`}
      >
        <span className="leading-none">{isMonthCell ? monthShort(date.month()) : date.date()}</span>
        <span className="mt-0.5 flex h-1.5 items-center justify-center gap-0.5">
          {isMonthCell
            ? listData.length > 0 && (
                <span className={`inline-block size-1.5 rounded-full ${isSelected ? 'bg-white' : 'bg-qa-accent'}`} />
              )
            : dotEntries.map(dotEntry => {
                const dotKey = scope === 'workspace' ? dotEntry.project?.key : dotEntry.plan.eventType;
                return isSelected ? (
                  <span key={dotKey} className="inline-block size-1.5 rounded-full bg-white" />
                ) : (
                  <EventMark key={dotKey} entry={dotEntry} scope={scope} size="sm" />
                );
              })}
        </span>
        {hasConflict && <span className="sr-only">{conflictIconLabel()}</span>}
      </div>
    );
  };

  const handleSelect = (date: Dayjs, info: { source: string }) => onSelect(date, info.source);

  return isMdUp ? (
    <Calendar
      className="test-calendar"
      value={selectedDate}
      mode={mode}
      headerRender={() => null}
      onSelect={handleSelect}
      cellRender={(date, info) => {
        if (info.type === 'date') return renderDesktopDateCell(date);
        if (info.type === 'month') return renderDesktopMonthCell(date);
        return info.originNode;
      }}
    />
  ) : (
    <Calendar
      className="test-calendar"
      fullscreen={false}
      value={selectedDate}
      mode={mode}
      headerRender={() => null}
      onSelect={handleSelect}
      fullCellRender={(date, info) => renderMobileCell(date, info.type)}
    />
  );
}
