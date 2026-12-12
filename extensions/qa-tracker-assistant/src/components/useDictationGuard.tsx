import {useCallback, useEffect, useRef, useState} from 'react';
import type React from 'react';
import {openMicPermissionPage, queryMicPermission, type MicState} from '../mic-permission';
import {t} from '../strings';
import {Notice} from './Notice';

type Message = 'none' | 'prompt' | 'denied' | 'allowed' | 'openFailed';

/** Qué aviso corresponde cuando el estado del permiso cambia mientras hay uno a la vista. */
function messageFor(current: Message, next: MicState): Message {
  if (next === 'granted') return current === 'prompt' || current === 'denied' || current === 'openFailed' ? 'allowed' : current;
  if (current === 'allowed') return 'none';
  if (next === 'denied' && (current === 'prompt' || current === 'openFailed')) return 'denied';
  if (next !== 'denied' && current === 'denied') return 'prompt';
  return current;
}

/**
 * Guarda del dictado por voz del editor de UAT.
 *
 * Antes de dejar que el micrófono compartido arranque, comprueba el permiso del micrófono del origen de la extensión.
 * Chrome no muestra el aviso de permiso en el panel lateral, así que sin permiso el dictado fallaría con un error
 * poco claro: en su lugar se cancela el clic y se muestra un aviso propio que abre la página de permiso.
 *
 * Seguridad frente a cambios del componente compartido: no depende de su texto ni de su estructura. Con el formato,
 * los marcadores y las tablas ocultos, el único botón del contenedor es el micrófono; cualquier clic en un botón
 * del contenedor se frena si el permiso no está concedido (falla cerrando, no abriendo). Solo se deja pasar el botón
 * que ya está pulsado (`aria-pressed="true"`), que es «Detener dictado».
 *
 * `resetKey` cambia al cambiar de prueba (se descarta el aviso). `active` es `false` si el campo no admite dictado.
 */
export function useDictationGuard(resetKey: string, active: boolean) {
  const [message, setMessage] = useState<Message>('none');
  const state = useRef<MicState | 'checking'>('checking');
  const unwatch = useRef<() => void>(() => {});
  const alive = useRef(true);
  const generation = useRef(0);

  const refresh = useCallback(async () => {
    const id = ++generation.current;
    const status = await queryMicPermission();
    if (!alive.current || id !== generation.current) return;
    unwatch.current();
    const apply = (next: MicState) => {
      state.current = next;
      setMessage(current => messageFor(current, next));
    };
    apply(status.state);
    unwatch.current = status.watch(apply);
  }, []);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      unwatch.current();
      unwatch.current = () => {};
    };
  }, []);

  useEffect(() => {
    if (active) void refresh();
  }, [active, refresh]);

  useEffect(() => {
    setMessage('none');
  }, [resetKey, active]);

  // Si el navegador no avisa del cambio, se vuelve a consultar al volver al panel mientras hay un aviso de permiso.
  const waiting = message === 'prompt' || message === 'denied' || message === 'openFailed';
  useEffect(() => {
    if (!active || !waiting) return undefined;
    const check = () => {
      if (!document.hidden) void refresh();
    };
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', check);
    return () => {
      window.removeEventListener('focus', check);
      document.removeEventListener('visibilitychange', check);
    };
  }, [active, waiting, refresh]);

  const onClickCapture = useCallback(
    (event: React.MouseEvent<HTMLElement>) => {
      const target = event.target instanceof Element ? event.target.closest('button') : null;
      if (!target || !event.currentTarget.contains(target)) return;
      if (target.getAttribute('aria-pressed') === 'true') return;
      if (state.current === 'granted') return;
      event.preventDefault();
      event.stopPropagation();
      setMessage(state.current === 'denied' ? 'denied' : 'prompt');
      // Vuelve a consultar: si el permiso ya se concedió, se avisa en lugar de pedirlo otra vez.
      void refresh();
    },
    [refresh],
  );

  const openPage = useCallback(async () => {
    if (!(await openMicPermissionPage())) setMessage('openFailed');
  }, []);

  const notice =
    !active || message === 'none' ? null : (
      <div className="mic-notice">
        {message === 'allowed' ? (
          <Notice type="success" text={t('mic.granted')} onClose={() => setMessage('none')} />
        ) : message === 'denied' ? (
          <Notice type="warning" text={t('mic.denied')} actionLabel={t('mic.deniedAction')} onAction={() => void openPage()} onClose={() => setMessage('none')} />
        ) : (
          <Notice
            type={message === 'openFailed' ? 'warning' : 'info'}
            text={message === 'openFailed' ? t('mic.openFailed') : t('mic.prompt')}
            actionLabel={t('mic.allow')}
            onAction={() => void openPage()}
            onClose={() => setMessage('none')}
          />
        )}
      </div>
    );

  return {onClickCapture, notice};
}
