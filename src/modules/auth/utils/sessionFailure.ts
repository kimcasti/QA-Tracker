export type SessionFailure = 'expired' | 'unavailable' | 'invalid';

const NETWORK_CODES = new Set(['ERR_NETWORK', 'ECONNABORTED', 'ETIMEDOUT', 'ECONNREFUSED']);

/**
 * Clasifica por qué falló la rehidratación de la sesión, sin depender de axios
 * (se detecta la forma del error). Pura, para poder probarla en Node.
 */
export function classifySessionFailure(error: unknown): SessionFailure {
  if (typeof error !== 'object' || error === null) return 'invalid';

  const candidate = error as {
    response?: { status?: unknown } | null;
    request?: unknown;
    code?: unknown;
    isAxiosError?: unknown;
  };

  if (candidate.response) {
    const status = candidate.response.status;
    if (status === 401) return 'expired';
    if (typeof status === 'number' && status >= 500) return 'unavailable';
    return 'invalid';
  }

  const isNetworkError =
    Boolean(candidate.request) ||
    (typeof candidate.code === 'string' && NETWORK_CODES.has(candidate.code)) ||
    candidate.isAxiosError === true;

  return isNetworkError ? 'unavailable' : 'invalid';
}
