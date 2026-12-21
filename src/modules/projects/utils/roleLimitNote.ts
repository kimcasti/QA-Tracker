import { tr } from '../../../i18n/format';

export type RoleLimitNote = { tag: string; text: string };

/**
 * Nota de la lista de proyectos para quien puede abrirlos pero no editarlos. Mientras el rol carga
 * (`activeRoleCode` vacío) no se muestra nada. Los textos de Viewer y del resto son los de siempre.
 */
export function getRoleLimitNote(input: {
  isCollaborator: boolean;
  isViewer: boolean;
  activeRoleCode?: string | null;
  activeRoleName?: string | null;
  canEditProject: boolean;
}): RoleLimitNote | null {
  const { isCollaborator, isViewer, activeRoleCode, activeRoleName, canEditProject } = input;

  if (isCollaborator) {
    const isDesigner = activeRoleCode === 'designer';
    const roleName = activeRoleName || (isDesigner ? 'Designer' : 'Developer');
    return {
      tag: tr('admin.roleNote.limitedTag'),
      text: tr(isDesigner ? 'admin.roleNote.designer' : 'admin.roleNote.developer', { role: roleName }),
    };
  }
  if (isViewer) {
    return { tag: tr('admin.roleNote.viewerTag'), text: tr('admin.roleNote.viewer') };
  }
  if (activeRoleCode && !canEditProject) {
    return {
      tag: tr('admin.roleNote.editLimitedTag'),
      text: tr('admin.roleNote.editLimited'),
    };
  }
  return null;
}
