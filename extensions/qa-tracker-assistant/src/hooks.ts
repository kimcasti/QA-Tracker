import {useCallback, useEffect, useRef, useState} from 'react';
import {removeDraft, writeDraft} from './session-store';
import type {NoticeData} from './components/Notice';
import type {SaveStatusKind} from './components/SaveStatus';

/** Un aviso transitorio a la vez (el último gana). */
export function useNotice() {
  const [notice, setNotice] = useState<NoticeData | null>(null);
  const show = useCallback((next: NoticeData) => setNotice(next), []);
  const clear = useCallback(() => setNotice(null), []);
  return {notice, show, clear};
}

/** Estado del guardado en el servidor: lo que ve la persona en «SaveStatus». */
export function useSaveState() {
  const [phase, setPhase] = useState<'idle' | 'saving' | 'saved' | 'failed' | 'uncertain'>('idle');
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  return {
    phase,
    savedAt,
    saving: () => setPhase('saving'),
    saved: () => {
      setSavedAt(new Date());
      setPhase('saved');
    },
    failed: () => setPhase('failed'),
    uncertain: () => setPhase('uncertain'),
    /** La persona volvió a escribir: se quita el «No se guardó». */
    edited: () => setPhase(current => (current === 'failed' || current === 'saved' ? 'idle' : current)),
    reset: () => {
      setPhase('idle');
      setSavedAt(null);
    },
  };
}

export function deriveSaveStatus(phase: ReturnType<typeof useSaveState>['phase'], dirty: boolean): SaveStatusKind {
  if (phase === 'uncertain') return 'uncertain';
  if (phase === 'saving') return 'saving';
  if (dirty) return phase === 'failed' ? 'failed' : 'dirty';
  return phase === 'saved' ? 'saved' : 'idle';
}

/** Lleva el foco al encabezado de la vista cuando cambia `key`. */
export function useFocusOnChange<T extends HTMLElement>(key: unknown) {
  const ref = useRef<T>(null);
  useEffect(() => {
    ref.current?.focus({preventScroll: true});
  }, [key]);
  return ref;
}

type BackupOptions<T> = {
  /** Clave del borrador; `undefined` desactiva el respaldo. */
  storageKey: string | undefined;
  payload: T;
  dirty: boolean;
  /** Se llama una vez si el navegador no pudo guardar el respaldo. */
  onFailed: () => void;
};

/**
 * Respalda el borrador en `chrome.storage.session` 800 ms después del último cambio.
 * Al salir de la vista se escribe de inmediato, para no perder lo último escrito.
 */
export function useDraftBackup<T>({storageKey, payload, dirty, onFailed}: BackupOptions<T>) {
  const latest = useRef({storageKey, payload, dirty});
  latest.current = {storageKey, payload, dirty};
  const failureShown = useRef(false);
  const onFailedRef = useRef(onFailed);
  onFailedRef.current = onFailed;
  // Tras `discard()`, ni el antirrebote ni `flush` ni el desmontaje vuelven a escribir ese borrador
  // mientras el contenido siga siendo el mismo: solo un cambio nuevo de la persona lo reactiva.
  const discarded = useRef<{key: string; payload: unknown} | null>(null);

  const write = useCallback(async () => {
    const {storageKey: key, payload: value, dirty: isDirty} = latest.current;
    if (!key) return;
    if (discarded.current?.key === key && discarded.current.payload === value) return;
    if (!isDirty) {
      await removeDraft(key);
      failureShown.current = false;
      return;
    }
    const stored = await writeDraft(key, value);
    if (!stored && !failureShown.current) {
      failureShown.current = true;
      onFailedRef.current();
    }
    if (stored) failureShown.current = false;
  }, []);

  useEffect(() => {
    if (!storageKey) return undefined;
    const timer = setTimeout(() => void write(), 800);
    return () => clearTimeout(timer);
  }, [storageKey, payload, dirty, write]);

  // Al salir de la vista, lo último escrito se respalda sin esperar el antirrebote.
  useEffect(() => () => void write(), [write]);

  /** Borra el respaldo (tras guardar o descartar) y evita que se vuelva a escribir con el estado anterior. */
  const discard = useCallback(async () => {
    const {storageKey: key, payload: value} = latest.current;
    if (!key) return;
    discarded.current = {key, payload: value};
    failureShown.current = false;
    await removeDraft(key);
  }, []);

  return {flush: write, discard};
}
