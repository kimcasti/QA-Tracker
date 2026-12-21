import { jsPDF } from 'jspdf';
import dayjs from 'dayjs';
import { ExecutionStatus, Functionality, TestRun, TestType } from '../types';
import i18n from '../i18n/i18n';
import { labelEnvironment } from '../i18n/labels';
import type { ExploratoryNote, ExploratoryNoteType } from '../modules/test-runs/types/exploratory';
import {
  emptyNotebook, labelNoteType, NOTE_TYPES, notebookCounts, notebookSummary, safeReferenceUrl,
} from '../modules/test-runs/components/exploratoryNotebookModel';
import { hasMeaningfulEvidenceContent } from './evidenceRichText';
import { PdfReportBlock, pdfReportBlocks, TestRunPdfLayout } from './testRunPdfLayout';
import { datePattern, tr } from '../i18n/format';

export interface ExploratoryRunPdfData {
  testRun: TestRun;
  functionalities: Functionality[];
}

const TYPE_ORDER = Object.keys(NOTE_TYPES) as ExploratoryNoteType[];
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const TITLE_LIMIT = 160;

/** DOM-free decoder: this model must also run where there is no DOMParser. */
function decodeEntities(value: string) {
  return value.replace(/&(?:#(\d+)|#x([\da-f]+)|([a-z]+));/gi, (match, dec, hex, name) => {
    if (name) return ENTITIES[name.toLowerCase()] ?? match;
    const code = dec ? Number(dec) : parseInt(hex, 16);
    try { return String.fromCodePoint(code); } catch { return match; }
  });
}

/** Block boundaries become line breaks so adjacent paragraphs, items and cells never merge. */
const BLOCK_BOUNDARY = /<\/?(?:p|div|li|ul|ol|tr|td|th|table|thead|tbody|caption|h[1-6]|blockquote|pre|hr)\b[^>]*>|<br\s*\/?>/gi;
const EMOJI = /\p{Extended_Pictographic}|\p{Regional_Indicator}|[\u200d\ufe0e\ufe0f\u20e3]/gu;

/** Own title in full; otherwise the first paragraph with text, without emoji, up to 160 characters. */
export function exploratoryNoteTitle(note: Pick<ExploratoryNote, 'title' | 'contentHtml'>) {
  const title = (note.title || '').trim();
  if (title) return title;
  const lines = decodeEntities((note.contentHtml || '').replace(BLOCK_BOUNDARY, '\n').replace(/<[^>]*>/g, ' '))
    .replace(EMOJI, '').split(/\r?\n/).map(line => line.replace(/\s+/g, ' ').trim());
  const text = lines.find(line => /[\p{L}\p{N}]/u.test(line));
  if (!text) return tr('execution.exploratoryPdf.noteWithEvidence');
  if (text.length <= TITLE_LIMIT) return text;
  const cut = text.slice(0, TITLE_LIMIT - 1);
  const atWord = cut.lastIndexOf(' ');
  return `${(atWord > TITLE_LIMIT / 2 ? cut.slice(0, atWord) : cut).replace(/[\s,;:.\-]+$/, '')}\u2026`;
}

function noteDate(value: string) {
  const date = dayjs(value);
  return value && date.isValid()
    ? date.format(datePattern('shortTime'))
    : tr('execution.exploratoryPdf.notAvailable');
}

/** Pure data model of the report: ordering, grouping and counts, no drawing. */
export function buildExploratoryRunModel({ testRun, functionalities }: ExploratoryRunPdfData) {
  const notebook = testRun.exploratoryNotebook ?? emptyNotebook();
  const byKey = new Map<string, Functionality>();
  for (const item of Array.isArray(functionalities) ? functionalities : []) {
    if (item.id) byKey.set(String(item.id), item);
    if (item.documentId) byKey.set(String(item.documentId), item);
  }
  // A note may reference a functionality by documentId while the scope uses id.
  // Both collapse to one canonical key so groups and table rows never duplicate.
  const canonical = (id: string) => { const found = byKey.get(String(id)); return found ? String(found.id || found.documentId) : String(id); };
  const labelOf = (key: string) => {
    const found = byKey.get(key);
    return found
      ? `${found.module || tr('execution.exploratoryPdf.notAvailable')} / ${found.name || tr('execution.exploratoryPdf.notAvailable')}`
      : tr('execution.exploratoryPdf.functionality', { key });
  };
  const normalized = { ...notebook, notes: notebook.notes.map(note => ({ ...note, functionalityId: canonical(note.functionalityId) })) };
  const summary = notebookSummary(normalized);
  const order: string[] = [];
  for (const id of [...(testRun.selectedFunctionalities || []).map(canonical), ...normalized.notes.map(note => note.functionalityId)]) {
    if (!order.includes(id)) order.push(id);
  }
  const groups = order.map(key => {
    const row = summary.functionalities.find(item => item.functionalityId === key);
    const notes = normalized.notes.filter(note => note.functionalityId === key)
      .sort((left, right) => (Date.parse(left.createdAt) || 0) - (Date.parse(right.createdAt) || 0));
    const distribution = TYPE_ORDER.filter(type => row?.types[type]).map(type => `${labelNoteType(type)}: ${row!.types[type]}`).join(', ');
    return { key, label: labelOf(key), notes, count: row?.notes ?? 0, distribution: distribution || '-', images: row?.images ?? 0 };
  });
  const counts = notebookCounts(normalized);
  const completed = notebook.state === 'completed' || testRun.status === ExecutionStatus.FINAL;
  return {
    notebook, groups, counts, typeCounts: summary.types,
    stateLabel: completed ? tr('execution.exploratoryPdf.stateFinished')
      : notebook.state === 'paused' ? tr('execution.exploratoryPdf.statePaused') : tr('execution.exploratoryPdf.stateInProgress'),
    totalsLine: tr('execution.exploratoryPdf.totalsLine', {
      notes: tr('execution.exploratoryPdf.notes', { count: counts.notes }),
      images: tr('execution.exploratoryPdf.images', { count: counts.images }),
    }),
    typesLine: TYPE_ORDER.map(type => `${summary.types[type]} ${labelNoteType(type, summary.types[type])}`).join(' | '),
  };
}

