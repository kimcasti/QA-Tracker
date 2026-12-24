import dayjs from 'dayjs';
import { ImpactLevel, Priority, ProbabilityLevel, TestStatus } from '../types';
import { normalizeDateOnly } from './dateOnly';
import {
  foldImportedText,
  getImportedColumnValue,
  type FunctionalityImportColumnId,
  type ImportedFunctionalityRow,
} from './functionalityImportColumns';
import { tr } from '../i18n/format';
import i18n from '../i18n/i18n';
import { labelImpact, labelPriority, labelProbability, labelTestStatus } from '../i18n/labels';

export type { ImportedFunctionalityRow };

type ImportedValueResult<T> = { value: T; recognized: boolean };

export type ImportedValueSubstitution = {
  /** Fila tal como se ve en Excel (la 1 es la cabecera). */
  row: number;
  /** Nombre visible del campo («Prioridad», «Estado»…). */
  field: string;
  raw: string;
  /** Valor con el que se importará. */
  replacement: string;
};

function resolveImportedEnum<T>(
  value: unknown,
  table: Array<[T, string[]]>,
  fallback: T,
): ImportedValueResult<T> {
  const folded = foldImportedText(value);
  if (!folded) return { value: fallback, recognized: true };

  for (const [result, aliases] of table) {
    if (aliases.includes(folded)) return { value: result, recognized: true };
  }

  return { value: fallback, recognized: false };
}

const STATUS_TABLE: Array<[TestStatus, string[]]> = [
  [TestStatus.COMPLETED, ['completado', 'completada', 'completed']],
  [TestStatus.FAILED, ['fallido', 'fallida', 'failed']],
  [
    TestStatus.IN_PROGRESS,
    ['en desarrollo', 'in development', 'en progreso', 'in progress', 'en curso', 'development'],
  ],
  [TestStatus.BACKLOG, ['backlog']],
  [TestStatus.MVP, ['mvp']],
  [TestStatus.POST_MVP, ['post mvp', 'postmvp']],
];

const PRIORITY_TABLE: Array<[Priority, string[]]> = [
  [Priority.CRITICAL, ['critico', 'critica', 'critical']],
  [Priority.HIGH, ['alto', 'alta', 'high']],
  [Priority.MEDIUM, ['medio', 'media', 'medium']],
  [Priority.LOW, ['bajo', 'baja', 'low']],
];

const IMPACT_TABLE: Array<[ImpactLevel, string[]]> = [
  [ImpactLevel.HIGH, ['alto', 'alta', 'high', 'impacto alto']],
  [ImpactLevel.MEDIUM, ['medio', 'media', 'medium', 'impacto medio']],
  [ImpactLevel.LOW, ['bajo', 'baja', 'low', 'impacto bajo']],
];

const PROBABILITY_TABLE: Array<[ProbabilityLevel, string[]]> = [
  [ProbabilityLevel.HIGH, ['alta', 'alto', 'high', 'probabilidad alta']],
  [ProbabilityLevel.MEDIUM, ['media', 'medio', 'medium', 'probabilidad media']],
  [ProbabilityLevel.LOW, ['baja', 'bajo', 'low', 'probabilidad baja']],
];

export const resolveImportedStatus = (value: unknown) =>
  resolveImportedEnum(value, STATUS_TABLE, TestStatus.BACKLOG);
export const resolveImportedPriority = (value: unknown) =>
  resolveImportedEnum(value, PRIORITY_TABLE, Priority.MEDIUM);
export const resolveImportedImpactLevel = (value: unknown) =>
  resolveImportedEnum(value, IMPACT_TABLE, ImpactLevel.MEDIUM);
export const resolveImportedProbabilityLevel = (value: unknown) =>
  resolveImportedEnum(value, PROBABILITY_TABLE, ProbabilityLevel.MEDIUM);

export const normalizeImportedStatus = (value: unknown) => resolveImportedStatus(value).value;
export const normalizeImportedPriority = (value: unknown) => resolveImportedPriority(value).value;
export const normalizeImportedImpactLevel = (value: unknown) =>
  resolveImportedImpactLevel(value).value;
export const normalizeImportedProbabilityLevel = (value: unknown) =>
  resolveImportedProbabilityLevel(value).value;

/** Fecha local del navegador (`toISOString` adelantaría el día por la noche en América). */
export const importedToday = () => dayjs().format('YYYY-MM-DD');

