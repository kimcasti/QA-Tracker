import type {
  ObservationSummary,
  ObservationSummaryItem,
  ObservationSummaryProject,
} from '../types/model';

const LATEST_PER_PROJECT = 3;

type Raw = Record<string, unknown>;

const asRecord = (value: unknown): Raw => (value && typeof value === 'object' ? (value as Raw) : {});
const asList = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const asText = (value: unknown): string => (typeof value === 'string' ? value : '');
const asCount = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;

function mapItem(value: unknown): ObservationSummaryItem {
  const dto = asRecord(value);
  return {
    documentId: asText(dto.documentId),
    reporterName: asText(dto.reporterName),
    result: dto.result === 'ok' ? 'ok' : 'observation',
    category: asText(dto.category) || undefined,
    excerpt: asText(dto.excerpt),
    hasScreenshot: dto.hasScreenshot === true,
    hasRecording: dto.hasRecording === true,
    createdAt: asText(dto.createdAt),
  };
}

function mapProject(value: unknown): ObservationSummaryProject {
  const dto = asRecord(value);
  return {
    projectDocumentId: asText(dto.projectDocumentId),
    projectKey: asText(dto.projectKey),
    projectName: asText(dto.projectName),
    pendingCount: asCount(dto.pendingCount),
    latestAt: asText(dto.latestAt),
    latest: asList(dto.latest)
      .map(mapItem)
      .filter(item => item.documentId)
      .slice(0, LATEST_PER_PROJECT),
  };
}

/** Tolera campos ausentes o de otro tipo: la API y el cliente se despliegan por separado. */
export function mapObservationSummary(value: unknown): ObservationSummary {
  const dto = asRecord(value);
  return {
    totalPending: asCount(dto.totalPending),
    projects: asList(dto.projects).map(mapProject).filter(project => project.projectKey),
  };
}

/** Pendientes del proyecto con esa clave (`Project.id`); 0 si no está o no hay resumen. */
export function getPendingCountForProject(summary: ObservationSummary | undefined, projectKey?: string): number {
  return summary?.projects.find(project => project.projectKey === projectKey)?.pendingCount ?? 0;
}

/**
 * «hace 5 min» en el idioma indicado. `null` si ha pasado menos de un minuto (también con el reloj
 * del equipo atrasado) y cadena vacía si la fecha no es válida.
 */
export function formatRelativeTime(isoDate: string, locale: string, now = Date.now()): string | null {
  const time = Date.parse(isoDate);
  if (Number.isNaN(time)) return '';
  const minutes = Math.floor((now - time) / 60_000);
  if (minutes < 1) return null;
  const formatter = new Intl.RelativeTimeFormat(locale, { style: 'short' });
  if (minutes < 60) return formatter.format(-minutes, 'minute');
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return formatter.format(-hours, 'hour');
  return formatter.format(-Math.floor(hours / 24), 'day');
}
