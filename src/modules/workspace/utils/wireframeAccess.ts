/** Aviso para quien puede generar wireframes pero no el brief (Designer). */
export const DESIGNER_BRIEF_HINT = 'Pide a un Owner o QA Lead que genere el brief del proyecto.';

/**
 * Permisos de wireframes y bocetos en «Acerca de»: rol, plan y proyecto no archivado.
 * Para los roles anteriores `canGenerate` equivale a `canUseAi` (plan + rol de gestión + no archivado).
 */
export function getWireframeAccess(input: {
  canGenerateWireframes: boolean;
  canUpdateWireframes: boolean;
  canUseAiByPlan: boolean;
  isArchivedProject: boolean;
}) {
  const canGenerate = input.canGenerateWireframes && input.canUseAiByPlan && !input.isArchivedProject;
  return { canGenerate, canUpdate: canGenerate && input.canUpdateWireframes };
}
