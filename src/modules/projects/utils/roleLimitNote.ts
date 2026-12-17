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
      tag: 'Acceso acotado',
      text: `Tu rol ${roleName} puede abrir todos los proyectos de la organización y consultar su contexto, ${
        isDesigner ? 'el canvas y el calendario, además de crear wireframes' : 'los wireframes, el canvas y el calendario'
      }. No puede crear ni editar proyectos.`,
    };
  }
  if (isViewer) {
    return { tag: 'Solo lectura', text: 'Tu rol Viewer puede consultar proyectos y métricas, pero no crear ni editar.' };
  }
  if (activeRoleCode && !canEditProject) {
    return {
      tag: 'Edición limitada',
      text: 'Tu rol puede abrir los proyectos y trabajar en ellos, pero la configuración del proyecto la edita el Owner o el QA Lead.',
    };
  }
  return null;
}
