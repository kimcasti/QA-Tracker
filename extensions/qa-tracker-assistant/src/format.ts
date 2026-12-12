import {es, t, tn, type StringKey} from './strings';

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

export type RunPhase = 'completed' | 'paused' | 'active' | 'idle';

function parseDate(value: string | number | Date | null | undefined): Date | undefined {
  if (value === null || value === undefined || value === '') return undefined;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

const pad = (value: number) => String(value).padStart(2, '0');

/** «14:05» en la hora local. Vacío si la fecha no es válida. */
export function formatTime(value: string | number | Date | null | undefined): string {
  const date = parseDate(value);
  return date ? `${pad(date.getHours())}:${pad(date.getMinutes())}` : '';
}

/** «5 dic» (o «5 dic 2025» si no es del año en curso). Vacío si la fecha no es válida. */
export function formatShortDate(value: string | number | Date | null | undefined, now: Date = new Date()): string {
  const date = parseDate(value);
  if (!date) return '';
  const base = `${date.getDate()} ${MONTHS[date.getMonth()]}`;
  return date.getFullYear() === now.getFullYear() ? base : `${base} ${date.getFullYear()}`;
}

export function isSameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

/** La hora si es de hoy; si no, la fecha corta. */
export function formatNoteStamp(value: string | number | Date | null | undefined, now: Date = new Date()): string {
  const date = parseDate(value);
  if (!date) return '';
  return isSameDay(date, now) ? formatTime(date) : formatShortDate(date, now);
}

/** Texto en una sola línea, recortado a `max` caracteres con «…». */
export function excerpt(text: string | null | undefined, max = 80): string {
  const clean = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  return clean.slice(0, Math.max(0, max - 1)).trimEnd() + '…';
}

/** Minúsculas y sin tildes, para buscar sin distinguir mayúsculas ni acentos. */
export function normalizeSearch(text: string | null | undefined): string {
  return String(text ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

type RunLike = {
  status?: string;
  updatedAt?: string;
  exploratoryNotebook?: {state?: string; notes?: unknown[]} | null;
  notebook?: {state?: string; notes?: unknown[]} | null;
};

function notebookOf(run: RunLike) {
  return run.exploratoryNotebook ?? run.notebook ?? undefined;
}

export function runNoteCount(run: RunLike): number {
  const notes = notebookOf(run)?.notes;
  return Array.isArray(notes) ? notes.length : 0;
}

/** Fase de una ejecución exploratoria: finalizada, en pausa, en curso (tiene notas) o sin iniciar. */
export function runPhase(run: RunLike): RunPhase {
  const state = notebookOf(run)?.state;
  if (run.status === 'final' || run.status === 'completed' || state === 'completed') return 'completed';
  if (state === 'paused') return 'paused';
  return runNoteCount(run) > 0 ? 'active' : 'idle';
}

export function runPhaseLabel(phase: RunPhase): string {
  return t(`run.status.${phase}`);
}

/** «Proyecto · En curso · 3 notas · Actualizada 5 dic» */
export function runSummaryLine(run: RunLike & {project?: {name?: string; key?: string}}, now: Date = new Date()): string {
  const project = run.project?.name || run.project?.key || t('picker.noProject');
  const updated = formatShortDate(run.updatedAt, now);
  const line = t('picker.meta', {
    project,
    status: runPhaseLabel(runPhase(run)),
    notes: tn('run.notes', runNoteCount(run)),
    date: updated,
  });
  return updated ? line : line.replace(/ · Actualizada $/, '');
}

/** Cuántos casos UAT ya tienen un resultado distinto de «No ejecutado». */
export function countWithResult(results: {result?: string | null}[]): number {
  return results.filter(item => item.result && item.result !== 'not_executed').length;
}

/** Longitud máxima de cada dato del ambiente: un valor anómalo no debe romper la barra. */
const ENV_FIELD_MAX = 60;

/** Texto plano de un campo: solo cadenas o números, sin caracteres de control y recortado. Vacío si no hay nada. */
function envText(value: unknown): string {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  // eslint-disable-next-line no-control-regex
  return excerpt(String(value).replace(/[\u0000-\u001f\u007f-\u009f]/g, ' '), ENV_FIELD_MAX);
}

/** Etiqueta legible de un valor de enumeración; si no se conoce, el valor tal cual llegó (texto plano). */
function envEnum(group: 'browser' | 'device' | 'os', value: unknown): string {
  const raw = envText(value);
  if (!raw) return '';
  const key = `env.${group}.${raw.toLowerCase()}`;
  return Object.hasOwn(es, key) ? t(key as StringKey) : raw;
}

/** Une un nombre y su versión sin repetir el nombre si la versión ya empieza por él («Chrome 122»). */
function withVersion(name: string, version: string): string {
  if (!version) return name;
  if (!name || version.toLowerCase().startsWith(name.toLowerCase())) return version;
  return `${name} ${version}`;
}

export type PlannedEnvironmentSource = {
  browser?: unknown;
  browserVersion?: unknown;
  deviceType?: unknown;
  operatingSystem?: unknown;
  osVersion?: unknown;
};

/**
 * Datos del ambiente que QA definió al planificar la ejecución, en este orden y solo los que existan:
 * navegador + versión, dispositivo, sistema operativo + versión.
 * Todo es texto plano. Una lista vacía significa que no hay nada que mostrar.
 */
export function plannedEnvironment(source: PlannedEnvironmentSource | null | undefined): string[] {
  if (!source || typeof source !== 'object') return [];
  return [
    withVersion(envEnum('browser', source.browser), envText(source.browserVersion)),
    envEnum('device', source.deviceType),
    withVersion(envEnum('os', source.operatingSystem), envText(source.osVersion)),
  ].filter(Boolean);
}
