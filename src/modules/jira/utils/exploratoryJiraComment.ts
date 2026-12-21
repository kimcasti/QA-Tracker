import type { ExploratoryNoteType } from '../../test-runs/types/exploratory';
import { safeReferenceUrl } from '../../test-runs/components/exploratoryNotebookModel';
import { hasMeaningfulEvidenceContent } from '../../../utils/evidenceRichText';
import { buildExploratoryRunModel, exploratoryNoteTitle, type ExploratoryRunPdfData } from '../../../utils/exploratoryRunPdf';
import { tr } from '../../../i18n/format';
import { normalizeSite, siteHost } from './jiraSite';

export const JIRA_COMMENT_MAX = 16000;
export const JIRA_PDF_MAX_BYTES = 25 * 1024 * 1024;
/** Línea final del comentario: sigue el idioma de la interfaz de quien lo envía. */
export const pdfLine = () => tr('settings.jira_comment.pdf_line');
/** Todas las versiones de la línea (idioma actual, es y en), para reconocerla aunque se cambie de idioma. */
const knownPdfLines = () => [...new Set([pdfLine(), tr('settings.jira_comment.pdf_line', { lng: 'es' }), tr('settings.jira_comment.pdf_line', { lng: 'en' })])];

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decodeEntities = (value: string) => value.replace(/&(?:#(\d+)|#x([\da-f]+)|([a-z]+));/gi, (match, dec, hex, name) => {
  if (name) return ENTITIES[name.toLowerCase()] ?? match;
  try { return String.fromCodePoint(dec ? Number(dec) : parseInt(hex, 16)); } catch { return match; }
});

/** Rich text to plain text: paragraphs stay separated by a blank line, list items become «- » lines. */
export function htmlToCommentText(html?: string | null): string {
  if (!html) return '';
  const text = decodeEntities(String(html)
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '')
    .replace(/<img\b[^>]*>/gi, '')
    .replace(/<li\b[^>]*>/gi, '\n- ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(?:td|th)>/gi, ' | ')
    .replace(/<\/tr>/gi, '\n')
    .replace(/<\/(?:p|div|h[1-6]|blockquote|pre|ul|ol|table)>/gi, '\n\n')
    .replace(/<[^>]*>/g, ''));
  const lines = text.split('\n').map(line => line.replace(/[ \t ]+/g, ' ').replace(/\s*\|\s*$/, '').trim());
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').replace(/(^- [^\n]*)\n{2,}(?=- )/gm, '$1\n').trim();
}

const TYPE_ORDER: ExploratoryNoteType[] = ['Observación', 'Bug', 'Correcto', 'Mejora', 'Pregunta'];
// The keys are plural-aware («1 correcta» / «2 correctas»); the type values themselves are stored data.
const TYPE_KEYS: Record<ExploratoryNoteType, string> = {
  'Observación': 'settings.jira_comment.type_observation', Bug: 'settings.jira_comment.type_bug', Correcto: 'settings.jira_comment.type_ok',
  Mejora: 'settings.jira_comment.type_improvement', Pregunta: 'settings.jira_comment.type_question',
};
const oneLine = (value: string) => value.replace(/\s+/g, ' ').trim();

/** Cuts without splitting a surrogate pair. */
function cut(value: string, length: number) {
  let end = Math.max(0, length);
  const code = value.charCodeAt(end - 1);
  if (end > 0 && code >= 0xd800 && code <= 0xdbff) end -= 1;
  return value.slice(0, end).trimEnd();
}

export function buildExploratoryJiraComment({ testRun, functionalities, withPdf, max = JIRA_COMMENT_MAX }:
  ExploratoryRunPdfData & { withPdf: boolean; max?: number }): string {
  const model = buildExploratoryRunModel({ testRun, functionalities });
  const meta = [
    testRun.tester?.trim() && tr('settings.jira_comment.tester', { value: oneLine(testRun.tester) }),
    testRun.environment && String(testRun.environment).trim() && tr('settings.jira_comment.environment', { value: oneLine(String(testRun.environment)) }),
    testRun.sprint?.trim() && tr('settings.jira_comment.sprint', { value: oneLine(testRun.sprint) }),
    tr('settings.jira_comment.state', { value: model.stateLabel }),
  ].filter(Boolean).join(' · ');
  const types = TYPE_ORDER.map((type, index) => ({ type, index, count: model.typeCounts[type] }))
    .filter(item => item.count > 0)
    .sort((left, right) => right.count - left.count || left.index - right.index)
    .map(item => tr(TYPE_KEYS[item.type], { count: item.count })).join(', ');
  const summary = `${tr('settings.jira_comment.notes', { count: model.counts.notes })}${types ? `: ${types}` : ''}${model.counts.images ? ` · ${tr('settings.jira_comment.images', { count: model.counts.images })}` : ''}`;
  const head = [tr('settings.jira_comment.title', { title: oneLine(testRun.title || tr('settings.jira_comment.default_title')) }), meta, summary].join('\n');

  const bugLines: string[] = [];
  for (const group of model.groups) {
    for (const note of group.notes) {
      if (note.type !== 'Bug') continue;
      const url = safeReferenceUrl(note.jiraIssueUrl);
      bugLines.push(`- ${oneLine(exploratoryNoteTitle(note))} (${oneLine(group.label)})${url ? ` ${url}` : ''}`);
    }
  }
  const conclusions = hasMeaningfulEvidenceContent(model.notebook.conclusionsHtml) ? htmlToCommentText(model.notebook.conclusionsHtml) : '';
  const conclusionsHeading = tr('settings.jira_comment.conclusions_heading');
  const tail = withPdf ? pdfLine() : '';
  const join = (blocks: string[]) => blocks.filter(Boolean).join('\n\n');
  const bugsBlock = (count: number) => !bugLines.length ? ''
    : `${tr('settings.jira_comment.bugs_heading')}\n${[...bugLines.slice(0, count), ...(count < bugLines.length ? [`- ${tr('settings.jira_comment.more_bugs', { count: bugLines.length - count })}`] : [])].join('\n')}`;

  if (conclusions) {
    const overhead = join([head, bugsBlock(bugLines.length), `${conclusionsHeading}\n`, tail]).length;
    const full = join([head, bugsBlock(bugLines.length), `${conclusionsHeading}\n${conclusions}`, tail]);
    if (full.length <= max) return full;
    const budget = max - overhead;
    if (budget >= 2) {
      return join([head, bugsBlock(bugLines.length), `${conclusionsHeading}\n${cut(conclusions, budget - 1)}…`, tail]);
    }
  }
  for (let count = bugLines.length; count >= 0; count -= 1) {
    const result = join([head, bugsBlock(count), tail]);
    if (result.length <= max) return result;
  }
  return `${cut(join([head, tail]), max - 1)}…`;
}

