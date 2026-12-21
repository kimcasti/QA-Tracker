import { DeliveryUnitStatus } from '../../../types';

/**
 * El estado de la unidad lo fija el usuario a mano; este aviso solo señala cuando
 * contradice el avance real de sus funcionalidades. No modifica ningún dato.
 */
export function getDeliveryUnitStatusMismatch(
  status: DeliveryUnitStatus | string | undefined,
  progressPercent: number,
  totalFunctionalities: number,
): string | null {
  if (!totalFunctionalities || totalFunctionalities <= 0) return null;
  if (status === DeliveryUnitStatus.PAUSED || status === DeliveryUnitStatus.CANCELLED) return null;

  const progress = Math.round(Number(progressPercent) || 0);

  if (status === DeliveryUnitStatus.COMPLETED && progress < 100) {
    return `La unidad está marcada como Completada, pero solo el ${progress} % de sus funcionalidades está completado.`;
  }
  if (status === DeliveryUnitStatus.PLANNED && progress > 0 && progress < 100) {
    return `La unidad sigue como Planeada, pero ya tiene un ${progress} % de funcionalidades completadas.`;
  }
  if (
    progress >= 100 &&
    (status === DeliveryUnitStatus.PLANNED || status === DeliveryUnitStatus.IN_PROGRESS)
  ) {
    return 'Todas sus funcionalidades están completadas; puedes marcar la unidad como Completada.';
  }
  return null;
}

export function getDeliveryUnitProgressPercent(completed: number, total: number): number {
  return total > 0 ? Math.round((completed / total) * 100) : 0;
}
