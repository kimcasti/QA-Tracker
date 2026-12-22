import { CheckCircleFilled, CloseCircleFilled, MinusCircleOutlined, StopFilled } from '@ant-design/icons';
import type { WidgetMessages } from '../messages';
import type { UatResultValue } from './uatLogic';

// Icono y etiqueta además del color; clases literales para que Tailwind las detecte.
const STYLE: Record<UatResultValue, { box: string; icon: string; Icon: typeof CheckCircleFilled }> = {
  passed: { box: 'border-qa-success bg-qa-success/10', icon: 'text-qa-success', Icon: CheckCircleFilled },
  failed: { box: 'border-qa-danger bg-qa-danger/10', icon: 'text-qa-danger', Icon: CloseCircleFilled },
  blocked: { box: 'border-qa-warning bg-qa-warning/10', icon: 'text-qa-warning', Icon: StopFilled },
  not_executed: { box: 'border-qa-border bg-qa-bg', icon: 'text-qa-secondary', Icon: MinusCircleOutlined },
};

export default function UatResultTag({ result, t }: { result: UatResultValue; t: WidgetMessages }) {
  const { box, icon, Icon } = STYLE[result];
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium text-qa-text ${box}`}>
      <Icon className={icon} aria-hidden />
      {t.uat.results[result]}
    </span>
  );
}
