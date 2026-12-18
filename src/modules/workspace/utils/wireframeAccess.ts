/**
 * Permisos de wireframes y bocetos en «Acerca de»: rol, plan y proyecto no archivado.
 * Para los roles anteriores `canGenerate` equivale a `canUseAi` (plan + rol de gestión + no archivado).
 * Eliminar versiones no exige que el plan incluya IA, pero sí un proyecto no archivado.
 */
export function getWireframeAccess(input: {
  canGenerateWireframes: boolean;
  canUpdateWireframes: boolean;
  canDeleteWireframes: boolean;
  canGenerateWireframeBrief: boolean;
  canUseAiByPlan: boolean;
  isArchivedProject: boolean;
}) {
  const canGenerate = input.canGenerateWireframes && input.canUseAiByPlan && !input.isArchivedProject;
  return {
    canGenerate,
    canUpdate: canGenerate && input.canUpdateWireframes,
    canDelete: input.canDeleteWireframes && !input.isArchivedProject,
    canGenerateBrief: input.canGenerateWireframeBrief && input.canUseAiByPlan && !input.isArchivedProject,
  };
}
