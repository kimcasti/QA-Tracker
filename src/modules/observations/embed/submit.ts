/** Armado del payload y envío a la API de QA Tracker (hecho por la página anfitriona, para que el Origin sea el real). */
import {
  OBSERVATION_CONFIG_PATH,
  OBSERVATION_INGEST_PATH,
  OBSERVATION_LIMITS,
  type ObservationContext,
  type ObservationSubmitPayload,
} from '../types/contract';
import type { SubmitErrorCode, SubmitFormData } from './protocol';

export const SUBMIT_TIMEOUT_MS = 30_000;
export const CONFIG_TIMEOUT_MS = 3_000;

export type SubmitOutcome = { ok: true } | { ok: false; code: SubmitErrorCode; message?: string };

function hasContent(html: string) {
  return /<img\b/i.test(html) || html.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim().length > 0;
}

export function buildSubmitPayload(
  form: SubmitFormData,
  context?: ObservationContext,
  externalId?: string,
): ObservationSubmitPayload {
  const payload: ObservationSubmitPayload = {
    reporterName: form.reporterName.trim().slice(0, OBSERVATION_LIMITS.reporterName),
    reporterEmail: form.reporterEmail.trim().toLowerCase().slice(0, OBSERVATION_LIMITS.reporterEmail),
    result: form.result,
  };
  const ext = externalId?.trim();
  if (ext) payload.reporterExternalId = ext.slice(0, 120);
  const category = form.category?.trim();
  if (category) payload.category = category.slice(0, OBSERVATION_LIMITS.category);
  const note = form.noteHtml?.trim();
  if (note && hasContent(note)) payload.noteHtml = note;
  // Grabación y foto son excluyentes (el servidor responde 400 si llegan ambas): gana la grabación.
  if (form.recording) payload.recording = form.recording;
  else if (form.screenshot) payload.screenshot = form.screenshot;
  if (context) payload.context = context;
  return payload;
}

const STATUS_CODES: Record<number, SubmitErrorCode> = {
  400: 'validation',
  401: 'unauthorized',
  403: 'forbidden',
  413: 'too_large',
  429: 'rate_limited',
};

export async function submitObservation(
  config: { apiUrl: string; key: string },
  payload: ObservationSubmitPayload,
  fetchImpl: typeof fetch = (input, init) => fetch(input, init),
  timeoutMs: number = SUBMIT_TIMEOUT_MS,
): Promise<SubmitOutcome> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(`${config.apiUrl.replace(/\/+$/, '')}${OBSERVATION_INGEST_PATH}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.key}` },
      body: JSON.stringify({ data: payload }),
      credentials: 'omit',
      signal: controller.signal,
    });
    if (response.status === 201 || response.status === 200) return { ok: true };
    const code = STATUS_CODES[response.status] ?? 'unknown';
    let message: string | undefined;
    if (code === 'validation') {
      try {
        const body = (await response.json()) as { error?: { message?: unknown } };
        if (typeof body?.error?.message === 'string') message = body.error.message.slice(0, 300);
      } catch {
        // cuerpo no JSON
      }
    }
    return message ? { ok: false, code, message } : { ok: false, code };
  } catch {
    return { ok: false, code: 'network' };
  } finally {
    clearTimeout(timer);
  }
}

export type WidgetConfigOutcome =
  | { status: 'ok'; recordingEnabled: boolean; uatEnabled: boolean }
  | { status: 'rejected'; reason: 'key' | 'origin' }
  | { status: 'unknown' };

/**
 * Decide qué significa la respuesta de `GET /api/observation-widget/config`:
 * 200 con `data` → ok; 401 → clave; 403 → dominio; cualquier otra cosa (404, 429, 5xx, cuerpo sin `data`) → desconocido.
 */
export function classifyConfigResponse(status: number, body: unknown): WidgetConfigOutcome {
  if (status === 401) return { status: 'rejected', reason: 'key' };
  if (status === 403) return { status: 'rejected', reason: 'origin' };
  if (status !== 200) return { status: 'unknown' };
  const data = (body as { data?: unknown } | null | undefined)?.data;
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return { status: 'unknown' };
  const flags = data as { recordingEnabled?: unknown; uatEnabled?: unknown };
  return { status: 'ok', recordingEnabled: flags.recordingEnabled === true, uatEnabled: flags.uatEnabled === true };
}

/**
 * Consulta la configuración pública del proyecto. Nunca rechaza: red caída, CORS, tiempo agotado o JSON
 * inválido equivalen a `unknown`. `signal` externo permite cancelar al destruir el widget.
 */
export async function fetchWidgetConfig(
  config: { apiUrl: string; key: string },
  fetchImpl: typeof fetch = (input, init) => fetch(input, init),
  timeoutMs: number = CONFIG_TIMEOUT_MS,
  signal?: AbortSignal,
): Promise<WidgetConfigOutcome> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onExternalAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener('abort', onExternalAbort, { once: true });
  }
  try {
    const response = await fetchImpl(`${config.apiUrl.replace(/\/+$/, '')}${OBSERVATION_CONFIG_PATH}`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${config.key}` },
      credentials: 'omit',
      signal: controller.signal,
    });
    if (response.status === 401 || response.status === 403) return classifyConfigResponse(response.status, null);
    let body: unknown = null;
    if (response.status === 200) {
      try {
        body = await response.json();
      } catch {
        return { status: 'unknown' };
      }
    }
    return classifyConfigResponse(response.status, body);
  } catch {
    return { status: 'unknown' };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onExternalAbort);
  }
}
