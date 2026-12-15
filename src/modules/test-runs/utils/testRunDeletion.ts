export function buildTestRunDeletionDetail(caseCount?: number | null): string {
  if (typeof caseCount === 'number' && Number.isFinite(caseCount) && caseCount > 0) {
    const results = caseCount === 1 ? 'el resultado de su caso de prueba' : `los resultados de sus ${caseCount} casos de prueba`;
    const verb = caseCount === 1 ? 'Se eliminará' : 'Se eliminarán';
    return `${verb} también ${results}. Esta acción no se puede deshacer.`;
  }
  return 'Se eliminarán también sus resultados. Esta acción no se puede deshacer.';
}
