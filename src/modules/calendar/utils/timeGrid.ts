import dayjs from 'dayjs';
import type { CalendarEntry } from '../types';
import { DATE_KEY_FORMAT } from './calendarViews';
import { formatInstantInZone, isValidTime, isValidTimeZone, minutesToTime, timeToMinutes } from './eventTime';

export const MINUTES_PER_DAY = 24 * 60;
/** Duración visual mínima de un bloque (también para repartirlo en columnas). */
export const MIN_VISUAL_MINUTES = 30;
/** Duración que se pinta cuando el evento no tiene hora de fin. */
export const ASSUMED_VISUAL_MINUTES = 60;
export const SLOT_MINUTES = 30;
const MAX_SEGMENT_DAYS = 8;
/** Hora a la que arranca el scroll de la rejilla, salvo que haya un evento antes. */
export const DEFAULT_SCROLL_MINUTES = 7 * 60;

export interface TimedSegment {
  entry: CalendarEntry;
  /** Día (YYYY-MM-DD) del tramo. */
  date: string;
  startMinutes: number;
  endMinutes: number;
  /** La duración es supuesta (sin hora de fin): se corta a medianoche. */
  assumed: boolean;
  continuesFromPrevious: boolean;
  continuesToNext: boolean;
}

export interface PositionedSegment extends TimedSegment {
  column: number;
  columns: number;
}

function clampSegment(start: number, end: number) {
  return { start, end: Math.min(Math.max(end, start + MIN_VISUAL_MINUTES), MINUTES_PER_DAY) };
}

/**
 * Tramos de un evento con hora, uno por cada día que toca. Con hora de fin real que cae en el día
 * siguiente salen dos (o más); con duración supuesta se corta a medianoche. Sin hora: ninguno.
 */
export function getTimedSegments(entry: CalendarEntry): TimedSegment[] {
  const { local } = entry;
  if (!isValidTime(local.time)) return [];
  const startMinutes = timeToMinutes(local.time);

  let endDate = local.date;
  let endMinutes: number | null = null;
  if (local.end && isValidTimeZone(local.timezone)) {
    const end = formatInstantInZone(local.end, local.timezone);
    endDate = end.date;
    endMinutes = timeToMinutes(end.time);
    // Un fin a las 00:00 exactas del día siguiente cierra el día anterior: no abre tramo nuevo.
    if (endMinutes === 0 && endDate > local.date) {
      endDate = dayjs(endDate).subtract(1, 'day').format(DATE_KEY_FORMAT);
      endMinutes = MINUTES_PER_DAY;
    }
  } else if (isValidTime(local.endTime) && timeToMinutes(local.endTime) > startMinutes) {
    endMinutes = timeToMinutes(local.endTime);
  }

  if (endMinutes === null || endDate < local.date) {
    const { start, end } = clampSegment(startMinutes, startMinutes + ASSUMED_VISUAL_MINUTES);
    return [{ entry, date: local.date, startMinutes: start, endMinutes: end, assumed: true, continuesFromPrevious: false, continuesToNext: false }];
  }

  if (endDate === local.date) {
    const { start, end } = clampSegment(startMinutes, endMinutes);
    return [{ entry, date: local.date, startMinutes: start, endMinutes: end, assumed: false, continuesFromPrevious: false, continuesToNext: false }];
  }

  const segments: TimedSegment[] = [
    { entry, date: local.date, startMinutes, endMinutes: MINUTES_PER_DAY, assumed: false, continuesFromPrevious: false, continuesToNext: true },
  ];
  let cursor = dayjs(local.date).add(1, 'day');
  while (cursor.format(DATE_KEY_FORMAT) <= endDate && segments.length < MAX_SEGMENT_DAYS) {
    const date = cursor.format(DATE_KEY_FORMAT);
    const isLast = date === endDate;
    const { start, end } = isLast ? clampSegment(0, endMinutes) : { start: 0, end: MINUTES_PER_DAY };
    segments.push({ entry, date, startMinutes: start, endMinutes: end, assumed: false, continuesFromPrevious: true, continuesToNext: !isLast });
    cursor = cursor.add(1, 'day');
  }
  return segments;
}

