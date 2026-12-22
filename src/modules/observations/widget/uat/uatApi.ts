/**
 * Cliente HTTP mínimo de los endpoints públicos `/api/public-uat/*`, usado solo desde el iframe del widget.
 * No usa `config/http` (sus interceptores borran tokens guardados y envían informes de error con la URL, que
 * contendría el token). Nunca escribe el token en consola ni en mensajes de error: los errores llevan solo un código.
 */
import {
  classifyUatError,
  normalizeCaseUpdate,
  normalizeSessionResponse,
  type UatCase,
  type UatErrorCode,
  type UatSaveBody,
  type UatSessionData,
} from './uatLogic';

export const UAT_TIMEOUT_MS = 30_000;

export interface UatApiConfig {
  /** Misma URL base que el resto del cliente (`VITE_API_URL`); vacía = mismo origen. */
  baseUrl: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

export class UatApiError extends Error {
  code: UatErrorCode;
  status: number;

  constructor(code: UatErrorCode, status: number) {
    super(`uat:${code}`);
    this.name = 'UatApiError';
    this.code = code;
    this.status = status;
  }
}

async function request(
  config: UatApiConfig,
  token: string,
  suffix: string,
  method: 'GET' | 'POST',
  body?: unknown,
): Promise<unknown> {
  const fetchImpl = config.fetchImpl ?? ((input: RequestInfo | URL, init?: RequestInit) => fetch(input, init));
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.timeoutMs ?? UAT_TIMEOUT_MS);
  try {
    const url = `${config.baseUrl.replace(/\/+$/, '')}/api/public-uat/${encodeURIComponent(token)}${suffix}`;
    let response: Response;
    try {
      response = await fetchImpl(url, {
        method,
        headers: body === undefined ? { Accept: 'application/json' } : { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
        credentials: 'omit',
        signal: controller.signal,
      });
    } catch {
      throw new UatApiError('network', 0);
    }
    let json: unknown = null;
    try {
      json = await response.json();
    } catch {
      // cuerpo vacío o no JSON
    }
    if (!response.ok) {
      const message = (json as { error?: { message?: unknown } } | null)?.error?.message;
      throw new UatApiError(classifyUatError(response.status, typeof message === 'string' ? message : ''), response.status);
    }
    return json;
  } finally {
    clearTimeout(timer);
  }
}

function requireSession(json: unknown, status = 200): UatSessionData {
  const data = normalizeSessionResponse(json);
  if (!data) throw new UatApiError('unknown', status);
  return data;
}

export async function fetchUatSession(config: UatApiConfig, token: string): Promise<UatSessionData> {
  return requireSession(await request(config, token, '', 'GET'));
}

export async function saveUatResult(
  config: UatApiConfig,
  token: string,
  resultDocumentId: string,
  body: UatSaveBody,
): Promise<Pick<UatCase, 'result' | 'notes' | 'evidenceImage'>> {
  const json = await request(config, token, `/results/${encodeURIComponent(resultDocumentId)}`, 'POST', { data: body });
  const update = normalizeCaseUpdate(json);
  if (!update) throw new UatApiError('unknown', 200);
  return update;
}

export async function completeUatSession(config: UatApiConfig, token: string): Promise<UatSessionData> {
  return requireSession(await request(config, token, '/complete', 'POST', {}));
}
