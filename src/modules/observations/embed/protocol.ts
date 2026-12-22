/**
 * Protocolo postMessage entre el script de carga (página anfitriona) y el
 * formulario (iframe servido por QA Tracker). Todos los mensajes llevan
 * `source: 'qa-observaciones'` y `v: 1`.
 *
 * Seguridad:
 * - El anfitrión solo acepta mensajes con event.origin === origen del widget y
 *   event.source === iframe.contentWindow, y envía siempre con targetOrigin = ese origen.
 * - El iframe envía `ready` con targetOrigin '*' (no lleva datos), toma como origen
 *   del anfitrión el del primer `init` recibido desde window.parent y, a partir de
 *   ahí, solo acepta de / envía a ese origen.
 */
import type { ObservationContext, ObservationResult } from '../types/contract';
import type { ObservationLang, ObservationProfile, ObservationReporter, ObservationShortcut } from './types';

export const PROTOCOL_SOURCE = 'qa-observaciones' as const;
export const PROTOCOL_VERSION = 1 as const;

export interface DraftData {
  reporterName?: string;
  reporterEmail?: string;
  result?: ObservationResult;
  category?: string;
  noteHtml?: string;
}

export interface CapturedFieldView {
  id: string;
  label: string;
  description: string;
}

export interface SubmitFormData {
  reporterName: string;
  reporterEmail: string;
  result: ObservationResult;
  category?: string;
  noteHtml?: string;
  screenshot?: string | null;
  /** Grabación de 10 s (data URL). Excluyente con `screenshot`: si llegan ambas, gana la grabación. */
  recording?: string | null;
}

export type CaptureError = 'denied' | 'unsupported' | 'failed';
export type RecordError = CaptureError | 'too_large';
export type SubmitErrorCode =
  | 'validation'
  | 'unauthorized'
  | 'forbidden'
  | 'too_large'
  | 'rate_limited'
  | 'network'
  | 'unknown';

interface Envelope<T extends string> {
  source: typeof PROTOCOL_SOURCE;
  v: typeof PROTOCOL_VERSION;
  type: T;
}

// iframe -> anfitrión
export type ReadyMessage = Envelope<'ready'>;
export type DraftMessage = Envelope<'draft'> & { draft: DraftData };
export type CaptureRequestMessage = Envelope<'capture-request'>;
/** Cambio aditivo: un loader antiguo lo ignora. */
export type RecordRequestMessage = Envelope<'record-request'>;
export type SubmitMessage = Envelope<'submit'> & { form: SubmitFormData };
export type CloseMessage = Envelope<'close'>;
/** Pide ampliar el panel (editor de captura) o devolverlo a su tamaño normal. Cambio aditivo: un loader antiguo lo ignora. */
export type LayoutMessage = Envelope<'layout'> & { mode: 'expanded' | 'normal' };
export type IframeToHostMessage =
  | ReadyMessage
  | DraftMessage
  | CaptureRequestMessage
  | RecordRequestMessage
  | SubmitMessage
  | CloseMessage
  | LayoutMessage;

// anfitrión -> iframe
export type InitMessage = Envelope<'init'> & {
  lang: ObservationLang;
  appName: string;
  profile: ObservationProfile;
  shortcuts: ObservationShortcut[];
  reporter: ObservationReporter | null;
  draft: DraftData | null;
  context: ObservationContext;
  capturedFields: CapturedFieldView[];
  captureSupported: boolean;
  /** Cambio aditivo: ausente (loader antiguo) = false. Grabación soportada por el navegador Y activada en el proyecto. */
  recordingEnabled?: boolean;
  /** Cambio aditivo: ausente (loader antiguo) = false. Sesiones UAT permitidas en el proyecto. */
  uatEnabled?: boolean;
};
/** `reporter` (decisión propia): permite que la app informe del usuario después del `init` (p. ej. tras el login). */
export type ContextMessage = Envelope<'context'> & { context: ObservationContext; reporter?: ObservationReporter | null };
export type CaptureResultMessage = Envelope<'capture-result'> & ({ dataUrl: string } | { error: CaptureError });
export type RecordResultMessage = Envelope<'record-result'> & ({ dataUrl: string } | { error: RecordError });
export type SubmitResultMessage = Envelope<'submit-result'> &
  ({ ok: true } | { ok: false; code: SubmitErrorCode; message?: string });
export type OpenedMessage = Envelope<'opened'>;
export type HostToIframeMessage =
  | InitMessage
  | ContextMessage
  | CaptureResultMessage
  | RecordResultMessage
  | SubmitResultMessage
  | OpenedMessage;

const IFRAME_TYPES = ['ready', 'draft', 'capture-request', 'record-request', 'submit', 'close', 'layout'];
const HOST_TYPES = ['init', 'context', 'capture-result', 'record-result', 'submit-result', 'opened'];
const RECORD_ERRORS: readonly string[] = ['denied', 'unsupported', 'failed', 'too_large'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasEnvelope(value: unknown): value is Record<string, unknown> & { type: string } {
  return isRecord(value) && value.source === PROTOCOL_SOURCE && value.v === PROTOCOL_VERSION && typeof value.type === 'string';
}

export function isIframeToHostMessage(value: unknown): value is IframeToHostMessage {
  if (!hasEnvelope(value) || !IFRAME_TYPES.includes(value.type)) return false;
  if (value.type === 'draft') return isRecord(value.draft);
  if (value.type === 'layout') return value.mode === 'expanded' || value.mode === 'normal';
  if (value.type === 'submit') {
    const form = value.form;
    return isRecord(form) && typeof form.reporterName === 'string' && typeof form.reporterEmail === 'string'
      && (form.result === 'ok' || form.result === 'observation');
  }
  return true;
}

export function isHostToIframeMessage(value: unknown): value is HostToIframeMessage {
  if (!hasEnvelope(value) || !HOST_TYPES.includes(value.type)) return false;
  if (value.type === 'init') {
    return typeof value.lang === 'string' && Array.isArray(value.shortcuts) && isRecord(value.context)
      && Array.isArray(value.capturedFields) && typeof value.captureSupported === 'boolean'
      && (value.recordingEnabled === undefined || typeof value.recordingEnabled === 'boolean')
      && (value.uatEnabled === undefined || typeof value.uatEnabled === 'boolean');
  }
  if (value.type === 'context') return isRecord(value.context);
  if (value.type === 'capture-result') return typeof value.dataUrl === 'string' || typeof value.error === 'string';
  if (value.type === 'record-result') {
    return typeof value.dataUrl === 'string' || (typeof value.error === 'string' && RECORD_ERRORS.includes(value.error));
  }
  if (value.type === 'submit-result') return typeof value.ok === 'boolean';
  return true;
}

export function envelope<T extends string>(type: T): Envelope<T> {
  return { source: PROTOCOL_SOURCE, v: PROTOCOL_VERSION, type };
}
