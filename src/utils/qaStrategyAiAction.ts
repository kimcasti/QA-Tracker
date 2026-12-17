/** Decisión del botón «Analizar candidatos con IA» de Estrategia QA (lógica pura, sin llamar a la IA). */

export type CandidateAnalysisDecision =
  | 'busy'
  | 'no-project'
  | 'open-result'
  | 'no-functionalities'
  | 'blocked-by-plan'
  | 'confirm';

export function decideCandidateAnalysisAction(input: {
  hasProject: boolean;
  visibleCount: number;
  /** Plan con IA, consultas disponibles y rol permitido. */
  canUseAi: boolean;
  hasResult: boolean;
  isLoading: boolean;
}): CandidateAnalysisDecision {
  if (input.isLoading) return 'busy';
  if (!input.hasProject) return 'no-project';
  // Reabrir un resultado ya obtenido no gasta consultas.
  if (input.hasResult) return 'open-result';
  if (input.visibleCount === 0) return 'no-functionalities';
  if (!input.canUseAi) return 'blocked-by-plan';
  return 'confirm';
}

export function buildCandidateAnalysisConfirmation(visibleCount: number): string {
  const target = visibleCount === 1 ? 'la funcionalidad visible' : `las ${visibleCount} funcionalidades visibles`;
  return `Se usará 1 consulta de IA de tu plan para analizar ${target}.`;
}
