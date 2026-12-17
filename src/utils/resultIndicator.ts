import { TestResult } from '../types';

export type ResultIndicatorIcon = 'check' | 'close' | 'pause' | 'clock';

export interface ResultIndicator {
  icon: ResultIndicatorIcon;
  /** Clases de color del círculo, las mismas que usa el selector de resultado. */
  className: string;
  /** Texto accesible: el resultado tal cual. */
  label: string;
}

/** Decide cómo se pinta el círculo de la columna EJECUTADO según el resultado. */
export function getResultIndicator(result: TestResult | string | null | undefined): ResultIndicator {
  switch (result) {
    case TestResult.PASSED:
      return { icon: 'check', className: 'bg-emerald-100 text-emerald-600', label: TestResult.PASSED };
    case TestResult.FAILED:
      return { icon: 'close', className: 'bg-red-100 text-red-600', label: TestResult.FAILED };
    case TestResult.BLOCKED:
      return { icon: 'pause', className: 'bg-amber-100 text-amber-600', label: TestResult.BLOCKED };
    default:
      return { icon: 'clock', className: 'bg-qa-bg text-qa-muted', label: TestResult.NOT_EXECUTED };
  }
}
