import { hasMeaningfulEvidenceContent, stripHtmlToText } from '../../../utils/evidenceRichText';
import type { DraftData, SubmitFormData } from '../embed/protocol';
import type { ObservationShortcut } from '../embed/types';
import type { ObservationResult } from '../types/contract';

/** Estado completo del formulario (campos de antd + atajo elegido, que vive en estado de React). */
export interface FormState {
  reporterName?: string;
  reporterEmail?: string;
  result?: ObservationResult;
  category?: string;
  noteHtml?: string;
}

export function escapeHtml(text: string) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function normalizePlain(text: string) {
  return text
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&amp;/gi, '&')
    .replace(/&nbsp;| /gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function noteToPlain(html: string) {
  // stripHtmlToText no decodifica entidades salvo nbsp; se decodifican después de quitar etiquetas.
  return normalizePlain(stripHtmlToText(html));
}

/**
 * Nueva nota al elegir (o quitar) un atajo. Devuelve el HTML a poner (`''` vacía la nota)
 * o `undefined` si la nota no debe tocarse. Solo se sustituye una nota vacía o un `starter`
 * sin editar de cualquier atajo; lo escrito por la persona se respeta.
 */
export function resolveShortcutNote(
  currentHtml: string | undefined,
  next: ObservationShortcut | null,
  shortcuts: ObservationShortcut[],
): string | undefined {
  const isEmpty = !hasMeaningfulEvidenceContent(currentHtml);
  const plain = currentHtml ? noteToPlain(currentHtml) : '';
  const isUntouchedStarter =
    !isEmpty &&
    shortcuts.some(s => !!s.starter && normalizePlain(s.starter) === plain);

  if (!next) return isUntouchedStarter ? '' : undefined;
  if (!next.starter) return undefined;
  if (isEmpty || isUntouchedStarter) return `<p>${escapeHtml(next.starter)}</p>`;
  return undefined;
}

/** Borrador que se guarda en la página anfitriona. */
export function buildDraft(state: FormState): DraftData {
  const result = state.result ?? 'observation';
  return {
    reporterName: state.reporterName,
    reporterEmail: state.reporterEmail,
    result,
    category: state.category,
    noteHtml: hasMeaningfulEvidenceContent(state.noteHtml) ? state.noteHtml : undefined,
  };
}

/** Payload de envío: sin categoría cuando el resultado es «OK» y sin nota si está vacía. */
export function buildSubmitForm(
  state: FormState,
  screenshot: string | null = null,
  recording: string | null = null,
): SubmitFormData {
  const result = state.result ?? 'observation';
  const note = state.noteHtml ?? '';
  return {
    reporterName: (state.reporterName ?? '').trim(),
    reporterEmail: (state.reporterEmail ?? '').trim(),
    result,
    category: result === 'ok' ? undefined : state.category,
    noteHtml: hasMeaningfulEvidenceContent(note) ? note : undefined,
    // Excluyentes: con grabación no se propaga la foto.
    screenshot: recording ? null : screenshot,
    ...(recording ? { recording } : {}),
  };
}
