import {t} from './strings';

/** Dónde ocurrió el error: decide qué texto se le explica a la persona. */
export type ErrorScope =
  | 'uat-open'
  | 'uat-save'
  | 'uat-complete'
  | 'connect'
  | 'runs'
  | 'run-open'
  | 'note-save'
  | 'state-change'
  | 'ai-conclusion'
  | 'capture';

type ErrorShape = {message?: unknown; status?: unknown; kind?: unknown; uncertain?: unknown; name?: unknown};

const SESSION_SCOPES: readonly ErrorScope[] = ['connect', 'runs', 'run-open', 'note-save', 'state-change', 'ai-conclusion'];
const SCOPES_WITH_OWN_MESSAGES: readonly ErrorScope[] = ['connect', 'capture'];

// Los mensajes propios están escritos en español llano: empiezan con mayúscula y terminan en punto.
// Un error inesperado del navegador (inglés, URLs, nombres de excepciones) no pasa este filtro.
const OWN_MESSAGE = /^[A-ZÁÉÍÓÚÑ¿¡][^]*[.!?»]$/;
const TECHNICAL = /https?:|localhost|\bfetch\b|\bAPI\b|TypeError|DOMException|\bat\s+\S+:\d+/i;

function isOwnMessage(message: unknown): message is string {
  return typeof message === 'string' && message.length <= 400 && OWN_MESSAGE.test(message.trim()) && !TECHNICAL.test(message);
}

function shape(error: unknown): ErrorShape {
  return error && typeof error === 'object' ? (error as ErrorShape) : {};
}

function statusOf(error: unknown): number | undefined {
  const status = shape(error).status;
  return typeof status === 'number' ? status : undefined;
}

/** True cuando la sesión de QA Tracker caducó y hay que volver a conectar. */
export function isSessionExpired(error: unknown, scope: ErrorScope): boolean {
  return statusOf(error) === 401 && SESSION_SCOPES.includes(scope);
}

function scopedStatusMessage(status: number, scope: ErrorScope): string | undefined {
  if (scope === 'uat-open') {
    if (status === 400) return t('error.uatOpen.400');
    if (status === 403) return t('error.uatOpen.403');
    if (status === 404 || status === 410) return t('error.uatOpen.notFound');
  }
  if (scope === 'uat-save') {
    if (status === 403) return t('error.uatSave.403');
    if (status === 404) return t('error.uatSave.404');
  }
  if (scope === 'uat-complete') {
    if (status === 400) return t('error.uatComplete.400');
    if (status === 403) return t('error.uatComplete.403');
    if (status === 404 || status === 410) return t('error.uatOpen.notFound');
  }
  if (SESSION_SCOPES.includes(scope) && status === 401) return t('error.sessionExpired');
  if ((scope === 'runs' || scope === 'run-open') && status === 403) return t('error.runs.403');
  if ((scope === 'note-save' || scope === 'state-change') && status === 403) return t('error.noteSave.403');
  if (scope === 'run-open' && status === 404) return t('error.runOpen.404');
  if ((scope === 'note-save' || scope === 'state-change') && status === 409) return t('error.noteSave.409');
  return undefined;
}

/** La IA es opcional: todo fallo deja claro que se puede seguir escribiendo a mano. */
function explainAiError(info: ErrorShape & {code?: unknown; detail?: unknown}, status: number | undefined): string {
  const detail = typeof info.detail === 'string' ? info.detail : '';
  if (status === 401) return t('error.sessionExpired');
  if (info.code === 'EXPLORATORY_CONCLUSION_NO_NOTES') return t('error.ai.noNotes');
  if (info.code === 'EXPLORATORY_CONCLUSION_NOT_ACTIVE') return t('error.ai.notActive');
  if (status === 403) return t(info.code === 'AI_LIMIT_REACHED' ? 'error.ai.limit' : 'error.ai.403');
  if (info.kind === 'timeout' || detail === 'AI_PROVIDER_TIMEOUT') return t('error.ai.timeout');
  if (info.kind === 'network') return t('error.ai.network');
  return t('error.ai.generic');
}

/**
 * Convierte cualquier error en una frase para la persona: qué pasó y qué hacer.
 * Nunca incluye URLs, códigos ni jerga técnica.
 */
export function explainError(error: unknown, scope: ErrorScope): string {
  const info = shape(error);
  const status = statusOf(error);
  if (scope === 'ai-conclusion') return explainAiError(info, status);
  if (status !== undefined) {
    const specific = scopedStatusMessage(status, scope);
    if (specific) return specific;
    if (status === 413) return t('error.tooLarge');
  }
  if (info.uncertain === true) return scope === 'uat-complete' ? t('error.uatComplete.uncertain') : t('error.uncertain');
  if (info.kind === 'network') return t('error.network');
  if (info.kind === 'timeout') return t('error.timeout');
  if (status !== undefined && status >= 500) return t('error.server');
  const isValidation = info.kind === 'validation' && status === undefined;
  const ownMessage = SCOPES_WITH_OWN_MESSAGES.includes(scope) && error instanceof Error && status === undefined;
  if ((isValidation || ownMessage) && isOwnMessage(info.message)) return info.message;
  return t('common.genericError');
}
