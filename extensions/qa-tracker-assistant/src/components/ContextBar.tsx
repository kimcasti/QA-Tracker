import type {ReactNode} from 'react';
import {LeftOutlined} from '@ant-design/icons';
import {useFocusOnChange} from '../hooks';
import {t} from '../strings';
import {FontSizeControl} from './FontSizeControl';
import {SaveStatus, type SaveStatusKind} from './SaveStatus';

type Props = {
  backLabel: string;
  onBack: () => void;
  backDisabled?: boolean;
  title: string;
  subtitle?: string;
  /** Ambiente planificado de la ejecución (texto plano ya formateado); vacío o ausente = no se muestra la línea. */
  environment?: string[];
  /** Si es `undefined` no se muestra el estado de guardado. */
  saveStatus?: SaveStatusKind;
  savedAt?: Date | null;
  /** Al cambiar, el foco va al título de la vista. */
  focusKey?: unknown;
  children?: ReactNode;
};

/** Barra fija arriba: volver, título, línea secundaria y estado de guardado. */
export function ContextBar({backLabel, onBack, backDisabled, title, subtitle, environment, saveStatus, savedAt, focusKey, children}: Props) {
  const heading = useFocusOnChange<HTMLHeadingElement>(focusKey ?? title);
  return (
    <header className="context-bar">
      <div className="context-top">
        <button type="button" className="btn btn-link" onClick={onBack} disabled={backDisabled}>
          <LeftOutlined aria-hidden="true" />
          {backLabel}
        </button>
        <FontSizeControl />
      </div>
      <h1 className="context-title" ref={heading} tabIndex={-1} title={title}>
        {title}
      </h1>
      {environment && environment.length > 0 && (
        <p className="context-env">
          <span className="context-env-label">{t('env.label')}</span>{' '}
          <span className="context-env-values" aria-hidden="true">{environment.join(t('env.separator'))}</span>
          <span className="sr-only">{environment.join(t('env.srSeparator'))}</span>
        </p>
      )}
      {subtitle && <p className="context-subtitle">{subtitle}</p>}
      {(saveStatus || children) && (
        <div className="context-meta">
          {saveStatus && <SaveStatus status={saveStatus} savedAt={savedAt} />}
          {children}
        </div>
      )}
    </header>
  );
}
