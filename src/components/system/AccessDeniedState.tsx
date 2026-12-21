import type { ReactNode } from 'react';
import { Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { BugitoFigure } from '../bugito/BugitoFigure';

interface AccessDeniedStateProps {
  title?: string;
  description?: ReactNode;
  /** Acción opcional, por ejemplo un botón para volver. */
  action?: ReactNode;
  className?: string;
}

/**
 * Escena para quien llega (por enlace) a una pantalla cuya razón de ser es una acción que su rol
 * no puede hacer. No sustituye a un botón oculto: solo se usa cuando la pantalla entera sobra.
 * Lleva a Bugito: no pongas otro en la misma vista.
 */
export function AccessDeniedState({
  title,
  description,
  action,
  className,
}: AccessDeniedStateProps) {
  const { t } = useTranslation();
  return (
    <section
      role="status"
      className={`flex w-full flex-col items-center gap-3 px-6 py-10 text-center ${className ?? ''}`.trim()}
    >
      <BugitoFigure pose="ninja" size={140} />
      <Typography.Title level={2} className="!mb-0 !mt-2 !text-xl">
        {title ?? t('workspace.system.denied_title')}
      </Typography.Title>
      <p className="m-0 max-w-md text-qa-secondary">{description ?? t('workspace.system.denied_description')}</p>
      {action ? <div className="mt-2">{action}</div> : null}
    </section>
  );
}
