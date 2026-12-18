import dayjs from 'dayjs';
import type { Dayjs } from 'dayjs';

// Los textos de la vista son literales en español; no dependen del idioma activo de dayjs.
export const MONTH_NAMES_ES = Array.from({ length: 12 }, (_, month) =>
  new Intl.DateTimeFormat('es', { month: 'long' }).format(new Date(2024, month, 1)),
);
export const MONTH_SHORT_ES = Array.from({ length: 12 }, (_, month) =>
  new Intl.DateTimeFormat('es', { month: 'short' })
    .format(new Date(2024, month, 1))
    .replace('.', ''),
);
const WEEKDAY_NAMES_ES = Array.from({ length: 7 }, (_, day) =>
  new Intl.DateTimeFormat('es', { weekday: 'long' }).format(new Date(2024, 0, 7 + day)),
);

export function capitalize(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function formatMonthYear(date: Dayjs) {
  return `${MONTH_NAMES_ES[date.month()]} de ${date.year()}`;
}

export function formatLongDay(date: Dayjs) {
  return capitalize(`${WEEKDAY_NAMES_ES[date.day()]} ${date.date()} de ${MONTH_NAMES_ES[date.month()]}`);
}

export function formatShortDay(value: string) {
  const parsed = dayjs(value);
  return `${parsed.date()} ${MONTH_SHORT_ES[parsed.month()]}`;
}

export function formatEventCount(count: number) {
  return `${count} ${count === 1 ? 'evento' : 'eventos'}`;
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

const WEEKDAY_SHORT_ES = Array.from({ length: 7 }, (_, day) =>
  new Intl.DateTimeFormat('es', { weekday: 'short' }).format(new Date(2024, 0, 7 + day)).replace('.', ''),
);

/** «lun», «mar»… */
export function formatWeekdayShort(date: Dayjs) {
  return WEEKDAY_SHORT_ES[date.day()];
}
