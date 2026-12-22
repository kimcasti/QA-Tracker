/**
 * Traducción central de los errores de la API a textos para la persona usuaria.
 * Módulo puro (sin axios ni navegador) para poder probarlo en Node.
 *
 * Contrato de la API: en casos conocidos manda `error.details.code`. Si el código no
 * llega (la API y el cliente se despliegan por separado), todo cae en los textos
 * de siempre.
 *
 * Idioma: con la interfaz en español todo se comporta como siempre (los mensajes de la API,
 * escritos en español, se muestran tal cual). Con la interfaz en inglés cada código conocido
 * se muestra con su texto en inglés, usando los datos de `details` cuando existen; un código
 * desconocido o sin código cae en el texto de la API.
 *
 * Códigos con texto propio del cliente (MEMBER_ALREADY_ACTIVE, INVITATION_ALREADY_PENDING,
 * LAST_ACTIVE_OWNER, PUBLIC_UAT_SESSION_ACTIVE, BILLING_REQUEST_PLAN_NOT_APPLIED): se muestran en el idioma de la interfaz, sea cual sea el texto de la API.
 * Como la API y el cliente se despliegan por separado, si llega uno de sus mensajes ANTIGUOS
 * en inglés sin código, se reconoce por su texto exacto (`LEGACY_MESSAGE_CODES`) y se trata
 * como el código correspondiente; así el español funciona aunque la API aún no esté desplegada.
 */
import { currentLanguage, currentLocale, formatNumber, tr } from '../../i18n/format';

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
  FUNCTIONALITY_HAS_TEST_CASES: 'FUNCTIONALITY_HAS_TEST_CASES',
  SPRINT_IN_USE: 'SPRINT_IN_USE',
  PUBLIC_UAT_SESSION_ACTIVE: 'PUBLIC_UAT_SESSION_ACTIVE',
  OBSERVATIONS_CLOSED: 'OBSERVATIONS_CLOSED',
  JIRA_SEND_UNCERTAIN: 'JIRA_SEND_UNCERTAIN',
  JIRA_SEND_IN_PROGRESS: 'JIRA_SEND_IN_PROGRESS',
  JIRA_SEND_REJECTED: 'JIRA_SEND_REJECTED',
  BILLING_REQUEST_PLAN_NOT_APPLIED: 'BILLING_REQUEST_PLAN_NOT_APPLIED',
  MEMBER_ALREADY_ACTIVE: 'MEMBER_ALREADY_ACTIVE',
  INVITATION_ALREADY_PENDING: 'INVITATION_ALREADY_PENDING',
  LAST_ACTIVE_OWNER: 'LAST_ACTIVE_OWNER',
} as const;

export const ACTIVE_MEMBERSHIP_REQUIRED_MESSAGE =
  'An active organization membership is required.';
export const INACTIVE_MEMBERSHIP_MESSAGE = 'Your organization membership is inactive.';
export const INACTIVE_ORGANIZATION_MESSAGE = 'Your organization is inactive.';

/**
 * Textos para la persona usuaria: funciones, no constantes, para que se calculen en el
 * momento de uso (y no en el idioma del arranque).
 */
export const roleNotAllowedText = () => tr('apiErrors.roleNotAllowed');
export const projectNotAssignedText = () => tr('apiErrors.projectNotAssigned');
export const genericForbiddenText = () => tr('apiErrors.genericForbidden');
export const projectArchivedText = () => tr('apiErrors.projectArchived');
export const serverFailureText = () => tr('apiErrors.serverFailure');
export const unexpectedApiErrorText = () => tr('apiErrors.unexpected');

