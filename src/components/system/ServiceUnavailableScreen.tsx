import { Button, Typography } from 'antd';
import { BugitoFigure } from '../bugito/BugitoFigure';

interface ServiceUnavailableScreenProps {
  onRetry: () => void;
  onLogout: () => void;
  retrying?: boolean;
}

export function ServiceUnavailableScreen({ onRetry, onLogout, retrying }: ServiceUnavailableScreenProps) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-qa-bg px-6 py-10">
      <div className="flex w-full max-w-md flex-col items-center gap-3 text-center">
        <BugitoFigure pose="mantenimiento" size={168} />
        <Typography.Title level={1} className="!mb-0 !mt-3 !text-2xl">
          No pudimos conectar con QA Tracker
        </Typography.Title>
        <p className="m-0 text-qa-secondary">
          Puede ser una pausa breve por mantenimiento o un problema de conexión. Tu sesión sigue guardada: inténtalo de nuevo en un momento.
        </p>
        <Button type="primary" size="large" className="mt-3" loading={retrying} onClick={onRetry}>
          Reintentar
        </Button>
        <Button type="link" onClick={onLogout}>
          Cerrar sesión
        </Button>
      </div>
    </main>
  );
}
