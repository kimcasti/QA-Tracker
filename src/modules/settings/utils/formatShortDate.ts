import { formatDate } from '../../../i18n/format';

/** Fecha numérica corta (05/01/2026 en español, 01/05/2026 en inglés) según el idioma activo. */
export function formatShortDate(value: string): string {
  return formatDate(value, 'short');
}
