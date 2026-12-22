import type { ReactNode } from 'react';

interface Props {
  onClick: () => void;
  /** Icono opcional a la izquierda del texto (de @ant-design/icons, la librería de este panel). */
  icon?: ReactNode;
  className?: string;
  children: ReactNode;
}

/**
 * Enlace de texto discreto para cambiar entre «Comentario» y «Sesión UAT».
 * Texto pequeño y sin caja; subrayado solo al pasar el cursor o con foco. La zona pulsable mide al menos 44 px de alto.
 */
export default function ModeLink({ onClick, icon, className = '', children }: Props) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex min-h-11 cursor-pointer items-center gap-1 rounded border-0 bg-transparent px-2 text-xs text-qa-secondary hover:underline focus-visible:underline focus-visible:outline-2 focus-visible:outline-qa-accent ${className}`}
    >
      {icon}
      <span>{children}</span>
    </button>
  );
}
