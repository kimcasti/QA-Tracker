export type ExecutionReadOnlyBadge =
  | { label: 'UAT PÚBLICA ACTIVA'; color: 'processing' }
  | { label: 'FINALIZADA'; color: 'success' }
  | { label: 'SOLO LECTURA'; color: 'default' };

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
  if (input.hasActivePublicUatSession) return { label: 'UAT PÚBLICA ACTIVA', color: 'processing' };
  if (input.isFinal) return { label: 'FINALIZADA', color: 'success' };
  return { label: 'SOLO LECTURA', color: 'default' };
}

export const EXECUTIONS_EMPTY_CAN_PLAN =
  'Todavía no hay ejecuciones. Crea la primera con «Nueva planificación».';
export const EXECUTIONS_EMPTY_READ_ONLY =
  'Todavía no hay ejecuciones. Cuando el equipo de QA cree una, la verás aquí.';

/** Texto del estado vacío del historial: solo invita a crear a quien puede hacerlo. */
export function getExecutionsEmptyDescription(canRunTests: boolean): string {
  return canRunTests ? EXECUTIONS_EMPTY_CAN_PLAN : EXECUTIONS_EMPTY_READ_ONLY;
}
