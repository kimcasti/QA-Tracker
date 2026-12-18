import { useEffect, useState } from 'react';
import { BugitoFigure } from '../bugito/BugitoFigure';
import type { BugitoPose } from '../bugito/poses';

export type AiGeneratingMode = 'analysis' | 'brief' | 'sketch-generate' | 'sketch-expand';

export interface AiGeneratingBugitoProps {
  mode: AiGeneratingMode;
  /** Alto de Bugito en píxeles CSS. */
  size?: number;
  /** Pose de Bugito; por defecto, la propia del modo. */
  pose?: BugitoPose;
  /** Solo en el brief: si el proyecto tiene librería de diseño, una frase lo menciona. */
  hasDesignSystem?: boolean;
  className?: string;
}

// El tiempo máximo sale del servidor: cada proveedor de IA aborta a los 60 s (`AI_PROVIDER_TIMEOUT_MS`, api/src/api/ai/services/ai.ts);
// el cliente no fija otro límite para el análisis ni el brief. Los bocetos usan 150 s (`SKETCH_GENERATION_TIMEOUT_MS`).
const STATUS: Record<AiGeneratingMode, string> = {
  analysis: 'Analizando el proyecto… suele tardar menos de un minuto.',
  brief: 'Generando el brief… suele tardar menos de un minuto.',
  'sketch-generate': 'Generando bocetos… puede tardar hasta dos minutos.',
  'sketch-expand': 'Generando bocetos… puede tardar hasta dos minutos.',
};

const DEFAULT_POSE: Record<AiGeneratingMode, BugitoPose> = {
  analysis: 'pensando',
  brief: 'disenador',
  'sketch-generate': 'disenador',
  'sketch-expand': 'disenador',
};

function phrasesFor(mode: AiGeneratingMode, hasDesignSystem: boolean): string[] {
  switch (mode) {
    case 'analysis':
      return ['Leyendo el contexto del proyecto…', 'Buscando riesgos y vacíos…', 'Preparando recomendaciones…'];
    case 'brief':
      return ['Leyendo el contexto y el análisis…', 'Ordenando módulos y pantallas…', hasDesignSystem ? 'Aplicando la librería de diseño…' : 'Redactando el brief…'];
    case 'sketch-expand':
      return ['Revisando las pantallas que ya tienes…', 'Dibujando las pantallas nuevas…', 'Uniendo el menú…'];
    default:
      return ['Leyendo el brief…', 'Dibujando las pantallas…', 'Ordenando el menú…', 'Repasando los textos…'];
  }
}

const ROTATE_MS = 4000;

function prefersReducedMotion(): boolean {
  try {
    return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

const BAR_CSS = `
@keyframes qa-sketch-gen-slide { from { transform: translateX(-100%); } to { transform: translateX(250%); } }
.qa-sketch-gen-bar { animation: qa-sketch-gen-slide 1.6s ease-in-out infinite; }
@media (prefers-reduced-motion: reduce) { .qa-sketch-gen-bar { animation: none; transform: translateX(80%); } }
`;

/** Estado de carga con Bugito mientras la IA genera el análisis, el brief o los bocetos. */
export function AiGeneratingBugito({ mode, size = 120, pose, hasDesignSystem = false, className }: AiGeneratingBugitoProps) {
  const [reduced] = useState(prefersReducedMotion);
  const [index, setIndex] = useState(0);
  const phrases = phrasesFor(mode, hasDesignSystem);

  useEffect(() => {
    if (reduced) return undefined;
    const timer = window.setInterval(() => setIndex(current => current + 1), ROTATE_MS);
    return () => window.clearInterval(timer);
  }, [reduced]);

  const phrase = phrases[reduced ? 0 : index % phrases.length];

  return (
    <div data-testid={mode.startsWith('sketch') ? 'sketch-generating' : 'ai-generating'} className={`flex min-w-0 flex-col items-center gap-2 text-center${className ? ` ${className}` : ''}`}>
      <style>{BAR_CSS}</style>
      <BugitoFigure pose={pose ?? DEFAULT_POSE[mode]} size={size} animated={!reduced} />
      <p role="status" className="m-0 max-w-full text-qa-secondary [overflow-wrap:anywhere]">{STATUS[mode]}</p>
      <p aria-hidden="true" className="m-0 min-h-6 max-w-full text-sm font-medium text-qa-primary [overflow-wrap:anywhere]">{phrase}</p>
      <div aria-hidden="true" className="h-1 w-full max-w-60 overflow-hidden rounded-full bg-qa-accent-soft">
        <div className="qa-sketch-gen-bar h-full w-2/5 rounded-full bg-qa-accent" />
      </div>
    </div>
  );
}
