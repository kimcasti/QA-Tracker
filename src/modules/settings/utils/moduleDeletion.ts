import { tr } from '../../../i18n/format';
import type { Functionality, Module } from '../../../types';

/**
 * Una funcionalidad se vincula con su módulo por nombre (`Functionality.module`).
 * Devuelve null cuando las funcionalidades no se han cargado, para no mostrar un 0 sin comprobar.
 */
export function countFunctionalitiesInModule(
  moduleName: Module['name'],
  functionalities: Pick<Functionality, 'module'>[] | null | undefined,
): number | null {
  if (!functionalities) return null;
  const target = moduleName.trim();
  return functionalities.filter(item => (item.module ?? '').trim() === target).length;
}

export function buildModuleDeletionDescription(count: number | null): string {
  if (count === null) return tr('settings.module_delete.unknown');
  if (count === 0) return tr('settings.module_delete.none');
  return tr('settings.module_delete.count', { count });
}
