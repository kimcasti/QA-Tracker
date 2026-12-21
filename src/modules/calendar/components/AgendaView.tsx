import { Button } from 'antd';
import { useTranslation } from 'react-i18next';
import { useMemo, useState } from 'react';
import type { Dayjs } from 'dayjs';
import type { CalendarEntry, CalendarScope } from '../types';
import { groupEntriesByDay, splitPastGroups } from '../utils/agenda';
import type { ConflictMap } from '../utils/conflicts';
import { DayGroupList } from './DayGroupList';

/** Agenda del mes: solo los días con eventos; en el mes actual, los pasados quedan tras un botón. */
export function AgendaView({
  entries,
  scope,
  selectedDate,
  today,
  conflicts,
  emptyText,
  onOpenEvent,
}: {
  /** Eventos del mes seleccionado. */
  entries: readonly CalendarEntry[];
  scope: CalendarScope;
  selectedDate: Dayjs;
  today: string;
  conflicts?: ConflictMap;
  emptyText: string;
  onOpenEvent: (entry: CalendarEntry) => void;
}) {
  const { t } = useTranslation();
  const [showPast, setShowPast] = useState(false);
  const { past, upcoming, pastCount } = useMemo(
    () => splitPastGroups(groupEntriesByDay(entries), today, selectedDate.format('YYYY-MM')),
    [entries, today, selectedDate],
  );

  if (entries.length === 0) {
    return <p className="m-0 rounded-2xl border border-qa-border bg-qa-card p-4 text-sm text-qa-secondary">{emptyText}</p>;
  }

  return (
    <div className="flex min-w-0 flex-col gap-3">
      {pastCount > 0 && (
        <Button className="!h-11 w-full sm:w-auto sm:self-start" onClick={() => setShowPast(value => !value)}>
          {showPast
            ? t('workspace.calendar.agenda.hide_past')
            : t('workspace.calendar.agenda.show_past', { count: pastCount })}
        </Button>
      )}
      {showPast && <DayGroupList groups={past} scope={scope} today={today} conflicts={conflicts} onOpenEvent={onOpenEvent} />}
      <DayGroupList groups={upcoming} scope={scope} today={today} conflicts={conflicts} onOpenEvent={onOpenEvent} />
    </div>
  );
}