const EXCEL_EPOCH = Date.UTC(1899, 11, 30);
/** 31/12/9999 como número de serie de Excel. */
const MAX_EXCEL_SERIAL = 2958465;
const DAY_MS = 86_400_000;
/** `AAAA-MM-DD`, sola o seguida de hora (y, opcionalmente, zona). */
const ISO_DATE_TIME =
  /^(\d{4}-\d{2}-\d{2})(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/;

/**
 * Convierte una celda de fecha a `AAAA-MM-DD`. Acepta el número de serie de Excel, un `Date`,
 * `AAAA-MM-DD` y `D/M/AAAA`. Vacío devuelve cadena vacía; cualquier otra cosa no se reconoce.
 */
export function resolveImportedDate(value: unknown): ImportedValueResult<string> {
  const unrecognized = { value: '', recognized: false };

  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value < 1 || value > MAX_EXCEL_SERIAL) return unrecognized;
    // Se trunca la hora. El minuto de margen cubre los decimales de algunos generadores (…,9998).
    const days = Math.floor(value + 1 / 1440);
    return { value: new Date(EXCEL_EPOCH + days * DAY_MS).toISOString().slice(0, 10), recognized: true };
  }

  if (value instanceof Date) {
    return Number.isNaN(value.getTime())
      ? unrecognized
      : { value: dayjs(value).format('YYYY-MM-DD'), recognized: true };
  }

  const text = String(value ?? '').trim();
  if (!text) return { value: '', recognized: true };
  // Con hora, vale la fecha tal cual está escrita: no se convierte de zona.
  const isoDate = ISO_DATE_TIME.exec(text)?.[1];
  if (!isoDate && !/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(text)) return unrecognized;

  const normalized = isoDate ?? normalizeDateOnly(text);
  // Descarta días que no existen (31/02/2026).
  const parsed = new Date(`${normalized}T00:00:00Z`);
  const exists = !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(normalized);
  return exists ? { value: normalized, recognized: true } : unrecognized;
}

export function resolveImportedDeliveryDate(value: unknown): ImportedValueResult<string> {
  const result = resolveImportedDate(value);
  return { value: result.value || importedToday(), recognized: result.recognized };
}

/** Fila de Excel de un registro importado: `__rowNum__` (0-based) o, si falta, posición + 2. */
export function getImportedRowNumber(item: ImportedFunctionalityRow, index: number) {
  const rowNum = item.__rowNum__;
  return typeof rowNum === 'number' ? rowNum + 1 : index + 2;
}

/** Valores no vacíos que no se reconocen y se sustituirían por el valor por defecto. */
export function collectImportedValueSubstitutions(
  rows: ImportedFunctionalityRow[],
): ImportedValueSubstitution[] {
  const fields: Array<
    [string, FunctionalityImportColumnId, (value: unknown) => ImportedValueResult<string>]
  > = [
    ['Estado', 'status', resolveImportedStatus],
    ['Prioridad', 'priority', resolveImportedPriority],
    ['Impacto', 'impactLevel', resolveImportedImpactLevel],
    ['Probabilidad', 'probabilityLevel', resolveImportedProbabilityLevel],
    ['Fecha Entrega', 'deliveryDate', resolveImportedDeliveryDate],
    ['Último Cambio Funcional', 'lastFunctionalChangeAt', resolveImportedDate],
  ];
  const substitutions: ImportedValueSubstitution[] = [];

  rows.forEach((item, index) => {
    for (const [field, column, resolve] of fields) {
      const raw = getImportedColumnValue(item, column);
      if (raw === undefined) continue;
      const result = resolve(raw);
      if (!result.recognized) {
        substitutions.push({
          row: getImportedRowNumber(item, index),
          field,
          raw: String(raw).trim(),
          replacement: result.value,
        });
      }
    }
  });

  return substitutions;
}

const IMPORT_FIELD_LABEL_KEYS: Record<string, string> = {
  Estado: 'planning.import.field.status',
  Prioridad: 'planning.import.field.priority',
  Impacto: 'planning.import.field.impact',
  Probabilidad: 'planning.import.field.probability',
  'Fecha Entrega': 'planning.import.field.deliveryDate',
  'Último Cambio Funcional': 'planning.import.field.lastChange',
};

// `field` guarda el nombre en español como identificador; solo su etiqueta visible cambia de idioma.
function importFieldLabel(field: string) {
  const key = IMPORT_FIELD_LABEL_KEYS[field];
  return key ? tr(key) : field;
}

function importReplacementLabel(field: string, value: string) {
  const t = i18n.t;
  if (field === 'Estado') return labelTestStatus(value, t);
  if (field === 'Prioridad') return labelPriority(value, t);
  if (field === 'Impacto') return labelImpact(value);
  if (field === 'Probabilidad') return labelProbability(value);
  if (field === 'Fecha Entrega') return tr('planning.import.replacement.today');
  if (field === 'Último Cambio Funcional') return tr('planning.import.replacement.empty');
  return value;
}

/** Líneas de texto para la confirmación: una por sustitución hasta `limit`, y el resto resumido. */
export function summarizeImportedValueSubstitutions(
  substitutions: ImportedValueSubstitution[],
  limit = 8,
) {
  const lines = substitutions
    .slice(0, limit)
    .map(item =>
      tr('planning.import.substitution', {
        row: item.row,
        field: importFieldLabel(item.field),
        raw: item.raw,
        replacement: importReplacementLabel(item.field, item.replacement),
      }),
    );
  const hidden = substitutions.length - lines.length;

  return { lines, hidden, total: substitutions.length };
}
