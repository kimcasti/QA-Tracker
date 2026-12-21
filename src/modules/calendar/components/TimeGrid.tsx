import { Button, Tooltip } from 'antd';
import { useTranslation } from 'react-i18next';
import { PlusOutlined } from '@ant-design/icons';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { MouseEvent } from 'react';
import dayjs from 'dayjs';
import type { Dayjs } from 'dayjs';
import type { CalendarEntry, CalendarScope } from '../types';
import { DATE_KEY_FORMAT } from '../utils/calendarViews';
import { formatConflictSummary, type ConflictMap } from '../utils/conflicts';
import { formatLongDay, lowerForSentence, formatTimeLabel, formatTimeRangeLabel, formatWeekdayShort } from '../utils/dateFormats';
import { buildEventAriaLabel } from '../utils/eventLabels';
import { minutesToTime } from '../utils/eventTime';
import {
  getDaySegments,
  getUntimedEntries,
  initialScrollMinutes,
  layoutSegments,
  minutesFromClick,
  type PositionedSegment,
} from '../utils/timeGrid';
import { EventMark } from './AgendaPanel';
import { ConflictIcon } from './ConflictIcon';
import { EventTooltipContent } from './EventTooltipContent';

/** Alto de una hora en la rejilla, en píxeles. */
const HOUR_HEIGHT = 64;
/** Por debajo de este alto (px) un bloque pinta una sola línea. */
const SINGLE_LINE_HEIGHT = 36;
const GRID_HEIGHT = 24 * HOUR_HEIGHT;
const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
const NOW_REFRESH_MS = 60_000;

function formatHourLabel(hour: number) {
  return `${hour % 12 === 0 ? 12 : hour % 12} ${hour >= 12 ? 'PM' : 'AM'}`;
}

function pixels(minutes: number) {
  return (minutes / 60) * HOUR_HEIGHT;
}

function useNow() {
  const [now, setNow] = useState(() => dayjs());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(dayjs()), NOW_REFRESH_MS);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

function EventBlock({
  item,
  scope,
  conflicts,
  narrow,
  onOpenEvent,
}: {
  item: PositionedSegment;
  scope: CalendarScope;
  conflicts?: ConflictMap;
  /** Semana con columnas en paralelo: marcas arriba y el título debajo, sin hora ni proyecto. */
  narrow: boolean;
  onOpenEvent: (entry: CalendarEntry) => void;
}) {
  const { t } = useTranslation();
  const { entry } = item;
  const eventConflicts = conflicts?.get(entry.plan.id);
  const summary = eventConflicts ? formatConflictSummary(eventConflicts) : undefined;
  const height = Math.max(pixels(item.endMinutes - item.startMinutes) - 2, 20);
  // Con menos de 36 px solo cabe una línea.
  const singleLine = height < SINGLE_LINE_HEIGHT;
  const showProject = !narrow && !singleLine && scope === 'workspace' && entry.project && height >= 44 && item.columns <= 2;
  return (
    <Tooltip title={<EventTooltipContent entry={entry} scope={scope} conflictSummary={summary} />}>
      <button
        type="button"
        aria-label={buildEventAriaLabel(entry, scope, summary)}
        className="absolute flex flex-col overflow-hidden rounded-md border border-qa-border bg-qa-accent-soft px-1.5 py-0.5 text-left text-[11px] leading-4 text-qa-text hover:border-qa-primary focus-visible:outline-2 focus-visible:outline-qa-primary"
        style={{
          top: pixels(item.startMinutes) + 1,
          height,
          left: `calc(${(item.column / item.columns) * 100}% + 2px)`,
          width: `calc(${100 / item.columns}% - 4px)`,
        }}
        onClick={event => {
          event.stopPropagation();
          onOpenEvent(entry);
        }}
      >
        {singleLine ? (
          <span className="flex min-w-0 items-center gap-1 font-semibold">
            <EventMark entry={entry} scope={scope} size="sm" />
            {summary && <ConflictIcon />}
            <span className="min-w-0 truncate">{entry.plan.title}</span>
            {!narrow && entry.local.time && (
              <span className="shrink-0 font-normal text-qa-secondary">{formatTimeLabel(entry.local.time)}</span>
            )}
          </span>
        ) : narrow ? (
          <>
            <span className="flex items-center gap-1">
              <EventMark entry={entry} scope={scope} size="sm" />
              {summary && <ConflictIcon />}
            </span>
            <span className="line-clamp-2 break-words font-semibold">{entry.plan.title}</span>
          </>
        ) : (
          <>
            <span className="flex min-w-0 items-center gap-1 font-semibold">
              <EventMark entry={entry} scope={scope} size="sm" />
              {summary && <ConflictIcon />}
              <span className="min-w-0 truncate">{entry.plan.title}</span>
            </span>
            <span className="truncate text-qa-secondary">
              {formatTimeRangeLabel(entry.local.time, item.assumed ? undefined : entry.local.endTime)}
              {entry.local.timezoneUnconfirmed ? t('workspace.calendar.zone_unconfirmed_dot') : ''}
            </span>
            {showProject && <span className="truncate text-qa-secondary">{entry.project?.name}</span>}
          </>
        )}
      </button>
    </Tooltip>
  );
}

