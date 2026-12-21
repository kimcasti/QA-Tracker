import { Button, Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { BugitoFigure } from '../bugito/BugitoFigure';

interface NotFoundScreenProps {
  onGoHome: () => void;
}

export function NotFoundScreen({ onGoHome }: NotFoundScreenProps) {
  const { t } = useTranslation();
  return (
    <main className="flex min-h-dvh items-center justify-center bg-qa-bg px-6 py-10">
      <div className="flex w-full max-w-md flex-col items-center gap-3 text-center">
        <BugitoFigure pose="explorando" size={168} />
        <Typography.Title level={1} className="!mb-0 !mt-3 !text-2xl">
          {t('workspace.system.not_found_title')}
        </Typography.Title>
        <p className="m-0 text-qa-secondary">{t('workspace.system.not_found_text')}</p>
        <Button type="primary" size="large" className="mt-3" onClick={onGoHome}>
          {t('workspace.system.go_home')}
        </Button>
      </div>
    </main>
  );
}
