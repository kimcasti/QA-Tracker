import './support/useLocale';
import test from 'node:test';
import assert from 'node:assert/strict';
import { ExecutionStatus } from '../src/types';
import { buildExploratoryRunModel, buildExploratoryRunPdf, exploratoryNoteTitle } from '../src/utils/exploratoryRunPdf';
import { loadPdfInlineImage, validatePdfImageSource } from '../src/utils/pdfInlineImage';

// Node has no DOM: notes here carry no HTML content, so pdfReportBlocks (which
// needs DOMParser) is never called. Rich content is covered in the browser test
// scripts/test-exploratory-pdf.test.mjs.
const features: any[] = [
  { id: '1', documentId: 'doc-1', module: 'Pacientes', name: 'Alta' },
  { id: '2', documentId: 'doc-2', module: 'Citas', name: 'Agenda' },
  { id: '3', documentId: 'doc-3', module: 'Citas', name: 'Sin notas' },
  { id: '4', documentId: 'doc-4', module: 'Extra', name: 'Solo en notas' },
];
const note = (id: string, functionalityId: string, type: string, createdAt: string, extra: object = {}) =>
  ({ id, functionalityId, type, title: `Nota ${id}`, contentHtml: '', createdAt, updatedAt: createdAt, ...extra });
const run = (notes: any[], extra: object = {}, notebook: object = {}): any => ({
  id: 'r', title: 'Exploración', description: '', status: ExecutionStatus.DRAFT, selectedFunctionalities: ['1', '2', '3'],
  exploratoryNotebook: { schemaVersion: 1, revision: 1, state: 'active', conclusionsHtml: '', functionalityStates: {}, notes, ...notebook }, ...extra,
});

test('model groups in scope order, keeps empty functionalities, resolves id/documentId without duplicates', () => {
  const model = buildExploratoryRunModel({ testRun: run([
    note('a', 'doc-2', 'Bug', '2026-03-02T10:00:00Z'),
    note('b', '2', 'Mejora', '2026-03-01T10:00:00Z', { contentHtml: '<img src="x">' }),
    note('c', '1', 'Bug', '2026-03-01T09:00:00Z'),
    note('d', 'doc-4', 'Pregunta', '2026-03-01T09:00:00Z'),
    note('e', '99', 'Correcto', '2026-03-01T09:00:00Z'),
  ]), functionalities: features });
  assert.deepEqual(model.groups.map(group => group.label), ['Pacientes / Alta', 'Citas / Agenda', 'Citas / Sin notas', 'Extra / Solo en notas', 'Funcionalidad 99']);
  assert.deepEqual(model.groups.map(group => group.count), [1, 2, 0, 1, 1]);
  assert.deepEqual(model.groups[1].notes.map(item => item.id), ['b', 'a'], 'ascending createdAt');
  assert.equal(model.groups[1].distribution, 'Bug: 1, Mejora: 1');
  assert.equal(model.groups[1].images, 1);
  assert.equal(model.groups[2].distribution, '-');
  assert.equal(model.counts.notes, 5);
});

test('summary uses singular and plural and the status reflects state', () => {
  const one = buildExploratoryRunModel({ testRun: run([note('a', '1', 'Bug', '2026-01-01T00:00:00Z')]), functionalities: features });
  assert.equal(one.totalsLine, 'Total: 1 nota | 0 imágenes');
  assert.match(one.typesLine, /^0 Observaciones \| 1 Bug \| 0 Correctos \| 0 Mejoras \| 0 Preguntas$/);
  assert.equal(one.stateLabel, 'En curso');
  assert.equal(buildExploratoryRunModel({ testRun: run([], {}, { state: 'paused' }), functionalities: features }).stateLabel, 'Pausada');
  assert.equal(buildExploratoryRunModel({ testRun: run([], {}, { state: 'completed' }), functionalities: features }).stateLabel, 'Finalizada');
  assert.equal(buildExploratoryRunModel({ testRun: run([], { status: ExecutionStatus.FINAL }), functionalities: features }).stateLabel, 'Finalizada');
});

test('missing notebook behaves as an empty one', () => {
  const model = buildExploratoryRunModel({ testRun: run([], { exploratoryNotebook: null }), functionalities: features });
  assert.equal(model.counts.notes, 0);
  assert.equal(model.groups.length, 3);
});

