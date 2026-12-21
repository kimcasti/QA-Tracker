import { Skeleton } from 'antd';
import { useTranslation } from 'react-i18next';
import type { PlanUsageMetric } from './PlanUsageCard';

type MonthlyUsage = {
  usedThisMonth: number;
  limit?: number | null;
  remaining?: number | null;
  unlimited?: boolean;
  canUse?: boolean;
  nearLimit?: boolean;
  reachedLimit?: boolean;
};

type PlanUsageStripProps = {
  metrics?: PlanUsageMetric[];
  loading?: boolean;
  effectivePlan: 'starter' | 'growth' | 'enterprise';
  aiUsage?: MonthlyUsage;
  exportUsage?: MonthlyUsage;
};

type MeterTone = 'normal' | 'warning' | 'danger';

type Meter = {
  key: string;
  label: string;
  current: number;
  limit: number | null;
  unlimited: boolean;
  unavailable: boolean;
  tone: MeterTone;
  fromQuota: boolean;
};

/** Porcentaje a partir del cual se avisa (el mismo que usan las tarjetas completas). */
export const PLAN_USAGE_WARNING_PERCENT = 80;

function getPercent(current: number, limit: number | null) {
  if (limit === null || limit <= 0) {
    return 0;
  }

  return Math.min((current / limit) * 100, 100);
}

function getTone(percent: number, flags?: { nearLimit?: boolean; reachedLimit?: boolean }): MeterTone {
  if (flags?.reachedLimit || percent >= 100) return 'danger';
  if (flags?.nearLimit || percent >= PLAN_USAGE_WARNING_PERCENT) return 'warning';
  return 'normal';
}

/** Indica si una métrica del plan está en o por encima de su umbral de aviso. */
export function isPlanMetricNearLimit(metric: PlanUsageMetric) {
  return getPercent(metric.current, metric.limit) >= PLAN_USAGE_WARNING_PERCENT;
}

function buildMonthlyMeter(
  key: string,
  label: string,
  usage: MonthlyUsage | undefined,
  effectivePlan: PlanUsageStripProps['effectivePlan'],
): Meter {
  const used = Math.max(0, usage?.usedThisMonth ?? 0);
  const limit = typeof usage?.limit === 'number' ? usage.limit : null;
  const unlimited = Boolean(usage?.unlimited) || effectivePlan === 'enterprise';
  const unavailable = !unlimited && (!usage || usage.canUse === false) && (limit ?? 0) <= 0;
  const percent = getPercent(used, limit);

  return {
    key,
    label,
    current: used,
    limit,
    unlimited,
    unavailable,
    tone: unlimited || unavailable ? 'normal' : getTone(percent, usage),
    fromQuota: true,
  };
}

const FILL_CLASS: Record<MeterTone, string> = {
  normal: 'bg-qa-success',
  warning: 'bg-qa-warning',
  danger: 'bg-qa-danger',
};

export function PlanUsageStrip({
  metrics = [],
  loading = false,
  effectivePlan,
  aiUsage,
  exportUsage,
}: PlanUsageStripProps) {
  const { t } = useTranslation();
  const planMeters: Meter[] = metrics.map(metric => ({
    key: metric.key,
    label: metric.label,
    current: metric.current,
    limit: metric.limit,
    unlimited: metric.limit === null,
    unavailable: false,
    tone: getTone(getPercent(metric.current, metric.limit)),
    fromQuota: false,
  }));
  const meters: Meter[] = [
    ...planMeters,
    buildMonthlyMeter('ai', t('admin.plans.strip.aiRequests'), aiUsage, effectivePlan),
    buildMonthlyMeter('exports', t('admin.plans.strip.exports'), exportUsage, effectivePlan),
  ];

  return (
    <div className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3 xl:grid-cols-6">
      {meters.map(meter => {
        const isLoading = loading && !meter.fromQuota;
        const percent = getPercent(meter.current, meter.limit);
        const showBar = !meter.unlimited && !meter.unavailable && meter.limit !== null;
        const valueText = meter.unlimited
          ? t('admin.plans.strip.noLimit')
          : meter.unavailable
            ? t('admin.plans.strip.notIncluded')
            : `${meter.current} / ${meter.limit ?? 0}`;

        return (
          <div key={meter.key} className="min-w-0">
            <div className="truncate text-xs text-qa-secondary">{meter.label}</div>
            {isLoading ? (
              <Skeleton.Input active size="small" className="!mt-1 !h-5 !w-16 !min-w-0" />
            ) : (
              <>
                <div className="mt-0.5 text-sm font-semibold text-qa-text">{valueText}</div>
                {showBar ? (
                  <div
                    role="progressbar"
                    aria-label={t('admin.plans.strip.progressLabel', {
                      label: meter.label,
                      current: meter.current,
                      limit: meter.limit,
                    })}
                    aria-valuemin={0}
                    aria-valuemax={meter.limit ?? 0}
                    aria-valuenow={Math.min(meter.current, meter.limit ?? 0)}
                    className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-qa-bg"
                  >
                    <div
                      className={`h-full rounded-full ${FILL_CLASS[meter.tone]}`}
                      style={{ width: `${percent}%` }}
                    />
                  </div>
                ) : null}
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}
