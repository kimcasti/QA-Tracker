import { Button, Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { BugitoFigure } from '../bugito/BugitoFigure';

interface ServiceUnavailableScreenProps {
  onRetry: () => void;
  onLogout: () => void;
  retrying?: boolean;
}

export function ServiceUnavailableScreen({ onRetry, onLogout, retrying }: ServiceUnavailableScreenProps) {
  const { t } = useTranslation();
  return (
    <main className="flex min-h-dvh items-center justify-center bg-qa-bg px-6 py-10">
      <div className="flex w-full max-w-md flex-col items-center gap-3 text-center">
        <BugitoFigure pose="mantenimiento" size={168} />
        <Typography.Title level={1} className="!mb-0 !mt-3 !text-2xl">
          {t('workspace.system.unavailable_title')}
        </Typography.Title>
        <p className="m-0 text-qa-secondary">
          {t('workspace.system.unavailable_text')}
        </p>
        <Button type="primary" size="large" className="mt-3" loading={retrying} onClick={onRetry}>
          {t('workspace.system.retry')}
        </Button>
        <Button type="link" onClick={onLogout}>
          {t('workspace.system.logout')}
        </Button>
      </div>
    </main>
  );
}
