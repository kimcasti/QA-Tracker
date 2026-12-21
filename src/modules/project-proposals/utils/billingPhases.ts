import type {
  Project,
  ProjectServiceBillingItem,
  ProjectServiceBillingMode,
  ProjectServiceBillingPhase,
  ProjectServiceBillingSupportReport,
} from '../../../types';

import { currentLocale, tr } from '../../../i18n/format';
import { DEFAULT_CURRENCY, normalizeCurrencyCode } from './currency';

export const BILLING_MODE_OPTIONS: Array<{ label: string; value: ProjectServiceBillingMode }> = [
  { get label() { return tr('project.proposals.billing_mode.monthly'); }, value: 'monthly' },
  { get label() { return tr('project.proposals.billing_mode.phase_total'); }, value: 'phase_total' },
  { get label() { return tr('project.proposals.billing_mode.one_time'); }, value: 'one_time' },
];

export function createPhaseId() {
  return `phase-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function createServiceId() {
  return `service-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function normalizeCurrencyValue(value: unknown) {
  const nextValue = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(nextValue) && nextValue > 0 ? nextValue : undefined;
}

export function normalizeServiceBillingItem(
  value?: Partial<ProjectServiceBillingItem> | null,
): ProjectServiceBillingItem {
  const supportReportValue = value?.supportReport as ProjectServiceBillingSupportReport | undefined;
  const supportReport = {
    title: String(supportReportValue?.title || '').trim() || undefined,
    summary: String(supportReportValue?.summary || '').trim() || undefined,
    referenceUrl: String(supportReportValue?.referenceUrl || '').trim() || undefined,
  };

  return {
    id: String(value?.id || createServiceId()),
    serviceName: String(value?.serviceName || '').trim(),
    relatedProcesses: Array.isArray(value?.relatedProcesses)
      ? value.relatedProcesses.map(item => String(item || '').trim()).filter(Boolean)
      : [],
    billingMode:
      value?.billingMode === 'phase_total' || value?.billingMode === 'one_time'
        ? value.billingMode
        : 'monthly',
    monthlyCost: normalizeCurrencyValue(value?.monthlyCost),
    totalCost: normalizeCurrencyValue(value?.totalCost),
    supportReport:
      supportReport.title || supportReport.summary || supportReport.referenceUrl
        ? supportReport
        : undefined,
  };
}

export function normalizeServiceBillingPhase(
  value?: Partial<ProjectServiceBillingPhase> | null,
): ProjectServiceBillingPhase {
  return {
    id: String(value?.id || createPhaseId()),
    phaseName: String(value?.phaseName || '').trim(),
    description: String(value?.description || '').trim() || undefined,
    services: Array.isArray(value?.services)
      ? value.services
          .map(item => normalizeServiceBillingItem(item))
          .filter(
            item =>
              item.serviceName ||
              item.relatedProcesses.length ||
              item.monthlyCost ||
              item.totalCost,
          )
      : [],
  };
}

export function normalizeProjectServiceBillingPhases(value?: Project['serviceBillingPhases']) {
  return Array.isArray(value)
    ? value
        .map(item => normalizeServiceBillingPhase(item))
        .filter(phase => phase.phaseName || phase.description || phase.services.length > 0)
    : [];
}

export function summarizeServiceBillingPhases(phases?: ProjectServiceBillingPhase[]) {
  const normalizedPhases = normalizeProjectServiceBillingPhases(phases);

  return normalizedPhases.reduce(
    (summary, phase) => {
      summary.phaseCount += 1;
      summary.serviceCount += phase.services.length;
      summary.monthlyCost += phase.services.reduce(
        (total, service) => total + (service.monthlyCost || 0),
        0,
      );
      summary.totalCost += phase.services.reduce(
        (total, service) => total + (service.totalCost || 0),
        0,
      );
      return summary;
    },
    {
      phaseCount: 0,
      serviceCount: 0,
      monthlyCost: 0,
      totalCost: 0,
    },
  );
}

export function formatCurrency(value?: number, currency = 'USD') {
  if (typeof value !== 'number' || Number.isNaN(value)) return '$0';

  const code = normalizeCurrencyCode(currency) || DEFAULT_CURRENCY;

  try {
    return new Intl.NumberFormat(currentLocale(), {
      style: 'currency',
      currency: code,
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    }).format(value);
  } catch {
    return `${code} ${value.toLocaleString(currentLocale())}`;
  }
}

/** Texto de la columna «Fases»: «Sin fases», «1 fase» o «N fases». */
export function formatPhaseCount(count: number) {
  if (count <= 0) return tr('project.proposals.phase_count_none');
  return tr('project.proposals.phase_count', { count });
}
