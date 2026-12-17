import { jsPDF } from 'jspdf';
import dayjs from 'dayjs';
import { ExecutionStatus, Functionality, TestRun, TestType } from '../types';
import type { ExploratoryNote, ExploratoryNoteType } from '../modules/test-runs/types/exploratory';
import {
  emptyNotebook, NOTE_TYPES, notebookCounts, notebookSummary, safeReferenceUrl,
} from '../modules/test-runs/components/exploratoryNotebookModel';
import { hasMeaningfulEvidenceContent } from './evidenceRichText';
import { PdfReportBlock, pdfReportBlocks, TestRunPdfLayout } from './testRunPdfLayout';

export interface ExploratoryRunPdfData {
  testRun: TestRun;
  functionalities: Functionality[];
}

const TYPE_ORDER = Object.keys(NOTE_TYPES) as ExploratoryNoteType[];
const TYPE_LABELS: Record<ExploratoryNoteType, [string, string]> = {
  'Observación': ['Observación', 'Observaciones'], Bug: ['Bug', 'Bugs'], Correcto: ['Correcto', 'Correctos'],
  Mejora: ['Mejora', 'Mejoras'], Pregunta: ['Pregunta', 'Preguntas'],
};
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const TITLE_LIMIT = 160;

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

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
  if (!text) return 'Nota con evidencia';
  if (text.length <= TITLE_LIMIT) return text;
  const cut = text.slice(0, TITLE_LIMIT - 1);
  const atWord = cut.lastIndexOf(' ');
  return `${(atWord > TITLE_LIMIT / 2 ? cut.slice(0, atWord) : cut).replace(/[\s,;:.\-]+$/, '')}\u2026`;
}

function noteDate(value: string) {
  const date = dayjs(value);
  return value && date.isValid() ? date.format('DD/MM/YYYY HH:mm') : 'N/A';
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
    return found ? `${found.module || 'N/A'} / ${found.name || 'N/A'}` : `Funcionalidad ${key}`;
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
    const distribution = TYPE_ORDER.filter(type => row?.types[type]).map(type => `${TYPE_LABELS[type][0]}: ${row!.types[type]}`).join(', ');
    return { key, label: labelOf(key), notes, count: row?.notes ?? 0, distribution: distribution || '-', images: row?.images ?? 0 };
  });
  const counts = notebookCounts(normalized);
  const completed = notebook.state === 'completed' || testRun.status === ExecutionStatus.FINAL;
  return {
    notebook, groups, counts, typeCounts: summary.types,
    stateLabel: completed ? 'Finalizada' : notebook.state === 'paused' ? 'Pausada' : 'En curso',
    totalsLine: `Total: ${plural(counts.notes, 'nota', 'notas')} | ${plural(counts.images, 'imagen', 'imágenes')}`,
    typesLine: TYPE_ORDER.map(type => plural(summary.types[type], TYPE_LABELS[type][0], TYPE_LABELS[type][1])).join(' | '),
  };
}

export const buildExploratoryRunPdf = async (data: ExploratoryRunPdfData) => {
  const { testRun } = data;
  const model = buildExploratoryRunModel(data);
  const pdf = new jsPDF('p', 'mm', 'a4');
  const layout = new TestRunPdfLayout(pdf, testRun.title || 'Reporte de exploración');
  layout.text('Reporte de exploración', 18, true);
  layout.y += 3;
  layout.text(testRun.title || 'Exploración', 13, true);
  layout.y += 4;
  layout.text(`Fecha: ${testRun.executionDate || 'N/A'} | Sprint: ${testRun.sprint || 'N/A'} | Tester: ${testRun.tester || 'N/A'}`, 10);
  layout.text(`Build: ${testRun.buildVersion || 'N/A'} | Ambiente: ${testRun.environment || 'N/A'} | Estado de la exploración: ${model.stateLabel}`, 10);
  const description = String(testRun.description || '').trim();
  if (description) layout.section('Descripción', description.split(/\r?\n/).filter(line => line.trim()));

  layout.section('Resumen', [model.totalsLine, model.typesLine]);

  const tableRows = model.groups.map(group => [group.label, String(group.count), group.distribution, String(group.images)]
    .map(text => ({ text, header: false })));
  await layout.richSection('Resumen por funcionalidad', tableRows.length
    ? [{ kind: 'table', rows: [['Funcionalidad', 'Notas', 'Distribución por tipo', 'Evidencias'].map(text => ({ text, header: true })), ...tableRows] }]
    : [{ kind: 'text', text: 'Sin funcionalidades en el alcance.' }]);

  if (hasMeaningfulEvidenceContent(model.notebook.conclusionsHtml)) {
    await layout.richSection('Conclusiones', pdfReportBlocks(model.notebook.conclusionsHtml, false, { keepIcons: true }));
  } else layout.section('Conclusiones', ['Sin conclusiones registradas.']);

  if (!model.counts.notes) layout.section('Notas', ['Sin notas registradas.']);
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
        `Funcionalidad: ${group.label} | Fecha: ${noteDate(note.createdAt)}`,
        note.type,
        'Tipo',
      );
      if (hasMeaningfulEvidenceContent(note.contentHtml)) {
        const blocks: PdfReportBlock[] = pdfReportBlocks(note.contentHtml, false, { keepIcons: true });
        await layout.richSection('Contenido', blocks);
      }
      if (note.jiraIssueKey) {
        const url = safeReferenceUrl(note.jiraIssueUrl);
        layout.y += 1;
        layout.text(`Jira: ${note.jiraIssueKey}${url ? ` (${url})` : ''}`, 10);
      }
    }
  }
  layout.finish('Reporte de exploración');
  return pdf;
};

/** Same name for the download and for the copy attached elsewhere. */
export const exploratoryRunPdfFileName = (testRun: Pick<TestRun, 'title'>) => {
  const safeName = (testRun.title || 'Reporte_Exploracion').replace(/[\\/:*?"<>|]+/g, '_').trim();
  return `${safeName || 'Reporte_Exploracion'}_${dayjs().format('YYYYMMDD')}.pdf`;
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
