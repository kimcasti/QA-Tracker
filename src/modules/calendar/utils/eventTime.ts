// Conversión de horas de eventos entre zonas IANA con Intl, sin plugins de dayjs.
// Adaptado de api/src/utils/event-time.ts.

import { tr } from '../../../i18n/format';

const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MINUTE_MS = 60_000;

export interface EventTimeInput {
  date: string;
  time?: string;
  endTime?: string;
  timezone?: string;
}

export interface LocalizedEvent {
  /** Fecha en la zona de quien mira (o la original si no se convirtió). */
  date: string;
  time?: string;
  endTime?: string;
  /** Instantes reales; solo existen si el evento tiene hora y una zona válida. */
  start?: Date;
  end?: Date;
  /** La fecha o la hora mostradas difieren de las originales. */
  converted: boolean;
  /** Tiene hora pero no indica en qué zona se creó. */
  timezoneUnconfirmed: boolean;
  /** Zona en la que se expresan date/time/endTime, si se conoce. */
  timezone?: string;
  original: EventTimeInput;
}

export function isValidTime(value: unknown): value is string {
  return typeof value === 'string' && TIME_PATTERN.test(value);
}

export function timeToMinutes(value: string): number {
  const match = TIME_PATTERN.exec(value);
  if (!match) return NaN;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function minutesToTime(total: number): string {
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

function parseDateParts(value: unknown) {
  if (typeof value !== 'string') return null;
  const match = DATE_PATTERN.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (probe.getUTCFullYear() !== year || probe.getUTCMonth() !== month - 1 || probe.getUTCDate() !== day) {
    return null;
  }
  return { year, month, day };
}

export function isValidDate(value: unknown): value is string {
  return parseDateParts(value) !== null;
}

const formatters = new Map<string, Intl.DateTimeFormat>();

function getFormatter(timeZone: string) {
  let formatter = formatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    formatters.set(timeZone, formatter);
  }
  return formatter;
}

export function isValidTimeZone(value: unknown): value is string {
  if (typeof value !== 'string' || !value.trim() || value.length > 100) return false;
  try {
    getFormatter(value);
    return true;
  } catch {
    return false;
  }
}

/** Zona horaria del navegador de quien mira, o undefined si no se puede determinar. */
export function getViewerTimeZone(): string | undefined {
  try {
    const zone = new Intl.DateTimeFormat().resolvedOptions().timeZone;
    return isValidTimeZone(zone) ? zone : undefined;
  } catch {
    return undefined;
  }
}

function wallParts(instantMs: number, timeZone: string) {
  const truncated = Math.floor(instantMs / 1000) * 1000;
  const parts: Record<string, number> = {};
  for (const part of getFormatter(timeZone).formatToParts(new Date(truncated))) {
    if (part.type !== 'literal') parts[part.type] = Number(part.value);
  }
  return { parts, truncated };
}

// Desfase (hora de pared de la zona menos UTC) en milisegundos en un instante dado.
function getZoneOffsetMs(instantMs: number, timeZone: string) {
  const { parts, truncated } = wallParts(instantMs, timeZone);
  const wallAsUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour % 24, parts.minute, parts.second);
  return wallAsUtc - truncated;
}

/**
 * Convierte fecha y hora de pared en una zona IANA al instante UTC. Una hora saltada (cambio
 * a horario de verano) resuelve al instante posterior al salto y una repetida a su primera
 * aparición. Devuelve null si algún dato no es válido.
 */
export function zonedWallTimeToUtc(date: string, time: string, timeZone: string): Date | null {
  const parts = parseDateParts(date);
  if (!parts || !isValidTime(time) || !isValidTimeZone(timeZone)) return null;
  const minutes = timeToMinutes(time);
  const wallAsUtc = Date.UTC(parts.year, parts.month - 1, parts.day, Math.floor(minutes / 60), minutes % 60);

  let utc = wallAsUtc - getZoneOffsetMs(wallAsUtc, timeZone);
  const refinedOffset = getZoneOffsetMs(utc, timeZone);
  if (utc + refinedOffset !== wallAsUtc) {
    const alternative = wallAsUtc - refinedOffset;
    utc = getZoneOffsetMs(alternative, timeZone) === refinedOffset ? alternative : Math.max(utc, alternative);
  }
  return new Date(utc);
}

/** Fecha (YYYY-MM-DD) y hora (HH:mm) de un instante en una zona. */
export function formatInstantInZone(instant: Date, timeZone: string) {
  const { parts } = wallParts(instant.getTime(), timeZone);
  const pad = (value: number, size = 2) => String(value).padStart(size, '0');
  return {
    date: `${pad(parts.year, 4)}-${pad(parts.month)}-${pad(parts.day)}`,
    time: `${pad(parts.hour % 24)}:${pad(parts.minute)}`,
  };
}

