/**
 * Casos que NO están en la ejecución, entre los de sus funcionalidades. «Editar información»
 * parte de ahí para que las casillas y los contadores del paso Alcance reflejen los casos
 * reales de la ejecución y no todos los de la funcionalidad.
 */
export function computeEditExcludedTestCaseIds(
  testCases: ReadonlyArray<{ id: string; functionalityId: string }>,
  selectedFunctionalityIds: readonly string[],
  executionResults: ReadonlyArray<{ testCaseId: string }>,
): string[] {
  const selected = new Set(selectedFunctionalityIds);
  const inRun = new Set(executionResults.map(result => result.testCaseId));
  return testCases
    .filter(testCase => selected.has(testCase.functionalityId) && !inRun.has(testCase.id))
    .map(testCase => testCase.id);
}
