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

const NO_AI_NOTE = 'Puedes ver y descargar lo generado; para generar necesitas un rol con permisos y un plan con IA.';

export function buildWireframesGuideSteps({ canUseAi }: { canUseAi: boolean }): WireframesGuideStep[] {
  const welcome =
    'Aquí conviertes lo que sabes del proyecto en un brief, bocetos y wireframes. El orden importa: cada paso se apoya en el anterior. Todo parte del contexto del proyecto: cuanto más completo, mejores bocetos.';
  return [
    {
      key: 'bienvenida',
      target: null,
      title: 'Te enseño el camino',
      description: canUseAi ? welcome : `${welcome} ${NO_AI_NOTE}`,
      animated: true,
    },
    ...(canUseAi
      ? [
          {
            key: 'contexto',
            target: 'about-context',
            title: 'Antes de empezar: completa el contexto',
            description:
              'El brief, los bocetos y los wireframes se generan a partir del contexto del proyecto: el objetivo, los requisitos básicos, las reglas de negocio y la librería de diseño, entre otros. Cuanto más completo y claro esté, más fieles serán las pantallas; si falta información, la IA tendrá que suponer. Te recomiendo revisarlo en la pestaña «Contexto» antes de generar.',
            animated: false,
          },
        ]
      : []),
    {
      key: 'analisis',
      target: 'ai-analysis',
      title: 'Primero, el análisis (opcional)',
      description:
        '«Generar análisis» revisa los riesgos, los vacíos y las recomendaciones del proyecto. Es opcional: si existe, la IA lo usa para que el brief salga más completo.',
      animated: false,
    },
    {
      key: 'brief',
      target: 'ai-brief',
      title: 'Ahora, el brief',
      description: 'El brief es la base de los bocetos y de los wireframes. Genéralo antes de pasar a las pantallas.',
      animated: false,
    },
    {
      key: 'sistema-de-diseno',
      target: 'sketch-design-system',
      title: 'Librería de diseño (opcional)',
      description: 'La librería se define en el Contexto del proyecto y se aplica al generar. Si no hay ninguna, se usa un estilo neutro.',
      animated: false,
    },
    {
      key: 'generar-bocetos',
      target: 'sketch-generate',
      title: 'Genera los bocetos',
      description:
        'Crea una pantalla por módulo a partir del brief. Si ya hay bocetos, regenerar crea una versión nueva y cuenta como un uso de IA.',
      animated: false,
    },
    {
      key: 'anadir-pantallas',
      target: 'sketch-expand',
      title: 'Añade pantallas',
      description:
        'Suma pantallas o módulos nuevos sin rehacer las que ya tienes. Los módulos pendientes aparecen como atajos.',
      animated: false,
    },
    {
      key: 'exportar',
      target: 'sketch-export',
      title: 'Llévalos a Figma',
      description:
        '«Descargar todo (SVG)» baja el archivo. «Copiar para Figma» se pega en el lienzo. «Copiar con Auto Layout» requiere el plugin «QA Tracker · Bocetos» en Figma de escritorio. ¿Aún no tienes el plugin? Los pasos para instalarlo están en el manual «Wireframes con IA».',
      animated: false,
    },
    {
      key: 'stitch',
      target: 'stitch-generate',
      title: 'Alternativa con imágenes',
      description:
        'Genera un flujo lo-fi con imágenes. Envía el brief a Stitch (Google): no incluyas datos personales ni confidenciales.',
      animated: false,
    },
    {
      key: 'cierre',
      target: null,
      title: '¡Listo!',
      description: '¡Listo! Puedes volver a abrir esta guía cuando quieras con «Guía paso a paso».',
      animated: true,
    },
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
  return `${index + 1} de ${total}`;
}
