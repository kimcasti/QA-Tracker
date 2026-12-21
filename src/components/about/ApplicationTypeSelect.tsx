import { useContext, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import DisabledContext from 'antd/es/config-provider/DisabledContext';
import {
  ApiOutlined,
  AppstoreOutlined,
  DesktopOutlined,
  GlobalOutlined,
  MobileOutlined,
} from '@ant-design/icons';
import type { ApplicationType } from '../../types';
import { APPLICATION_TYPE_OPTIONS, applicationTypeLabel, isApplicationType } from './projectAiContext';

export const ICONS: Record<ApplicationType, ReactNode> = {
  web: <GlobalOutlined aria-hidden="true" />,
  mobile: <MobileOutlined aria-hidden="true" />,
  web_mobile: <AppstoreOutlined aria-hidden="true" />,
  api: <ApiOutlined aria-hidden="true" />,
  desktop: <DesktopOutlined aria-hidden="true" />,
};

interface ApplicationTypeSelectProps {
  value?: ApplicationType | '' | null;
  onChange?: (value: ApplicationType | undefined) => void;
  'aria-labelledby'?: string;
}

/** Control controlado de selección única; pulsar la opción activa la deselecciona. */
export default function ApplicationTypeSelect({
  value,
  onChange,
  'aria-labelledby': labelledBy,
}: ApplicationTypeSelectProps) {
  const { t } = useTranslation();
  const disabled = useContext(DisabledContext);
  const current = isApplicationType(value) ? value : undefined;

  if (disabled) {
    return (
      <span aria-labelledby={labelledBy} className="text-sm text-qa-text">
        {current ? applicationTypeLabel(current) : t('project.about.app_type.undefined')}
      </span>
    );
  }

  return (
    <div role="radiogroup" aria-labelledby={labelledBy} className="flex flex-wrap gap-2">
      {APPLICATION_TYPE_OPTIONS.map(option => {
        const active = option.value === current;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange?.(active ? undefined : option.value)}
            className={`inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-sm text-qa-text transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-qa-primary sm:min-h-8 ${
              active ? 'border-qa-primary bg-qa-card font-medium' : 'border-qa-border bg-qa-card hover:border-qa-accent'
            }`}
          >
            <span className={active ? 'text-qa-primary' : 'text-qa-secondary'}>{ICONS[option.value]}</span>
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
