import type { ExploratoryNote, ExploratoryNotebookData } from '../types/exploratory';
import { hasMeaningfulEvidenceContent, stripHtmlToText } from '../../../utils/evidenceRichText';
import { tr } from '../../../i18n/format';

export const NOTE_TYPES = { 'Observación': 'Observación', Bug: 'Bug', Correcto: 'Correcto', Mejora: 'Mejora', Pregunta: 'Pregunta' } as const;
const NOTE_TYPE_KEYS: Record<keyof typeof NOTE_TYPES, string> = {
  'Observación': 'observation', Bug: 'bug', Correcto: 'correct', Mejora: 'improvement', Pregunta: 'question',
};
/** Etiqueta visible de un tipo de nota; el valor guardado no cambia. */
export function labelNoteType(type: string, count = 1): string {
  const key = NOTE_TYPE_KEYS[type as keyof typeof NOTE_TYPES];
  return key ? tr(`execution.noteType.${key}`, { count }) : type;
}
export function generalTemplate(): string {
  return `<p><strong>${tr('execution.exploratory.template.goalTitle')}</strong></p><p>${tr('execution.exploratory.template.goalHint')}</p><p><strong>${tr('execution.exploratory.template.resultsTitle')}</strong></p><p>${tr('execution.exploratory.template.resultsHint')}</p><p><strong>${tr('execution.exploratory.template.pendingTitle')}</strong></p><p>${tr('execution.exploratory.template.pendingHint')}</p><p><strong>${tr('execution.exploratory.template.nextTitle')}</strong></p><p>${tr('execution.exploratory.template.nextHint')}</p>`;
}
export function safeReferenceUrl(value?: string): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value.trim());
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : undefined;
  } catch { return undefined; }
}
export function prepareExploratoryIssue(testRunId: string, note: ExploratoryNote) {
  if (!note.title.trim()) throw new Error(tr('execution.exploratory.titleRequired'));
  const images = [...note.contentHtml.matchAll(/<img\b[^>]*\bsrc=["']([^"']+)["']/gi)].map(match => match[1]);
  const evidenceImage = images.find(src => /^data:image\/(?:png|jpe?g|webp);base64,[a-z0-9+/]+=*$/i.test(src));
  return { testRunId, exploratoryNoteId: note.id, title: note.title.trim(),
    description: stripHtmlToText(note.contentHtml).replace(/&amp;/gi, '&').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&quot;/gi, '"').replace(/&#39;/gi, "'"),
    ...(evidenceImage ? { evidenceImage } : {}) };
}

export function noteIsDirty(note: ExploratoryNote, saved?: ExploratoryNote): boolean {
  if (!saved) return Boolean(note.title.trim() || hasMeaningfulEvidenceContent(note.contentHtml) || note.jiraIssueKey || note.jiraIssueUrl);
  return (['functionalityId', 'type', 'title', 'contentHtml', 'jiraIssueKey', 'jiraIssueUrl'] as const).some(key => (note[key] || '') !== (saved[key] || ''));
}
export function notebookCounts(data: ExploratoryNotebookData) {
  return { notes: data.notes.length, bugs: data.notes.filter(note => note.type === 'Bug').length,
    images: data.notes.reduce((count, note) => count + (note.contentHtml.match(/<img\b/gi)?.length || 0), 0) };
}

type TypeCounts = Record<ExploratoryNote['type'], number>;
const emptyTypeCounts = (): TypeCounts => ({ 'Observación': 0, Bug: 0, Correcto: 0, Mejora: 0, Pregunta: 0 });

/** Derived only from persisted notes; leaves legacy manual progress untouched. */
export function notebookSummary(data: ExploratoryNotebookData) {
  const types = emptyTypeCounts();
  const groups = new Map<string, { functionalityId: string; notes: number; images: number; types: TypeCounts }>();
  for (const note of data.notes) {
    const row = groups.get(note.functionalityId) ?? { functionalityId: note.functionalityId, notes: 0, images: 0, types: emptyTypeCounts() };
    types[note.type] += 1;
    row.types[note.type] += 1;
    row.notes += 1;
    row.images += note.contentHtml.match(/<img\b/gi)?.length || 0;
    groups.set(note.functionalityId, row);
  }
  return { types, functionalities: [...groups.values()] };
}

/** Splits the scope by whether a functionality already has saved notes (drafts never count). Keeps the incoming order in both groups. */
export function splitByNotes<T extends { id: string }>(functionalities: readonly T[], data: Pick<ExploratoryNotebookData, 'notes'>) {
  const noteCounts: Record<string, number> = {};
  for (const note of data.notes) noteCounts[note.functionalityId] = (noteCounts[note.functionalityId] || 0) + 1;
  const withoutNotes: T[] = [], withNotes: T[] = [];
  for (const item of functionalities) (noteCounts[item.id] ? withNotes : withoutNotes).push(item);
  return { withoutNotes, withNotes, noteCounts };
}

export function emptyNotebook(): ExploratoryNotebookData {
  return { schemaVersion: 1, revision: 0, state: 'active', conclusionsHtml: '', functionalityStates: {}, notes: [] };
}
export function newNote(functionalityId: string, id: string, now: string): ExploratoryNote {
  return { id, functionalityId, type: 'Observación', title: '', contentHtml: '', createdAt: now, updatedAt: now };
}
export function saveNote(data: ExploratoryNotebookData, note: ExploratoryNote, now: string): ExploratoryNotebookData {
  const existing = data.notes.find(item => item.id === note.id);
  const saved = { ...note, createdAt: existing?.createdAt ?? note.createdAt, updatedAt: now };
  if (!saved.jiraIssueKey) delete saved.jiraIssueKey;
  if (!saved.jiraIssueUrl) delete saved.jiraIssueUrl;
  return { ...data, notes: existing ? data.notes.map(item => item.id === note.id ? saved : item) : [...data.notes, saved] };
}
