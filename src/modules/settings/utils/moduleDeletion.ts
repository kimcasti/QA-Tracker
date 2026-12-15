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
  if (count === null) return 'Las funcionalidades de este módulo se quedarán sin módulo.';
  if (count === 0) return 'Ninguna funcionalidad usa este módulo.';
  if (count === 1) return '1 funcionalidad se quedará sin módulo. La funcionalidad no se elimina.';
  return `${count} funcionalidades se quedarán sin módulo. Las funcionalidades no se eliminan.`;
}
