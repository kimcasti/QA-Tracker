/**
 * Estructura del archivo que acepta la importación de funcionalidades. Es la única definición:
 * la usan el mapeo de la importación, la plantilla descargable y la ventana de ayuda.
 */
import { tr } from '../i18n/format';

export type ImportedFunctionalityRow = Record<string, unknown>;

export type FunctionalityImportColumnId =
  | 'id'
  | 'module'
  | 'name'
  | 'roles'
  | 'isCore'
  | 'isRegression'
  | 'isSmoke'
  | 'priority'
  | 'impactLevel'
  | 'probabilityLevel'
  | 'status'
  | 'sprint'
  | 'deliveryDate'
  | 'lastFunctionalChangeAt'
  | 'jiraIssueKey'
  | 'jiraTaskUrl'
  | 'jiraIssueType'
  | 'riskLevel';

export type FunctionalityImportColumn = {
  id: FunctionalityImportColumnId;
  /** Clave i18n de la cabecera (la misma que usa la exportación). */
  headerKey?: string;
  /** Cabecera literal: la exportación no la traduce. */
  header?: string;
  /** Cabeceras aceptadas, por orden de prioridad. Vacío: la columna no se importa. */
  aliases: string[];
  required?: boolean;
  inTemplate: boolean;
  /** Las columnas de un grupo se explican en una sola fila de la ventana de ayuda. */
  group?: 'classification' | 'jira';
};

const exportKey = (name: string) => `planning.fn.export.col.${name}`;

/** Cabeceras propias de una exportación de Jira; además identifican una fila como de Jira. */
const JIRA_KEY_HEADERS = ['Clave de incidencia', 'Issue key'];
const JIRA_SUMMARY_HEADERS = ['Resumen', 'Summary'];
const JIRA_TYPE_HEADERS = ['Tipo de Incidencia', 'Issue Type'];
export const JIRA_EXPORT_HEADERS = [...JIRA_KEY_HEADERS, ...JIRA_SUMMARY_HEADERS, ...JIRA_TYPE_HEADERS];

/** En el orden de la plantilla. */
export const FUNCTIONALITY_IMPORT_COLUMNS: FunctionalityImportColumn[] = [
  { id: 'id', headerKey: exportKey('id'), aliases: ['id', 'ID', 'Code', 'Código', ...JIRA_KEY_HEADERS], inTemplate: true },
  { id: 'module', headerKey: exportKey('module'), aliases: ['module', 'Module', 'Módulo', 'Modulo'], inTemplate: true },
  {
    id: 'name',
    headerKey: exportKey('functionality'),
    aliases: [
      'name', 'Name', 'Funcionalidad', 'Functionality', 'Nombre de la Funcionalidad',
      'Functionality name', ...JIRA_SUMMARY_HEADERS,
    ],
    required: true,
    inTemplate: true,
  },
  { id: 'roles', headerKey: exportKey('roles'), aliases: ['roles', 'Roles', 'Roles Autorizados'], inTemplate: true },
  { id: 'isCore', header: 'Core', aliases: ['isCore', 'Core', 'Es Core', 'Is Core'], inTemplate: true, group: 'classification' },
  {
    id: 'isRegression',
    headerKey: exportKey('regression'),
    aliases: ['isRegression', 'Regresión', 'Regresion', 'Regression'],
    inTemplate: true,
    group: 'classification',
  },
  { id: 'isSmoke', header: 'Smoke', aliases: ['isSmoke', 'Smoke'], inTemplate: true, group: 'classification' },
  { id: 'priority', headerKey: exportKey('priority'), aliases: ['priority', 'Prioridad', 'Priority'], inTemplate: true },
  { id: 'impactLevel', headerKey: exportKey('impact'), aliases: ['impactLevel', 'Impacto', 'Impact'], inTemplate: true },
  {
    id: 'probabilityLevel',
    headerKey: exportKey('probability'),
    aliases: ['probabilityLevel', 'Probabilidad', 'Likelihood', 'Probability'],
    inTemplate: true,
  },
  { id: 'status', headerKey: exportKey('status'), aliases: ['status', 'Estado', 'Status'], inTemplate: true },
  { id: 'sprint', header: 'Sprint', aliases: ['sprint', 'Sprint'], inTemplate: true },
  {
    id: 'deliveryDate',
    headerKey: exportKey('deliveryDate'),
    aliases: ['deliveryDate', 'Fecha Entrega', 'Fecha de Entrega', 'Delivery date'],
    inTemplate: true,
  },
  {
    id: 'lastFunctionalChangeAt',
    headerKey: exportKey('lastChange'),
    aliases: ['lastFunctionalChangeAt', 'Último Cambio Funcional', 'Last functional change'],
    inTemplate: true,
  },
  {
    id: 'jiraIssueKey',
    headerKey: exportKey('jiraKey'),
    aliases: [...JIRA_KEY_HEADERS, 'Jira Key'],
    inTemplate: true,
    group: 'jira',
  },
  {
    id: 'jiraTaskUrl',
    headerKey: exportKey('jira'),
    aliases: ['jiraTaskUrl', 'Jira', 'Jira URL', 'Link de tarea Jira', 'Jira task link', 'Issue URL', 'URL'],
    inTemplate: true,
    group: 'jira',
  },
  {
    id: 'jiraIssueType',
    headerKey: exportKey('jiraType'),
    aliases: [...JIRA_TYPE_HEADERS, 'Jira Tipo', 'Jira Type'],
    inTemplate: true,
    group: 'jira',
  },
  // Se calcula a partir de impacto y probabilidad: solo se documenta.
  { id: 'riskLevel', headerKey: exportKey('risk'), aliases: [], inTemplate: false },
];

