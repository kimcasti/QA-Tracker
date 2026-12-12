import {evidenceImageSources, sanitizeEvidence} from './browser';
import type {PlannedEnvironmentSource} from './format';

export type UatResultValue = 'passed' | 'failed' | 'blocked' | 'not_executed';
export const UAT_RESULTS: readonly UatResultValue[] = ['passed', 'failed', 'blocked', 'not_executed'];

export type UatCase = {
  documentId: string;
  result?: string;
  notes?: string;
  evidenceImage?: string | null;
  functionality?: {code?: string | null; name?: string; module?: string} | null;
  testCase?: {title?: string; description?: string; preconditions?: string; testSteps?: string; expectedResult?: string} | null;
};

export type UatSession = {
  status: string;
  readOnly?: boolean;
  completionLocked?: boolean;
  expiresAt?: string | null;
  completedAt?: string | null;
  allowResultEditing?: boolean;
  allowCommentEditing?: boolean;
  allowEvidenceUpload?: boolean;
  participantName?: string;
  deliveryNotes?: string;
};

export type UatDetail = {
  session: UatSession;
  testRun: PlannedEnvironmentSource & {documentId: string; title: string; status?: string; results: UatCase[]};
};

/** Lo que la persona puede cambiar en un caso. */
export type UatValues = {result: UatResultValue; notes: string; evidenceImage: string};

export const SAFE_DATA_IMAGE = /^data:image\/(png|jpe?g|gif|webp);base64,[a-z0-9+/]+=*$/i;

const asResult = (value: unknown): UatResultValue => (UAT_RESULTS.includes(value as UatResultValue) ? (value as UatResultValue) : 'not_executed');

/** Valores de un caso tal como están en el servidor (con el HTML ya saneado). */
export function valuesOf(item: Pick<UatCase, 'result' | 'notes' | 'evidenceImage'> | null | undefined): UatValues {
  return {result: asResult(item?.result), notes: sanitizeEvidence(item?.notes), evidenceImage: item?.evidenceImage || ''};
}

export function sameValues(a: UatValues, b: UatValues): boolean {
  return a.result === b.result && a.notes === b.notes && a.evidenceImage === b.evidenceImage;
}

/**
 * Con el enlace que permite comentar y subir evidencia, la evidencia es la primera imagen del comentario (como en la web).
 * Si el comentario no tiene imágenes, vuelve al valor guardado. Una imagen que no sea una captura válida ni lo ya guardado se ignora.
 */
export function evidenceFollowingNotes(notes: string, saved: string): string {
  const first = evidenceImageSources(notes)[0];
  return first && (SAFE_DATA_IMAGE.test(first) || first === saved) ? first : saved;
}

/** Lee un borrador respaldado; ignora cualquier cosa que no tenga la forma esperada. */
export function parseUatDraft(payload: unknown): UatValues | undefined {
  if (!payload || typeof payload !== 'object') return undefined;
  const {result, notes, evidenceImage} = payload as Record<string, unknown>;
  if (!UAT_RESULTS.includes(result as UatResultValue) || typeof notes !== 'string') return undefined;
  const image = typeof evidenceImage === 'string' && SAFE_DATA_IMAGE.test(evidenceImage) ? evidenceImage : '';
  return {result: result as UatResultValue, notes: sanitizeEvidence(notes), evidenceImage: image};
}

const finished = (status?: string) => ['final', 'completed'].includes(status ?? '');

/** La evaluación ya no admite cambios (cerrada, revocada, bloqueada o finalizada). */
export function isClosed(detail: UatDetail): boolean {
  const {session, testRun} = detail;
  return session.readOnly !== false || session.status !== 'active' || !!session.completionLocked || finished(testRun.status);
}

/** El enlace venció según el reloj de este equipo. */
export function isExpired(session: UatSession): boolean {
  if (!session.expiresAt) return false;
  const time = Date.parse(session.expiresAt);
  return !Number.isFinite(time) || time <= Date.now();
}
