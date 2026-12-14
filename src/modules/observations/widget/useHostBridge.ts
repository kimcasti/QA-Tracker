/** Lado iframe del protocolo postMessage (ver embed/protocol.ts). */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ObservationContext } from '../types/contract';
import {
  envelope,
  isHostToIframeMessage,
  type CaptureError,
  type DraftData,
  type InitMessage,
  type RecordError,
  type IframeToHostMessage,
  type SubmitErrorCode,
  type SubmitFormData,
} from '../embed/protocol';
import type { ObservationReporter } from '../embed/types';

export type CaptureOutcome = { seq: number; dataUrl: string } | { seq: number; error: CaptureError };
export type RecordOutcome = { seq: number; dataUrl: string } | { seq: number; error: RecordError };
export type SubmitOutcome = { seq: number; ok: true } | { seq: number; ok: false; code: SubmitErrorCode; message?: string };

export interface HostBridge {
  standalone: boolean;
  init: InitMessage | null;
  context: ObservationContext | null;
  /** Se incrementa cada vez que el panel se abre (para devolver el foco). */
  openedTick: number;
  /** Datos del usuario recibidos tras el init (p. ej. después de iniciar sesión en la app). */
  reporterUpdate: { seq: number; reporter: ObservationReporter } | null;
  capture: CaptureOutcome | null;
  recording: RecordOutcome | null;
  submitResult: SubmitOutcome | null;
  sendDraft(draft: DraftData): void;
  requestCapture(): void;
  requestRecording(): void;
  submit(form: SubmitFormData): void;
  close(): void;
  setLayout(mode: 'expanded' | 'normal'): void;
}

export function useHostBridge(): HostBridge {
  const standalone = typeof window !== 'undefined' && window.parent === window;
  const hostOrigin = useRef<string | null>(null);
  const seq = useRef(0);
  const [init, setInit] = useState<InitMessage | null>(null);
  const [context, setContext] = useState<ObservationContext | null>(null);
  const [openedTick, setOpenedTick] = useState(0);
  const [reporterUpdate, setReporterUpdate] = useState<HostBridge['reporterUpdate']>(null);
  const [capture, setCapture] = useState<CaptureOutcome | null>(null);
  const [recording, setRecording] = useState<RecordOutcome | null>(null);
  const [submitResult, setSubmitResult] = useState<SubmitOutcome | null>(null);

  const send = useCallback((message: IframeToHostMessage) => {
    if (!hostOrigin.current) return;
    window.parent.postMessage(message, hostOrigin.current);
  }, []);

  useEffect(() => {
    if (standalone) return;
    const onMessage = (event: MessageEvent) => {
      if (event.source !== window.parent) return;
      const data: unknown = event.data;
      if (!isHostToIframeMessage(data)) return;
      if (!hostOrigin.current) {
        // El primer `init` fija el origen del anfitrión; lo demás se ignora hasta entonces.
        if (data.type !== 'init') return;
        hostOrigin.current = event.origin;
      } else if (event.origin !== hostOrigin.current) {
        return;
      }
      switch (data.type) {
        case 'init':
          setInit(data);
          setContext(data.context);
          break;
        case 'context':
          setContext(data.context);
          if (data.reporter) setReporterUpdate({ seq: ++seq.current, reporter: data.reporter });
          break;
        case 'opened':
          setOpenedTick(n => n + 1);
          break;
        case 'capture-result':
          setCapture('dataUrl' in data ? { seq: ++seq.current, dataUrl: data.dataUrl } : { seq: ++seq.current, error: data.error });
          break;
        case 'record-result':
          setRecording('dataUrl' in data ? { seq: ++seq.current, dataUrl: data.dataUrl } : { seq: ++seq.current, error: data.error });
          break;
        case 'submit-result':
          // Sin strictNullChecks el compilador no estrecha por `ok`; se discrimina con `in`.
          setSubmitResult(
            'code' in data
              ? { seq: ++seq.current, ok: false, code: data.code, message: data.message }
              : { seq: ++seq.current, ok: true },
          );
          break;
      }
    };
    window.addEventListener('message', onMessage);
    // `ready` no lleva datos, por eso puede ir con targetOrigin '*'.
    window.parent.postMessage(envelope('ready'), '*');
    return () => window.removeEventListener('message', onMessage);
  }, [standalone]);

  return {
    standalone,
    init,
    context,
    openedTick,
    reporterUpdate,
    capture,
    recording,
    submitResult,
    sendDraft: useCallback((draft: DraftData) => send({ ...envelope('draft'), draft }), [send]),
    requestCapture: useCallback(() => send(envelope('capture-request')), [send]),
    requestRecording: useCallback(() => send(envelope('record-request')), [send]),
    submit: useCallback((form: SubmitFormData) => send({ ...envelope('submit'), form }), [send]),
    close: useCallback(() => send(envelope('close')), [send]),
    setLayout: useCallback((mode: 'expanded' | 'normal') => send({ ...envelope('layout'), mode }), [send]),
  };
}
