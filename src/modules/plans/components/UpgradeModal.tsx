import {
  ArrowRightOutlined,
  CheckCircleFilled,
  CrownOutlined,
  LineChartOutlined,
  MessageOutlined,
  RocketOutlined,
  SafetyCertificateOutlined,
} from '@ant-design/icons';
import { Button, Modal, Tag, Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { BugitoFigure } from '../../../components/bugito/BugitoFigure';
import { qaPalette, softSurface } from '../../../theme/palette';
import { formatGrowthPriceLabel } from '../utils/growthPrice';
import { GrowthUsdApprox } from './GrowthUsdApprox';

const { Text, Title, Paragraph } = Typography;

type UpgradeModalProps = {
  open: boolean;
  onClose: () => void;
  organizationName?: string;
  currentPlan: 'starter' | 'growth' | 'enterprise';
  title?: string;
  description?: string;
  onUpgradeGrowth?: () => void | Promise<void>;
  onContactEnterprise?: () => void | Promise<void>;
  /** Oculta el cuadro «Siguiente paso recomendado» (empuja a Growth) cuando ya no aplica. */
  hideGrowthRecommendation?: boolean;
};

/** Los textos son claves de i18n: se resuelven con `t(...)` al pintar. */
const planCards = [
  {
    key: 'starter',
    name: 'Starter',
    badge: 'admin.upgradeModal.badge.starter',
    icon: <LineChartOutlined style={{ color: qaPalette.primary, fontSize: 18 }} />,
    points: [
      'admin.upgradeModal.starter.p1',
      'admin.upgradeModal.starter.p2',
      'admin.upgradeModal.starter.p3',
    ],
  },
  {
    key: 'growth',
    name: 'Growth',
    badge: 'admin.upgradeModal.badge.growth',
    icon: <RocketOutlined style={{ color: qaPalette.accent, fontSize: 18 }} />,
    points: [
      'admin.upgradeModal.growth.p1',
      'admin.upgradeModal.growth.p2',
      'admin.upgradeModal.growth.p3',
    ],
  },
  {
    key: 'enterprise',
    name: 'Enterprise',
    badge: 'admin.upgradeModal.badge.enterprise',
    icon: <CrownOutlined style={{ color: '#D97706', fontSize: 18 }} />,
    points: [
      'admin.upgradeModal.enterprise.p1',
      'admin.upgradeModal.enterprise.p2',
      'admin.upgradeModal.enterprise.p3',
    ],
  },
] as const;

function formatPlanLabel(plan: 'starter' | 'growth' | 'enterprise') {
  if (plan === 'growth') return 'Growth';
  if (plan === 'enterprise') return 'Enterprise';
  return 'Starter';
}

export function UpgradeModal({
  open,
  onClose,
  organizationName,
  currentPlan,
  title,
  description,
  onUpgradeGrowth,
  onContactEnterprise,
  hideGrowthRecommendation = false,
}: UpgradeModalProps) {
  const { t } = useTranslation();
  title ??= t('admin.upgradeModal.title');
  description ??= t('admin.upgradeModal.description');

  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={null}
      width={1120}
      destroyOnHidden
      title={null}
    >
      <div className="space-y-6">
        <div className="rounded-[28px] border border-slate-200/80 bg-linear-135 from-qa-primary/8 via-qa-card to-qa-accent/10 p-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="flex items-start gap-5">
              <div className="hidden shrink-0 sm:block">
                <BugitoFigure pose="despliegue" size={104} />
              </div>
              <div className="max-w-2xl">
                <Tag
                  variant="filled"
                  className="m-0 rounded-full px-3 py-1 text-[11px] font-black uppercase tracking-[0.16em]"
                  style={{
                    color: qaPalette.primary,
                    backgroundColor: softSurface(qaPalette.primary),
                  }}
                >
                  {t('admin.upgradeModal.tag')}
                </Tag>
                <Title level={3} className="!mb-2 !mt-4 !text-slate-950">
                  {title}
                </Title>
                <Paragraph className="!mb-0 max-w-2xl text-sm leading-7 text-slate-600">
                  {description}
                </Paragraph>
              </div>
            </div>

            <div className="rounded-[22px] border border-white/80 bg-white/90 px-4 py-4 shadow-sm lg:min-w-[200px] lg:shrink-0">
              <Text className="block whitespace-nowrap text-[11px] font-bold uppercase tracking-[0.18em] text-slate-400">
                {t('admin.upgradeModal.organization')}
              </Text>
              <Title level={5} className="!mb-0 !mt-2 !text-slate-900">
                {organizationName || t('admin.upgradeModal.yourOrganization')}
              </Title>
              <Text className="mt-2 block text-sm text-slate-500">
                {t('admin.upgradeModal.currentPlan', { plan: formatPlanLabel(currentPlan) })}
              </Text>
            </div>
          </div>
        </div>

        <div className="grid gap-4 xl:grid-cols-3">
          {planCards.map(plan => {
            const isCurrent = currentPlan === plan.key;
            const isGrowth = plan.key === 'growth';
            const isEnterprise = plan.key === 'enterprise';

            return (
              <div
                key={plan.key}
                className={`rounded-[28px] border p-5 shadow-[0_16px_34px_rgba(16,42,67,0.05)] ${
                  isGrowth
                    ? 'border-qa-accent/30 bg-linear-to-b from-qa-accent/10 to-qa-card'
                    : 'border-slate-200/80 bg-white'
                }`}
              >
                <div className="mb-5 flex items-start justify-between gap-3">
                  <div>
                    <Tag
                      variant="filled"
                      className="m-0 rounded-full px-3 py-1 text-[11px] font-black uppercase tracking-[0.16em]"
                      style={{
                        color: isGrowth ? qaPalette.primary : isEnterprise ? '#B45309' : qaPalette.primary,
                        backgroundColor: isGrowth
                          ? softSurface(qaPalette.accent)
                          : isEnterprise
                            ? 'rgba(217,119,6,0.10)'
                            : softSurface(qaPalette.primary),
                      }}
                    >
                      {t(plan.badge)}
                    </Tag>
                    <Title level={4} className="!mb-0 !mt-4 !text-slate-900">
                      {plan.name}
                    </Title>
                    <Text
                      className="mt-1 block text-lg font-semibold"
                      style={{
                        color: isGrowth ? qaPalette.primary : isEnterprise ? '#B45309' : qaPalette.primary,
                      }}
                    >
                      {plan.key === 'starter'
                        ? t('admin.upgradeModal.free')
                        : isGrowth
                          ? formatGrowthPriceLabel()
                          : t('admin.upgradeModal.custom')}
                    </Text>
                    {isGrowth ? <GrowthUsdApprox className="text-qa-secondary" /> : null}
                  </div>

                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-50">
                    {plan.icon}
                  </div>
                </div>

                <div className="grid gap-3">
                  {plan.points.map(point => (
                    <div key={point} className="flex items-start gap-2.5">
                      <CheckCircleFilled className="mt-0.5 text-[14px] text-emerald-500" />
                      <Text className="text-sm leading-6 text-slate-600">{t(point)}</Text>
                    </div>
                  ))}
                </div>

                <div className="mt-6 space-y-3">
                  {isCurrent ? (
                    <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
                      <Text className="text-sm font-semibold text-slate-700">
                        {t('admin.upgradeModal.thisIsCurrent')}
                      </Text>
                    </div>
                  ) : isGrowth ? (
                    <Button
                      type="primary"
                      icon={<MessageOutlined />}
                      onClick={onUpgradeGrowth}
                      className="h-11 w-full rounded-2xl font-semibold"
                      style={{
                        background: 'linear-gradient(135deg, #123F68 0%, #1DA9CF 100%)',
                        border: 'none',
                      }}
                    >
                      {t('admin.plans.upgradeToGrowth')}
                    </Button>
                  ) : isEnterprise ? (
                    <Button
                      icon={<SafetyCertificateOutlined />}
                      onClick={onContactEnterprise}
                      className="h-11 w-full rounded-2xl font-semibold"
                    >
                      {t('admin.upgradeModal.talkEnterprise')}
                    </Button>
                  ) : (
                    <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
                      <Text className="text-sm text-slate-600">
                        {t('admin.upgradeModal.starterIdeal')}
                      </Text>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(320px,0.9fr)]">
          <div className="rounded-[26px] border border-slate-200/80 bg-slate-50/80 p-5">
            <Text className="text-[11px] font-bold uppercase tracking-[0.2em] text-slate-400">
              {t('admin.upgradeModal.howTitle')}
            </Text>
            <div className="mt-4 grid gap-3">
              {[
                t('admin.upgradeModal.step1'),
                t('admin.upgradeModal.step2'),
                t('admin.upgradeModal.step3'),
                t('admin.upgradeModal.step4'),
              ].map((item, index) => (
                <div key={item} className="flex items-start gap-3">
                  <div className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-xs font-black text-slate-700 shadow-sm">
                    {index + 1}
                  </div>
                  <Text className="text-sm leading-6 text-slate-600">{item}</Text>
                </div>
              ))}
            </div>
          </div>

          {hideGrowthRecommendation ? null : (
          <div className="rounded-[26px] border border-[rgba(18,63,104,0.12)] bg-white p-5 shadow-sm">
            <Text className="text-[11px] font-bold uppercase tracking-[0.2em] text-slate-400">
              {t('admin.upgradeModal.nextTitle')}
            </Text>
            <Title level={4} className="!mb-2 !mt-4 !text-slate-900">
              {t('admin.upgradeModal.nextHeading')}
            </Title>
            <Paragraph className="!mb-4 text-sm leading-7 text-slate-600">
              {t('admin.upgradeModal.nextBody')}
            </Paragraph>
            <Button
              type="primary"
              icon={<ArrowRightOutlined />}
              onClick={onUpgradeGrowth}
              className="h-11 w-full rounded-2xl font-semibold"
              style={{
                background: 'linear-gradient(135deg, #123F68 0%, #1DA9CF 100%)',
                border: 'none',
              }}
            >
              {t('admin.upgradeModal.continueGrowth')}
            </Button>
          </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
