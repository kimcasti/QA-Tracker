import { normalizeParticipantKey } from '../../participant-directory/utils/participantOptions';
import type { ParticipantDirectoryMember } from '../../participant-directory/types/model';

export function splitPeople(value?: string) {
  return (value || '')
    .split(',')
    .map(item => item.trim())
    .filter(Boolean);
}

/** Nombre -> id del directorio. Ante un mismo nombre gana el miembro sobre el contacto externo. */
export function buildNameToIdMap(members: ParticipantDirectoryMember[]) {
  const byName = new Map<string, { id: string; isExternal: boolean }>();
  members.forEach(member => {
    const key = normalizeParticipantKey(member.fullName);
    if (!key || !member.id) return;
    const current = byName.get(key);
    const isExternal = Boolean(member.isExternal);
    if (!current || (current.isExternal && !isExternal)) byName.set(key, { id: String(member.id), isExternal });
  });
  return new Map([...byName].map(([key, value]) => [key, value.id]));
}

export function resolvePersonId(name: string, nameToId: Map<string, string>) {
  return nameToId.get(normalizeParticipantKey(name)) ?? null;
}

export interface SelectedPerson {
  name: string;
  id: string | null;
}

export function resolveSelectedPeople(names: string[], members: ParticipantDirectoryMember[]): SelectedPerson[] {
  const nameToId = buildNameToIdMap(members);
  const seen = new Set<string>();
  const result: SelectedPerson[] = [];
  names.forEach(raw => {
    const name = raw.trim();
    const key = normalizeParticipantKey(name);
    if (!key || seen.has(key)) return;
    seen.add(key);
    result.push({ name, id: resolvePersonId(name, nameToId) });
  });
  return result;
}

/** Misma lista de nombres, sin distinguir mayúsculas ni espacios sobrantes. */
export function isSamePeopleList(left: string[], right: string[]) {
  const normalize = (items: string[]) => items.map(normalizeParticipantKey).filter(Boolean);
  const a = normalize(left);
  const b = normalize(right);
  return a.length === b.length && a.every((item, index) => item === b[index]);
}

export interface EventPeopleIds {
  /** undefined = no enviar la clave (la API no toca el valor guardado). */
  ownerId: string | null | undefined;
  attendeeIds: string[] | undefined;
}

/**
 * Traduce los nombres del formulario a ids del directorio para guardar.
 * - Directorio sin cargar: no se envía nada.
 * - Texto sin cambios y ya había ids: no se envía (se conservan los guardados).
 * - Si no: se resuelve por nombre; sin coincidencia, ownerId null y attendeeIds solo con los reconocidos.
 */
export function resolveEventPeopleIds(options: {
  ownerNames: string[];
  attendeeNames: string[];
  members: ParticipantDirectoryMember[];
  directoryLoaded: boolean;
  editing?: { owner?: string; attendees?: string; ownerId?: string | null; attendeeIds?: string[] | null } | null;
}): EventPeopleIds {
  const { ownerNames, attendeeNames, members, directoryLoaded, editing } = options;
  if (!directoryLoaded) return { ownerId: undefined, attendeeIds: undefined };

  const nameToId = buildNameToIdMap(members);

  const ownerName = ownerNames[0]?.trim() ?? '';
  const ownerUnchanged =
    Boolean(editing?.ownerId) && isSamePeopleList(ownerName ? [ownerName] : [], editing?.owner ? [editing.owner] : []);
  const ownerId = ownerUnchanged ? undefined : ownerName ? resolvePersonId(ownerName, nameToId) : null;

  const attendeesUnchanged =
    Boolean(editing?.attendeeIds?.length) && isSamePeopleList(attendeeNames, splitPeople(editing?.attendees));
  let attendeeIds: string[] | undefined;
  if (!attendeesUnchanged) {
    const ids = attendeeNames
      .map(name => resolvePersonId(name, nameToId))
      .filter((id): id is string => Boolean(id));
    attendeeIds = [...new Set(ids)];
  }

  return { ownerId, attendeeIds };
}
