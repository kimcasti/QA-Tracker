import type { ObservationStatus } from '../types/contract';

/** Pasar a "Atendida" exige dejar una conclusión; el servidor también lo valida. */
export function requiresConclusion(status: ObservationStatus): boolean {
  return status === 'resolved';
}

/**
 * Qué bloque de conclusión muestra el detalle: la vigente si está atendida, o la última guardada
 * ("anterior") si se reabrió y el servidor la conservó.
 */
export function conclusionBlock(status: ObservationStatus, conclusion?: string): 'current' | 'previous' | null {
  if (status === 'resolved') return 'current';
  return conclusion?.trim() ? 'previous' : null;
}
