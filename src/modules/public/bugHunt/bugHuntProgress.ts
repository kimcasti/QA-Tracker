import type { BugitoPose } from '../../../components/bugito/poses';
import { respawnPeriodLabel } from './bugHuntCopy';

export type HuntStageId =
  | 'cero'
  | 'inicio'
  | 'buen-ojo'
  | 'ninja'
  | 'cafecito'
  | 'casi'
  | 'ultimo'
  | 'completa';

/** Orden de las etapas a medida que sube el progreso. */
export const HUNT_STAGE_ORDER: readonly HuntStageId[] = [
  'cero',
  'inicio',
  'buen-ojo',
  'ninja',
  'cafecito',
  'casi',
  'ultimo',
  'completa',
];

export type HuntStage = { id: HuntStageId; pose: BugitoPose; message: string };

/**
 * Etapa de la cacería según lo atrapado. Los umbrales van por proporción porque el juego
 * móvil tiene menos bugs que el de escritorio.
 */
export function huntStage(fixed: number, total: number): HuntStage {
  const remaining = total - fixed;
  const ratio = total > 0 ? fixed / total : 0;

  if (fixed >= total && total > 0) {
    return { id: 'completa', pose: 'reconocimiento', message: '¡Lo logramos, detective!' };
  }
  if (remaining === 1) {
    return { id: 'ultimo', pose: 'pensando', message: '¡El último debe estar muy bien escondido!' };
  }
  if (remaining <= 3 && ratio >= 0.5) {
    return { id: 'casi', pose: 'sorpresa', message: `¡Solo nos quedan ${remaining}!` };
  }
  if (ratio >= 0.65) {
    return { id: 'cafecito', pose: 'cafe', message: '¡Esto merece un cafecito!' };
  }
  if (ratio >= 0.4) {
    return { id: 'ninja', pose: 'ninja', message: '¡Ningún bug se nos escapa!' };
  }
  if (ratio >= 0.2) {
    return { id: 'buen-ojo', pose: 'explorando', message: '¡Tienes buen ojo para el QA!' };
  }
  if (fixed >= 1) {
    const hidden = remaining === 1 ? 'queda 1 escondido' : `quedan ${remaining} escondidos`;
    return {
      id: 'inicio',
      pose: 'bienvenida',
      message: `¡Hola! Soy Bugito. Atrapaste el primero: ${hidden}. Date prisa: vuelven a los ${respawnPeriodLabel()}.`,
    };
  }
  return { id: 'cero', pose: 'explorando', message: '¡Comencemos la búsqueda!' };
}