/** Adds or removes only the final PDF line, keeping whatever else was edited. */
export function setPdfLine(comment: string, withPdf: boolean): string {
  const trimmed = comment.trimEnd();
  const present = knownPdfLines().find(line => trimmed === line || trimmed.endsWith(`\n${line}`));
  if (withPdf) {
    if (present || !trimmed) return comment;
    return `${trimmed}\n\n${pdfLine()}`;
  }
  return present ? trimmed.slice(0, trimmed.length - present.length).trimEnd() : comment;
}

const KEY = /^[A-Za-z][A-Za-z0-9_]*-\d+$/;
const KEY_IN_PATH = /\/browse\/([A-Za-z][A-Za-z0-9_]*-\d+)(?:[/?#]|$)/;
export type IssueInput = { ok: true; key: string; error?: undefined } | { ok: false; error: string; key?: undefined };

/** Accepts a key (LPAS-123) or the URL of an issue on the configured site. */
export function parseIssueInput(raw: string, site?: string | null): IssueInput {
  const value = raw.trim();
  if (KEY.test(value)) return { ok: true, key: value.toUpperCase() };
  if (/^https?:\/\//i.test(value)) {
    let url: URL;
    try { url = new URL(value); } catch { return { ok: false, error: tr('settings.jira_comment.invalid_link') }; }
    if (site && normalizeSite(site) !== url.origin.toLowerCase()) {
      return { ok: false, error: tr('settings.jira_comment.other_site', { host: url.host, site: siteHost(site) }) };
    }
    const selected = url.searchParams.get('selectedIssue')?.trim() ?? '';
    const key = KEY.test(selected) ? selected : url.pathname.match(KEY_IN_PATH)?.[1];
    return key ? { ok: true, key: key.toUpperCase() } : { ok: false, error: tr('settings.jira_comment.no_key_in_link') };
  }
  return { ok: false, error: value ? tr('settings.jira_comment.enter_key_or_link') : tr('settings.jira_comment.enter_key') };
}

/** UUID v4 that also works without crypto.randomUUID (insecure http contexts). */
export function newSendId(): string {
  const api = typeof globalThis !== 'undefined' ? globalThis.crypto : undefined;
  if (api && typeof api.randomUUID === 'function') return api.randomUUID();
  const bytes = new Uint8Array(16);
  if (api && typeof api.getRandomValues === 'function') api.getRandomValues(bytes);
  else for (let index = 0; index < 16; index += 1) bytes[index] = Math.floor(Math.random() * 256);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map(byte => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export interface SendIntent { id: string; issueKey: string }
/**
 * One sendId per logical attempt: it survives every retry while the modal is open, even if the
 * comment or the PDF checkbox change (the server accepts different content after a rejection).
 * It is renewed only when the ticket changes; the caller also drops it when the modal reopens
 * or the person confirms they checked the ticket after an uncertain result.
 */
export function resolveSendIntent(current: SendIntent | null, issueKey: string, makeId: () => string = newSendId): SendIntent {
  return current && current.issueKey === issueKey ? current : { id: makeId(), issueKey };
}

export type SendFailureKind = 'uncertain' | 'in-progress' | 'rejected' | 'unknown';
/** `unknown`: nothing known about the outcome (network, client timeout or 5xx without a code). */
export function classifySendFailure({ status, code }: { status?: number; code?: string }): SendFailureKind {
  if (code === 'JIRA_SEND_UNCERTAIN') return 'uncertain';
  if (code === 'JIRA_SEND_IN_PROGRESS') return 'in-progress';
  if (code === 'JIRA_SEND_REJECTED') return 'rejected';
  if (code) return 'rejected';
  return status === undefined || status >= 500 ? 'unknown' : 'rejected';
}