/** Códigos con texto propio del cliente, en el idioma de la interfaz. */
const OWN_TEXT_CODE_KEYS: Record<string, string> = {
  [API_ERROR_CODES.MEMBER_ALREADY_ACTIVE]: 'apiErrors.code.memberAlreadyActive',
  [API_ERROR_CODES.INVITATION_ALREADY_PENDING]: 'apiErrors.code.invitationAlreadyPending',
  [API_ERROR_CODES.LAST_ACTIVE_OWNER]: 'apiErrors.code.lastActiveOwner',
  [API_ERROR_CODES.PUBLIC_UAT_SESSION_ACTIVE]: 'apiErrors.code.publicUatSessionActive',
  [API_ERROR_CODES.BILLING_REQUEST_PLAN_NOT_APPLIED]: 'apiErrors.code.billingRequestPlanNotApplied',
};

/** Mensajes antiguos en inglés (sin código) de esos errores, por texto exacto. */
const LEGACY_MESSAGE_CODES: Record<string, string> = {
  'This email already has active access in the organization.': API_ERROR_CODES.MEMBER_ALREADY_ACTIVE,
  'There is already a pending invitation for this email.': API_ERROR_CODES.INVITATION_ALREADY_PENDING,
  'The organization must keep at least one active owner.': API_ERROR_CODES.LAST_ACTIVE_OWNER,
};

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

/** Lee `error.details` (datos que acompañan al código) o `undefined` si no hay. */
export function readApiErrorDetails(data: unknown): Record<string, unknown> | undefined {
  return asRecord(asRecord(asRecord(data)?.error)?.details) ?? undefined;
}

export interface ApiErrorInfo {
  status?: number;
  code?: string;
  message?: string;
  /** `error.details` de la respuesta: límites, contadores, plan… según el código. */
  details?: Record<string, unknown>;
}

const PLAN_NAMES: Record<string, string> = { starter: 'Starter', growth: 'Growth', enterprise: 'Enterprise' };
const UPGRADE_PLAN_NAMES: Record<string, string | undefined> = { starter: 'Growth', growth: 'Enterprise' };
const PLAN_RESOURCE_KEYS: Record<string, string> = {
  projects: 'apiErrors.planResource.projects',
  users: 'apiErrors.planResource.users',
  features: 'apiErrors.planResource.features',
  testCases: 'apiErrors.planResource.testCases',
};
const SPRINT_USAGE_KEYS: Array<[string, string]> = [
  ['functionalityCount', 'apiErrors.sprintUsage.functionality'],
  ['executionCount', 'apiErrors.sprintUsage.execution'],
  ['cycleCount', 'apiErrors.sprintUsage.cycle'],
  ['planEventCount', 'apiErrors.sprintUsage.planEvent'],
  ['bugCount', 'apiErrors.sprintUsage.bug'],
];

function planKey(details?: Record<string, unknown>) {
  const plan = typeof details?.plan === 'string' ? details.plan.toLowerCase() : '';
  return plan in PLAN_NAMES ? plan : undefined;
}

function countValue(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : undefined;
}

function planMessage(key: string, upgradeKey: string, plan: string, extra: Record<string, unknown> = {}) {
  const upgradePlan = UPGRADE_PLAN_NAMES[plan];
  return upgradePlan
    ? tr(upgradeKey, { ...extra, plan: PLAN_NAMES[plan], upgradePlan })
    : tr(key, { ...extra, plan: PLAN_NAMES[plan] });
}

function monthlyLimitMessage(base: string, withLimit: string, details?: Record<string, unknown>) {
  const limit = countValue(details?.limit);
  return limit === undefined ? tr(base) : tr(withLimit, { count: limit, limit: formatNumber(limit) });
}

function sprintUsageList(details?: Record<string, unknown>) {
  const parts = SPRINT_USAGE_KEYS.flatMap(([field, key]) => {
    const count = countValue(details?.[field]);
    return count ? [tr(key, { count })] : [];
  });
  if (!parts.length) return undefined;
  return new Intl.ListFormat(currentLocale(), { style: 'long', type: 'conjunction' }).format(parts);
}

/**
 * Texto en inglés de un código conocido, o `undefined` si el código no se conoce o faltan
 * los datos necesarios (entonces se usa el texto de la API).
 */
