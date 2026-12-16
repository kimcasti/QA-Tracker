interface WithId {
  id: string;
}

interface WithModule extends WithId {
  module?: string;
}

/**
 * Deja solo las candidatas que de verdad se pueden incluir: compatibles con el
 * tipo de prueba (alcance) y ejecutables con el filtro actual.
 */
export function filterIncludableCandidates<T extends WithId>(
  candidates: T[],
  scopeIds: ReadonlySet<string>,
  executableIds: ReadonlySet<string>,
): T[] {
  return candidates.filter(item => scopeIds.has(item.id) && executableIds.has(item.id));
}

/** Ids de las sugeridas que salen de un módulo no elegido (las del resto ya se listan solas). */
export function outsideModuleIds(
  functionalities: WithModule[],
  selectedModules: readonly string[],
): string[] {
  return functionalities
    .filter(func => !selectedModules.includes(func.module || ''))
    .map(func => func.id);
}

/** Agrupa por módulo las funcionalidades de los módulos elegidos más las añadidas por sugerencia. */
export function groupListedFunctionalities<T extends WithModule>(
  available: T[],
  addedBySuggestion: T[],
): Record<string, T[]> {
  const groups: Record<string, T[]> = {};
  const seen = new Set<string>();
  [...available, ...addedBySuggestion].forEach(func => {
    if (seen.has(func.id)) return;
    seen.add(func.id);
    const moduleName = func.module || '';
    if (!groups[moduleName]) groups[moduleName] = [];
    groups[moduleName].push(func);
  });
  return groups;
}

/**
 * Recalcula la selección cuando cambian módulos o filtros: todas las ejecutables
 * de los módulos elegidos, más las añadidas por sugerencia que siguen siendo
 * válidas. Una añadida deja de contar como tal si su módulo pasó a estar elegido
 * (ya entra por el módulo) o si ya no es ejecutable.
 */
export function reconcileSelection(input: {
  availableExecutableIds: string[];
  addedBySuggestionIds: string[];
  selectedModules: readonly string[];
  scopeFunctionalities: WithModule[];
  executableIds: ReadonlySet<string>;
}): { selectedIds: string[]; addedBySuggestionIds: string[] } {
  const scopeById = new Map(input.scopeFunctionalities.map(func => [func.id, func]));
  const kept = input.addedBySuggestionIds.filter(id => {
    const func = scopeById.get(id);
    return Boolean(
      func && input.executableIds.has(id) && !input.selectedModules.includes(func.module || ''),
    );
  });
  return {
    selectedIds: Array.from(new Set([...input.availableExecutableIds, ...kept])),
    addedBySuggestionIds: kept,
  };
}
