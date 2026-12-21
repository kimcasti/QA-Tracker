import dayjs from 'dayjs';
import type { Dayjs } from 'dayjs';
import { tr } from '../../../i18n/format';
import {
  capitalize,
  formatLongDay,
  formatMonthYear,
  lowerForSentence,
  monthName,
  monthShort,
} from './dateFormats';

export type CalendarMode = 'month' | 'week' | 'day' | 'agenda' | 'year';

export const MODE_QUERY_PARAM = 'modo';
export const DATE_KEY_FORMAT = 'YYYY-MM-DD';

const MODE_BY_PARAM: Record<string, CalendarMode> = {
  semana: 'week',
  dia: 'day',
  agenda: 'agenda',
  anio: 'year',
};

/** Valor del parámetro `modo` de la URL; el mes no lleva parámetro. */
export function calendarModeToParam(mode: CalendarMode): string | null {
  const found = Object.entries(MODE_BY_PARAM).find(([, value]) => value === mode);
  return found ? found[0] : null;
}

/** Un valor ausente o desconocido es el mes. */
export function parseCalendarMode(value: string | null | undefined): CalendarMode {
  if (!value || !Object.prototype.hasOwnProperty.call(MODE_BY_PARAM, value)) return 'month';
  return MODE_BY_PARAM[value];
}

export interface DateRange {
  /** YYYY-MM-DD, incluido. */
  from: string;
  /** YYYY-MM-DD, incluido. */
  to: string;
}

/** Lunes a domingo, sin depender del idioma de dayjs. */
export function getWeekRange(date: Dayjs): { start: Dayjs; end: Dayjs } {
  const day = date.startOf('day');
  const start = day.subtract((day.day() + 6) % 7, 'day');
  return { start, end: start.add(6, 'day') };
}

export function getWeekDays(date: Dayjs): Dayjs[] {
  const { start } = getWeekRange(date);
  return Array.from({ length: 7 }, (_, index) => start.add(index, 'day'));
}

/** Días del periodo visible de cada vista. */
export function getPeriodRange(date: Dayjs, mode: CalendarMode): DateRange {
  const format = (value: Dayjs) => value.format(DATE_KEY_FORMAT);
  switch (mode) {
    case 'week': {
      const { start, end } = getWeekRange(date);
      return { from: format(start), to: format(end) };
    }
    case 'day':
      return { from: format(date), to: format(date) };
    case 'year':
      return { from: format(date.startOf('year')), to: format(date.endOf('year')) };
    default:
      return { from: format(date.startOf('month')), to: format(date.endOf('month')) };
  }
}

export function isDateInRange(date: string, range: DateRange) {
  return date >= range.from && date <= range.to;
}

export function filterEntriesByRange<T extends { local: { date: string } }>(entries: readonly T[], range: DateRange) {
  return entries.filter(entry => isDateInRange(entry.local.date, range));
}

/** Anterior (-1) o siguiente (1) de cada vista; un mes que no tiene ese día cae en el último (31 ene -> 28 feb). */
export function shiftPeriod(date: Dayjs, mode: CalendarMode, direction: -1 | 1): Dayjs {
  switch (mode) {
    case 'week':
      return date.add(direction * 7, 'day');
    case 'day':
      return date.add(direction, 'day');
    case 'year':
      return date.add(direction, 'year');
    default:
      return date.add(direction, 'month');
  }
}

export function getNavLabels(mode: CalendarMode): { previous: string; next: string } {
  switch (mode) {
    case 'week':
      return { previous: tr('workspace.calendar.nav_prev_week'), next: tr('workspace.calendar.nav_next_week') };
    case 'day':
      return { previous: tr('workspace.calendar.nav_prev_day'), next: tr('workspace.calendar.nav_next_day') };
    case 'year':
      return { previous: tr('workspace.calendar.nav_prev_year'), next: tr('workspace.calendar.nav_next_year') };
    default:
      return { previous: tr('workspace.calendar.nav_prev_month'), next: tr('workspace.calendar.nav_next_month') };
  }
}

export function getDatePickerType(mode: CalendarMode): 'month' | 'week' | 'date' | 'year' {
  if (mode === 'week') return 'week';
  if (mode === 'day') return 'date';
  if (mode === 'year') return 'year';
  return 'month';
}

function formatWeekLabel(date: Dayjs) {
  const { start, end } = getWeekRange(date);
  const params = {
    startDay: start.date(), startMonth: monthShort(start.month()), startYear: start.year(),
    endDay: end.date(), endMonth: monthShort(end.month()), endYear: end.year(),
  };
  if (start.year() !== end.year()) return tr('workspace.calendar.week_cross_year', params);
  if (start.month() !== end.month()) return tr('workspace.calendar.week_cross_month', params);
  return tr('workspace.calendar.week_same_month', params);
}

/** Texto del periodo en la cabecera: «Diciembre de 2026», «21 – 27 dic 2026», «Martes 22 de diciembre», «2026». */
export function formatPeriodLabel(date: Dayjs, mode: CalendarMode): string {
  switch (mode) {
    case 'week':
      return formatWeekLabel(date);
    case 'day':
      return formatLongDay(date);
    case 'year':
      return String(date.year());
    default:
      return capitalize(formatMonthYear(date));
  }
}

/** Rótulo de los contadores: «Eventos de diciembre de 2026», «Eventos de la semana 21 – 27 dic 2026»… */
export function formatPeriodEventsLabel(date: Dayjs, mode: CalendarMode): string {
  switch (mode) {
    case 'week':
      return tr('workspace.calendar.events_week', { label: formatWeekLabel(date) });
    case 'day':
      return tr('workspace.calendar.events_day', { day: lowerForSentence(formatLongDay(date)) });
    case 'year':
      return tr('workspace.calendar.events_year', { year: date.year() });
    default:
      return tr('workspace.calendar.events_month', { month: monthName(date.month()), year: date.year() });
  }
}

export function toDateKey(date: Dayjs) {
  return date.format(DATE_KEY_FORMAT);
}

export function todayKey() {
  return toDateKey(dayjs());
}

