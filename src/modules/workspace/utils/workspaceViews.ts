import { COLLABORATOR_ROLES } from './accessPermissions';

/** Vistas del espacio de trabajo de un proyecto (`/projects/:clave/:vista`). */
export type WorkspaceViewKey =
  | 'dashboard'
  | 'functionalities'
  | 'qa_planning'
  | 'storymap'
  | 'canvas'
  | 'observations'
  | 'testing'
  | 'plans'
  | 'regression_cycles'
  | 'smoke_cycles'
  | 'reports'
  | 'config'
  | 'about';

/** Developer y Designer solo ven estas vistas; el resto responde 403 en la API. */
export const COLLABORATOR_VIEWS: readonly WorkspaceViewKey[] = ['about', 'plans', 'canvas'];

/** Vista de entrada de los colaboradores y de los demás roles. */
const COLLABORATOR_ENTRY_VIEW: WorkspaceViewKey = 'about';
const DEFAULT_ENTRY_VIEW: WorkspaceViewKey = 'dashboard';

export function isCollaboratorRole(roleCode?: string | null): boolean {
  return COLLABORATOR_ROLES.includes(String(roleCode || ''));
}

/** Vista a la que se entra al abrir un proyecto. */
export function getEntryWorkspaceView(roleCode?: string | null): WorkspaceViewKey {
  return isCollaboratorRole(roleCode) ? COLLABORATOR_ENTRY_VIEW : DEFAULT_ENTRY_VIEW;
}

/** `null` = sin restricción por rol (todas las vistas, como hasta ahora). */
export function getAllowedWorkspaceViews(roleCode?: string | null): readonly WorkspaceViewKey[] | null {
  return isCollaboratorRole(roleCode) ? COLLABORATOR_VIEWS : null;
}

export function isWorkspaceViewAllowed(roleCode: string | null | undefined, view: WorkspaceViewKey): boolean {
  const allowed = getAllowedWorkspaceViews(roleCode);
  return allowed === null || allowed.includes(view);
}

export type WorkspaceViewResolution =
  /** Se monta la vista. */
  | { kind: 'show'; view: WorkspaceViewKey }
  /** No se monta nada: se redirige a otra vista del mismo proyecto. */
  | { kind: 'redirect'; view: WorkspaceViewKey }
  /** Escena que no existe (el llamador conserva su comportamiento de siempre). */
  | { kind: 'unknown' };

/**
 * Decide qué hacer con la vista que resuelve la ruta (`SCENE_TO_WORKSPACE_VIEW[escena]`, `undefined`
 * si la escena no existe). Un colaborador nunca monta una vista prohibida, ni una escena desconocida:
 * va a la de entrada. Los demás roles no cambian.
 */
export function resolveWorkspaceView(
  roleCode: string | null | undefined,
  mappedView: WorkspaceViewKey | undefined,
): WorkspaceViewResolution {
  if (isCollaboratorRole(roleCode)) {
    if (mappedView && isWorkspaceViewAllowed(roleCode, mappedView)) return { kind: 'show', view: mappedView };
    return { kind: 'redirect', view: COLLABORATOR_ENTRY_VIEW };
  }
  return mappedView ? { kind: 'show', view: mappedView } : { kind: 'unknown' };
}
