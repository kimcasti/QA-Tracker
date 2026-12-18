import type { PublicUatSessionStatus } from '../../../types';

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Fecha sin hora ("2026-12-16") como día de calendario: no pasa por `Date`, que la leería
 * como medianoche UTC y en Colombia mostraría el día anterior.
 * Con hora (ISO completo) se formatea en la zona indicada o en la del navegador.
 */
export function formatPublicDate(
  value?: string | null,
  fallback = 'No disponible',
  timeZone?: string,
) {
  if (!value) return fallback;

  const dateOnly = DATE_ONLY.exec(value.trim());
  if (dateOnly) {
    const [, year, month, day] = dateOnly;
    const probe = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
    const isRealDay =
      probe.getUTCFullYear() === Number(year) &&
      probe.getUTCMonth() === Number(month) - 1 &&
      probe.getUTCDate() === Number(day);
    return isRealDay ? `${day}/${month}/${year}` : fallback;
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return fallback;

  return new Intl.DateTimeFormat('es-CO', {
    dateStyle: 'short',
    timeStyle: 'short',
    ...(timeZone ? { timeZone } : {}),
  }).format(date);
}

const SESSION_STATUS_LABELS: Record<PublicUatSessionStatus, string> = {
  draft: 'Borrador',
  active: 'Activa',
  completed: 'Completada',
  expired: 'Expirada',
  revoked: 'Revocada',
};

export function labelPublicUatSessionStatus(status?: string | null) {
  if (!status) return 'Sin estado';
  return SESSION_STATUS_LABELS[status as PublicUatSessionStatus] ?? status;
}
