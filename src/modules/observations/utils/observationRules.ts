import type { ObservationStatus } from '../types/contract';

/** Pasar a "Atendida" exige dejar una conclusión; el servidor también lo valida. */
export function requiresConclusion(status: ObservationStatus): boolean {
  return status === 'resolved';
}
