import { ImpactLevel, Priority, ProbabilityLevel, TestStatus } from '../types';
import { tr } from '../i18n/format';
import i18n from '../i18n/i18n';
import { labelImpact, labelPriority, labelProbability, labelTestStatus } from '../i18n/labels';

export type ImportedFunctionalityRow = Record<string, unknown>;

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

// Claves de columna aceptadas por la importación (nombre de la API y nombre exportado).
// La plantilla sale en el idioma de la interfaz, pero se aceptan cabeceras en español y en inglés.
export const IMPORT_STATUS_KEYS = ['status', 'Estado', 'Status'];
export const IMPORT_PRIORITY_KEYS = ['priority', 'Prioridad', 'Priority'];
export const IMPORT_IMPACT_KEYS = ['impactLevel', 'Impacto', 'Impact'];
export const IMPORT_PROBABILITY_KEYS = ['probabilityLevel', 'Probabilidad', 'Likelihood', 'Probability'];

function foldImportedText(value: unknown) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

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

function readImportedField(item: ImportedFunctionalityRow, keys: string[]) {
  for (const key of keys) {
    const value = item[key];
    if (value !== undefined && value !== null && value !== '') return value;
  }
  return undefined;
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
  const fields: Array<[string, string[], (value: unknown) => ImportedValueResult<string>]> = [
    ['Estado', IMPORT_STATUS_KEYS, resolveImportedStatus],
    ['Prioridad', IMPORT_PRIORITY_KEYS, resolveImportedPriority],
    ['Impacto', IMPORT_IMPACT_KEYS, resolveImportedImpactLevel],
    ['Probabilidad', IMPORT_PROBABILITY_KEYS, resolveImportedProbabilityLevel],
  ];
  const substitutions: ImportedValueSubstitution[] = [];

  rows.forEach((item, index) => {
    for (const [field, keys, resolve] of fields) {
      const raw = readImportedField(item, keys);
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
