import { tr } from '../../../i18n/format';
import type { IaSectionKey } from '../iaSections';

/** Un paso de la guía. Sin `target` el paso se muestra centrado (bienvenida y cierre). */
export interface WireframesGuideStep {
  key: string;
  /** Valor del atributo `data-tour` del elemento al que apunta; `null` si no apunta a nada. */
  target: string | null;
  title: string;
  description: string;
  /** Muestra a Bugito con movimiento (solo bienvenida y cierre). */
  animated: boolean;
}

/** Secciones plegables que intervienen en la guía: se despliegan en memoria mientras dura. */
export const GUIDE_SECTIONS_TO_EXPAND: readonly IaSectionKey[] = ['insights', 'sketches', 'wireframes'];

const guideText = (key: string, suffix: 'title' | 'description') => tr(`project.about.guide.${key}.${suffix}`);

export function buildWireframesGuideSteps({ canUseAi }: { canUseAi: boolean }): WireframesGuideStep[] {
  const welcome = guideText('welcome', 'description');
  const step = (key: string, target: string | null, textKey: string, animated = false): WireframesGuideStep => ({
    key,
    target,
    title: guideText(textKey, 'title'),
    description: guideText(textKey, 'description'),
    animated,
  });
  return [
    {
      ...step('bienvenida', null, 'welcome', true),
      description: canUseAi ? welcome : `${welcome} ${tr('project.about.guide.no_ai_note')}`,
    },
    ...(canUseAi ? [step('contexto', 'about-context', 'context')] : []),
    step('analisis', 'ai-analysis', 'analysis'),
    step('brief', 'ai-brief', 'brief'),
    step('sistema-de-diseno', 'sketch-design-system', 'design_system'),
    step('generar-bocetos', 'sketch-generate', 'generate_sketches'),
    step('anadir-pantallas', 'sketch-expand', 'add_screens'),
    step('exportar', 'sketch-export', 'export'),
    step('stitch', 'stitch-generate', 'stitch'),
    step('cierre', null, 'closing', true),
  ];
}

/** Conserva bienvenida, cierre y los pasos cuyo objetivo existe (según `hasTarget`). */
export function filterGuideSteps(
  steps: readonly WireframesGuideStep[],
  hasTarget: (target: string) => boolean,
): WireframesGuideStep[] {
  return steps.filter(step => step.target === null || hasTarget(step.target));
}

/** Contador «N de M» (índice base 0). */
export function guideStepCounter(index: number, total: number): string {
  return tr('project.about.guide.counter', { current: index + 1, total });
}
