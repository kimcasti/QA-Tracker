// Opciones de dibujo de una versión de bocetos a partir de lo que la persona eligió en la barra «Vista». PURO.
import type { SketchVersion } from '../../../services/sketchWireframeService';
import type { SketchDrawOptions } from './sketchLayout';

export type SketchStyleChoice = 'library' | 'sketch';

/** La vista elegida para toda la sección. */
export type SketchView = { showComponents: boolean; sketchStyle: SketchStyleChoice };

export const DEFAULT_SKETCH_VIEW: SketchView = { showComponents: true, sketchStyle: 'library' };

/**
 * `style: 'library'` solo si la versión se generó con una librería Y la vista lo pide; sin librería siempre es a mano alzada.
 * `library` es la de la versión (la piel del dibujo limpio) y no aplica sin librería.
 */
export function versionDrawOptions(version: Pick<SketchVersion, 'designSystem'>, view: SketchView): Required<Pick<SketchDrawOptions, 'annotations' | 'style'>> & Pick<SketchDrawOptions, 'library'> {
  const { designSystem } = version;
  return {
    annotations: view.showComponents,
    style: designSystem && view.sketchStyle === 'library' ? 'library' : 'sketch',
    library: designSystem?.library,
  };
}
