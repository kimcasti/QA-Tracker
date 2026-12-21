import { tr } from '../../../i18n/format';

export type ExecutionReadOnlyBadge =
  | { label: string; color: 'processing' }
  | { label: string; color: 'success' }
  | { label: string; color: 'default' };

/**
 * Etiqueta de una ejecución que se abre en solo lectura. Dice la razón real:
 * una sesión UAT pública activa manda sobre todo lo demás (bloquea la edición interna),
 * después que la ejecución esté finalizada y, si no, que el rol no puede registrar resultados.
 * Devuelve null si la ejecución es editable.
 */
export function getExecutionReadOnlyBadge(input: {
  isReadOnly: boolean;
  isFinal: boolean;
  hasActivePublicUatSession: boolean;
}): ExecutionReadOnlyBadge | null {
  if (!input.isReadOnly) return null;
  if (input.hasActivePublicUatSession) return { label: tr('execution.access.badgePublicUat'), color: 'processing' };
  if (input.isFinal) return { label: tr('execution.access.badgeFinal'), color: 'success' };
  return { label: tr('execution.access.badgeReadOnly'), color: 'default' };
}

export const executionsEmptyCanPlan = () => tr('execution.access.emptyCanPlan');
export const executionsEmptyReadOnly = () => tr('execution.access.emptyReadOnly');

/** Texto del estado vacío del historial: solo invita a crear a quien puede hacerlo. */
export function getExecutionsEmptyDescription(canRunTests: boolean): string {
  return canRunTests ? executionsEmptyCanPlan() : executionsEmptyReadOnly();
}
