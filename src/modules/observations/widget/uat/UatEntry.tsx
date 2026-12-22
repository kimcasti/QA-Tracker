import { ArrowLeftOutlined } from '@ant-design/icons';
import { Alert, Button, Input } from 'antd';
import { useState, type FormEvent, type RefObject } from 'react';
import type { WidgetMessages } from '../messages';
import ModeLink from './ModeLink';
import type { UatErrorCode } from './uatLogic';

interface Props {
  t: WidgetMessages;
  headingRef: RefObject<HTMLHeadingElement | null>;
  loading: boolean;
  error: UatErrorCode | 'format' | null;
  /** Hay un token recordado al que se puede volver a intentar (fallo de red al restaurar). */
  canRetry: boolean;
  onOpen: (code: string) => void;
  onRetry: () => void;
  onClose: () => void;
  /** Vuelve al formulario de comentario sin cerrar nada. */
  onBack?: () => void;
}

/** Pantalla de entrada: pegar el enlace o el código de la sesión. */
export default function UatEntry({ t, headingRef, loading, error, canRetry, onOpen, onRetry, onClose, onBack }: Props) {
  const [code, setCode] = useState('');
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!loading) onOpen(code);
  };
  const message = error === 'format' ? t.uat.invalidCode : error ? t.uat.errors[error] : null;
  return (
    <div className="flex h-full min-h-0 flex-col bg-white">
      <header className="shrink-0 border-b border-qa-border px-4 py-3">
        {onBack && (
          <ModeLink onClick={onBack} icon={<ArrowLeftOutlined aria-hidden />} className="-ml-2 -mt-2">
            {t.uat.backToComments}
          </ModeLink>
        )}
        <h1 ref={headingRef} tabIndex={-1} className="m-0 text-base font-semibold text-qa-text outline-none">
          {t.uat.entryTitle}
        </h1>
        <p className="m-0 mt-0.5 text-xs leading-snug text-qa-secondary">{t.uat.entryText}</p>
      </header>
      <form onSubmit={submit} noValidate className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        <label htmlFor="uat-session-code" className="mb-1 block text-sm font-medium text-qa-text">
          {t.uat.inputLabel}
        </label>
        <Input
          id="uat-session-code"
          size="large"
          value={code}
          onChange={event => setCode(event.target.value)}
          placeholder={t.uat.inputPlaceholder}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          disabled={loading}
          aria-invalid={error === 'format'}
        />
        <div>
          {message && (
            <Alert
              className="mt-3"
              type="error"
              showIcon
              title={message}
              action={
                canRetry ? (
                  <Button size="small" htmlType="button" onClick={onRetry} disabled={loading}>
                    {t.uat.retry}
                  </Button>
                ) : undefined
              }
            />
          )}
        </div>
        <Button className="mt-3 !h-11" type="primary" htmlType="submit" size="large" block loading={loading}>
          {loading ? t.uat.loading : t.uat.open}
        </Button>
      </form>
      <footer className="shrink-0 border-t border-qa-border bg-white px-4 py-3">
        <Button htmlType="button" size="large" block className="!h-11" onClick={onClose}>
          {t.close}
        </Button>
      </footer>
    </div>
  );
}
