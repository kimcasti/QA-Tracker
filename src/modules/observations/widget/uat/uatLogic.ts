/**
 * Lógica pura (sin DOM, sin red) del modo «Sesión UAT» del widget: entrada del código, clasificación de errores,
 * normalización de las respuestas de `/api/public-uat/*`, progreso y cuerpo de guardado.
 * No importa `config/http` ni nada con efectos: el token no debe pasar por interceptores ni informes de error.
 */
import {
  extractFirstImageSrc,
  hasMeaningfulEvidenceContent,
  mergeEvidenceContentWithImage,
} from '../../../../utils/evidenceRichText';

export type UatResultValue = 'passed' | 'failed' | 'blocked' | 'not_executed';
export const UAT_RESULT_VALUES: readonly UatResultValue[] = ['passed', 'failed', 'blocked', 'not_executed'];

export type UatErrorCode =
  | 'invalid'
  | 'expired'
  | 'revoked'
  | 'unavailable'
  | 'readOnly'
  | 'notAllowed'
  | 'incomplete'
  | 'stale'
  | 'network'
  | 'unknown';

/** Errores tras los cuales la sesión ya no se puede usar: se borra el token guardado. */
export const UAT_FATAL_ERRORS: readonly UatErrorCode[] = ['invalid', 'expired', 'revoked', 'unavailable'];

export interface UatPermissions {
  readOnly: boolean;
  allowResultEditing: boolean;
  allowCommentEditing: boolean;
  allowEvidenceUpload: boolean;
}

export interface UatSessionInfo extends UatPermissions {
  status: string;
  expiresAt: string | null;
  completedAt: string | null;
  participantName: string;
  deliveryNotes: string;
}

export interface UatCase {
  documentId: string;
  orderIndex: number;
  result: UatResultValue;
  notes: string;
  evidenceImage: string | null;
  module: string;
  functionalityName: string;
  title: string;
  description: string;
  preconditions: string;
  testSteps: string;
  expectedResult: string;
}

export interface UatSessionData {
  session: UatSessionInfo;
  title: string;
  cases: UatCase[];
}

/** Cambios sin guardar de un caso. `notesHtml` solo existe si la persona tocó el comentario. */
export interface UatDraft {
  result?: UatResultValue;
  notesHtml?: string;
}

export interface UatSaveBody {
  result?: UatResultValue;
  notes?: string | null;
  evidenceImage?: string | null;
}

// ---------------------------------------------------------------------------------------------
// Entrada del código

const TOKEN_PATTERN = /^[A-Za-z0-9_-]+\.\d+\.[A-Za-z0-9_-]+$/;
export const UAT_TOKEN_MAX_LENGTH = 512;

