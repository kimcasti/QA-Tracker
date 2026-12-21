import { CalendarEventType } from '../../../types';
import { localeFor, tr } from '../../../i18n/format';
import type { ParticipantDirectoryMember } from '../../participant-directory/types/model';
import type { CalendarEntry } from '../types';
import { filterEntriesByRange, type DateRange } from './calendarViews';
import { buildNameToIdMap } from './eventPeople';
import { getEventPeople } from './workspaceCalendar';

/** Duración que se supone sin hora de fin (igual que en la API). */
const ASSUMED_EVENT_MS = 60 * 60_000;

/** Con quién y con qué choca un evento. */
export interface EventConflict {
  personId: string;
  personName: string;
  otherPlanId: string;
  otherTitle: string;
  otherProjectName?: string;
}

/** Cruces por id de evento; los eventos sin cruces no aparecen. */
export type ConflictMap = ReadonlyMap<string, EventConflict[]>;

interface Interval {
  entry: CalendarEntry;
  start: number;
  end: number;
  ids: string[];
}

/** Intervalo real del evento, o null si no cuenta para cruces (misma regla que la API). */
function toInterval(entry: CalendarEntry, nameToId: Map<string, string>): Interval | null {
  if (entry.plan.eventType === CalendarEventType.REMINDER) return null;
  if (entry.project?.archived) return null;
  const { start, end } = entry.local;
  // `start` solo existe con hora y zona confirmada.
  if (!start) return null;
  const startMs = start.getTime();
  const endMs = end && end.getTime() > startMs ? end.getTime() : startMs + ASSUMED_EVENT_MS;
  const ids = [...getEventPeople(entry.plan, nameToId).ids];
  if (ids.length === 0) return null;
  return { entry, start: startMs, end: endMs, ids };
}

/**
 * Cruces de horario entre los eventos dados: dos eventos chocan si comparten una persona del
 * directorio (por id) y sus horas se pisan; tocarse en el extremo no cuenta. No cuentan
 * recordatorios, eventos sin hora o sin zona, ni proyectos archivados. Sin hora de fin dura 1 h.
 * Se ordena por inicio y se compara solo con los eventos aún en curso.
 */
export function computeEventConflicts(
  entries: readonly CalendarEntry[],
  members: readonly ParticipantDirectoryMember[],
): Map<string, EventConflict[]> {
  const nameToId = buildNameToIdMap([...members]);
  const names = new Map(members.filter(member => member.id).map(member => [String(member.id), member.fullName]));
  const intervals = entries
    .map(entry => toInterval(entry, nameToId))
    .filter((item): item is Interval => item !== null)
    .sort((a, b) => a.start - b.start || a.end - b.end);

  const result = new Map<string, EventConflict[]>();
  const add = (target: Interval, other: Interval, personId: string) => {
    const conflict: EventConflict = {
      personId,
      personName: names.get(personId) ?? tr('workspace.calendar.someone'),
      otherPlanId: other.entry.plan.id,
      otherTitle: other.entry.plan.title,
      otherProjectName: other.entry.project?.name,
    };
    const list = result.get(target.entry.plan.id);
    if (list) list.push(conflict);
    else result.set(target.entry.plan.id, [conflict]);
  };

  let active: Interval[] = [];
  intervals.forEach(current => {
    active = active.filter(item => item.end > current.start);
    active.forEach(item => {
      const shared = current.ids.filter(id => item.ids.includes(id));
      shared.forEach(personId => {
        add(current, item, personId);
        add(item, current, personId);
      });
    });
    active.push(current);
  });

  result.forEach(list =>
    list.sort(
      (a, b) =>
        a.personName.localeCompare(b.personName, localeFor('es')) ||
        a.otherTitle.localeCompare(b.otherTitle, localeFor('es')) ||
        a.otherPlanId.localeCompare(b.otherPlanId),
    ),
  );
  return result;
}

export const conflictIconLabel = () => tr('workspace.calendar.conflict_label');
export const conflictHelpText = () => tr('workspace.calendar.conflict_help');
const MAX_LISTED_CONFLICTS = 2;

/** «Cruce: Luis Rojas · Demo de rutas (App Repartos)»; con varios, los dos primeros y «y N más». */
export function formatConflictSummary(conflicts: readonly EventConflict[], max = MAX_LISTED_CONFLICTS): string {
  if (conflicts.length === 0) return '';
  const describe = (conflict: EventConflict) =>
    `${conflict.personName} · ${conflict.otherTitle}${conflict.otherProjectName ? ` (${conflict.otherProjectName})` : ''}`;
  const listed = conflicts.slice(0, max).map(describe).join('; ');
  const rest = conflicts.length - max;
  return rest > 0 ? tr('workspace.calendar.conflict_summary_more', { list: listed, count: rest }) : tr('workspace.calendar.conflict_summary', { list: listed });
}

/** Eventos con cruce dentro del periodo visible. */
export function countEntriesWithConflicts(
  entries: readonly CalendarEntry[],
  conflicts: ConflictMap,
  range: DateRange,
): number {
  return filterEntriesByRange(entries, range).filter(entry => conflicts.has(entry.plan.id)).length;
}
