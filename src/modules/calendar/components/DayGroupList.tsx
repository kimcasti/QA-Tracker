import { Button } from 'antd';
import { useTranslation } from 'react-i18next';
import { PlusOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import type { CalendarEntry, CalendarScope } from '../types';
import type { DayGroup } from '../utils/agenda';
import { formatDayHeading } from '../utils/agenda';
import type { ConflictMap } from '../utils/conflicts';
import { formatLongDay, lowerForSentence } from '../utils/dateFormats';
import { EventRow } from './AgendaPanel';

/** Lista de eventos por días: la usan la semana en móvil y la agenda. */
export function DayGroupList({
  groups,
  scope,
  today,
  conflicts,
  emptyDayText,
  onOpenEvent,
  onAddEvent,
}: {
  groups: readonly DayGroup[];
  scope: CalendarScope;
  /** YYYY-MM-DD */
  today: string;
  conflicts?: ConflictMap;
  /** Si se indica, los días sin eventos se muestran con este texto corto. */
  emptyDayText?: string;
  onOpenEvent: (entry: CalendarEntry) => void;
  /** Si se indica, cada día tiene un botón «Añadir evento el …». */
  onAddEvent?: (date: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex min-w-0 flex-col gap-3">
      {groups.map(group => {
        const label = formatLongDay(dayjs(group.date));
        const isToday = group.date === today;
        return (
          <section
            key={group.date}
            aria-label={label}
            className={`min-w-0 rounded-2xl border bg-qa-card p-3 ${isToday ? 'border-qa-primary' : 'border-qa-border'}`}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="m-0 min-w-0 break-words text-sm font-semibold text-qa-text">
                {formatDayHeading(group.date, today)}
              </h3>
              {onAddEvent && (
                <Button
                  type="text"
                  icon={<PlusOutlined />}
                  aria-label={t('workspace.calendar.add_event_on', { day: lowerForSentence(label) })}
                  className="!size-11 shrink-0"
                  onClick={() => onAddEvent(group.date)}
                />
              )}
            </div>
            {group.entries.length === 0 ? (
              emptyDayText && <p className="m-0 py-1 text-sm text-qa-secondary">{emptyDayText}</p>
            ) : (
              <div className="mt-1 flex flex-col gap-1">
                {group.entries.map(entry => (
                  <EventRow
                    key={entry.plan.id}
                    entry={entry}
                    scope={scope}
                    showDate={false}
                    onOpen={onOpenEvent}
                    conflicts={conflicts?.get(entry.plan.id)}
                  />
                ))}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