function englishTextForCode(code: string, details?: Record<string, unknown>): string | undefined {
  switch (code) {
    case API_ERROR_CODES.PLAN_LIMIT_REACHED: {
      const plan = planKey(details);
      const limit = countValue(details?.limit);
      const resourceKey = typeof details?.limitKey === 'string' ? PLAN_RESOURCE_KEYS[details.limitKey] : undefined;
      if (!plan || limit === undefined || !resourceKey) return undefined;
      return planMessage('apiErrors.code.planLimit', 'apiErrors.code.planLimitUpgrade', plan, {
        limit: formatNumber(limit),
        resource: tr(resourceKey, { count: limit }),
      });
    }
    case API_ERROR_CODES.PLAN_FEATURE_UNAVAILABLE: {
      const plan = planKey(details);
      return plan ? planMessage('apiErrors.code.planFeature', 'apiErrors.code.planFeatureUpgrade', plan) : undefined;
    }
    case API_ERROR_CODES.AI_LIMIT_REACHED:
      return monthlyLimitMessage('apiErrors.code.aiLimit', 'apiErrors.code.aiLimitCount', details);
    case API_ERROR_CODES.EXPORT_LIMIT_REACHED:
      return monthlyLimitMessage('apiErrors.code.exportLimit', 'apiErrors.code.exportLimitCount', details);
    case API_ERROR_CODES.INVITATION_EMAIL_FAILED:
      return tr('apiErrors.code.invitationEmailFailed');
    case API_ERROR_CODES.PROJECT_ARCHIVED:
      return tr('apiErrors.code.projectArchived');
    case API_ERROR_CODES.PROJECT_HAS_RUNNING_JOB:
      return tr('apiErrors.code.projectHasRunningJob');
    case API_ERROR_CODES.FUNCTIONALITY_HAS_TEST_CASES: {
      const count = countValue(details?.caseCount);
      return count ? tr('apiErrors.code.functionalityHasTestCasesCount', { count }) : tr('apiErrors.code.functionalityHasTestCases');
    }
    case API_ERROR_CODES.SPRINT_IN_USE: {
      const list = sprintUsageList(details);
      return list ? tr('apiErrors.code.sprintInUse', { list }) : undefined;
    }
    case API_ERROR_CODES.OBSERVATIONS_CLOSED:
      return tr('apiErrors.code.observationsClosed');
    case API_ERROR_CODES.JIRA_SEND_IN_PROGRESS:
      return tr('apiErrors.code.jiraSendInProgress');
    case API_ERROR_CODES.JIRA_SEND_UNCERTAIN:
      return tr('apiErrors.code.jiraSendUncertain');
    default:
      // JIRA_SEND_REJECTED lleva el motivo de Jira dentro del texto: se muestra el de la API.
      return undefined;
  }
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
export function translateApiErrorMessage({ status, code: rawCode, message, details }: ApiErrorInfo): string {
  const text = message ?? '';
  const code = rawCode ?? LEGACY_MESSAGE_CODES[text.trim()];

  const ownTextKey = code ? OWN_TEXT_CODE_KEYS[code] : undefined;
  if (ownTextKey) return tr(ownTextKey);

  if (code === API_ERROR_CODES.ROLE_NOT_ALLOWED) return roleNotAllowedText();
  if (code === API_ERROR_CODES.PROJECT_NOT_ASSIGNED) return projectNotAssignedText();

  if (code && currentLanguage() === 'en') {
    const known = englishTextForCode(code, details);
    if (known) return known;
  }

  if (
    code === API_ERROR_CODES.PROJECT_ARCHIVED &&
    (!text.trim() || isRawAxiosStatusMessage(text, status ?? 0))
  ) {
    return projectArchivedText();
  }

  if (code && PASS_THROUGH_CODES.has(code) && text.trim()) return text;

  if (status === 403) {
    const normalized = text.trim();
    if (!normalized || normalized === 'Forbidden' || isRawAxiosStatusMessage(normalized, 403)) {
      return genericForbiddenText();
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
      return serverFailureText();
    }
  }

  return text;
}
