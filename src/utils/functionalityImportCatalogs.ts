/**
 * Módulos y roles de un archivo de importación que el proyecto no tiene, y cómo quedan los
 * nombres una vez que el usuario decide. Sin React ni llamadas de red.
 */
import type { Functionality } from '../types';
import {
  foldImportedText,
  getImportedColumnValue,
  type ImportedFunctionalityRow,
} from './functionalityImportColumns';

/** Comodín histórico de las filas sin roles: no es un rol que haya que crear. */
const ALL_ROLES_KEY = 'todos';

export type ImportCatalogEntry = {
  /** Nombre normalizado: dos grafías del mismo nombre son una sola entrada. */
  key: string;
  /** Primera grafía que aparece en el archivo. */
  name: string;
  /** Filas que lo usan. */
  rows: number;
};

export type ImportCatalogScan = {
  /** Clave normalizada → nombre exacto del proyecto. */
  aliases: Map<string, string>;
  /** Nombres que el archivo ya escribe igual que el proyecto: no se cambian. */
  exact: Set<string>;
  unknown: ImportCatalogEntry[];
};

export type ImportCatalogIssues = { modules: ImportCatalogScan; roles: ImportCatalogScan };

export type ImportCatalogDecision =
  | { action: 'create' }
  | { action: 'link'; target: string }
  | { action: 'skip' };

export type ImportCatalogDecisions = {
  modules: Map<string, ImportCatalogDecision>;
  roles: Map<string, ImportCatalogDecision>;
};

export type ImportCatalogNames = {
  exact: Set<string>;
  /** Clave normalizada → nombre definitivo, o `null` si se decidió no asignarlo. */
  names: Map<string, string | null>;
};

export type ImportCatalogResolution = { modules: ImportCatalogNames; roles: ImportCatalogNames };

function rowRoles(row: ImportedFunctionalityRow) {
  const raw = getImportedColumnValue(row, 'roles');
  return (Array.isArray(raw) ? raw : String(raw ?? '').split(','))
    .map(role => String(role ?? '').trim())
    .filter(Boolean);
}

function scanCatalog(
  valuesByRow: string[][],
  existing: string[],
  ignoredKey?: string,
): ImportCatalogScan {
  const existingByKey = new Map<string, string>();
  for (const name of existing) {
    const key = foldImportedText(name);
    if (!existingByKey.has(key)) existingByKey.set(key, name);
  }
  const existingNames = new Set(existing);
  const aliases = new Map<string, string>();
  const exact = new Set<string>();
  const unknown = new Map<string, ImportCatalogEntry>();

  for (const values of valuesByRow) {
    const counted = new Set<string>();
    for (const value of values) {
      const key = foldImportedText(value);
      if (!key) continue;
      if (existingNames.has(value)) exact.add(value);
      const match = existingByKey.get(key);
      if (match !== undefined) {
        aliases.set(key, match);
        continue;
      }
      if (key === ignoredKey || counted.has(key)) continue;
      counted.add(key);
      const entry = unknown.get(key);
      if (entry) entry.rows += 1;
      else unknown.set(key, { key, name: value, rows: 1 });
    }
  }

  return { aliases, exact, unknown: [...unknown.values()] };
}

export function collectImportCatalogIssues(
  rows: ImportedFunctionalityRow[],
  existingModules: string[],
  existingRoles: string[],
): ImportCatalogIssues {
  return {
    modules: scanCatalog(
      rows.map(row => [String(getImportedColumnValue(row, 'module') ?? '').trim()]),
      existingModules,
    ),
    roles: scanCatalog(rows.map(rowRoles), existingRoles, ALL_ROLES_KEY),
  };
}

/** Nombres que hay que crear, según lo decidido. */
export function getImportNamesToCreate(
  entries: ImportCatalogEntry[],
  decisions: Map<string, ImportCatalogDecision>,
) {
  return entries
    .filter(entry => decisions.get(entry.key)?.action === 'create')
    .map(entry => entry.name);
}

/** Une alias y decisiones. `created` trae el nombre definitivo de lo que se creó. */
export function buildImportCatalogNames(
  scan: ImportCatalogScan,
  decisions: Map<string, ImportCatalogDecision>,
  created: Map<string, string>,
): ImportCatalogNames {
  const names = new Map<string, string | null>(scan.aliases);
  for (const entry of scan.unknown) {
    const decision = decisions.get(entry.key);
    if (decision?.action === 'create') names.set(entry.key, created.get(entry.key) ?? entry.name);
    else if (decision?.action === 'link') names.set(entry.key, decision.target);
    else if (decision?.action === 'skip') names.set(entry.key, null);
  }
  return { exact: scan.exact, names };
}

/** `undefined`: sin resolución. `null`: no asignar. */
function resolveName(value: string, catalog: ImportCatalogNames) {
  return catalog.exact.has(value) ? value : catalog.names.get(foldImportedText(value));
}

export function resolveImportedCatalogNames(
  functionalities: Functionality[],
  resolution: ImportCatalogResolution,
): Functionality[] {
  return functionalities.map(item => ({
    ...item,
    // Un módulo descartado conserva su texto: queda sin módulo y solo da el prefijo del ID.
    module: resolveName(item.module, resolution.modules) ?? item.module,
    roles: [
      ...new Set(
        item.roles.flatMap(role => {
          const name = resolveName(role, resolution.roles);
          return name === null ? [] : [name ?? role];
        }),
      ),
    ],
  }));
}