test('note title falls back to the first paragraph, without emoji, complete up to 160 characters', () => {
  assert.equal(exploratoryNoteTitle({ title: '  Con título largo y completo que no se recorta aunque pase de ochenta caracteres, porque es propio ', contentHtml: '<p>x</p>' }),
    'Con título largo y completo que no se recorta aunque pase de ochenta caracteres, porque es propio');
  assert.equal(exploratoryNoteTitle({ title: '', contentHtml: '<p>Cámara &amp; sensor &lt;ok&gt; &#39;x&#39;</p>' }), "Cámara & sensor <ok> 'x'");
  const ninety = `Permite registrar ${'una acción '.repeat(7)}completa`;
  assert.ok(ninety.length > 80 && ninety.length <= 160);
  assert.equal(exploratoryNoteTitle({ title: '', contentHtml: `<p>${ninety} ✅</p><p>Segundo párrafo distinto</p>` }), ninety, 'only the first paragraph, no emoji, nothing cut');
  assert.equal(exploratoryNoteTitle({ title: '', contentHtml: '<p>⚠️ Alerta 👨‍💻 visible 🇨🇴</p>' }), 'Alerta visible');
  const long = exploratoryNoteTitle({ title: '', contentHtml: `<p>${'palabra '.repeat(40)}</p>` });
  assert.ok(long.length <= 160 && long.endsWith('palabra\u2026'), long);
  const unbroken = exploratoryNoteTitle({ title: '', contentHtml: `<p>${'x'.repeat(300)}</p>` });
  assert.equal(unbroken.length, 160);
  for (const html of ['<p>Uno</p><p>Dos</p>', 'Uno<br>Dos', '<div>Uno</div><div>Dos</div>', '<ul><li>Uno</li><li>Dos</li></ul>', '<ol><li><p>Uno</p></li><li>Dos</li></ol>', '<table><tr><td>Uno</td><td>Dos</td></tr></table>', '<p>Uno</p>\n<p>Dos</p>']) {
    assert.equal(exploratoryNoteTitle({ title: '', contentHtml: html }), 'Uno', html);
  }
  assert.equal(exploratoryNoteTitle({ title: '', contentHtml: '<p>✅</p><p>Después</p>' }), 'Después');
  assert.equal(exploratoryNoteTitle({ title: '', contentHtml: '<img src="data:image/png;base64,AAAA">' }), 'Nota con evidencia');
});

test('PDF renders header, empty states, grouped notes in order and Jira URL only when safe', async () => {
  const pdf = await buildExploratoryRunPdf({ functionalities: features, testRun: run([
    note('b', '2', 'Mejora', '2026-03-01T10:00:00Z', { jiraIssueKey: 'QA-1', jiraIssueUrl: 'javascript:alert(1)' }),
    note('a', '1', 'Bug', '2026-03-02T10:00:00Z', { jiraIssueKey: 'QA-2', jiraIssueUrl: 'https://jira.example.com/browse/QA-2' }),
  ], { title: 'Sesión', description: 'Descripción línea 1\nlínea 2', buildVersion: '1.2.3' }) });
  const text = pdf.output();
  for (const expected of ['Reporte de exploración', 'Sesión', 'Build: 1.2.3', 'Estado de la exploración: En curso', 'Descripción', 'Resumen por funcionalidad', 'Sin conclusiones registradas.', '1. Nota a', '2. Nota b', 'Tipo: Bug', 'Jira: QA-2 \\(https://jira.example.com/browse/QA-2\\)', 'Jira: QA-1']) {
    assert.ok(text.includes(expected), expected);
  }
  assert.ok(!text.includes('javascript:') && !text.includes('Jira: QA-1 \\('), 'unsafe URL is not printed');
  assert.ok(text.indexOf('1. Nota a') < text.indexOf('2. Nota b'), 'numbered by functionality order');
  assert.ok(!text.includes('continuación'), 'no continuation heading on a single page');
  const empty = (await buildExploratoryRunPdf({ functionalities: features, testRun: run([]) })).output();
  assert.ok(empty.includes('Sin notas registradas.'));
});

test('WebP data URLs are accepted and converted to PNG through the canvas path', async () => {
  const webp = 'data:image/webp;base64,UklGRgAAAABXRUJQ';
  assert.equal(validatePdfImageSource(webp), webp);
  for (const value of ['data:image/gif;base64,AAAA', 'data:image/svg+xml;base64,AAAA', 'data:text/html;base64,AAAA']) {
    assert.throws(() => validatePdfImageSource(value), /PDF_IMAGE_/);
  }
  const global = globalThis as any;
  const previous = { Image: global.Image, document: global.document };
  class FakeImage {
    onload: (() => void) | null = null; onerror: (() => void) | null = null;
    naturalWidth = 4; naturalHeight = 2; crossOrigin = ''; referrerPolicy = '';
    set src(value: string) { if (value) queueMicrotask(() => this.onload?.()); }
  }
  global.Image = FakeImage;
  global.document = { createElement: () => ({ getContext: () => ({ drawImage() {} }), toDataURL: (type: string) => `data:${type};base64,CONVERTED` }) };
  try {
    assert.equal(await loadPdfInlineImage(webp), 'data:image/png;base64,CONVERTED');
    const png = 'data:image/png;base64,iVBORw0KGgo=';
    assert.equal(await loadPdfInlineImage(png), png, 'PNG still passes straight through');
  } finally { global.Image = previous.Image; global.document = previous.document; }
});
