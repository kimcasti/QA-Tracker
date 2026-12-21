import dayjs from 'dayjs';
import type { Dayjs } from 'dayjs';
import { currentLanguage, tr } from '../../../i18n/format';

// Los nombres de meses y días salen de Intl con el idioma activo de la app (no del de dayjs) y se
// calculan al usarse, para que cambien al cambiar de idioma.
const nameCache = new Map<string, string[]>();
function intlNames(count: number, options: Intl.DateTimeFormatOptions, dateFor: (index: number) => Date, stripDot: boolean) {
  const locale = currentLanguage();
  const key = `${locale}:${JSON.stringify(options)}`;
  let names = nameCache.get(key);
  if (!names) {
    names = Array.from({ length: count }, (_, index) => {
      const name = new Intl.DateTimeFormat(locale, options).format(dateFor(index));
      return stripDot ? name.replace('.', '') : name;
    });
    nameCache.set(key, names);
  }
  return names;
}

export function monthName(month: number) {
  return intlNames(12, { month: 'long' }, index => new Date(2024, index, 1), false)[month];
}
export function monthShort(month: number) {
  return intlNames(12, { month: 'short' }, index => new Date(2024, index, 1), true)[month];
}
function weekdayName(day: number) {
  return intlNames(7, { weekday: 'long' }, index => new Date(2024, 0, 7 + index), false)[day];
}
function weekdayShort(day: number) {
  return intlNames(7, { weekday: 'short' }, index => new Date(2024, 0, 7 + index), true)[day];
}

export function capitalize(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

/** En español las frases «Eventos del martes…» llevan el día en minúscula; en inglés no. */
export function lowerForSentence(value: string) {
  return currentLanguage() === 'es' ? value.toLowerCase() : value;
}

export function formatMonthYear(date: Dayjs) {
  return tr('workspace.calendar.month_year', { month: monthName(date.month()), year: date.year() });
}

export function formatLongDay(date: Dayjs) {
  return capitalize(tr('workspace.calendar.long_day', { weekday: weekdayName(date.day()), day: date.date(), month: monthName(date.month()) }));
}

export function formatShortDay(value: string) {
  const parsed = dayjs(value);
  return tr('workspace.calendar.short_day', { day: parsed.date(), month: monthShort(parsed.month()) });
}

export function formatEventCount(count: number) {
  return tr('workspace.calendar.event_count', { count });
}

/** "HH:mm" -> "hh:mm A" (10:30 AM). Cualquier otro valor se devuelve tal cual. */
export function formatTimeLabel(value?: string) {
  if (!value) return '';
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  if (!match) return value;
  const hours = Number(match[1]);
  const suffix = hours >= 12 ? 'PM' : 'AM';
  const hour12 = hours % 12 === 0 ? 12 : hours % 12;
  return `${String(hour12).padStart(2, '0')}:${match[2]}\u00a0${suffix}`;
}

/** "10:30 AM" o "10:30 AM – 11:30 AM" cuando hay hora de fin. */
export function formatTimeRangeLabel(time?: string, endTime?: string) {
  if (!time) return '';
  return endTime ? `${formatTimeLabel(time)} – ${formatTimeLabel(endTime)}` : formatTimeLabel(time);
}

/** «lun», «mar»… / «Mon», «Tue»… */
export function formatWeekdayShort(date: Dayjs) {
  return weekdayShort(date.day());
}
