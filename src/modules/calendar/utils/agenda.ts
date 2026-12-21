import type { Dayjs } from 'dayjs';
import type { CalendarEntry } from '../types';
import { tr } from '../../../i18n/format';
import { formatLongDay } from './dateFormats';
import { toDateKey } from './calendarViews';
import dayjs from 'dayjs';

export interface DayGroup {
  /** YYYY-MM-DD */
  date: string;
  entries: CalendarEntry[];
}

/** Eventos agrupados por día (fecha local), días en orden y solo los que tienen eventos. */
export function groupEntriesByDay(entries: readonly CalendarEntry[]): DayGroup[] {
  const byDate = new Map<string, CalendarEntry[]>();
  entries.forEach(entry => {
    byDate.set(entry.local.date, [...(byDate.get(entry.local.date) ?? []), entry]);
  });
  return [...byDate]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([date, items]) => ({ date, entries: items }));
}

/** Los siete días de la semana, con o sin eventos. */
export function groupEntriesForDays(days: readonly Dayjs[], entries: readonly CalendarEntry[]): DayGroup[] {
  const byDate = new Map(groupEntriesByDay(entries).map(group => [group.date, group.entries]));
  return days.map(day => ({ date: toDateKey(day), entries: byDate.get(toDateKey(day)) ?? [] }));
}

/**
 * En el mes actual los días ya pasados se esconden tras un botón. `today` es YYYY-MM-DD; si el mes
 * visible no contiene hoy no se aparta nada.
 */
export function splitPastGroups(groups: readonly DayGroup[], today: string, monthKey: string) {
  if (today.slice(0, 7) !== monthKey) return { past: [] as DayGroup[], upcoming: [...groups], pastCount: 0 };
  const past = groups.filter(group => group.date < today);
  return {
    past,
    upcoming: groups.filter(group => group.date >= today),
    pastCount: past.reduce((total, group) => total + group.entries.length, 0),
  };
}

/** Encabezado de un día: «Hoy · Martes 22 de diciembre» cuando es hoy. */
export function formatDayHeading(date: string, today: string) {
  const label = formatLongDay(dayjs(date));
  return date === today ? tr('workspace.calendar.today_heading', { label }) : label;
}
