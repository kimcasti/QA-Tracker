/**
 * Traducción central de los errores de la API a textos para la persona usuaria.
 * Módulo puro (sin axios ni navegador) para poder probarlo en Node.
 *
 * Contrato de la API: en casos conocidos manda `error.details.code`. Si el código no
 * llega (la API y el cliente se despliegan por separado), todo cae en los textos
 * de siempre.
 */

export const API_ERROR_CODES = {
  ORGANIZATION_INACTIVE: 'ORGANIZATION_INACTIVE',
  MEMBERSHIP_INACTIVE: 'MEMBERSHIP_INACTIVE',
  MEMBERSHIP_REQUIRED: 'MEMBERSHIP_REQUIRED',
  ROLE_NOT_ALLOWED: 'ROLE_NOT_ALLOWED',
  PROJECT_NOT_ASSIGNED: 'PROJECT_NOT_ASSIGNED',
  PLAN_LIMIT_REACHED: 'PLAN_LIMIT_REACHED',
  PLAN_FEATURE_UNAVAILABLE: 'PLAN_FEATURE_UNAVAILABLE',
  AI_LIMIT_REACHED: 'AI_LIMIT_REACHED',
  EXPORT_LIMIT_REACHED: 'EXPORT_LIMIT_REACHED',
  INVITATION_EMAIL_FAILED: 'INVITATION_EMAIL_FAILED',
  PROJECT_ARCHIVED: 'PROJECT_ARCHIVED',
  PROJECT_HAS_RUNNING_JOB: 'PROJECT_HAS_RUNNING_JOB',
} as const;

export const ACTIVE_MEMBERSHIP_REQUIRED_MESSAGE =
  'An active organization membership is required.';
export const INACTIVE_MEMBERSHIP_MESSAGE = 'Your organization membership is inactive.';
export const INACTIVE_ORGANIZATION_MESSAGE = 'Your organization is inactive.';

export const ROLE_NOT_ALLOWED_TEXT = 'Tu rol no tiene permiso para realizar esta acción.';
export const PROJECT_NOT_ASSIGNED_TEXT = 'Este proyecto no está asignado a tu usuario.';
export const GENERIC_FORBIDDEN_TEXT = 'No tienes permiso para realizar esta acción.';
export const PROJECT_ARCHIVED_TEXT =
  'Este proyecto está archivado y solo se puede consultar. Recupéralo para volver a editarlo.';
export const SERVER_FAILURE_TEXT = 'Algo falló en el servidor. Inténtalo de nuevo en unos minutos.';

export type AccessRestrictionReason = 'inactive_organization' | 'inactive_membership';

/** Códigos cuyo mensaje ya viene en español desde la API y se muestra tal cual. */
const PASS_THROUGH_CODES = new Set<string>([
  API_ERROR_CODES.PLAN_LIMIT_REACHED,
  API_ERROR_CODES.PLAN_FEATURE_UNAVAILABLE,
  API_ERROR_CODES.AI_LIMIT_REACHED,
  API_ERROR_CODES.EXPORT_LIMIT_REACHED,
  API_ERROR_CODES.INVITATION_EMAIL_FAILED,
  API_ERROR_CODES.PROJECT_ARCHIVED,
  API_ERROR_CODES.PROJECT_HAS_RUNNING_JOB,
]);

/** Texto crudo de axios cuando la respuesta no trae cuerpo útil. */
function isRawAxiosStatusMessage(message: string, status: number) {
  return message === `Request failed with status code ${status}`;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
}

/** Lee `error.details.code` del cuerpo de una respuesta de error de Strapi. */
export function readApiErrorCode(data: unknown): string | undefined {
  const details = asRecord(asRecord(asRecord(data)?.error)?.details);
  const code = details?.code;
  return typeof code === 'string' && code ? code : undefined;
}

/** Lee `error.message` (o `message`) del cuerpo de una respuesta de error. */
export function readApiErrorMessage(data: unknown): string | undefined {
  const record = asRecord(data);
  const nested = asRecord(record?.error)?.message;
  if (typeof nested === 'string' && nested) return nested;
  const flat = record?.message;
  return typeof flat === 'string' && flat ? flat : undefined;
}

export interface ApiErrorInfo {
  status?: number;
  code?: string;
  message?: string;
}

/**
 * Motivo de acceso restringido (organización o membresía inactiva) o `null`.
 * Reconoce el código y, si no llega, el mensaje de siempre.
 */
export function classifyAccessRestriction({
  status,
  code,
  message,
}: ApiErrorInfo): AccessRestrictionReason | null {
  if (status !== 403) return null;

  if (code === API_ERROR_CODES.ORGANIZATION_INACTIVE || message === INACTIVE_ORGANIZATION_MESSAGE) {
    return 'inactive_organization';
  }

  if (
    code === API_ERROR_CODES.MEMBERSHIP_INACTIVE ||
    code === API_ERROR_CODES.MEMBERSHIP_REQUIRED ||
    message === INACTIVE_MEMBERSHIP_MESSAGE ||
    message === ACTIVE_MEMBERSHIP_REQUIRED_MESSAGE
  ) {
    return 'inactive_membership';
  }

  return null;
}

/**
 * Cuenta bloqueada por un administrador (la API la bloquea al desactivar la única membresía).
 * Strapi lo responde con 400 y solo tras validar la contraseña, así que no revela cuentas.
 */
export function isBlockedAccountError({ status, message }: ApiErrorInfo): boolean {
  if (status !== 400 || !message) return false;
  const key = message.trim().replace(/[.\s]+$/, '').toLowerCase();
  return key === 'your account has been blocked by an administrator';
}

/** Texto para mostrar. Lo que no se reconoce se devuelve igual que llegó. */
export function translateApiErrorMessage({ status, code, message }: ApiErrorInfo): string {
  const text = message ?? '';

  if (code === API_ERROR_CODES.ROLE_NOT_ALLOWED) return ROLE_NOT_ALLOWED_TEXT;
  if (code === API_ERROR_CODES.PROJECT_NOT_ASSIGNED) return PROJECT_NOT_ASSIGNED_TEXT;

  if (
    code === API_ERROR_CODES.PROJECT_ARCHIVED &&
    (!text.trim() || isRawAxiosStatusMessage(text, status ?? 0))
  ) {
    return PROJECT_ARCHIVED_TEXT;
  }

  if (code && PASS_THROUGH_CODES.has(code) && text.trim()) return text;

  if (status === 403) {
    const normalized = text.trim();
    if (!normalized || normalized === 'Forbidden' || isRawAxiosStatusMessage(normalized, 403)) {
      return GENERIC_FORBIDDEN_TEXT;
    }
    return text;
  }

  if (typeof status === 'number' && status >= 500) {
    const normalized = text.trim();
    if (
      !normalized ||
      normalized === 'Internal Server Error' ||
      isRawAxiosStatusMessage(normalized, status)
    ) {
      return SERVER_FAILURE_TEXT;
    }
  }

  return text;
}
