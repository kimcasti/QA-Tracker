import { Alert, Card, Progress, Skeleton, Space, Tag, Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { tr } from '../../../i18n/format';
import { qaPalette, softBorder, softSurface } from '../../../theme/palette';

const { Text, Title } = Typography;

export type PlanUsageMetric = {
  key: string;
  label: string;
  current: number;
  limit: number | null;
};

type PlanUsageCardProps = {
  planLabel: string;
  metrics: PlanUsageMetric[];
  loading?: boolean;
  className?: string;
};

type UsageTone = 'normal' | 'warning' | 'danger';

function getUsagePercent(metric: PlanUsageMetric) {
  if (metric.limit === null || metric.limit <= 0) {
    return 0;
  }

  return Math.min((metric.current / metric.limit) * 100, 100);
}

function getUsageTone(percent: number): UsageTone {
  if (percent >= 100) return 'danger';
  if (percent >= 70) return 'warning';
  return 'normal';
}

function getToneColor(tone: UsageTone) {
  if (tone === 'danger') return qaPalette.functionalityStatus.failed;
  if (tone === 'warning') return qaPalette.functionalityStatus.inProgress;
  return qaPalette.functionalityStatus.completed;
}

function getOverLimit(metric: PlanUsageMetric) {
  if (metric.limit === null) return 0;
  return Math.max(metric.current - metric.limit, 0);
}

function buildWarningMessage(metric: PlanUsageMetric, percent: number) {
  if (metric.limit === null) return null;

  const remaining = Math.max(metric.limit - metric.current, 0);
  const nounKey = ['projects', 'users', 'features', 'testCases'].includes(metric.key) ? metric.key : 'other';
  const noun = {
    singular: tr(`admin.plans.noun.${nounKey}.singular`),
    plural: tr(`admin.plans.noun.${nounKey}.plural`),
  };
  const overLimit = getOverLimit(metric);

  if (metric.key === 'projects' && overLimit > 0) {
    return tr('admin.plans.usage.projectsOverStarter', { current: metric.current, limit: metric.limit });
  }

  if (remaining === 0) {
    return tr('admin.plans.usage.limitReachedOf', { noun: noun.plural });
  }

  if (remaining === 1) {
    return tr('admin.plans.usage.oneLeft', { noun: noun.singular, label: metric.label });
  }

  if (percent >= 80) {
    return tr('admin.plans.usage.nearLimitOf', { label: metric.label.toLowerCase() });
  }

  return null;
}

export function PlanUsageCard({
  planLabel,
  metrics,
  loading = false,
  className = '',
}: PlanUsageCardProps) {
  const { t } = useTranslation();
  const projectMetric = metrics.find(metric => metric.key === 'projects');
  const projectsOverLimit = projectMetric ? getOverLimit(projectMetric) : 0;
  const warnings = metrics
    .map(metric => {
      const percent = getUsagePercent(metric);
      return {
        key: metric.key,
        tone: getUsageTone(percent),
        message: buildWarningMessage(metric, percent),
      };
    })
    .filter(item => Boolean(item.message) && item.tone !== 'normal');

  return (
    <Card
      variant="borderless"
      className={`qa-surface-card rounded-[28px] ${className}`.trim()}
      styles={{ body: { padding: 16 } }}
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <Text className="text-[11px] font-bold uppercase tracking-[0.2em] text-slate-400">
              {t('admin.plans.usage.currentPlan')}
            </Text>
            <div className="mt-1 flex items-center gap-3">
              <Title level={4} className="!mb-0 !text-slate-900">
                {projectsOverLimit > 0
                  ? t('admin.plans.usage.limitReachedTitle')
                  : t('admin.plans.usage.consumption', { plan: planLabel })}
              </Title>
              <Tag
                variant="filled"
                className="rounded-full px-3 py-1 font-semibold"
                style={{
                  color: qaPalette.primary,
                  backgroundColor: softSurface(qaPalette.primary),
                }}
              >
                {planLabel}
              </Tag>
            </div>
            <Text className="mt-1 block text-sm text-slate-500">
              {projectMetric?.limit !== null && projectsOverLimit > 0
                ? t('admin.plans.usage.projectsOverStarter', {
                    current: projectMetric?.current,
                    limit: projectMetric?.limit,
                  })
                : t('admin.plans.usage.monitor')}
            </Text>
          </div>
        </div>

        {warnings.length > 0 ? (
          <div className="flex flex-col gap-3">
            {warnings.slice(0, 2).map(item => (
              <Alert
                key={item.key}
                showIcon
                type={item.tone === 'danger' ? 'error' : 'warning'}
                title={item.message}
                className="rounded-2xl"
              />
            ))}
          </div>
        ) : null}

        {loading ? (
          <Skeleton active paragraph={{ rows: 6 }} />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {metrics.map(metric => {
              const percent = getUsagePercent(metric);
              const tone = getUsageTone(percent);
              const toneColor = getToneColor(tone);
              const isUnlimited = metric.limit === null;
              const overLimit = getOverLimit(metric);
              const isProjectsMetric = metric.key === 'projects';
              const remaining = Math.max((metric.limit || 0) - metric.current, 0);

              return (
                <div
                  key={metric.key}
                  className="rounded-[22px] border p-3.5"
                  style={{
                    borderColor: softBorder(toneColor),
                    background: `linear-gradient(135deg, ${qaPalette.card} 0%, ${softSurface(toneColor)} 100%)`,
                  }}
                >
                  <div className="flex flex-col gap-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <Text className="text-sm font-semibold text-slate-700">{metric.label}</Text>
                        <div className="mt-2">
                          <Title level={4} className="!mb-0 !text-slate-900">
                            {isUnlimited
                              ? t('admin.plans.usage.usedUnlimited', { current: metric.current })
                              : t(
                                  isProjectsMetric
                                    ? 'admin.plans.usage.usedOfProjects'
                                    : 'admin.plans.usage.usedOf',
                                  { current: metric.current, limit: metric.limit },
                                )}
                          </Title>
                        </div>
                      </div>

                      <Tag
                        variant="filled"
                        className="rounded-full px-3 py-1 font-semibold"
                        style={{
                          color: toneColor,
                          backgroundColor: softSurface(toneColor),
                        }}
                      >
                        {isUnlimited
                          ? t('admin.plans.usage.noLimit')
                          : percent >= 100
                            ? t('admin.plans.usage.reached')
                            : percent >= 70
                              ? t('admin.plans.usage.nearLimit')
                              : t('admin.plans.usage.available')}
                      </Tag>
                    </div>

                    <Progress
                      percent={isUnlimited ? 100 : percent}
                      showInfo={false}
                      strokeColor={toneColor}
                      railColor={softSurface(qaPalette.border)}
                    />

                    <Space size={[8, 8]} wrap>
                      <Text className="text-xs text-slate-500">
                        {isUnlimited
                          ? t('admin.plans.usage.noVisibleLimit')
                          : isProjectsMetric && overLimit > 0
                            ? t('admin.plans.usage.overLimit', { count: overLimit })
                            : t('admin.plans.usage.availableCount', { count: remaining })}
                      </Text>
                    </Space>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Card>
  );
}
