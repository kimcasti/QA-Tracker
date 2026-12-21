import { tr } from '../../../i18n/format';
import { formatInstantInZone } from './eventTime';
import { formatTimeLabel } from './dateFormats';
import type { SelectedPerson } from './eventPeople';

export const MAX_PEOPLE_PER_REQUEST = 50;
export const MAX_PEOPLE_PER_CHECK = 200;

export interface AvailabilityConflict {
  start: string;
  end: string;
  assumedEnd: boolean;
  restricted: boolean;
  event: null | {
    documentId: string;
    title: string;
    eventType: string;
    project: { documentId: string; key: string; name: string } | null;
  };
}

export interface PersonAvailability {
  id: string;
  conflicts: AvailabilityConflict[];
}

export interface AvailabilityResult {
  people: PersonAvailability[];
  unknownPeople: string[];
}

export interface AvailabilitySlot {
  projectDocumentId: string;
  date: string;
  time: string;
  endTime?: string;
  timezone: string;
  excludeEvent?: string;
}

/**
 * Personas a consultar: las del directorio de la organización (las elegidas primero) si caben en el
 * tope; si hay más, solo las elegidas.
 */
export function choosePeopleToCheck(directoryIds: string[], selectedIds: string[]): string[] {
  const selected = [...new Set(selectedIds)];
  const directory = [...new Set(directoryIds)];
  const merged = [...new Set([...selected, ...directory])];
  const ids = directory.length > MAX_PEOPLE_PER_CHECK || merged.length > MAX_PEOPLE_PER_CHECK ? selected : merged;
  return ids.slice(0, MAX_PEOPLE_PER_CHECK);
}

export function chunkPeople(ids: string[], size = MAX_PEOPLE_PER_REQUEST): string[][] {
  const unique = [...new Set(ids)];
  const chunks: string[][] = [];
  for (let index = 0; index < unique.length; index += size) chunks.push(unique.slice(index, index + size));
  return chunks;
}

/** Parámetros de una petición: la API rechaza cualquier clave que no sea de esta lista. */
export function buildAvailabilityParams(slot: AvailabilitySlot, people: string[]): Record<string, string> {
  return {
    project: slot.projectDocumentId,
    date: slot.date,
    time: slot.time,
    timezone: slot.timezone,
    people: people.join(','),
    ...(slot.endTime ? { endTime: slot.endTime } : {}),
    ...(slot.excludeEvent ? { excludeEvent: slot.excludeEvent } : {}),
  };
}

export function mergeAvailability(results: AvailabilityResult[]): AvailabilityResult {
  const byId = new Map<string, AvailabilityConflict[]>();
  const unknown = new Set<string>();
  results.forEach(result => {
    result.people.forEach(person => {
      byId.set(person.id, [...(byId.get(person.id) ?? []), ...person.conflicts]);
    });
    result.unknownPeople.forEach(id => unknown.add(id));
  });
  return {
    people: [...byId].map(([id, conflicts]) => ({ id, conflicts })),
    unknownPeople: [...unknown],
  };
}

function localTime(iso: string, timeZone?: string) {
  const instant = new Date(iso);
  if (Number.isNaN(instant.getTime())) return '';
  if (!timeZone) {
    return `${String(instant.getHours()).padStart(2, '0')}:${String(instant.getMinutes()).padStart(2, '0')}`;
  }
  return formatInstantInZone(instant, timeZone).time;
}

/** "10:30–11:30" en la zona de quien mira (formato corto de las listas). */
export function formatConflictRange(conflict: AvailabilityConflict, timeZone?: string) {
  return `${localTime(conflict.start, timeZone)}–${localTime(conflict.end, timeZone)}`;
}

/** Texto corto junto a la persona en las listas desplegables. */
export function describeBusyNote(conflicts: AvailabilityConflict[], timeZone?: string) {
  if (conflicts.length === 0) return '';
  return tr('workspace.calendar.busy_note', { ranges: conflicts.map(conflict => formatConflictRange(conflict, timeZone)).join(', ') });
}

/** Frase para una persona elegida con conflicto. */
export function describeConflict(name: string, conflict: AvailabilityConflict, timeZone?: string) {
  const from = formatTimeLabel(localTime(conflict.start, timeZone));
  const to = formatTimeLabel(localTime(conflict.end, timeZone));
  const parts = [tr('workspace.calendar.person_unavailable', { name, from, to })];
  if (conflict.restricted || !conflict.event) {
    parts.push(tr('workspace.calendar.other_project_event'));
  } else {
    parts.push(conflict.event.title);
    if (conflict.event.project?.name) parts.push(conflict.event.project.name);
  }
  if (conflict.assumedEnd) parts.push(tr('workspace.calendar.assumed_end'));
  return parts.join(' · ');
}

/** Una frase por conflicto de cada persona elegida que lo tenga. */
export function buildConflictLines(
  selected: SelectedPerson[],
  availability: AvailabilityResult | undefined,
  timeZone?: string,
) {
  if (!availability) return [];
  const byId = new Map(availability.people.map(person => [person.id, person.conflicts]));
  return selected.flatMap(person => {
    const conflicts = person.id ? byId.get(person.id) ?? [] : [];
    return conflicts.map(conflict => describeConflict(person.name, conflict, timeZone));
  });
}

/** Mapa id -> nota "No disponible 10:30–11:30" para las listas. */
export function buildBusyNotes(availability: AvailabilityResult | undefined, timeZone?: string) {
  const notes = new Map<string, string>();
  availability?.people.forEach(person => {
    const note = describeBusyNote(person.conflicts, timeZone);
    if (note) notes.set(person.id, note);
  });
  return notes;
}

export const availabilityUnavailableText = () => tr('workspace.calendar.availability_failed');

export function describeUnchecked(names: string[]) {
  return tr('workspace.calendar.unchecked', { names: names.join(', '), count: names.length });
}

export type SaveCheckResult = { status: 'ok'; lines: string[] } | { status: 'failed' };

/**
 * Comprobación previa a guardar. Nunca lanza: si la consulta falla (red, 404 de una API anterior...)
 * devuelve 'failed' y el guardado sigue su curso.
 */
export async function checkAvailabilityForSave(options: {
  slot: AvailabilitySlot;
  selected: SelectedPerson[];
  timeZone?: string;
  fetcher: (slot: AvailabilitySlot, people: string[]) => Promise<AvailabilityResult>;
}): Promise<SaveCheckResult> {
  const ids = options.selected.flatMap(person => (person.id ? [person.id] : []));
  if (ids.length === 0) return { status: 'ok', lines: [] };
  try {
    const result = await options.fetcher(options.slot, ids);
    return { status: 'ok', lines: buildConflictLines(options.selected, result, options.timeZone) };
  } catch {
    return { status: 'failed' };
  }
}
