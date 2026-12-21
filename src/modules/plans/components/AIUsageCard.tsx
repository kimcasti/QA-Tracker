import { Card, Progress, Tag, Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { buildProjectUpgradeWhatsAppUrl } from '../../projects/utils/projectUpgrade';
import { useGrowthPricing } from '../hooks/useGrowthPricing';
import { qaPalette, softBorder, softSurface } from '../../../theme/palette';

const { Text, Title } = Typography;

type AIUsageCardProps = {
  organizationName?: string;
  contractedPlan: 'starter' | 'growth' | 'enterprise';
  effectivePlan: 'starter' | 'growth' | 'enterprise';
  aiUsage?: {
    usedThisMonth: number;
    limit?: number | null;
    remaining?: number | null;
    unlimited?: boolean;
    canUse?: boolean;
    nearLimit?: boolean;
    reachedLimit?: boolean;
  };
  onUpgradeClick?: () => void | Promise<void>;
  onViewPlansClick?: () => void | Promise<void>;
};

function getUsagePercent(used: number, limit?: number | null) {
  if (typeof limit !== 'number' || limit <= 0) {
    return 0;
  }

  return Math.min((used / limit) * 100, 100);
}

export function AIUsageCard({
  organizationName,
  contractedPlan,
  effectivePlan,
  aiUsage,
  onUpgradeClick,
  onViewPlansClick,
}: AIUsageCardProps) {
  const { t } = useTranslation();
  const { usd: upgradePriceMonthlyUsd } = useGrowthPricing();
  const used = Math.max(0, aiUsage?.usedThisMonth ?? 0);
  const limit = aiUsage?.limit ?? null;
  const remaining = aiUsage?.remaining ?? null;
  const isUnlimited = Boolean(aiUsage?.unlimited) || effectivePlan === 'enterprise';
  const percent = getUsagePercent(used, limit);
  const isNearLimit = Boolean(aiUsage?.nearLimit) && !aiUsage?.reachedLimit;
  const hasReachedLimit = Boolean(aiUsage?.reachedLimit);
  const upgradeUrl = buildProjectUpgradeWhatsAppUrl({
    organizationName,
    currentCount: typeof limit === 'number' ? Math.max(used, limit) : used,
    limit: typeof limit === 'number' ? limit : 0,
    upgradePriceMonthlyUsd,
  });

  if (effectivePlan === 'starter' && !isUnlimited && (limit ?? 0) <= 0) {
    return (
      <Card
        variant="borderless"
        className="qa-surface-card rounded-[28px]"
        styles={{ body: { padding: 20 } }}
      >
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
            <Text className="text-[11px] font-bold uppercase tracking-[0.2em] text-slate-400">
              {t('admin.plans.ai.eyebrow')}
            </Text>
            <Title level={4} className="!mb-0 !mt-1 !text-slate-900">
              {t('admin.plans.ai.availableInGrowthTitle')}
            </Title>
            </div>
            <Tag
              variant="filled"
              className="shrink-0 rounded-full px-3 py-1 font-semibold"
              style={{
                color: qaPalette.functionalityStatus.inProgress,
                backgroundColor: softSurface(qaPalette.functionalityStatus.inProgress),
              }}
            >
              {t('admin.plans.ai.availableInGrowth')}
            </Tag>
          </div>

          <Text className="text-sm leading-6 text-slate-500">
            {t('admin.plans.ai.growOnDescription')}
          </Text>

          <div
            className="rounded-[20px] border px-4 py-3.5"
            style={{
              borderColor: softBorder(qaPalette.primary),
              background: `linear-gradient(135deg, ${qaPalette.card} 0%, ${softSurface(qaPalette.primary)} 100%)`,
            }}
          >
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0">
                <Text className="block text-sm font-semibold text-slate-700">
                  {t('admin.plans.ai.activate')}
                </Text>
                <Text className="text-xs text-slate-500">
                  {t('admin.plans.ai.activateHint')}
                </Text>
              </div>
              <div className="flex flex-col gap-2">
                <a
                  href={onUpgradeClick ? undefined : upgradeUrl}
                  target={onUpgradeClick ? undefined : '_blank'}
                  rel={onUpgradeClick ? undefined : 'noreferrer'}
                  onClick={onUpgradeClick}
                  className="rounded-full bg-[#123F68] px-4 py-2 text-sm font-semibold text-white no-underline transition hover:bg-[#0F3558]"
                >
                  {t('admin.plans.upgradeToGrowth')}
                </a>
                {onViewPlansClick ? (
                  <button
                    type="button"
                    onClick={onViewPlansClick}
                    className="rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                  >
                    {t('admin.plans.viewPlans')}
                  </button>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </Card>
    );
  }

  const toneColor = hasReachedLimit
    ? qaPalette.functionalityStatus.failed
    : isNearLimit
      ? qaPalette.functionalityStatus.inProgress
      : qaPalette.functionalityStatus.completed;

  return (
    <Card
      variant="borderless"
      className="qa-surface-card rounded-[28px]"
      styles={{ body: { padding: 20 } }}
    >
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <Text className="text-[11px] font-bold uppercase tracking-[0.2em] text-slate-400">
              {t('admin.plans.ai.eyebrow')}
            </Text>
            <Title level={4} className="!mb-0 !mt-1 !text-slate-900">
              {isUnlimited
                ? t('admin.plans.ai.unlimitedTitle')
                : t('admin.plans.ai.usedOfRequests', { used, limit: limit ?? 0 })}
            </Title>
          </div>
          <Tag
            variant="filled"
            className="shrink-0 rounded-full px-3 py-1 font-semibold"
            style={{
              color: toneColor,
              backgroundColor: softSurface(toneColor),
            }}
          >
            {isUnlimited
              ? 'Enterprise'
              : hasReachedLimit
                ? t('admin.plans.usage.reached')
                : isNearLimit
                  ? t('admin.plans.usage.nearLimit')
                  : t('admin.plans.usage.available')}
          </Tag>
        </div>

        {!isUnlimited ? (
          <div
            className="rounded-[22px] border p-4"
            style={{
              borderColor: softBorder(toneColor),
              background: `linear-gradient(135deg, ${qaPalette.card} 0%, ${softSurface(toneColor)} 100%)`,
            }}
          >
            <div className="flex flex-col gap-3">
              <div className="flex items-end justify-between gap-3">
                <div className="min-w-0">
                  <Title level={3} className="!mb-0 !text-slate-900">
                    {used}
                    <Text className="ml-1 text-lg font-medium text-slate-400">/ {limit ?? 0}</Text>
                  </Title>
                  <Text className="text-sm text-slate-500">
                    {remaining === 1
                      ? t('admin.plans.ai.oneLeft')
                      : typeof remaining === 'number'
                        ? t('admin.plans.ai.manyLeft', { count: remaining })
                        : t('admin.plans.ai.monthlyQuota')}
                  </Text>
                </div>
                <Text
                  className="shrink-0 whitespace-nowrap text-sm font-semibold"
                  style={{ color: toneColor }}
                >
                  {Math.round(percent)}%
                </Text>
              </div>

              <Progress
                percent={percent}
                showInfo={false}
                strokeColor={toneColor}
                railColor={softSurface(qaPalette.border)}
              />
            </div>
          </div>
        ) : (
          <div
            className="rounded-[22px] border p-4"
            style={{
              borderColor: softBorder(qaPalette.functionalityStatus.completed),
              background: `linear-gradient(135deg, ${qaPalette.card} 0%, ${softSurface(qaPalette.functionalityStatus.completed)} 100%)`,
            }}
          >
            <Text className="text-sm leading-6 text-slate-600">
              {t('admin.plans.ai.unlimitedBody')}
            </Text>
          </div>
        )}

        {contractedPlan !== effectivePlan ? (
          <Text className="text-xs font-medium text-slate-500">
            {t('admin.plans.contractedVsApplied', { contracted: contractedPlan, effective: effectivePlan })}
          </Text>
        ) : null}
      </div>
    </Card>
  );
}
