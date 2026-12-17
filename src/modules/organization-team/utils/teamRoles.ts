import type { OrganizationTeamRoleCode } from '../types/model';

/** Roles que piden proyectos asignados en la invitación (el resto ve todos los de la organización). */
const PROJECT_ASSIGNED_ROLE_CODES: readonly string[] = ['manager', 'viewer'];

export function roleRequiresProjectAssignment(code?: string | null): boolean {
  return PROJECT_ASSIGNED_ROLE_CODES.includes(String(code || ''));
}

/** Descripciones que se muestran al elegir un rol de colaborador (invitación y cambio de rol). */
export const COLLABORATOR_ROLE_DESCRIPTIONS: Partial<Record<OrganizationTeamRoleCode, string>> = {
  developer:
    'Consulta el contexto, los wireframes y el canvas de los proyectos de la organización. Puede consultar y programar eventos desde cada proyecto.',
  designer:
    'Consulta el contexto y el canvas de los proyectos de la organización. Puede crear y generar wireframes, además de programar eventos desde cada proyecto.',
};

export function getRoleDescription(code?: string | null): string | null {
  const key = String(code || '') as OrganizationTeamRoleCode;
  return Object.prototype.hasOwnProperty.call(COLLABORATOR_ROLE_DESCRIPTIONS, key)
    ? COLLABORATOR_ROLE_DESCRIPTIONS[key] ?? null
    : null;
}

/** Aviso de la invitación para los roles con acceso a todos los proyectos. */
export const ALL_PROJECTS_ACCESS_NOTE =
  'Owner, QA Lead, QA Engineer, Developer y Designer mantienen acceso según su rol organizacional.';

/** Aviso de la invitación para los roles con proyectos asignados. */
export const ASSIGNED_PROJECTS_NOTE =
  'Manager y Viewer requieren al menos un proyecto asignado desde la invitacion.';

/**
 * Roles que cuentan como miembros con acceso a un proyecto: los que ven todos (`owner`, `qa-lead`,
 * `qa-engineer`, `developer`, `designer`) o, en Manager y Viewer, los asignados a ese proyecto.
 */
export function memberHasProjectAccess(
  member: { role?: { code?: string } | null; workspaceProjectDocumentIds?: string[] },
  projectDocumentId: string,
): boolean {
  const code = member.role?.code;
  if (['owner', 'qa-lead', 'qa-engineer', 'developer', 'designer'].includes(String(code))) return true;
  if (roleRequiresProjectAssignment(code)) {
    return member.workspaceProjectDocumentIds?.includes(projectDocumentId) || false;
  }
  return false;
}
