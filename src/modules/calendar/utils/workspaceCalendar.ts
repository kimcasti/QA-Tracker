import type { Project } from '../../../types';
import { localeFor } from '../../../i18n/format';
import type { ParticipantDirectoryMember } from '../../participant-directory/types/model';
import {
  buildNameToIdMap,
  resolvePersonId,
  splitPeople,
} from './eventPeople';
import { normalizeParticipantKey } from '../../participant-directory/utils/participantOptions';
import { assignProjectMarkers } from './projectMarkers';
import type { CalendarEntry, CalendarProject, CalendarScope } from '../types';
import { CalendarEventType, type TestPlan } from '../../../types';

export type CalendarTab = 'mio' | 'equipo';
export const TAB_QUERY_PARAM = 'vista';
export const TEAM_TAB_QUERY_VALUE = 'equipo';
export const MINE_TAB_QUERY_VALUE = 'mio';

/** Por defecto (sin parámetro o con un valor desconocido) se abre el calendario del equipo. */
export function parseCalendarTab(value: string | null | undefined): CalendarTab {
  return value === MINE_TAB_QUERY_VALUE ? 'mio' : 'equipo';
}

/** Copia los parámetros con la pestaña elegida: «equipo» (la de por defecto) quita el parámetro. */
export function withCalendarTab(params: URLSearchParams, tab: CalendarTab): URLSearchParams {
  const next = new URLSearchParams(params);
  if (tab === 'mio') next.set(TAB_QUERY_PARAM, MINE_TAB_QUERY_VALUE);
  else next.delete(TAB_QUERY_PARAM);
  return next;
}

/** Proyectos de la organización activa. La API mezcla las de todas las membresías; sin ese dato no se muestra. */
export function getOrganizationProjects(projects: readonly Project[], organizationDocumentId?: string | null) {
  if (!organizationDocumentId) return [];
  return projects.filter(
    project => project.organizationDocumentId === organizationDocumentId && Boolean(project.documentId),
  );
}

