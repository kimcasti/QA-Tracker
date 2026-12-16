import { Button, Typography } from 'antd';
import { BugitoFigure } from '../bugito/BugitoFigure';
import type { BugitoPose } from '../bugito/poses';

export type AccessRestrictedReason = 'inactive_organization' | 'inactive_membership';

interface AccessRestrictedScreenProps {
  reason: AccessRestrictedReason;
  onBackToLogin: () => void;
}

const COPY: Record<AccessRestrictedReason, { pose: BugitoPose; title: string; text: string }> = {
  inactive_organization: {
    pose: 'dormido',
    title: 'Tu organización está en pausa',
    text: 'El acceso de todo el equipo está suspendido por ahora. Tu información sigue guardada. Pide a la persona responsable de tu organización que contacte con soporte de QA Tracker para reactivarla.',
  },
  inactive_membership: {
    pose: 'pensando',
    title: 'Tu acceso está desactivado',
    text: 'Tu cuenta existe, pero tu acceso fue desactivado. Pide al Owner de tu organización que lo reactive desde Gestionar equipo de trabajo.',
  },
};

export function AccessRestrictedScreen({ reason, onBackToLogin }: AccessRestrictedScreenProps) {
  const copy = COPY[reason];

  return (
    <main className="flex min-h-dvh items-center justify-center bg-qa-bg px-6 py-10">
      <div className="flex w-full max-w-md flex-col items-center gap-3 text-center">
        <BugitoFigure pose={copy.pose} size={168} />
        <Typography.Title level={1} className="!mb-0 !mt-3 !text-2xl">
          {copy.title}
        </Typography.Title>
        <p className="m-0 text-qa-secondary">{copy.text}</p>
        <Button type="primary" size="large" className="mt-3 min-h-11" onClick={onBackToLogin}>
          Volver al inicio de sesión
        </Button>
      </div>
    </main>
  );
}