/** Rejilla horaria de una columna (día) o siete (semana): franja de eventos sin hora y scroll interno de 00 a 24 h. */
export function TimeGrid({
  days,
  entries,
  scope,
  conflicts,
  canCreateEvents,
  onOpenEvent,
  onCreateAt,
}: {
  days: readonly Dayjs[];
  /** Eventos del periodo; los de otros días se ignoran. */
  entries: readonly CalendarEntry[];
  scope: CalendarScope;
  conflicts?: ConflictMap;
  canCreateEvents: boolean;
  onOpenEvent: (entry: CalendarEntry) => void;
  /** `time` es null si se pide desde el botón de la cabecera (sin hora). */
  onCreateAt: (date: Dayjs, time: string | null) => void;
}) {
  const { t } = useTranslation();
  const now = useNow();
  const todayKey = now.format(DATE_KEY_FORMAT);
  const scrollRef = useRef<HTMLDivElement>(null);
  // Tailwind necesita ver la clase completa: las dos únicas variantes (1 y 7 columnas) van escritas.
  const gridTemplate = days.length === 1 ? SINGLE_COLUMNS : WEEK_COLUMNS;

  const columns = useMemo(
    () =>
      days.map(day => {
        const key = day.format(DATE_KEY_FORMAT);
        return {
          day,
          key,
          untimed: getUntimedEntries(entries, key),
          segments: getDaySegments(entries, key),
        };
      }),
    [days, entries],
  );

  const firstKey = columns[0]?.key;
  const startScroll = useMemo(
    () => initialScrollMinutes(columns.flatMap(column => column.segments)),
    [columns],
  );
  useEffect(() => {
    const node = scrollRef.current;
    // La cabecera fija ocupa su sitio en el flujo: con este scroll la hora de arranque queda justo debajo.
    if (node) node.scrollTop = Math.max(pixels(startScroll) - 10, 0);
    // Solo al cambiar de periodo: refrescar eventos no debe mover el scroll de quien está leyendo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firstKey, days.length]);

  const handleColumnClick = (event: MouseEvent<HTMLDivElement>, day: Dayjs) => {
    if (!canCreateEvents) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const minutes = minutesFromClick(event.clientY - rect.top, HOUR_HEIGHT);
    onCreateAt(day, minutesToTime(minutes));
  };

  const nowMinutes = now.hour() * 60 + now.minute();

  return (
    <div
      ref={scrollRef}
      className="max-h-[min(70vh,640px)] min-w-0 overflow-y-auto overflow-x-hidden overscroll-contain rounded-xl border border-qa-border bg-qa-card"
    >
      {/* Cabecera y franja fijas arriba, dentro del mismo scroll: así las columnas no se desalinean con la barra. */}
      <div className="sticky top-0 z-20 bg-qa-card">
        <div className={`${gridTemplate} border-b border-qa-border`}>
          <div />
          {columns.map(({ day, key }) => {
            const isToday = key === todayKey;
            const label = formatLongDay(day);
            return (
              <div key={key} className="flex min-w-0 flex-col items-center border-l border-qa-border px-0.5 py-1">
                <span className="text-[11px] font-semibold uppercase text-qa-secondary">{formatWeekdayShort(day)}</span>
                <span
                  className={`flex size-7 items-center justify-center rounded-full text-sm font-semibold ${
                    isToday ? 'bg-qa-primary text-white' : 'text-qa-text'
                  }`}
                  aria-label={isToday ? t('workspace.calendar.today_label', { label }) : label}
                >
                  {day.date()}
                </span>
                {canCreateEvents && (
                  <Button
                    type="text"
                    icon={<PlusOutlined />}
                    aria-label={t('workspace.calendar.add_event_on', { day: lowerForSentence(label) })}
                    className="!size-11"
                    onClick={() => onCreateAt(day, null)}
                  />
                )}
              </div>
            );
          })}
        </div>

        <div className={`${gridTemplate} border-b border-qa-border`}>
          <div className="px-1 py-1 text-right text-[10px] leading-4 text-qa-secondary">{t('workspace.calendar.no_time')}</div>
          {columns.map(({ key, untimed }) => (
            <ul key={key} className="m-0 flex min-h-8 min-w-0 list-none flex-col gap-0.5 border-l border-qa-border p-0.5">
              {untimed.map(entry => {
                const eventConflicts = conflicts?.get(entry.plan.id);
                const summary = eventConflicts ? formatConflictSummary(eventConflicts) : undefined;
                return (
                  <li key={entry.plan.id} className="min-w-0">
                    <Tooltip title={<EventTooltipContent entry={entry} scope={scope} conflictSummary={summary} />}>
                      <button
                        type="button"
                        aria-label={buildEventAriaLabel(entry, scope, summary)}
                        className="flex min-h-11 w-full min-w-0 items-center gap-1 md:min-h-6 rounded-md bg-qa-accent-soft px-1.5 text-left text-[11px] font-medium text-qa-text hover:bg-qa-border"
                        onClick={() => onOpenEvent(entry)}
                      >
                        <EventMark entry={entry} scope={scope} size="sm" />
                        {summary && <ConflictIcon />}
                        <span className="min-w-0 truncate">{entry.plan.title}</span>
                      </button>
                    </Tooltip>
                  </li>
                );
              })}
            </ul>
          ))}
        </div>
      </div>

      <div className={gridTemplate} style={{ height: GRID_HEIGHT }}>
        <div className="relative" aria-hidden="true">
          {HOURS.slice(1).map(hour => (
            <span
              key={hour}
              className="absolute right-1 -translate-y-1/2 text-[10px] leading-none text-qa-secondary"
              style={{ top: pixels(hour * 60) }}
            >
              {formatHourLabel(hour)}
            </span>
          ))}
        </div>
        {columns.map(({ day, key, segments }) => (
          <div
            key={key}
            className={`relative min-w-0 border-l border-qa-border ${key === todayKey ? 'bg-qa-accent-soft/40' : ''} ${
              canCreateEvents ? 'cursor-cell' : ''
            }`}
            onClick={event => handleColumnClick(event, day)}
          >
            {HOURS.slice(1).map(hour => (
              <div
                key={hour}
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 border-t border-qa-border"
                style={{ top: pixels(hour * 60) }}
              />
            ))}
            {layoutSegments(segments).map(item => (
              <EventBlock
                key={`${item.entry.plan.id}-${item.date}`}
                item={item}
                scope={scope}
                conflicts={conflicts}
                narrow={days.length > 1 && item.columns >= 2}
                onOpenEvent={onOpenEvent}
              />
            ))}
            {key === todayKey && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 z-10 border-t-2 border-qa-danger"
                style={{ top: pixels(nowMinutes) }}
              >
                <span className="absolute -left-1 -top-1.5 size-2.5 rounded-full bg-qa-danger" />
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

const SINGLE_COLUMNS = 'grid min-w-0 grid-cols-[44px_minmax(0,1fr)] md:grid-cols-[56px_minmax(0,1fr)]';
const WEEK_COLUMNS = 'grid min-w-0 grid-cols-[44px_repeat(7,minmax(0,1fr))] md:grid-cols-[56px_repeat(7,minmax(0,1fr))]';
