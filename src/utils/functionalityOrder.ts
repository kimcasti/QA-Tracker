/** Orden de funcionalidades: calcula solo los `sortOrder` que de verdad cambian. */

export type OrderableFunctionality = {
  id: string;
  documentId?: string;
  sortOrder?: number | null;
};

export type FunctionalityOrderChange = { id: string; documentId?: string; sortOrder: number };

const isValidOrder = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

/**
 * Recibe las funcionalidades de un módulo en el orden deseado y devuelve solo las que
 * cambian de `sortOrder`. Reutiliza los valores que el módulo ya tenía (ordenados) y los
 * asigna por posición; ante nulos o repetidos sube lo mínimo para que sean estrictamente
 * crecientes. Si nada se mueve, devuelve una lista vacía.
 */
export function planFunctionalityOrder(desired: OrderableFunctionality[]): FunctionalityOrderChange[] {
  const slots = desired
    .map(item => item.sortOrder)
    .filter(isValidOrder)
    .sort((left, right) => left - right);

  const changes: FunctionalityOrderChange[] = [];
  let previous = Number.NEGATIVE_INFINITY;
  desired.forEach((item, index) => {
    const base = index < slots.length ? slots[index] : previous === Number.NEGATIVE_INFINITY ? 0 : previous + 1;
    const next = base > previous ? base : previous + 1;
    previous = next;
    if (item.sortOrder !== next) changes.push({ id: item.id, documentId: item.documentId, sortOrder: next });
  });
  return changes;
}

/**
 * Mueve `sourceId` a la posición de `targetId` dentro de la lista completa del módulo
 * (las flechas se calculan respecto a la vecina visible, pero sobre todo el módulo).
 */
export function moveFunctionalityToTarget<T extends { id: string }>(
  moduleItems: T[],
  sourceId: string,
  targetId: string,
): T[] {
  const from = moduleItems.findIndex(item => item.id === sourceId);
  const to = moduleItems.findIndex(item => item.id === targetId);
  if (from < 0 || to < 0 || from === to) return moduleItems;
  const next = [...moduleItems];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}
