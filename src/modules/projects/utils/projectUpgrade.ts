import {
  GROWTH_PRICE_COP,
  formatGrowthPriceSentence,
  normalizeUsd,
} from '../../plans/utils/growthPrice';
import { tr } from '../../../i18n/format';

export const projectCreationRoleMessage = () => tr('admin.upgrade.creationRole');

export type OrganizationPlan = 'starter' | 'growth' | 'enterprise';

type ProjectUpgradeMessageInput = {
  organizationName?: string;
  currentCount: number;
  limit: number;
  /** Equivalente aproximado en dólares; sin dato (`null`/ausente) solo se menciona el precio en pesos. */
  upgradePriceMonthlyUsd?: number | null;
  messageVariant?: 'project-capacity' | 'ai-access' | 'user-capacity' | 'renewal';
  /** Para `user-capacity` y `renewal`: plan actual de la organización (por defecto starter; en `renewal`, growth). */
  currentPlan?: OrganizationPlan;
  /** Solo para `user-capacity`: plan que se pide (por defecto growth). */
  requestedPlan?: 'growth' | 'enterprise';
};

const PLAN_LABELS: Record<OrganizationPlan, string> = {
  starter: 'Starter',
  growth: 'Growth',
  enterprise: 'Enterprise',
};

function normalizeWhatsAppPhone(value?: string) {
  return String(value || '').replace(/\D/g, '');
}

function buildUrlWithContext(baseUrl: string, input: ProjectUpgradeMessageInput) {
  try {
    const url = new URL(baseUrl);
    url.searchParams.set('organization', input.organizationName || '');
    url.searchParams.set('currentCount', String(input.currentCount));
    url.searchParams.set('limit', String(input.limit));
    url.searchParams.set('plan', input.requestedPlan ?? 'growth');
    url.searchParams.set('priceMonthlyCop', String(GROWTH_PRICE_COP));
    const usd = normalizeUsd(input.upgradePriceMonthlyUsd);
    if (usd !== null) {
      url.searchParams.set('priceMonthlyUsd', String(usd));
    }
    return url.toString();
  } catch {
    return baseUrl;
  }
}

export function normalizeOrganizationPlan(plan?: string | null): OrganizationPlan {
  if (plan === 'growth' || plan === 'enterprise') {
    return plan;
  }

  return 'starter';
}

export function getEffectiveProjectCount({
  currentCount,
  visibleProjectsCount,
}: {
  currentCount?: number | null;
  visibleProjectsCount?: number;
}) {
  return Math.max(currentCount ?? 0, visibleProjectsCount ?? 0);
}

export function hasReachedProjectLimit({
  limit,
  currentCount,
  visibleProjectsCount,
}: {
  limit?: number | null;
  currentCount?: number | null;
  visibleProjectsCount?: number;
}) {
  if (typeof limit !== 'number') {
    return false;
  }

  return getEffectiveProjectCount({ currentCount, visibleProjectsCount }) >= limit;
}

export function getProjectLimitReachedMessage({
  currentCount,
  limit,
  upgradePriceMonthlyUsd,
}: ProjectUpgradeMessageInput) {
  return tr('admin.upgrade.limitReached', {
    limit,
    current: currentCount,
    price: formatGrowthPriceSentence(upgradePriceMonthlyUsd),
  });
}

export function buildProjectUpgradeWhatsAppMessage({
  organizationName,
  limit,
  upgradePriceMonthlyUsd,
  messageVariant = 'project-capacity',
  currentPlan,
  requestedPlan = 'growth',
}: ProjectUpgradeMessageInput) {
  const organizationSegment = organizationName ? tr('admin.upgrade.forOrg', { name: organizationName }) : '';
  const growthPrice = formatGrowthPriceSentence(upgradePriceMonthlyUsd);

  if (messageVariant === 'renewal') {
    const renewedPlan = PLAN_LABELS[currentPlan && currentPlan !== 'starter' ? currentPlan : 'growth'];
    const priceSegment = renewedPlan === 'Growth' ? tr('admin.upgrade.renewalPrice', { price: growthPrice }) : '';
    return tr('admin.upgrade.msgRenewal', { plan: renewedPlan, org: organizationSegment, price: priceSegment });
  }

  if (messageVariant === 'ai-access') {
    return tr('admin.upgrade.msgAi', { org: organizationSegment });
  }

  if (messageVariant === 'user-capacity') {
    const currentLabel = PLAN_LABELS[currentPlan ?? 'starter'];
    const target =
      requestedPlan === 'enterprise' ? 'Enterprise' : tr('admin.upgrade.growthOf', { price: growthPrice });
    return tr('admin.upgrade.msgUsers', { org: organizationSegment, current: currentLabel, target, limit });
  }

  return tr('admin.upgrade.msgProjects', { org: organizationSegment, price: growthPrice, limit });
}

type UpgradeContactTargets = {
  configuredUrl?: string;
  whatsAppPhone?: string;
};

/** Parte pura de `buildProjectUpgradeUrl`: recibe los destinos configurados en lugar de leer el entorno. */
export function buildUpgradeContactUrl(
  input: ProjectUpgradeMessageInput,
  { configuredUrl, whatsAppPhone }: UpgradeContactTargets,
) {
  if (configuredUrl) {
    return buildUrlWithContext(configuredUrl, input);
  }

  const phone = normalizeWhatsAppPhone(whatsAppPhone);
  const message = encodeURIComponent(buildProjectUpgradeWhatsAppMessage(input));

  if (phone) {
    return `https://wa.me/${phone}?text=${message}`;
  }

  return `https://api.whatsapp.com/send?text=${message}`;
}

export function buildProjectUpgradeUrl(input: ProjectUpgradeMessageInput) {
  return buildUpgradeContactUrl(input, {
    configuredUrl: import.meta.env.VITE_UPGRADE_CONTACT_URL || import.meta.env.VITE_RENEW_PLAN_URL,
    whatsAppPhone: import.meta.env.VITE_UPGRADE_WHATSAPP_PHONE,
  });
}

export function buildProjectUpgradeWhatsAppUrl(input: ProjectUpgradeMessageInput) {
  return buildProjectUpgradeUrl(input);
}
