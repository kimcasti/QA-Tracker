import { getAccessPermissions, type AccessPermissions } from './accessPermissions';

/**
 * Permisos que dependen del proyecto abierto. Un proyecto archivado es de solo lectura para
 * todo el equipo, sea cual sea el rol: aquí se calcula qué queda de los permisos reales.
 */
export interface ProjectScopedAccess extends AccessPermissions {
  isViewer: boolean;
  canManageCycleConfig: boolean;
  canAccessSettings: boolean;
  canMutateWorkspace: boolean;
  canUseAi: boolean;
}

/** Clave del proyecto de la ruta `/projects/:clave/...`, o `null` fuera de un proyecto. */
export function getRoutedProjectKey(pathname: string): string | null {
  const match = pathname.match(/^\/projects\/([^/]+)(?:\/|$)/);
  if (!match) return null;

  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

/**
 * Los permisos dentro de un proyecto archivado: los de un Viewer, salvo tres que siguen según
 * el rol real. Exportar/imprimir es consultar, archivar/recuperar es la acción que levanta
 * la restricción, y `isCollaborator` solo decide la navegación (sin crear eventos ni wireframes). `isOwner`, el nombre del rol, la gestión de la organización y los avisos del
 * plan no entran aquí: no son del proyecto y el hook los deja como están.
 */
export function applyArchivedProjectAccess<T extends ProjectScopedAccess>(access: T): T {
  return {
    ...access,
    ...getAccessPermissions('viewer'),
    canExport: access.canExport,
    canArchiveProject: access.canArchiveProject,
    // La navegación acotada depende del rol real, también en un archivado.
    isCollaborator: access.isCollaborator,
    isViewer: true,
    canManageCycleConfig: false,
    // Configuración se trata como a un Viewer: no se ofrece y la ruta redirige al panel.
    canAccessSettings: false,
    canMutateWorkspace: false,
    canUseAi: false,
  };
}
