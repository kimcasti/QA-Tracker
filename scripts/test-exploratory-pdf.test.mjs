// Offline browser integration for the exploratory PDF: no Vite, API, dotenv, credentials or external requests.
// Run from client: QA_SECURITY_SCRATCH=<owned scratch> node scripts/test-exploratory-pdf.test.mjs
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';

const scratch = process.env.QA_SECURITY_SCRATCH;
assert.ok(scratch, 'QA_SECURITY_SCRATCH must point outside the repository');
assert.ok(!resolve(scratch).toLowerCase().startsWith(resolve('.').toLowerCase()), 'Artifacts must stay outside the repository');
await mkdir(scratch, { recursive: true });
const bundle = await build({ stdin: { contents: "export { buildExploratoryRunPdf } from './src/utils/exploratoryRunPdf'; export { buildTestRunPdf } from './src/utils/reportUtils'; export { jsPDF } from 'jspdf';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, platform: 'browser', format: 'iife', globalName: 'PdfHarness', logLevel: 'silent' });
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage();
  await page.route('**/*', route => route.request().isNavigationRequest()
    ? route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Synthetic exploratory PDF</title>' })
    : route.abort());
  await page.goto('https://pdf-fixture.invalid/');
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  const result = await page.evaluate(async () => {
    const { jsPDF, buildExploratoryRunPdf, buildTestRunPdf } = PdfHarness;
    const swatch = (color, label, type) => {
      const canvas = document.createElement('canvas'); canvas.width = 320; canvas.height = 120;
      const ctx = canvas.getContext('2d'); ctx.fillStyle = color; ctx.fillRect(0, 0, 320, 120);
      ctx.fillStyle = '#000'; ctx.font = '20px sans-serif'; ctx.fillText(label, 10, 60);
      return canvas.toDataURL(type);
    };
    const png = swatch('#cfe8ff', 'SYNTHETIC PNG', 'image/png');
    const webp = swatch('#ffe2b3', 'SYNTHETIC WEBP', 'image/webp');
    const concl = swatch('#d6f5d6', 'SYNTHETIC CONCLUSION', 'image/png');
    if (!webp.startsWith('data:image/webp;base64,')) throw new Error('Chromium did not produce WebP');
    const functionalities = [
      { id: 'F-A', documentId: 'doc-A', module: 'Pacientes', name: 'Alta de paciente' },
      { id: 'F-B', documentId: 'doc-B', module: 'Citas', name: 'Agenda' },
      { id: 'F-C', documentId: 'doc-C', module: 'Reportes', name: 'Sin notas' },
    ];
    const note = (id, functionalityId, type, createdAt, title, contentHtml, extra = {}) => ({ id, functionalityId, type, title, contentHtml, createdAt, updatedAt: createdAt, ...extra });
    const notes = [
      // Out of chronological order on purpose; B uses documentId while the scope uses id.
      note('n2', 'F-A', 'Bug', '2026-03-02T15:30:00', 'Fallo al guardar', '<p>El guardado falla.</p><ul><li><p>Paso uno</p></li><li><p>Paso dos</p></li></ul>', { jiraIssueKey: 'QA-101', jiraIssueUrl: 'https://jira.example.com/browse/QA-101' }),
      note('n1', 'F-A', 'Observación', '2026-03-02T09:05:00', '', '<p>Texto &amp; acentos: canción, año, ñandú</p>'),
      note('n4', 'doc-B', 'Mejora', '2026-03-03T11:00:00', 'Imágenes pegadas', `<p>ANTES</p><img src="${png}" alt="png"><p>ENTRE PNG Y WEBP</p><img src="${webp}" alt="webp"><p>ENTRE WEBP Y JS</p><img src="javascript:alert(1)"><p>DESPUES</p>`),
      note('n3', 'F-B', 'Correcto', '2026-03-03T10:00:00', 'Tabla de datos', '<table><tr><th>Campo</th><th>Valor</th></tr><tr><td>Edad</td><td>42</td></tr></table>'),
      note('n5', 'F-B', 'Pregunta', '2026-03-03T12:00:00', 'Duda de alcance', '<p>¿Incluye cancelaciones?</p>', { jiraIssueKey: 'QA-102', jiraIssueUrl: 'javascript:alert(1)' }),
      note('nbig', 'F-B', 'Observación', '2026-03-03T13:00:00', 'Nota extensa', '<p>Línea larga de nota extensa.</p>'.repeat(90)),
      ...Array.from({ length: 30 }, (_, index) => note(`f${index}`, 'F-B', 'Observación', `2026-03-04T10:${String(index).padStart(2, '0')}:00`, `Relleno ${String(index + 1).padStart(2, '0')}`, '<p>Contenido de relleno para generar varias páginas.</p>')),
    ];
    const testRun = { id: 'r1', title: 'Exploración sintética', description: 'Descripción de prueba', executionDate: '2026-03-02', sprint: 'Sprint 7', tester: 'Tester QA', buildVersion: '2.4.0', environment: 'QA', status: 'Borrador', testType: 'Exploratoria', selectedFunctionalities: ['F-A', 'F-B', 'F-C'], results: [],
      exploratoryNotebook: { schemaVersion: 1, revision: 3, state: 'completed', functionalityStates: {}, notes,
        conclusionsHtml: `<p>Conclusión general</p><table><tr><th>Área</th><th>Estado</th></tr><tr><td>Citas</td><td>Revisar</td></tr></table><img src="${concl}" alt="c"><p>Fin de conclusiones</p>` } };
    const draws = []; const texts = [];
    const addImage = jsPDF.API.addImage;
    jsPDF.API.addImage = function(...args) { draws.push({ page: this.getNumberOfPages() }); return addImage.apply(this, args); };
    // text() is bound per document, so record it from the plugin 'initialized' event.
    const recorder = ['initialized', function() {
      const original = this.text;
      this.text = function(value, ...rest) { texts.push({ page: this.getNumberOfPages(), text: Array.isArray(value) ? value.join('\n') : String(value) }); return original.apply(this, [value, ...rest]); };
    }];
    jsPDF.API.events.push(recorder);
    let pdf, empty, legacy;
    try {
      pdf = await buildExploratoryRunPdf({ testRun, functionalities });
      const mark = texts.length;
      empty = await buildExploratoryRunPdf({ testRun: { ...testRun, description: '', exploratoryNotebook: null, status: 'Borrador' }, functionalities });
      const emptyTexts = texts.slice(mark).map(item => item.text);
      const mainTexts = texts.slice(0, mark);
      legacy = await buildTestRunPdf({ testRun: { title: 'UAT', testType: 'UAT', executionDate: '2026-01-01', status: 'Final' }, testCases: [{ id: 'c', title: 'Caso', testSteps: 'Paso' }], results: [{ testCaseId: 'c', functionalityId: 'f', result: 'Aprobado' }], functionalities: [] });
      return { data: pdf.output('datauristring').split(',')[1], pages: pdf.getNumberOfPages(), draws, texts: mainTexts, emptyTexts, legacy: legacy.output() };
    } finally { jsPDF.API.addImage = addImage; jsPDF.API.events.splice(jsPDF.API.events.indexOf(recorder), 1); }
  });
  await writeFile(join(scratch, 'exploracion.pdf'), Buffer.from(result.data, 'base64'));
  const lines = result.texts.map(item => item.text);
  const indexOf = (value, from = 0) => { const found = lines.findIndex((line, index) => index >= from && line === value); assert.ok(found >= 0, `Missing line: ${value}`); return found; };
  const has = value => lines.some(line => line.includes(value));

  // Header, in order.
  const head = ['Reporte de exploración', 'Exploración sintética'].map(value => indexOf(value));
  assert.ok(head[0] < head[1]);
  assert.ok(has('Fecha: 2026-03-02 | Sprint: Sprint 7 | Tester: Tester QA'));
  assert.ok(has('Build: 2.4.0 | Ambiente: QA | Estado de la exploración: Finalizada'));
  const sections = ['Descripción', 'Resumen', 'Resumen por funcionalidad', 'Conclusiones'].map(value => indexOf(value));
  assert.deepEqual([...sections].sort((a, b) => a - b), sections, 'Section order');
  assert.ok(has('Total: 36 notas | 3 imágenes'));
  assert.ok(has('1 Bug') && has('1 Correcto') && has('1 Mejora') && has('1 Pregunta') && has('32 Observaciones'));
  // Table: all three functionalities, including the one without notes, in scope order.
  const tableFrom = sections[2];
  const labels = ['Pacientes / Alta de paciente', 'Citas / Agenda', 'Reportes / Sin notas'];
  const rows = labels.map(label => indexOf(label, tableFrom));
  assert.deepEqual([...rows].sort((a, b) => a - b), rows);
  for (const header of ['Funcionalidad', 'Notas', 'Distribución por tipo', 'Evidencias']) indexOf(header, tableFrom);
  assert.ok(rows[2] < sections[3], 'Table comes before conclusions');
  // Conclusions rich content.
  for (const value of ['Conclusión general', 'Área', 'Revisar', 'Fin de conclusiones']) assert.ok(has(value), value);
  // Notes: numbered correlatively, grouped by functionality, ascending createdAt.
  const titles = lines.filter(line => /^\d+\. /.test(line) && !line.includes('continuación'));
  const expected = ['Texto & acentos: canción, año, ñandú', 'Fallo al guardar', 'Tabla de datos', 'Imágenes pegadas', 'Duda de alcance', 'Nota extensa'];
  titles.slice(0, 6).forEach((title, index) => assert.equal(title, `${index + 1}. ${expected[index]}`));
  assert.equal(titles.length, 36);
  titles.forEach((title, index) => assert.ok(title.startsWith(`${index + 1}. `), `Correlative number ${index + 1}`));
  assert.equal(titles[6], '7. Relleno 01'); assert.equal(titles[35], '36. Relleno 30');
  assert.equal(lines.filter(line => line === 'Reportes / Sin notas').length, 1, 'No heading for a functionality without notes');
  assert.ok(lines.some(line => /^Funcionalidad: Pacientes \/ Alta de paciente \| Fecha: \d\d\/\d\d\/\d{4} 09:05$/.test(line)));
  assert.ok(lines.some(line => /^Funcionalidad: Citas \/ Agenda \| Fecha: \d\d\/\d\d\/\d{4} 10:00$/.test(line)), 'documentId note joined to its id group');
  for (const type of ['Tipo: Bug', 'Tipo: Observación', 'Tipo: Correcto', 'Tipo: Mejora', 'Tipo: Pregunta']) assert.ok(lines.includes(type), type);
  // Rich note content in position.
  for (const value of ['• Paso uno', '• Paso dos', 'Edad', '42', 'ANTES', 'ENTRE PNG Y WEBP', 'ENTRE WEBP Y JS', 'DESPUES', '¿Incluye cancelaciones?']) assert.ok(has(value), value);
  assert.equal(lines.filter(line => line.includes('Imagen no disponible')).length, 1, 'Only the javascript: image is unavailable');
  assert.ok(!has('javascript:'));
  assert.equal(result.draws.length, 3, 'Conclusion image + PNG + WebP (converted) are drawn');
  // Jira.
  assert.ok(lines.includes('Jira: QA-101 (https://jira.example.com/browse/QA-101)'));
  assert.ok(lines.includes('Jira: QA-102'), 'Unsafe Jira URL is omitted');
  // Continuation headings only belong to notes and appear after the first note starts.
  const firstNote = lines.findIndex(line => /^1\. /.test(line));
  const continuations = lines.map((line, index) => ({ line, index })).filter(item => item.line.includes('continuación'));
  assert.ok(continuations.length > 0, 'The long note must span pages');
  for (const item of continuations) { assert.ok(/^\d+\. /.test(item.line), item.line); assert.ok(item.index > firstNote); }
  // Footer and legacy report.
  assert.ok(result.pages >= 3, `Several pages (${result.pages})`);
  assert.equal(lines.filter(line => line === 'Reporte de exploración').length, result.pages + 1);
  assert.ok(!lines.includes('Reporte de ejecución de pruebas'));
  assert.ok(result.legacy.includes('Reporte de ejecución de pruebas') && result.legacy.includes('Resultado: Aprobado'), 'Other reports keep their footer and label');
  // Empty notebook (null).
  assert.ok(result.emptyTexts.includes('Sin notas registradas.') && result.emptyTexts.includes('Sin conclusiones registradas.'));
  assert.ok(result.emptyTexts.some(line => line.includes('Estado de la exploración: En curso')));
  console.log(JSON.stringify({ ok: true, pages: result.pages, notes: titles.length, imageDraws: result.draws.length, pdf: join(scratch, 'exploracion.pdf') }));
} finally { await browser.close(); }
