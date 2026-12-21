import dayjs from 'dayjs';
import { ProjectStatus, type Project } from '../../../types';
import { datePattern, tr } from '../../../i18n/format';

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

/** `dd/mm/aaaa` (`mm/dd/yyyy` en inglés) de la fecha de archivado, o `null` si no es una fecha válida. */
export function formatArchivedDate(value?: string | null): string | null {
  if (!value) return null;
  const date = dayjs(value);
  return date.isValid() ? date.format(datePattern('short')) : null;
}

/** Textos de archivado; son getters para resolverse al usarse y seguir el idioma activo. */
export const ARCHIVE_COPY = {
  get filterLabel() {
    return tr('admin.archive.filterLabel');
  },
  get emptyArchived() {
    return tr('admin.archive.emptyArchived');
  },
  get archiveAction() {
    return tr('admin.archive.archiveAction');
  },
  get archiveOk() {
    return tr('admin.archive.archiveOk');
  },
  get unarchiveAction() {
    return tr('admin.archive.unarchiveAction');
  },
  get tag() {
    return tr('admin.archive.tag');
  },
  get archivedSuccess() {
    return tr('admin.archive.archivedSuccess');
  },
  get unarchivedSuccess() {
    return tr('admin.archive.unarchivedSuccess');
  },
  get noQuotaTitle() {
    return tr('admin.archive.noQuotaTitle');
  },
  get noQuotaBody() {
    return tr('admin.archive.noQuotaBody');
  },
  get viewPlans() {
    return tr('admin.archive.viewPlans');
  },
  archiveConfirmTitle: (name: string) => tr('admin.archive.confirmTitle', { name }),
  get archiveConfirmBody() {
    return tr('admin.archive.confirmBody');
  },
  tagTooltip: (date: string | null, by?: string | null) =>
    [
      date ? tr('admin.archive.tooltipOn', { date }) : tr('admin.archive.tooltipPlain'),
      by ? tr('admin.archive.tooltipBy', { name: by }) : null,
    ]
      .filter(Boolean)
      .join(' '),
};