/** Tramos de un día concreto, por inicio y luego por fin descendente. */
export function getDaySegments(entries: readonly CalendarEntry[], date: string): TimedSegment[] {
  return entries
    .flatMap(getTimedSegments)
    .filter(segment => segment.date === date)
    .sort((a, b) => a.startMinutes - b.startMinutes || b.endMinutes - a.endMinutes);
}

/** Eventos del día sin hora: van a la franja superior. */
export function getUntimedEntries(entries: readonly CalendarEntry[], date: string): CalendarEntry[] {
  return entries.filter(entry => entry.local.date === date && !isValidTime(entry.local.time));
}

/**
 * Reparto en columnas paralelas: cada grupo de tramos encadenados por solapes comparte el número de
 * columnas, y cada tramo ocupa la primera columna libre. Los tramos deben venir ordenados por inicio.
 */
export function layoutSegments(segments: readonly TimedSegment[]): PositionedSegment[] {
  const result: PositionedSegment[] = [];
  let cluster: PositionedSegment[] = [];
  let columnEnds: number[] = [];
  let clusterEnd = -1;

  const closeCluster = () => {
    cluster.forEach(item => {
      item.columns = columnEnds.length;
    });
    result.push(...cluster);
    cluster = [];
    columnEnds = [];
  };

  segments.forEach(segment => {
    if (cluster.length > 0 && segment.startMinutes >= clusterEnd) closeCluster();
    let column = columnEnds.findIndex(end => end <= segment.startMinutes);
    if (column === -1) column = columnEnds.length;
    columnEnds[column] = segment.endMinutes;
    clusterEnd = cluster.length === 0 ? segment.endMinutes : Math.max(clusterEnd, segment.endMinutes);
    cluster.push({ ...segment, column, columns: 1 });
  });
  if (cluster.length > 0) closeCluster();
  return result;
}

/** Minuto del hueco pulsado: el inicio de su tramo de 30 min, sin pasar de las 23:30. */
export function roundClickMinutes(rawMinutes: number): number {
  const slot = Math.floor(rawMinutes / SLOT_MINUTES) * SLOT_MINUTES;
  return Math.min(Math.max(slot, 0), MINUTES_PER_DAY - SLOT_MINUTES);
}

export function minutesFromClick(offsetY: number, hourHeight: number): number {
  return roundClickMinutes((offsetY / hourHeight) * 60);
}

export function clickMinutesToTime(minutes: number): string {
  return minutesToTime(roundClickMinutes(minutes));
}

/** Minuto al que arranca el scroll: las 7:00 o, si hay un evento antes, ese evento (a la hora en punto). */
export function initialScrollMinutes(segments: readonly TimedSegment[]): number {
  const first = segments.reduce((min, segment) => Math.min(min, segment.startMinutes), DEFAULT_SCROLL_MINUTES);
  return first < DEFAULT_SCROLL_MINUTES ? Math.floor(first / 60) * 60 : DEFAULT_SCROLL_MINUTES;
}

/** Un evento sin hora sale solo en su día; uno con hora, en cada día que toca (incluida la continuación tras medianoche). */
export function filterEntriesTouchingRange(
  entries: readonly CalendarEntry[],
  range: { from: string; to: string },
): CalendarEntry[] {
  // Un evento puede arrastrarse como mucho MAX_SEGMENT_DAYS días: más atrás no hace falta mirar.
  const earliestStart = dayjs(range.from).subtract(MAX_SEGMENT_DAYS, 'day').format(DATE_KEY_FORMAT);
  return entries.filter(entry => {
    const date = entry.local.date;
    if (date > range.to || date < earliestStart) return false;
    if (date >= range.from) return true;
    return getTimedSegments(entry).some(segment => segment.date >= range.from && segment.date <= range.to);
  });
}
