import type { OrganizationTeamRoleCode } from '../types/model';
import { tr } from '../../../i18n/format';

/** Roles que piden proyectos asignados en la invitación (el resto ve todos los de la organización). */
const PROJECT_ASSIGNED_ROLE_CODES: readonly string[] = ['manager', 'viewer'];

export function roleRequiresProjectAssignment(code?: string | null): boolean {
  return PROJECT_ASSIGNED_ROLE_CODES.includes(String(code || ''));
}

/** Descripciones que se muestran al elegir un rol de colaborador (invitación y cambio de rol). */
export const COLLABORATOR_ROLE_DESCRIPTIONS: Partial<Record<OrganizationTeamRoleCode, string>> = {
  get developer() {
    return tr('admin.teamRoles.developer');
  },
  get designer() {
    return tr('admin.teamRoles.designer');
  },
};

export function getRoleDescription(code?: string | null): string | null {
  const key = String(code || '') as OrganizationTeamRoleCode;
  return Object.prototype.hasOwnProperty.call(COLLABORATOR_ROLE_DESCRIPTIONS, key)
    ? COLLABORATOR_ROLE_DESCRIPTIONS[key] ?? null
    : null;
}

/** Aviso de la invitación para los roles con acceso a todos los proyectos. */
export const allProjectsAccessNote = () => tr('admin.teamRoles.allProjectsNote');

/** Aviso de la invitación para los roles con proyectos asignados. */
export const assignedProjectsNote = () => tr('admin.teamRoles.assignedProjectsNote');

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
