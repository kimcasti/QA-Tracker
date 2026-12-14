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

/**
 * ¿Tiene el proyecto activada la grabación de pantalla? Cualquier fallo (401, red, CORS, servidor
 * antiguo con 404, tiempo agotado, cuerpo inesperado) equivale a `false`, en silencio.
 */
export async function fetchRecordingEnabled(
  config: { apiUrl: string; key: string },
  fetchImpl: typeof fetch = (input, init) => fetch(input, init),
  timeoutMs: number = CONFIG_TIMEOUT_MS,
): Promise<boolean> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(`${config.apiUrl.replace(/\/+$/, '')}${OBSERVATION_CONFIG_PATH}`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${config.key}` },
      credentials: 'omit',
      signal: controller.signal,
    });
    if (!response.ok) return false;
    const body = (await response.json()) as { data?: { recordingEnabled?: unknown } };
    return body?.data?.recordingEnabled === true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}
