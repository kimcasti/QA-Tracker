import { Button, Tag, Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { qaPalette, softSurface } from '../../../theme/palette';
import { AIUsageCard } from './AIUsageCard';
import { ExportUsageCard } from './ExportUsageCard';
import { PlanBillingBanner } from './PlanBillingBanner';
import { PlanUsageCard, type PlanUsageMetric } from './PlanUsageCard';
import { PlanUsageStrip, isPlanMetricNearLimit } from './PlanUsageStrip';

const { Text, Title } = Typography;

type OrganizationPlan = 'starter' | 'growth' | 'enterprise';

type PlanCenterSectionProps = {
  variant?: 'full' | 'compact';
  title?: string;
  description?: string;
  planLabel?: string;
  metrics?: PlanUsageMetric[];
  metricsLoading?: boolean;
  organizationName?: string;
  contractedPlan: OrganizationPlan;
  effectivePlan: OrganizationPlan;
  billing?: {
    planStatus: 'active' | 'past_due' | 'canceled';
    planExpiresAt: string | null;
    gracePeriodEndsAt: string | null;
    inGracePeriod?: boolean;
    downgradedToStarter?: boolean;
  };
  aiUsage?: {
    usedThisMonth: number;
    limit?: number | null;
    remaining?: number | null;
    unlimited?: boolean;
    canUse?: boolean;
    nearLimit?: boolean;
    reachedLimit?: boolean;
  };
  exportUsage?: {
    usedThisMonth: number;
    limit?: number | null;
    remaining?: number | null;
    unlimited?: boolean;
    canUse?: boolean;
    nearLimit?: boolean;
    reachedLimit?: boolean;
  };
  onViewPlans?: () => void;
  onUpgradeAi?: () => void | Promise<void>;
  onUpgradeExport?: () => void | Promise<void>;
  onRenewPlan?: () => void | Promise<void>;
  /** `false` cuando la pantalla pinta el aviso de plan por su cuenta, en otra posición. */
  showBillingBanner?: boolean;
};

export function PlanCenterSection({
  variant = 'full',
  title,
  description,
  planLabel,
  metrics,
  metricsLoading = false,
  organizationName,
  contractedPlan,
  effectivePlan,
  billing,
  aiUsage,
  exportUsage,
  onViewPlans,
  onUpgradeAi,
  onUpgradeExport,
  onRenewPlan,
  showBillingBanner = true,
}: PlanCenterSectionProps) {
  const { t } = useTranslation();
  title ??= t('admin.plans.center.title');
  description ??= t('admin.plans.center.description');
  const hideViewPlansButton = billing?.planStatus === 'past_due' && Boolean(billing?.inGracePeriod);

  if (variant === 'compact') {
    const showAiCard = Boolean(
      aiUsage?.nearLimit || aiUsage?.reachedLimit || aiUsage?.canUse === false,
    );
    const showExportCard = Boolean(
      exportUsage?.nearLimit || exportUsage?.reachedLimit || exportUsage?.canUse === false,
    );
    const showPlanUsageCard = Boolean(
      metrics && planLabel && metrics.some(isPlanMetricNearLimit),
    );

    return (
      <section className="space-y-4 rounded-3xl border border-qa-border bg-qa-card p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <h2 className="m-0 text-base font-semibold text-qa-text">{title}</h2>
            {planLabel ? (
              <Tag
                variant="filled"
                className="m-0 rounded-full px-3 py-0.5 font-semibold"
                style={{
                  color: qaPalette.primary,
                  backgroundColor: softSurface(qaPalette.primary),
                }}
              >
                {planLabel}
              </Tag>
            ) : null}
          </div>

          {onViewPlans && !hideViewPlansButton ? (
            <Button
              className="!h-11 w-full rounded-2xl px-5 font-semibold sm:!h-10 sm:w-auto"
              onClick={onViewPlans}
            >
              {t('admin.plans.center.comparePlans')}
            </Button>
          ) : null}
        </div>

        {showBillingBanner ? (
          <PlanBillingBanner
            organizationName={organizationName}
            contractedPlan={contractedPlan}
            effectivePlan={effectivePlan}
            billing={billing}
            onRenewClick={onRenewPlan}
          />
        ) : null}

        <PlanUsageStrip
          metrics={metrics}
          loading={metricsLoading}
          effectivePlan={effectivePlan}
          aiUsage={aiUsage}
          exportUsage={exportUsage}
        />

        {showPlanUsageCard && metrics && planLabel ? (
          <PlanUsageCard planLabel={planLabel} metrics={metrics} loading={metricsLoading} />
        ) : null}

        {showAiCard || showExportCard ? (
          <div className="grid gap-4 xl:grid-cols-2">
            {showAiCard ? (
              <AIUsageCard
                organizationName={organizationName}
                contractedPlan={contractedPlan}
                effectivePlan={effectivePlan}
                aiUsage={aiUsage}
                onUpgradeClick={onUpgradeAi}
                onViewPlansClick={onViewPlans}
              />
            ) : null}

            {showExportCard ? (
              <ExportUsageCard
                organizationName={organizationName}
                contractedPlan={contractedPlan}
                effectivePlan={effectivePlan}
                exportUsage={exportUsage}
                onUpgradeClick={onUpgradeExport}
                onViewPlansClick={onViewPlans}
              />
            ) : null}
          </div>
        ) : null}
      </section>
    );
  }

  return (
    <section className="space-y-4 rounded-[32px] border border-slate-200/70 bg-[linear-gradient(180deg,rgba(248,250,252,0.86)_0%,rgba(255,255,255,0.96)_100%)] p-4 shadow-[0_24px_70px_rgba(15,23,42,0.06)] sm:p-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-3xl">
          <Text className="text-[11px] font-bold uppercase tracking-[0.24em] text-slate-400">
            {t('admin.plans.center.eyebrow')}
          </Text>
          <Title level={3} className="!mb-1 !mt-2 !text-slate-900">
            {title}
          </Title>
          <Text className="text-sm leading-6 text-slate-500">{description}</Text>
        </div>

        {onViewPlans && !hideViewPlansButton ? (
          <Button className="rounded-2xl px-5 font-semibold" onClick={onViewPlans}>
            {t('admin.plans.center.comparePlans')}
          </Button>
        ) : null}
      </div>

      {showBillingBanner ? (
        <PlanBillingBanner
          organizationName={organizationName}
          contractedPlan={contractedPlan}
          effectivePlan={effectivePlan}
          billing={billing}
          onRenewClick={onRenewPlan}
        />
      ) : null}

      {metrics && planLabel ? (
        <PlanUsageCard planLabel={planLabel} metrics={metrics} loading={metricsLoading} />
      ) : null}

      <div className="grid gap-4 xl:grid-cols-2">
        <AIUsageCard
          organizationName={organizationName}
          contractedPlan={contractedPlan}
          effectivePlan={effectivePlan}
          aiUsage={aiUsage}
          onUpgradeClick={onUpgradeAi}
          onViewPlansClick={onViewPlans}
        />

        <ExportUsageCard
          organizationName={organizationName}
          contractedPlan={contractedPlan}
          effectivePlan={effectivePlan}
          exportUsage={exportUsage}
          onUpgradeClick={onUpgradeExport}
          onViewPlansClick={onViewPlans}
        />
      </div>
    </section>
  );
}
