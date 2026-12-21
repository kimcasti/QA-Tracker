import { tr } from '../i18n/format';
export type CycleStatus = 'FINALIZADA' | 'EN_PROGRESO';

/** Nombre y color de etiqueta del estado de un ciclo; los mismos que la columna Estado. */
export function getCycleStatusPresentation(status?: string | null): {
  label: string;
  color: 'green' | 'blue';
} {
  return status === 'FINALIZADA'
    ? { label: tr('reports.common.completed'), color: 'green' }
    : { label: tr('reports.common.inProgress'), color: 'blue' };
}
