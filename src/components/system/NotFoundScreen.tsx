import { Button, Typography } from 'antd';
import { BugitoFigure } from '../bugito/BugitoFigure';

interface NotFoundScreenProps {
  onGoHome: () => void;
}

export function NotFoundScreen({ onGoHome }: NotFoundScreenProps) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-qa-bg px-6 py-10">
      <div className="flex w-full max-w-md flex-col items-center gap-3 text-center">
        <BugitoFigure pose="explorando" size={168} />
        <Typography.Title level={1} className="!mb-0 !mt-3 !text-2xl">
          No encontramos esta página
        </Typography.Title>
        <p className="m-0 text-qa-secondary">La dirección no existe o cambió de lugar.</p>
        <Button type="primary" size="large" className="mt-3" onClick={onGoHome}>
          Ir a mis proyectos
        </Button>
      </div>
    </main>
  );
}
