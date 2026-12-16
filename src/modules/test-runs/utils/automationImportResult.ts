import { AutomationResultStatus, TestResult } from '../../../types';

/**
 * Resultado de ejecución que corresponde a un estado de automatización.
 * Omitida y «Sin datos» no son un resultado: el caso queda como No ejecutado.
 */
export function mapAutomationResultToExecutionResult(status: AutomationResultStatus): TestResult {
  switch (status) {
    case AutomationResultStatus.PASSED:
      return TestResult.PASSED;
    case AutomationResultStatus.FAILED:
      return TestResult.FAILED;
    case AutomationResultStatus.SKIPPED:
    case AutomationResultStatus.UNKNOWN:
    default:
      return TestResult.NOT_EXECUTED;
  }
}

/**
 * Resultado que queda en un caso al importar un informe. Un informe sin
 * resultado (omitido o sin datos) no pisa uno ya registrado, por ejemplo un
 * «Aprobado» puesto a mano.
 */
export function resolveImportedExecutionResult(
  status: AutomationResultStatus,
  currentResult: TestResult,
): TestResult {
  const mapped = mapAutomationResultToExecutionResult(status);
  return mapped === TestResult.NOT_EXECUTED ? currentResult : mapped;
}
