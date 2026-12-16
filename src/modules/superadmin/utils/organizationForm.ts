import dayjs, { type Dayjs } from 'dayjs';
import type { SuperadminOrganizationSummary } from '../types/model';

export type OrganizationPlan = 'starter' | 'growth' | 'enterprise';
export type OrganizationPaymentMethod =
  | 'manual_transfer'
  | 'nequi'
  | 'whatsapp'
  | 'wompi'
  | 'mercadopago'
  | 'other';

export type OrganizationFormValues = {
  plan: OrganizationPlan;
  status: 'active' | 'inactive';
  planStatus: 'active' | 'past_due' | 'canceled';
  planExpiresAt: Dayjs | null;
  gracePeriodEndsAt: Dayjs | null;
  aiLimit: number | null;
  exportLimitMonthly: number | null;
  contactNumber: string;
  billingNotes: string;
  paymentMethod: OrganizationPaymentMethod | null;
  externalReference: string;
};

export type OrganizationFormOverrides = Partial<
  Pick<
    OrganizationFormValues,
    | 'plan'
    | 'status'
    | 'planStatus'
    | 'planExpiresAt'
    | 'gracePeriodEndsAt'
    | 'paymentMethod'
    | 'externalReference'
  >
>;

/** Valores iniciales del formulario de organización: los de la organización con los `overrides` encima. */
export function buildOrganizationFormValues(
  organization: SuperadminOrganizationSummary,
  overrides?: OrganizationFormOverrides | null,
): OrganizationFormValues {
  return {
    plan: overrides?.plan || organization.plan || 'starter',
    status: overrides?.status || organization.status || 'active',
    planStatus: overrides?.planStatus || organization.planStatus || 'active',
    planExpiresAt:
      typeof overrides?.planExpiresAt !== 'undefined'
        ? overrides.planExpiresAt
        : organization.planExpiresAt
          ? dayjs(organization.planExpiresAt)
          : null,
    gracePeriodEndsAt:
      typeof overrides?.gracePeriodEndsAt !== 'undefined'
        ? overrides.gracePeriodEndsAt
        : organization.gracePeriodEndsAt
          ? dayjs(organization.gracePeriodEndsAt)
          : null,
    aiLimit: typeof organization.aiLimit === 'number' ? organization.aiLimit : null,
    exportLimitMonthly:
      typeof organization.exportLimitMonthly === 'number' ? organization.exportLimitMonthly : null,
    contactNumber: organization.contactNumber || '',
    billingNotes: organization.billingNotes || '',
    paymentMethod:
      typeof overrides?.paymentMethod !== 'undefined' ? overrides.paymentMethod : null,
    externalReference: overrides?.externalReference || '',
  };
}

const planRank: Record<string, number> = { starter: 0, growth: 1, enterprise: 2 };

/** El plan guardado cubre el solicitado si es igual o superior (starter < growth < enterprise). */
export function planSatisfiesRequest(savedPlan: unknown, requestedPlan: unknown): boolean {
  if (typeof savedPlan !== 'string' || typeof requestedPlan !== 'string') return false;
  if (!Object.prototype.hasOwnProperty.call(planRank, savedPlan)) return false;
  if (!Object.prototype.hasOwnProperty.call(planRank, requestedPlan)) return false;
  return planRank[savedPlan] >= planRank[requestedPlan];
}
