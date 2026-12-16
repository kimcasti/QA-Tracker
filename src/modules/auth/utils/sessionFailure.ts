import {
  classifyAccessRestriction,
  readApiErrorCode,
  readApiErrorMessage,
} from '../../../config/http/apiErrorMessages';
import type { AccessRestrictionReason } from '../../../config/http/apiErrorMessages';

export type SessionFailure = 'expired' | 'unavailable' | 'invalid' | AccessRestrictionReason;

/** Error de inicio de sesión por organización o membresía inactiva (la escena de acceso suspendido). */
export class AccessRestrictedError extends Error {
  readonly reason: AccessRestrictionReason;

  constructor(reason: AccessRestrictionReason, message: string) {
    super(message);
    this.name = 'AccessRestrictedError';
    this.reason = reason;
  }
}

export function isAccessRestrictedError(error: unknown): error is AccessRestrictedError {
  return error instanceof AccessRestrictedError;
}

const NETWORK_CODES = new Set(['ERR_NETWORK', 'ECONNABORTED', 'ETIMEDOUT', 'ECONNREFUSED']);

/**
 * Clasifica por qué falló la rehidratación de la sesión, sin depender de axios
 * (se detecta la forma del error). Pura, para poder probarla en Node.
 */
export function classifySessionFailure(error: unknown): SessionFailure {
  if (typeof error !== 'object' || error === null) return 'invalid';

  const candidate = error as {
    response?: { status?: unknown; data?: unknown } | null;
    request?: unknown;
    code?: unknown;
    isAxiosError?: unknown;
  };

  if (candidate.response) {
    const status = candidate.response.status;
    if (status === 401) return 'expired';
    if (status === 403) {
      const data = candidate.response.data;
      const restriction = classifyAccessRestriction({
        status,
        code: readApiErrorCode(data),
        message: readApiErrorMessage(data),
      });
      if (restriction) return restriction;
    }
    if (typeof status === 'number' && status >= 500) return 'unavailable';
    return 'invalid';
  }

  const isNetworkError =
    Boolean(candidate.request) ||
    (typeof candidate.code === 'string' && NETWORK_CODES.has(candidate.code)) ||
    candidate.isAxiosError === true;

  return isNetworkError ? 'unavailable' : 'invalid';
}