export function buildCalendarProjects(organizationProjects: readonly Project[]): CalendarProject[] {
  const markers = assignProjectMarkers(
    organizationProjects.map(project => ({ documentId: project.documentId as string, createdAt: project.createdAt })),
  );
  return organizationProjects
    .map(project => ({
      key: project.id,
      documentId: project.documentId as string,
      name: project.name,
      archived: Boolean(project.archivedAt),
      marker: markers.get(project.documentId as string)!,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, localeFor('es')));
}

export interface EventPeople {
  /** Ids del directorio (miembros "12", contactos "external:<id>"). */
  ids: Set<string>;
  /** Nombres escritos a mano que no están en el directorio: clave normalizada -> nombre. */
  manualNames: Map<string, string>;
}

/**
 * Personas de un evento. Si hay ids, mandan; si falta el id de responsable o la lista de
 * participantes (eventos antiguos), se resuelve el texto por nombre con el directorio. Los nombres
 * que no resuelven cuentan como personas «a mano».
 */
export function getEventPeople(plan: TestPlan, nameToId: Map<string, string>): EventPeople {
  const ids = new Set<string>();
  const manualNames = new Map<string, string>();
  const addNames = (names: string[], useResolvedIds: boolean) => {
    names.forEach(name => {
      const id = resolvePersonId(name, nameToId);
      if (id) {
        if (useResolvedIds) ids.add(id);
        return;
      }
      const key = normalizeParticipantKey(name);
      if (key && !manualNames.has(key)) manualNames.set(key, name);
    });
  };

  if (plan.ownerId) ids.add(plan.ownerId);
  // Con id, el texto del responsable no cuenta: si la persona cambió de nombre saldría duplicada.
  if (plan.owner && !plan.ownerId) addNames([plan.owner], true);

  const hasAttendeeIds = Boolean(plan.attendeeIds && plan.attendeeIds.length > 0);
  plan.attendeeIds?.forEach(id => ids.add(id));
  addNames(splitPeople(plan.attendees), !hasAttendeeIds);

  return { ids, manualNames };
}

/** «Mío» = soy responsable o participante. */
export function isMyEvent(plan: TestPlan, userId: string | undefined, nameToId: Map<string, string>) {
  if (!userId) return false;
  return getEventPeople(plan, nameToId).ids.has(userId);
}

export const MANUAL_PERSON_PREFIX = 'manual:';

export interface PersonFilterOption {
  value: string;
  label: string;
}

/** Directorio de la organización + nombres a mano de los eventos que no están en el directorio. */
export function buildPeopleFilterOptions(
  members: readonly ParticipantDirectoryMember[],
  entries: readonly CalendarEntry[],
): PersonFilterOption[] {
  const nameToId = buildNameToIdMap([...members]);
  const options: PersonFilterOption[] = members
    .filter(member => member.id)
    .map(member => ({ value: String(member.id), label: member.fullName }))
    .sort((a, b) => a.label.localeCompare(b.label, localeFor('es')));
  const manual = new Map<string, string>();
  entries.forEach(entry => {
    getEventPeople(entry.plan, nameToId).manualNames.forEach((name, key) => {
      if (!manual.has(key)) manual.set(key, name);
    });
  });
  const manualOptions = [...manual]
    .map(([key, name]) => ({ value: `${MANUAL_PERSON_PREFIX}${key}`, label: name }))
    .sort((a, b) => a.label.localeCompare(b.label, localeFor('es')));
  return [...options, ...manualOptions];
}

export interface CalendarFilters {
  /** Claves de proyecto; vacío = todos. */
  projectKeys: string[];
  /** Valores de PersonFilterOption; vacío = todas. Basta con que coincida una. */
  personValues: string[];
  includeArchived: boolean;
}

export const EMPTY_FILTERS: CalendarFilters = { projectKeys: [], personValues: [], includeArchived: false };

export function hasActiveFilters(filters: CalendarFilters, options: { people: boolean }) {
  return (
    filters.projectKeys.length > 0 ||
    (options.people && filters.personValues.length > 0) ||
    filters.includeArchived
  );
}

/** Los filtros de proyecto y persona (y el de archivados) se aplican en cliente. */
export function filterCalendarEntries(
  entries: readonly CalendarEntry[],
  filters: CalendarFilters,
  options: { applyPeople: boolean; nameToId: Map<string, string> },
) {
  return entries.filter(entry => {
    const project = entry.project;
    if (!project) return false;
    if (project.archived && !filters.includeArchived) return false;
    if (filters.projectKeys.length > 0 && !filters.projectKeys.includes(project.key)) return false;
    if (options.applyPeople && filters.personValues.length > 0) {
      const people = getEventPeople(entry.plan, options.nameToId);
      const matches = filters.personValues.some(value =>
        value.startsWith(MANUAL_PERSON_PREFIX)
          ? people.manualNames.has(value.slice(MANUAL_PERSON_PREFIX.length))
          : people.ids.has(value),
      );
      if (!matches) return false;
    }
    return true;
  });
}

/** Al apagar «Incluir archivados» se quitan del filtro los archivados elegidos. */
export function dropArchivedFromProjectFilter(projectKeys: string[], projects: readonly CalendarProject[]) {
  const archived = new Set(projects.filter(project => project.archived).map(project => project.key));
  return projectKeys.filter(key => !archived.has(key));
}

/** Proyecto preseleccionado al crear: el único activo del filtro o, sin filtro, el único activo que hay. */
export function preselectProjectKey(projects: readonly CalendarProject[], projectKeys: readonly string[]) {
  const active = projects.filter(project => !project.archived);
  const pool = projectKeys.length > 0 ? active.filter(project => projectKeys.includes(project.key)) : active;
  return pool.length === 1 ? pool[0].key : undefined;
}

export function countEntriesByProject(entries: readonly CalendarEntry[]) {
  const counts = new Map<string, { project: CalendarProject; count: number }>();
  entries.forEach(entry => {
    if (!entry.project) return;
    const current = counts.get(entry.project.key);
    if (current) current.count += 1;
    else counts.set(entry.project.key, { project: entry.project, count: 1 });
  });
  return [...counts.values()].sort((a, b) => a.project.name.localeCompare(b.project.name, localeFor('es')));
}

/**
 * Una entrada por cada marca distinta que hay que pintar: por tipo de evento en el calendario del
 * proyecto, por proyecto en el del workspace.
 */
export function distinctMarkEntries(entries: readonly CalendarEntry[], scope: CalendarScope) {
  if (scope === 'workspace') {
    const byProject = new Map<string, CalendarEntry>();
    entries.forEach(entry => {
      if (entry.project && !byProject.has(entry.project.key)) byProject.set(entry.project.key, entry);
    });
    return [...byProject.values()].sort((a, b) => a.project!.name.localeCompare(b.project!.name, localeFor('es')));
  }
  return Object.values(CalendarEventType).flatMap(type => {
    const found = entries.find(entry => entry.plan.eventType === type);
    return found ? [found] : [];
  });
}
