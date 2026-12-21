import type { PublicUatSessionStatus } from '../../../types';
import { currentLocale, tr } from '../../../i18n/format';

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Fecha sin hora ("2026-12-16") como día de calendario: no pasa por `Date`, que la leería
 * como medianoche UTC y en Colombia mostraría el día anterior.
 * Con hora (ISO completo) se formatea en la zona indicada o en la del navegador.
 */
export function formatPublicDate(
  value?: string | null,
  fallback?: string,
  timeZone?: string,
) {
  const missing = fallback ?? tr('execution.publicDisplay.notAvailable');
  if (!value) return missing;

  const dateOnly = DATE_ONLY.exec(value.trim());
  if (dateOnly) {
    const [, year, month, day] = dateOnly;
    const probe = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
    const isRealDay =
      probe.getUTCFullYear() === Number(year) &&
      probe.getUTCMonth() === Number(month) - 1 &&
      probe.getUTCDate() === Number(day);
    if (!isRealDay) return missing;
    return currentLocale() === 'en-US' ? `${month}/${day}/${year}` : `${day}/${month}/${year}`;
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return missing;

  return new Intl.DateTimeFormat(currentLocale(), {
    dateStyle: 'short',
    timeStyle: 'short',
    ...(timeZone ? { timeZone } : {}),
  }).format(date);
}

const SESSION_STATUS_KEYS: Record<PublicUatSessionStatus, string> = {
  draft: 'execution.publicDisplay.draft',
  active: 'execution.publicDisplay.active',
  completed: 'execution.publicDisplay.completed',
  expired: 'execution.publicDisplay.expired',
  revoked: 'execution.publicDisplay.revoked',
};

export function labelPublicUatSessionStatus(status?: string | null) {
  if (!status) return tr('execution.publicDisplay.noStatus');
  const key = SESSION_STATUS_KEYS[status as PublicUatSessionStatus];
  return key ? tr(key) : status;
}
