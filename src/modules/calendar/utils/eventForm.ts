import { tr } from '../../../i18n/format';
import { isValidTime, isValidTimeZone, timeToMinutes } from './eventTime';

export const DEFAULT_EVENT_MINUTES = 60;
const MINUTES_PER_DAY = 24 * 60;

/**
 * Hora de fin tras cambiar la de inicio (todo en minutos desde medianoche).
 * - Sin inicio no hay fin.
 * - Con fin vacío propone una hora después.
 * - Con fin y duración válida la conserva.
 * - Si el fin pasaría de medianoche, lo deja vacío.
 */
export function nextEndAfterStartChange(options: {
  previousStart: number | null;
  nextStart: number | null;
  end: number | null;
}): number | null {
  const { previousStart, nextStart, end } = options;
  if (nextStart === null) return null;

  let duration = DEFAULT_EVENT_MINUTES;
  if (end !== null) {
    if (previousStart === null || end <= previousStart) return end;
    duration = end - previousStart;
  }

  const nextEnd = nextStart + duration;
  return nextEnd < MINUTES_PER_DAY ? nextEnd : null;
}

/** Error de la hora de fin respecto a la de inicio; null si está bien o falta alguna. */
export function validateEndTime(time?: string | null, endTime?: string | null): string | null {
  if (!isValidTime(time) || !isValidTime(endTime)) return null;
  return timeToMinutes(endTime) > timeToMinutes(time) ? null : tr('workspace.calendar.end_after_start');
}

export interface EventTimeFields {
  date: string;
  time?: string;
  endTime?: string;
  timezone?: string;
}

/**
 * Fecha, horas y zona a guardar.
 * - Al editar sin tocar fecha ni horas se conservan las originales (y su zona), aunque al mostrarlas
 *   en otra zona el evento cruzara medianoche. Si se confirmó la zona de un evento sin zona, se
 *   guardan las mismas con la zona de quien edita.
 * - Si se tocaron (o al crear), se guardan tal cual en la zona de quien edita.
 */
export function resolveEventTimeFields(options: {
  editing?: EventTimeFields | null;
  touched: boolean;
  zoneConfirmed: boolean;
  form: { date: string; time?: string; endTime?: string };
  viewerTimeZone?: string | null;
}): EventTimeFields {
  const { editing, touched, zoneConfirmed, form } = options;
  const viewerZone = isValidTimeZone(options.viewerTimeZone) ? options.viewerTimeZone : undefined;

  if (editing && !touched) {
    const timezone = zoneConfirmed && editing.time && !editing.timezone ? viewerZone : editing.timezone;
    return { date: editing.date, time: editing.time, endTime: editing.endTime, timezone };
  }

  const time = form.time || undefined;
  const endTime = time ? form.endTime || undefined : undefined;
  // Sin zona de quien mira, el formulario mostraba la hora original: se conserva su zona.
  const timezone = time ? (viewerZone ?? editing?.timezone) : undefined;
  return { date: form.date, time, endTime, timezone };
}

export type ZoneNote = 'confirm' | 'will-save' | 'info';

export interface ZoneNotice {
  /** 'confirm': aviso con botón; 'will-save': se guardará con la zona de quien edita; 'info': aviso sin botón. */
  note: ZoneNote | null;
  /** Frase "Hora de X (UTC-n). Cada persona la verá en su hora local." */
  showZoneLine: boolean;
}

/**
 * Qué aviso de zona mostrar bajo las horas. La frase de la zona solo sale cuando las horas del
 * formulario están (o van a guardarse) en la zona de quien mira.
 */
export function resolveZoneNotice(options: {
  isEditing: boolean;
  /** Hora y zona del evento guardado. */
  eventTime?: string;
  eventTimezone?: string;
  canSubmit: boolean;
  hasViewerZone: boolean;
  zoneConfirmed: boolean;
  /** Se tocó la fecha o alguna hora. */
  touched: boolean;
  /** El formulario tiene hora de inicio. */
  formHasTime: boolean;
}): ZoneNotice {
  const unzoned = options.isEditing && Boolean(options.eventTime) && !options.eventTimezone;
  if (!unzoned) return { note: null, showZoneLine: options.hasViewerZone };
  if (!options.canSubmit || !options.hasViewerZone) return { note: 'info', showZoneLine: false };
  if (options.touched && !options.formHasTime) return { note: null, showZoneLine: false };
  if (options.zoneConfirmed || options.touched) return { note: 'will-save', showZoneLine: true };
  return { note: 'confirm', showZoneLine: false };
}

export interface EventModalAccess {
  readOnly: boolean;
  canSubmit: boolean;
  canDelete: boolean;
}

/**
 * Permisos del modal: crear y editar son independientes. Un evento de un proyecto archivado se
 * abre siempre en solo lectura, sea cual sea el permiso general.
 */
export function getEventModalAccess(options: {
  canCreate: boolean;
  canEdit: boolean;
  isEditing: boolean;
  projectArchived?: boolean;
}): EventModalAccess {
  if (options.isEditing && options.projectArchived) {
    return { readOnly: true, canSubmit: false, canDelete: false };
  }
  const canSubmit = options.isEditing ? options.canEdit : options.canCreate;
  return { readOnly: !canSubmit, canSubmit, canDelete: options.isEditing && options.canEdit };
}

