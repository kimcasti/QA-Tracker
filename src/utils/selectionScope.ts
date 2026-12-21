/** Selección de tablas con filtros: cuántas filas seleccionadas no se ven ahora. */
import { tr } from '../i18n/format';

type Key = string | number | bigint;

/** Seleccionadas que no están entre las filas visibles con el filtro actual. */
export function countSelectedOutsideFilter(selectedKeys: readonly Key[], visibleKeys: readonly Key[]): number {
  const visible = new Set(visibleKeys.map(String));
  return selectedKeys.filter(key => !visible.has(String(key))).length;
}

/** Deja solo las claves que siguen existiendo (por ejemplo, tras borrar o cambiar de proyecto). */
export function pruneSelectedKeys<T extends Key>(selectedKeys: readonly T[], existingKeys: readonly Key[]): T[] {
  const existing = new Set(existingKeys.map(String));
  return selectedKeys.filter(key => existing.has(String(key)));
}

/** «5 seleccionadas · 2 fuera del filtro actual»; el aviso solo aparece si hay alguna oculta. */
export function formatSelectionSummary(
  selectedLabel: string,
  outsideCount: number,
  outsideText = tr('functionalities.selection.outsideFilter', { count: outsideCount }),
): string {
  return outsideCount > 0 ? `${selectedLabel} · ${outsideText}` : selectedLabel;
}