export const buildExploratoryRunPdf = async (data: ExploratoryRunPdfData) => {
  const { testRun } = data;
  const model = buildExploratoryRunModel(data);
  const pdf = new jsPDF('p', 'mm', 'a4');
  const layout = new TestRunPdfLayout(pdf, testRun.title || tr('execution.exploratoryPdf.reportTitle'));
  layout.text(tr('execution.exploratoryPdf.reportTitle'), 18, true);
  layout.y += 3;
  layout.text(testRun.title || tr('execution.exploratoryPdf.exploration'), 13, true);
  layout.y += 4;
  const na = tr('execution.exploratoryPdf.notAvailable');
  layout.text(tr('execution.exploratoryPdf.metaLine1', { date: testRun.executionDate || na, sprint: testRun.sprint || na, tester: testRun.tester || na }), 10);
  layout.text(tr('execution.exploratoryPdf.metaLine2', { build: testRun.buildVersion || na, environment: labelEnvironment(testRun.environment, i18n.t) || na, state: model.stateLabel }), 10);
  const description = String(testRun.description || '').trim();
  if (description) layout.section(tr('execution.exploratoryPdf.description'), description.split(/\r?\n/).filter(line => line.trim()));

  layout.section(tr('execution.exploratoryPdf.summary'), [model.totalsLine, model.typesLine]);

  const tableRows = model.groups.map(group => [group.label, String(group.count), group.distribution, String(group.images)]
    .map(text => ({ text, header: false })));
  await layout.richSection(tr('execution.exploratoryPdf.summaryByFunctionality'), tableRows.length
    ? [{ kind: 'table', rows: [[tr('execution.exploratoryPdf.colFunctionality'), tr('execution.exploratoryPdf.colNotes'), tr('execution.exploratoryPdf.colDistribution'), tr('execution.exploratoryPdf.colEvidence')].map(text => ({ text, header: true })), ...tableRows] }]
    : [{ kind: 'text', text: tr('execution.exploratoryPdf.noScope') }]);

  if (hasMeaningfulEvidenceContent(model.notebook.conclusionsHtml)) {
    await layout.richSection(tr('execution.exploratoryPdf.conclusions'), pdfReportBlocks(model.notebook.conclusionsHtml, false, { keepIcons: true }));
  } else layout.section(tr('execution.exploratoryPdf.conclusions'), [tr('execution.exploratoryPdf.noConclusions')]);

  if (!model.counts.notes) layout.section(tr('execution.exploratoryPdf.notesSection'), [tr('execution.exploratoryPdf.noNotes')]);
  let number = 0;
  for (const group of model.groups) {
    if (!group.notes.length) continue;
    layout.endCase();
    layout.ensure(50);
    layout.y += 4;
    layout.text(group.label, 13, true);
    for (const note of group.notes) {
      number += 1;
      layout.startCase(
        `${number}. ${exploratoryNoteTitle(note)}`,
        tr('execution.exploratoryPdf.noteMeta', { functionality: group.label, date: noteDate(note.createdAt) }),
        labelNoteType(note.type),
        tr('execution.exploratoryPdf.type'),
      );
      if (hasMeaningfulEvidenceContent(note.contentHtml)) {
        const blocks: PdfReportBlock[] = pdfReportBlocks(note.contentHtml, false, { keepIcons: true });
        await layout.richSection(tr('execution.exploratoryPdf.content'), blocks);
      }
      if (note.jiraIssueKey) {
        const url = safeReferenceUrl(note.jiraIssueUrl);
        layout.y += 1;
        layout.text(`Jira: ${note.jiraIssueKey}${url ? ` (${url})` : ''}`, 10);
      }
    }
  }
  layout.finish(tr('execution.exploratoryPdf.reportTitle'));
  return pdf;
};

/** Same name for the download and for the copy attached elsewhere. */
export const exploratoryRunPdfFileName = (testRun: Pick<TestRun, 'title'>) => {
  const defaultName = tr('execution.exploratoryPdf.fileNameDefault');
  const safeName = (testRun.title || defaultName).replace(/[\\/:*?"<>|]+/g, '_').trim();
  return `${safeName || defaultName}_${dayjs().format('YYYYMMDD')}.pdf`;
};

/**
 * Explorations live in the notebook. Legacy ones with only case results (no notes or
 * conclusions) keep the per-case report. One decision shared by download and attachment.
 */
export function shouldUseExploratoryReport(run: Pick<TestRun, 'testType' | 'exploratoryNotebook' | 'results'>) {
  const notebook = run.exploratoryNotebook;
  const hasNotebookContent = Boolean(
    notebook && (notebook.notes.length > 0 || hasMeaningfulEvidenceContent(notebook.conclusionsHtml)),
  );
  return run.testType === TestType.EXPLORATORY && (hasNotebookContent || run.results.length === 0);
}

export const exportExploratoryRunToPdf = async (data: ExploratoryRunPdfData) => {
  const pdf = await buildExploratoryRunPdf(data);
  pdf.save(exploratoryRunPdfFileName(data.testRun));
};