/** Acepta el enlace completo (`…/uat/<token>`, con barra final, query o hash) o el token solo. */
export function parseUatSessionCode(input: string): string | null {
  if (typeof input !== 'string') return null;
  let value = input.trim();
  const marker = value.indexOf('/uat/');
  if (marker >= 0) value = value.slice(marker + '/uat/'.length).split(/[/?#]/)[0];
  try {
    value = decodeURIComponent(value);
  } catch {
    return null;
  }
  if (!value || value.length > UAT_TOKEN_MAX_LENGTH || !TOKEN_PATTERN.test(value)) return null;
  return value;
}

// ---------------------------------------------------------------------------------------------
// Errores

/** Convierte estado HTTP + mensaje de la API en un código propio. El mensaje crudo nunca se muestra. */
export function classifyUatError(status: number | null | undefined, message?: string | null): UatErrorCode {
  if (!status) return 'network';
  const text = String(message ?? '').toLowerCase();
  if (status === 404) return 'invalid';
  if (status === 400) {
    if (text.includes('invalid public uat token')) return 'invalid';
    if (text.includes('saved result')) return 'incomplete';
    if (text.includes('session changed')) return 'stale';
    return 'unknown';
  }
  if (status === 403) {
    if (text.includes('does not allow')) return 'notAllowed';
    if (text.includes('has expired')) return 'expired';
    if (text.includes('no longer available')) return 'revoked';
    if (text.includes('read-only') || text.includes('already closed')) return 'readOnly';
    // Strapi sustituye el mensaje de los 403 por «Forbidden»: sesión revocada, caducada o cerrada son indistinguibles.
    return 'unavailable';
  }
  return 'unknown';
}

// ---------------------------------------------------------------------------------------------
// Normalización de respuestas

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function str(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function strOrNull(value: unknown): string | null {
  return typeof value === 'string' && value ? value : null;
}

export function isUatResultValue(value: unknown): value is UatResultValue {
  return typeof value === 'string' && (UAT_RESULT_VALUES as readonly string[]).includes(value);
}

function normalizeCase(raw: unknown, index: number): UatCase | null {
  if (!isRecord(raw) || typeof raw.documentId !== 'string' || !raw.documentId) return null;
  const functionality = isRecord(raw.functionality) ? raw.functionality : {};
  const testCase = isRecord(raw.testCase) ? raw.testCase : {};
  return {
    documentId: raw.documentId,
    orderIndex: typeof raw.orderIndex === 'number' ? raw.orderIndex : index,
    result: isUatResultValue(raw.result) ? raw.result : 'not_executed',
    notes: str(raw.notes),
    evidenceImage: strOrNull(raw.evidenceImage),
    module: str(functionality.module),
    functionalityName: str(functionality.name),
    title: str(testCase.title),
    description: str(testCase.description),
    preconditions: str(testCase.preconditions),
    testSteps: str(testCase.testSteps),
    expectedResult: str(testCase.expectedResult),
  };
}

/** Respuesta de `GET /:token` y de `POST /:token/complete` (`{ data: { session, testRun } }`). */
export function normalizeSessionResponse(body: unknown): UatSessionData | null {
  const data = isRecord(body) && isRecord(body.data) ? body.data : null;
  const session = data && isRecord(data.session) ? data.session : null;
  if (!session) return null;
  const testRun = isRecord(data?.testRun) ? data.testRun : null;
  const rawResults = testRun && Array.isArray(testRun.results) ? testRun.results : [];
  const cases = rawResults
    .map((item, index) => normalizeCase(item, index))
    .filter((item): item is UatCase => item !== null)
    .sort((a, b) => a.orderIndex - b.orderIndex);
  return {
    session: {
      status: str(session.status),
      expiresAt: strOrNull(session.expiresAt),
      completedAt: strOrNull(session.completedAt),
      readOnly: session.readOnly === true,
      allowResultEditing: session.allowResultEditing !== false,
      allowCommentEditing: session.allowCommentEditing !== false,
      allowEvidenceUpload: session.allowEvidenceUpload !== false,
      participantName: str(session.participantName),
      deliveryNotes: str(session.deliveryNotes).trim(),
    },
    title: str(testRun?.title),
    cases,
  };
}

/** Respuesta de `POST /:token/results/:id`: solo lo que cambia en el caso. */
export function normalizeCaseUpdate(body: unknown): Pick<UatCase, 'result' | 'notes' | 'evidenceImage'> | null {
  const item = isRecord(body) && isRecord(body.data) ? body.data : null;
  if (!item) return null;
  return {
    result: isUatResultValue(item.result) ? item.result : 'not_executed',
    notes: str(item.notes),
    evidenceImage: strOrNull(item.evidenceImage),
  };
}

// ---------------------------------------------------------------------------------------------
// Sesión

export function isSessionClosed(session: UatSessionInfo): boolean {
  return session.readOnly || session.status === 'completed';
}

export function permissionsOf(session: UatSessionInfo): UatPermissions {
  return {
    readOnly: isSessionClosed(session),
    allowResultEditing: session.allowResultEditing,
    allowCommentEditing: session.allowCommentEditing,
    allowEvidenceUpload: session.allowEvidenceUpload,
  };
}

export function countWithResult(cases: readonly UatCase[]): number {
  return cases.filter(item => item.result !== 'not_executed').length;
}

export function countByResult(cases: readonly UatCase[]) {
  return {
    passed: cases.filter(item => item.result === 'passed').length,
    failed: cases.filter(item => item.result === 'failed').length,
    blocked: cases.filter(item => item.result === 'blocked').length,
    notExecuted: cases.filter(item => item.result === 'not_executed').length,
  };
}

export function firstPendingCaseId(cases: readonly UatCase[]): string | undefined {
  return cases.find(item => item.result === 'not_executed')?.documentId;
}

/** Misma convención que `derivePublicUatEvidencePayload`: notas = HTML (o null si vacío); imagen = primera `<img>`. */
export function deriveUatEvidence(html: string | null | undefined): { notes: string | null; evidenceImage: string | null } {
  const value = String(html ?? '');
  return {
    notes: hasMeaningfulEvidenceContent(value) ? value : null,
    evidenceImage: extractFirstImageSrc(value) || null,
  };
}

/** HTML con el que arranca el editor: las notas guardadas más la imagen de evidencia si no está dentro. */
export function caseCommentHtml(item: Pick<UatCase, 'notes' | 'evidenceImage'>): string {
  return mergeEvidenceContentWithImage(item.notes, item.evidenceImage);
}

/**
 * Cuerpo de `POST /results/:id`: SOLO campos permitidos por la sesión y que hayan cambiado
 * (la API responde 403 si llega un campo no permitido, aunque sea `null`).
 */
export function buildUatSaveBody(item: UatCase, draft: UatDraft | undefined, permissions: UatPermissions): UatSaveBody {
  const body: UatSaveBody = {};
  if (permissions.readOnly || !draft) return body;
  if (permissions.allowResultEditing && draft.result !== undefined && draft.result !== item.result) {
    body.result = draft.result;
  }
  if (draft.notesHtml !== undefined) {
    const next = deriveUatEvidence(draft.notesHtml);
    const current = deriveUatEvidence(caseCommentHtml(item));
    if (permissions.allowCommentEditing && next.notes !== current.notes) body.notes = next.notes;
    if (permissions.allowEvidenceUpload && next.evidenceImage !== current.evidenceImage) {
      body.evidenceImage = next.evidenceImage;
    }
  }
  return body;
}

export function isUatCaseDirty(item: UatCase, draft: UatDraft | undefined, permissions: UatPermissions): boolean {
  return Object.keys(buildUatSaveBody(item, draft, permissions)).length > 0;
}

export function hasUnsavedUatChanges(
  cases: readonly UatCase[],
  drafts: Readonly<Record<string, UatDraft | undefined>>,
  permissions: UatPermissions,
): boolean {
  return cases.some(item => isUatCaseDirty(item, drafts[item.documentId], permissions));
}

export type UatFinishBlock = 'closed' | 'noCases' | 'missingResults' | 'unsaved' | null;

/** «Finalizar» solo si todos los casos tienen resultado guardado distinto de «sin ejecutar» y no hay cambios pendientes. */
export function uatFinishBlock(
  data: UatSessionData,
  drafts: Readonly<Record<string, UatDraft | undefined>>,
): UatFinishBlock {
  const permissions = permissionsOf(data.session);
  if (permissions.readOnly) return 'closed';
  if (!data.cases.length) return 'noCases';
  if (data.cases.some(item => item.result === 'not_executed')) return 'missingResults';
  if (hasUnsavedUatChanges(data.cases, drafts, permissions)) return 'unsaved';
  return null;
}

// ---------------------------------------------------------------------------------------------
// Texto

export function fillTemplate(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? String(values[key]) : match));
}

export function formatUatDate(iso: string | null | undefined, lang: string): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  try {
    return new Intl.DateTimeFormat(lang, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
  } catch {
    return null;
  }
}