/**
 * Pone un evento en la zona de quien mira. Sin hora conserva la fecha; con hora y sin zona se
 * muestra tal cual y se marca la zona como sin confirmar; sin zona de quien mira no se convierte.
 */
export function localizeEvent(event: EventTimeInput, viewerTimeZone?: string | null): LocalizedEvent {
  const original: EventTimeInput = {
    date: event.date,
    time: event.time || undefined,
    endTime: event.endTime || undefined,
    timezone: event.timezone || undefined,
  };
  const unchanged = {
    date: event.date,
    time: original.time,
    endTime: original.endTime,
    converted: false,
    original,
  };

  if (!isValidTime(event.time)) {
    return { ...unchanged, time: undefined, endTime: undefined, timezoneUnconfirmed: false, timezone: undefined };
  }

  if (!isValidTimeZone(event.timezone)) {
    return { ...unchanged, timezoneUnconfirmed: true, timezone: undefined };
  }

  const start = zonedWallTimeToUtc(event.date, event.time, event.timezone);
  if (!start) return { ...unchanged, timezoneUnconfirmed: false, timezone: event.timezone };

  let end: Date | undefined;
  if (isValidTime(event.endTime) && timeToMinutes(event.endTime) > timeToMinutes(event.time)) {
    end = zonedWallTimeToUtc(event.date, event.endTime, event.timezone) ?? undefined;
  }

  if (!isValidTimeZone(viewerTimeZone)) {
    return { ...unchanged, start, end, timezoneUnconfirmed: false, timezone: event.timezone };
  }

  const localStart = formatInstantInZone(start, viewerTimeZone);
  const localEnd = end ? formatInstantInZone(end, viewerTimeZone) : undefined;
  return {
    date: localStart.date,
    time: localStart.time,
    endTime: localEnd?.time,
    start,
    end,
    converted: localStart.time !== event.time || localStart.date !== event.date,
    timezoneUnconfirmed: false,
    timezone: viewerTimeZone,
    original,
  };
}

// Países de los equipos habituales; el resto se deriva de la ciudad de la zona IANA.
const ZONE_PLACE_NAMES: Record<string, string> = {
  'America/Bogota': 'Colombia',
  'America/Caracas': 'Venezuela',
  'America/Puerto_Rico': 'Puerto Rico',
  'America/Santiago': 'Chile',
  'America/Argentina/Buenos_Aires': 'Argentina',
  'America/Guayaquil': 'Ecuador',
  'America/Montevideo': 'Uruguay',
  'America/La_Paz': 'Bolivia',
  'America/Asuncion': 'Paraguay',
  'America/Costa_Rica': 'Costa Rica',
  'America/Guatemala': 'Guatemala',
  UTC: 'UTC',
  'Etc/UTC': 'UTC',
};

// Países cuyo nombre cambia según el idioma; el resto de nombres es igual en ambos.
const ZONE_PLACE_KEYS: Record<string, string> = {
  'America/Lima': 'workspace.calendar.place_peru',
  'America/Mexico_City': 'workspace.calendar.place_mexico_city',
  'America/Sao_Paulo': 'workspace.calendar.place_brazil',
  'America/Panama': 'workspace.calendar.place_panama',
  'America/Santo_Domingo': 'workspace.calendar.place_dominican_republic',
  'Europe/Madrid': 'workspace.calendar.place_spain',
};

export function formatUtcOffset(timeZone: string, at: Date = new Date()): string {
  if (!isValidTimeZone(timeZone)) return 'UTC';
  const totalMinutes = Math.round(getZoneOffsetMs(at.getTime(), timeZone) / MINUTE_MS);
  if (totalMinutes === 0) return 'UTC';
  const sign = totalMinutes < 0 ? '-' : '+';
  const abs = Math.abs(totalMinutes);
  const hours = Math.floor(abs / 60);
  const minutes = abs % 60;
  return `UTC${sign}${hours}${minutes ? `:${String(minutes).padStart(2, '0')}` : ''}`;
}

/** Etiqueta legible, p. ej. "hora de Colombia (UTC-5)" / "Colombia time (UTC-5)". */
export function formatTimeZoneLabel(timeZone: string, at: Date = new Date()): string {
  const place = ZONE_PLACE_KEYS[timeZone]
    ? tr(ZONE_PLACE_KEYS[timeZone])
    : ZONE_PLACE_NAMES[timeZone] ?? (timeZone.split('/').pop() ?? timeZone).replace(/_/g, ' ');
  return tr('workspace.calendar.zone_label', { place, offset: formatUtcOffset(timeZone, at) });
}
