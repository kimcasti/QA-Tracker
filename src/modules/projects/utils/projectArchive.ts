import dayjs from 'dayjs';
import { ProjectStatus, type Project } from '../../../types';

/** Valor del filtro de la lista de proyectos que muestra solo los archivados. */
export const ARCHIVED_PROJECTS_FILTER = 'ARCHIVED';
export const ALL_PROJECTS_FILTER = 'ALL';

export type ProjectListFilter =
  | ProjectStatus
  | typeof ALL_PROJECTS_FILTER
  | typeof ARCHIVED_PROJECTS_FILTER;

type ArchiveCandidate = { archivedAt?: string | null };

/** Lee los campos de archivado de la API. Una API anterior no los manda: se lee como «no archivado». */
export function readArchiveFields(document: { archivedAt?: unknown; archivedByName?: unknown }) {
  return {
    archivedAt:
      typeof document.archivedAt === 'string' && document.archivedAt.trim() ? document.archivedAt : null,
    archivedByName:
      typeof document.archivedByName === 'string' && document.archivedByName.trim()
        ? document.archivedByName
        : null,
  };
}

export function isProjectArchived(project?: ArchiveCandidate | null): boolean {
  return Boolean(project?.archivedAt);
}

export function getActiveProjects<T extends ArchiveCandidate>(projects: readonly T[]): T[] {
  return projects.filter(project => !isProjectArchived(project));
}

export function getArchivedProjects<T extends ArchiveCandidate>(projects: readonly T[]): T[] {
  return projects.filter(project => isProjectArchived(project));
}

/**
 * Filtra la lista de la cartera. Los archivados solo salen con el filtro «Archivados»:
 * «Todos», «Activos», «Pausados» y «Completados» no los incluyen.
 */
export function filterProjectList(
  projects: readonly Project[],
  { search, filter }: { search: string; filter: ProjectListFilter },
): Project[] {
  const normalizedSearch = search.trim().toLowerCase();
  const wantsArchived = filter === ARCHIVED_PROJECTS_FILTER;

  return projects.filter(project => {
    if (isProjectArchived(project) !== wantsArchived) return false;

    const matchesSearch =
      normalizedSearch.length === 0 ||
      project.name.toLowerCase().includes(normalizedSearch) ||
      project.description.toLowerCase().includes(normalizedSearch) ||
      project.version.toLowerCase().includes(normalizedSearch);
    const matchesStatus =
      wantsArchived || filter === ALL_PROJECTS_FILTER || project.status === filter;

    return matchesSearch && matchesStatus;
  });
}

/** Contadores de la cabecera de la cartera: no cuentan los archivados. */
export function getPortfolioMetrics(projects: readonly Project[]) {
  const visible = getActiveProjects(projects);

  return {
    totalProjects: visible.length,
    activeProjects: visible.filter(project => project.status === ProjectStatus.ACTIVE).length,
    distinctMembers: new Set(visible.flatMap(project => project.teamMembers || [])).size,
  };
}

/**
 * Recuperar sin cupo falla con el mismo error de límite de plan que crear un proyecto. Si la API
 * no manda el código, un 403 cuando el cliente ya sabe que no queda cupo se lee igual.
 */
export function isProjectQuotaError(
  error: { status?: number; code?: string },
  quotaLooksFull: boolean,
): boolean {
  return error.code === 'PLAN_LIMIT_REACHED' || (error.status === 403 && !error.code && quotaLooksFull);
}

/** `dd/mm/aaaa` de la fecha de archivado, o `null` si no es una fecha válida. */
export function formatArchivedDate(value?: string | null): string | null {
  if (!value) return null;
  const date = dayjs(value);
  return date.isValid() ? date.format('DD/MM/YYYY') : null;
}

export const ARCHIVE_COPY = {
  filterLabel: 'Archivados',
  emptyArchived: 'No hay proyectos archivados.',
  archiveAction: 'Archivar proyecto',
  archiveOk: 'Archivar',
  unarchiveAction: 'Recuperar proyecto',
  tag: 'Archivado',
  archivedSuccess: 'Proyecto archivado. Lo encuentras en el filtro «Archivados».',
  unarchivedSuccess: 'Proyecto recuperado.',
  noQuotaTitle: 'No hay cupo para recuperarlo',
  noQuotaBody:
    'Tu plan ya usa todos sus cupos de proyectos. Amplía el plan o archiva otro proyecto y vuelve a intentarlo.',
  viewPlans: 'Ver planes',
  archiveConfirmTitle: (name: string) => `¿Archivar ${name}?`,
  archiveConfirmBody:
    'Dejará de aparecer en la lista y quedará en solo lectura para todo el equipo. No se borra nada y puedes recuperarlo cuando quieras. El widget de observaciones, los enlaces de UAT y las automatizaciones de este proyecto dejarán de recibir datos.',
  tagTooltip: (date: string | null, by?: string | null) =>
    [date ? `Archivado el ${date}` : 'Archivado', by ? `por ${by}` : null].filter(Boolean).join(' '),
};
