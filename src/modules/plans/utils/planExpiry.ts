/**
 * Aviso de vencimiento de un plan de pago. Solo informa: el plan no cambia por sí solo
 * al vencer, el Owner recibe el aviso y el equipo de QA Tracker decide.
 */
import { formatDate, tr } from '../../../i18n/format';

export type PlanExpiryNotice = 'none' | 'expiring' | 'expired';

export const PLAN_EXPIRY_WARNING_DAYS = 7;

type PlanExpiryInput = {
  plan?: string | null;
  planStatus?: string | null;
  planExpiresAt?: string | null;
  now?: Date;
};

const DAY_MS = 24 * 60 * 60 * 1000;

/** Día de calendario local de la fecha de vencimiento; `null` si no es válida. */
export function parsePlanExpiryDay(value?: string | null): Date | null {
  const text = String(value ?? '').trim();
  if (!text) return null;

  // Una fecha sola (`YYYY-MM-DD`) es un día de calendario: no se desplaza por la zona horaria.
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  const parsed = dateOnly
    ? new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]))
    : new Date(text);
  if (Number.isNaN(parsed.getTime())) return null;

  return new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
}

/** Días de calendario local hasta el vencimiento: 0 es hoy, negativo es ya vencido. */
export function getPlanExpiryDaysLeft(planExpiresAt?: string | null, now: Date = new Date()) {
  const expiryDay = parsePlanExpiryDay(planExpiresAt);
  if (!expiryDay) return null;

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((expiryDay.getTime() - today.getTime()) / DAY_MS);
}

export function resolvePlanExpiryNotice({
  plan,
  planStatus,
  planExpiresAt,
  now = new Date(),
}: PlanExpiryInput): PlanExpiryNotice {
  if (plan !== 'growth' && plan !== 'enterprise') return 'none';
  if (planStatus !== 'active') return 'none';

  const daysLeft = getPlanExpiryDaysLeft(planExpiresAt, now);
  if (daysLeft === null) return 'none';
  if (daysLeft < 0) return 'expired';
  return daysLeft <= PLAN_EXPIRY_WARNING_DAYS ? 'expiring' : 'none';
}

/** `2026-12-23` o ISO -> `23/12/2026`; `null` si no es válida. */
export function formatPlanExpiryDate(value?: string | null) {
  const day = parsePlanExpiryDay(value);
  if (!day) return null;

  return formatDate(day, 'short');
}

/** «vence hoy», «vence mañana» o «vence el 23/12/2026». */
export function describePlanExpiryWhen(daysLeft: number, dateLabel: string | null) {
  if (daysLeft === 0) return tr('admin.planExpiry.expiresToday');
  if (daysLeft === 1) return tr('admin.planExpiry.expiresTomorrow');
  return dateLabel
    ? tr('admin.planExpiry.expiresOn', { date: dateLabel })
    : tr('admin.planExpiry.expiresIn', { count: daysLeft });
}

/** Etiqueta corta para listas: «Vence en 3 días», «Vence hoy», «Vencido el 17/12/2026». */
export function formatPlanExpiryTag(daysLeft: number, dateLabel: string | null) {
  if (daysLeft < 0) {
    return dateLabel ? tr('admin.planExpiry.tagExpiredOn', { date: dateLabel }) : tr('admin.planExpiry.tagExpired');
  }
  if (daysLeft === 0) return tr('admin.planExpiry.tagToday');
  if (daysLeft === 1) return tr('admin.planExpiry.tagTomorrow');
  return tr('admin.planExpiry.tagIn', { count: daysLeft });
}