export function getImportColumn(id: FunctionalityImportColumnId): FunctionalityImportColumn {
  return FUNCTIONALITY_IMPORT_COLUMNS.find(column => column.id === id)!;
}

/** Cabecera canónica en el idioma activo. */
export function importColumnHeader(column: FunctionalityImportColumn) {
  return column.header ?? tr(column.headerKey!);
}

/** Compara textos sin mayúsculas, tildes, espacios sobrantes ni guiones. */
export function foldImportedText(value: unknown) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const foldedKeysCache = new WeakMap<ImportedFunctionalityRow, Array<[string, string]>>();

function foldedKeys(row: ImportedFunctionalityRow) {
  let keys = foldedKeysCache.get(row);
  if (!keys) {
    keys = Object.keys(row).map(key => [key, foldImportedText(key)]);
    foldedKeysCache.set(row, keys);
  }
  return keys;
}

const hasValue = (value: unknown) => value !== undefined && value !== null && value !== '';

/** Primer valor no vacío de la fila entre las cabeceras dadas, respetando su orden. */
export function getImportedValueByHeaders(row: ImportedFunctionalityRow, headers: string[]) {
  for (const header of headers) {
    if (hasValue(row[header])) return row[header];
    const folded = foldImportedText(header);
    for (const [key, foldedKey] of foldedKeys(row)) {
      if (foldedKey === folded && hasValue(row[key])) return row[key];
    }
  }
  return undefined;
}

export function getImportedColumnValue(row: ImportedFunctionalityRow, id: FunctionalityImportColumnId) {
  return getImportedValueByHeaders(row, getImportColumn(id).aliases);
}

/** Columnas obligatorias que no aparecen como cabecera en ninguna fila. */
export function findMissingRequiredImportColumns(rows: ImportedFunctionalityRow[]) {
  const headers = new Set(rows.flatMap(row => foldedKeys(row).map(([, folded]) => folded)));
  return FUNCTIONALITY_IMPORT_COLUMNS.filter(
    column => column.required && !column.aliases.some(alias => headers.has(foldImportedText(alias))),
  );
}

/** Verdadero si todas las columnas reconocidas de la fila están vacías. */
export function isBlankImportedRow(row: ImportedFunctionalityRow) {
  const recognized = new Set(
    FUNCTIONALITY_IMPORT_COLUMNS.flatMap(column => column.aliases).map(foldImportedText),
  );
  return foldedKeys(row).every(
    ([key, folded]) => !recognized.has(folded) || String(row[key] ?? '').trim() === '',
  );
}
