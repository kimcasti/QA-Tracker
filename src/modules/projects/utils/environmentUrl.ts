export const ENVIRONMENT_URL_MAX_LENGTH = 255;

export type EnvironmentUrlResult = { ok: true; value: string } | { ok: false };

const INVALID: EnvironmentUrlResult = { ok: false };
const SCHEME_PREFIX = /^[a-z][a-z0-9+.-]*:\/\//i;
// Espacios (incluidos los internos) y caracteres de control.
// eslint-disable-next-line no-control-regex
const WHITESPACE_OR_CONTROL = /[\s\u0000-\u001f\u007f-\u009f]/;

/**
 * Normaliza la URL de un entorno (test o producción). Debe mantenerse igual que
 * la validación del backend. Un valor vacío es válido y devuelve `''`.
 */
export function normalizeEnvironmentUrl(value: unknown): EnvironmentUrlResult {
  if (value === undefined || value === null) return { ok: true, value: '' };
  if (typeof value !== 'string') return INVALID;

  const trimmed = value.trim();
  if (!trimmed) return { ok: true, value: '' };
  if (WHITESPACE_OR_CONTROL.test(trimmed)) return INVALID;
  if (trimmed.length > ENVIRONMENT_URL_MAX_LENGTH) return INVALID;

  const candidate = SCHEME_PREFIX.test(trimmed) ? trimmed : `https://${trimmed}`;

  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return INVALID;
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') return INVALID;
  if (url.username || url.password) return INVALID;
  if (url.hostname !== 'localhost' && !url.hostname.includes('.') && !url.hostname.startsWith('[')) {
    return INVALID;
  }

  const result =
    url.pathname === '/' && !url.search && !url.hash ? url.href.replace(/\/$/, '') : url.href;
  if (result.length > ENVIRONMENT_URL_MAX_LENGTH) return INVALID;

  return { ok: true, value: result };
}
