import { TestResult } from '../types';
import { tr } from '../i18n/format';
import { labelTestResult } from '../i18n/labels';

export type ResultIndicatorIcon = 'check' | 'close' | 'pause' | 'clock';

export interface ResultIndicator {
  icon: ResultIndicatorIcon;
  /** Clases de color del círculo, las mismas que usa el selector de resultado. */
  className: string;
  /** Texto accesible: la etiqueta del resultado en el idioma activo. */
  label: string;
}

/** Decide cómo se pinta el círculo de la columna EJECUTADO según el resultado. */
export function getResultIndicator(result: TestResult | string | null | undefined): ResultIndicator {
  switch (result) {
    case TestResult.PASSED:
      return { icon: 'check', className: 'bg-emerald-100 text-emerald-600', label: labelTestResult(TestResult.PASSED, tr) };
    case TestResult.FAILED:
      return { icon: 'close', className: 'bg-red-100 text-red-600', label: labelTestResult(TestResult.FAILED, tr) };
    case TestResult.BLOCKED:
      return { icon: 'pause', className: 'bg-amber-100 text-amber-600', label: labelTestResult(TestResult.BLOCKED, tr) };
    default:
      return { icon: 'clock', className: 'bg-qa-bg text-qa-muted', label: labelTestResult(TestResult.NOT_EXECUTED, tr) };
  }
}
