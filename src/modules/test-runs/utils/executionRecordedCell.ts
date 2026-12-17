import { TestResult } from '../../../types';

export type ExecutionRecordedCell =
  | { kind: 'none' }
  | { kind: 'unsaved' }
  | { kind: 'legacy' }
  | { kind: 'recorded'; executedAt: string; executedByName: string | null };

type RecordedFields = {
  result: TestResult;
  executedAt?: string | null;
  executedByName?: string | null;
};

/**
 * Qué muestra la columna «Registrado» de un caso.
 * - none: el caso no está ejecutado.
 * - unsaved: la persona cambió el resultado en pantalla y aún no se guardó; la fecha del
 *   servidor sería la del resultado anterior.
 * - legacy: ejecutado antes de que el servidor registrara fecha y autor.
 * - recorded: fecha (y autor, si se conoce) puestos por el servidor.
 */
export function resolveExecutionRecordedCell(
  current: RecordedFields,
  synced?: Pick<RecordedFields, 'result'> | null,
): ExecutionRecordedCell {
  if (current.result === TestResult.NOT_EXECUTED) return { kind: 'none' };
  if (!synced || synced.result !== current.result) return { kind: 'unsaved' };
  if (!current.executedAt) return { kind: 'legacy' };
  return {
    kind: 'recorded',
    executedAt: current.executedAt,
    executedByName: current.executedByName?.trim() || null,
  };
}
