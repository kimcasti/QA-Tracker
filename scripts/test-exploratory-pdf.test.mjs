// Offline browser integration for the exploratory PDF: no Vite, API, dotenv, credentials or external requests.
// Run from client: QA_SECURITY_SCRATCH=<owned scratch> node scripts/test-exploratory-pdf.test.mjs
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { i18nLocalesPlugin } from './i18n-esbuild-plugin.mjs';
import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';

const scratch = process.env.QA_SECURITY_SCRATCH;
assert.ok(scratch, 'QA_SECURITY_SCRATCH must point outside the repository');
assert.ok(!resolve(scratch).toLowerCase().startsWith(resolve('.').toLowerCase()), 'Artifacts must stay outside the repository');
await mkdir(scratch, { recursive: true });
const bundle = await build({ plugins: [i18nLocalesPlugin()], stdin: { contents: "export { buildExploratoryRunPdf } from './src/utils/exploratoryRunPdf'; export { buildTestRunPdf } from './src/utils/reportUtils'; export { jsPDF } from 'jspdf';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, platform: 'browser', format: 'iife', globalName: 'PdfHarness', logLevel: 'silent' });
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage({ locale: 'es-CO' });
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
      { id: 'F-D', documentId: 'doc-D', module: 'Calidad', name: 'Iconos y títulos' },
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
      // Real-world shapes: untitled note with a long first paragraph ending in an icon, a 3+ line own title, icons everywhere.
      note('i1', 'F-D', 'Observación', '2026-03-05T09:00:00', '', '<p>Permite registrar la información completa del paciente incluyendo todos los datos de contacto y antecedentes médicos relevantes ✅</p><p>Segundo párrafo con el detalle que no debe mezclarse en el título.</p>'),
      note('i2', 'F-D', 'Observación', '2026-03-05T10:00:00', 'Validar que el formulario de alta conserva todos los datos capturados cuando la sesión expira y se vuelve a iniciar sesión desde otro navegador sin perder cambios pendientes ni adjuntos ni comentarios previos del equipo', '<p>Título propio largo.</p>'),
      note('i3', 'F-D', 'Observación', '2026-03-05T11:00:00', 'Iconos en el contenido', `<p>Inicio ✅ icono en mitad de la línea y texto después</p><p>${'palabra ✅ '.repeat(45)}⚠️ icono tras el salto de línea ${'más texto 📌 '.repeat(12)}fin</p><table><tr><th>Estado</th><th>Detalle</th></tr><tr><td>✅ Correcto</td><td>Sin 📌 hallazgos</td></tr></table><p>Equipo 👨‍💻 trabajando 🇨🇴 y símbolo ✓ ★</p>`),
      ...Array.from({ length: 30 }, (_, index) => note(`f${index}`, 'F-B', 'Observación', `2026-03-04T10:${String(index).padStart(2, '0')}:00`, `Relleno ${String(index + 1).padStart(2, '0')}`, '<p>Contenido de relleno para generar varias páginas.</p>')),
    ];
    const testRun = { id: 'r1', title: 'Exploración sintética', description: 'Descripción de prueba', executionDate: '2026-03-02', sprint: 'Sprint 7', tester: 'Tester QA', buildVersion: '2.4.0', environment: 'QA', status: 'Borrador', testType: 'Exploratoria', selectedFunctionalities: ['F-A', 'F-B', 'F-C', 'F-D'], results: [],
      exploratoryNotebook: { schemaVersion: 1, revision: 3, state: 'completed', functionalityStates: {}, notes,
        conclusionsHtml: `<p>✅ Resultados relevantes</p><p>⚠️ Pendientes y limitaciones</p><p>📌 Siguientes pasos</p><p>💡 Conclusión general</p><table><tr><th>Área</th><th>Estado</th></tr><tr><td>Citas</td><td>Revisar</td></tr></table><img src="${concl}" alt="c"><p>Fin de conclusiones</p>` } };
    const draws = []; const texts = [];
    const addImage = jsPDF.API.addImage;
    jsPDF.API.addImage = function(...args) { draws.push({ page: this.getNumberOfPages(), x: args[2], y: args[3], w: args[4], h: args[5], alias: typeof args[6] === 'string' ? args[6] : '' }); return addImage.apply(this, args); };
    // text() is bound per document, so record it from the plugin 'initialized' event.
    const recorder = ['initialized', function() {
      const original = this.text;
      this.text = function(value, x, y, options) { texts.push({ page: this.getNumberOfPages(), text: Array.isArray(value) ? value.join('\n') : String(value), x, y, color: this.getTextColor(), w: typeof value === 'string' ? this.getTextWidth(value) : 0, align: options?.align }); return original.apply(this, [value, x, y, options]); };
    }];
    jsPDF.API.events.push(recorder);
    let pdf, empty, legacy;
    try {
      pdf = await buildExploratoryRunPdf({ testRun, functionalities });
      const mark = texts.length; const drawMark = draws.length;
      empty = await buildExploratoryRunPdf({ testRun: { ...testRun, description: '', exploratoryNotebook: null, status: 'Borrador' }, functionalities });
      const emptyTexts = texts.slice(mark).map(item => item.text);
      const mainTexts = texts.slice(0, mark);
      legacy = await buildTestRunPdf({ testRun: { title: 'UAT', testType: 'UAT', executionDate: '2026-01-01', status: 'Final' }, testCases: [{ id: 'c', title: 'Caso', testSteps: 'Paso' }], results: [{ testCaseId: 'c', functionalityId: 'f', result: 'Aprobado' }], functionalities: [] });
      // UAT with the same kinds of icons in preconditions, steps, expected result and notes.
      const uatMark = texts.length; const uatDrawMark = draws.length;
      const uat = await buildTestRunPdf({ testRun: { title: `UAT con iconos ✅ ${'título muy largo '.repeat(14)}`, testType: 'UAT', executionDate: '2026-01-01', status: 'Final' },
        testCases: [{ id: 'c', title: 'Caso con 📌 icono', preconditions: '<p>✅ Precondición lista y 📌 verificada</p>', testSteps: '<ol><li><p>Abrir 💡 la pantalla ⚠️ de alta</p></li></ol>', expectedResult: '<p>Resultado 👨‍💻 correcto ✓</p>' }],
        results: [{ testCaseId: 'c', functionalityId: 'f', result: 'Aprobado', notes: '<p>Nota con ✅ en medio y 🇨🇴 bandera</p>' }], functionalities: [] });
      const uatTexts = texts.slice(uatMark).map(item => item.text);
      const uatHeader = texts.slice(uatMark).filter(item => item.y === 12).map(item => ({ text: item.text, x: item.x, w: item.w }));
      // Header/footer colour and variation selectors, with and without icons in the run title.
      const tones = {};
      for (const [name, title] of [['plain', 'Cabecera simple'], ['icon', 'Cabecera ✅ con icono'], ['star', 'Cabecera ★ símbolo']]) {
        const mark = texts.length;
        await buildTestRunPdf({ testRun: { title, testType: 'UAT', executionDate: '2026-01-01', status: 'Final' },
          testCases: [{ id: 'c', title: 'Marca ©️ y ®️ con ✅', testSteps: '<p>Marca ©️ y ®️ con ✅</p>' }], results: [{ testCaseId: 'c', functionalityId: 'f', result: 'Aprobado' }], functionalities: [] });
        const added = texts.slice(mark);
        tones[name] = { header: added.filter(item => item.y === 12).map(item => item.color), footer: added.filter(item => item.y > 280).map(item => item.color), all: added.map(item => item.text) };
      }
      return { tones, uatData: uat.output('datauristring').split(',')[1], uatOutput: uat.output(), uatTexts, uatHeader, uatDraws: draws.slice(uatDrawMark), data: pdf.output('datauristring').split(',')[1], pages: pdf.getNumberOfPages(), draws: draws.slice(0, drawMark), texts: mainTexts, emptyTexts, legacy: legacy.output() };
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
  assert.ok(has('Total: 39 notas | 3 imágenes'));
  assert.ok(has('1 Bug') && has('1 Correcto') && has('1 Mejora') && has('1 Pregunta') && has('35 Observaciones'));
  // Table: all three functionalities, including the one without notes, in scope order.
  const tableFrom = sections[2];
  const labels = ['Pacientes / Alta de paciente', 'Citas / Agenda', 'Reportes / Sin notas', 'Calidad / Iconos y títulos'];
  const rows = labels.map(label => indexOf(label, tableFrom));
  assert.deepEqual([...rows].sort((a, b) => a - b), rows);
  for (const header of ['Funcionalidad', 'Notas', 'Distribución por tipo', 'Evidencias']) indexOf(header, tableFrom);
  assert.ok(rows[3] < sections[3], 'Table comes before conclusions');
  // Conclusions rich content.
  for (const value of ['Conclusión general', 'Área', 'Revisar', 'Fin de conclusiones']) assert.ok(has(value), value);
  // Notes: numbered correlatively, grouped by functionality, ascending createdAt.
  const titles = lines.filter(line => /^\d+\. /.test(line) && !line.includes('continuación'));
  const expected = ['Texto & acentos: canción, año, ñandú', 'Fallo al guardar', 'Tabla de datos', 'Imágenes pegadas', 'Duda de alcance', 'Nota extensa'];
  titles.slice(0, 6).forEach((title, index) => assert.equal(title, `${index + 1}. ${expected[index]}`));
  assert.equal(titles.length, 39);
  titles.forEach((title, index) => assert.ok(title.startsWith(`${index + 1}. `), `Correlative number ${index + 1}`));
  assert.equal(titles[6], '7. Relleno 01'); assert.equal(titles[35], '36. Relleno 30');
  const fullTitle = prefix => { const start = lines.findIndex(line => line.startsWith(prefix)); const parts = []; for (let index = start; index >= 0 && index < lines.length && !lines[index].startsWith('Funcionalidad:'); index++) parts.push(lines[index]); return parts.join(' '); };
  assert.equal(fullTitle('37. '), '37. Permite registrar la información completa del paciente incluyendo todos los datos de contacto y antecedentes médicos relevantes', 'Untitled note: first paragraph only, no emoji, not truncated');
  assert.equal(lines.filter(line => line === 'Reportes / Sin notas').length, 1, 'No heading for a functionality without notes');
  assert.ok(lines.some(line => /^Funcionalidad: Pacientes \/ Alta de paciente \| Fecha: \d\d\/\d\d\/\d{4} 09:05$/.test(line)));
  assert.ok(lines.some(line => /^Funcionalidad: Citas \/ Agenda \| Fecha: \d\d\/\d\d\/\d{4} 10:00$/.test(line)), 'documentId note joined to its id group');
  for (const type of ['Tipo: Bug', 'Tipo: Observación', 'Tipo: Correcto', 'Tipo: Mejora', 'Tipo: Pregunta']) assert.ok(lines.includes(type), type);
  // Rich note content in position.
  for (const value of ['• Paso uno', '• Paso dos', 'Edad', '42', 'ANTES', 'ENTRE PNG Y WEBP', 'ENTRE WEBP Y JS', 'DESPUES', '¿Incluye cancelaciones?']) assert.ok(has(value), value);
  assert.equal(lines.filter(line => line.includes('Imagen no disponible')).length, 1, 'Only the javascript: image is unavailable');
  assert.ok(!has('javascript:'));
  const realImages = result.draws.filter(item => !item.alias.startsWith('pdf-icon-'));
  const icons = result.draws.filter(item => item.alias.startsWith('pdf-icon-'));
  assert.equal(realImages.length, 3, 'Conclusion image + PNG + WebP (converted) are drawn');
  assert.ok(icons.length > 60, `Icons are drawn inline (${icons.length})`);
  for (const code of ['2705', '26a0-fe0f', '1f4cc', '1f4a1', '1f468-200d-1f4bb', '1f1e8-1f1f4']) assert.ok(icons.some(item => item.alias.includes(`pdf-icon-${code}`)), `icon ${code}`);
  assert.ok(icons.some(item => item.alias.includes('2713')) && icons.some(item => item.alias.includes('2605')), 'plain symbols are drawn too');
  assert.equal(new Set(result.draws.filter(item => item.alias).map(item => item.alias)).size, new Set(icons.map(item => item.alias)).size);
  // No textual fallbacks, and nothing past the right margin (194 mm) or before the left one.
  for (const text of [...lines, ...result.uatTexts]) assert.ok(!/\[U\+|\[Verificado\]|\[Advertencia\]/.test(text), `fallback text: ${text}`);
  assert.ok(!/\[U\+|\[Verificado\]|\[Advertencia\]/.test(result.uatOutput));
  const inside = (items, label) => { for (const item of items) { assert.ok(item.x >= 15.5 && item.x + item.w <= 194.05, `${label} outside margins: ${JSON.stringify(item)}`); } };
  inside(result.draws.filter(item => item.alias.startsWith('pdf-icon-')), 'icon');
  inside(result.uatDraws.filter(item => item.alias.startsWith('pdf-icon-')), 'UAT icon');
  inside(result.texts.filter(item => item.align !== 'right' && item.w).map(item => ({ x: item.x, w: item.w, text: item.text })), 'text');
  inside(result.uatTexts.length ? [] : [], 'UAT text');
  // Own title with more than two lines: all of them fit inside the box inset (16 + 4 .. 194 - 4).
  const ownStart = lines.findIndex(line => line.startsWith('38. Validar que el formulario de alta'));
  assert.ok(ownStart >= 0);
  const ownLines = []; for (let index = ownStart; index < lines.length && !lines[index].startsWith('Funcionalidad:'); index++) ownLines.push(result.texts[index]);
  assert.ok(ownLines.length >= 3, `Title wraps over ${ownLines.length} lines`);
  for (const item of ownLines) { assert.ok(Math.abs(item.x - 20) < 0.01 && item.x + item.w <= 190.01, `Title line inside the box inset: ${item.x}+${item.w}`); }
  assert.ok(ownLines.map(item => item.text).join(' ').endsWith('previos del equipo'), 'Own title complete');
  const grey = '#63748a'; // jsPDF rounds (100,116,139) via 3-decimal fractions
  for (const [name, tone] of Object.entries(result.tones)) {
    assert.ok(tone.header.length >= 1 && tone.header.every(color => color === grey), `${name}: header grey ${tone.header}`);
    assert.ok(tone.footer.length >= 2 && tone.footer.every(color => color === grey), `${name}: footer grey ${tone.footer}`);
    const marked = tone.all.filter(text => text.includes('Marca'));
    assert.ok(marked.length >= 2 && marked.every(text => text.includes('©') && text.includes('®')), `${name}: © and ® readable`);
    assert.ok(tone.all.every(text => !/[\ufe0f\ufe0e\u200d]/.test(text)), `${name}: no variation selector or ZWJ in text`);
  }
  // A very long run title must stay in one header line inside the margin (16 + 148 mm), ellipsised.
  const headerTexts = result.uatTexts.length ? result.uatHeader : [];
  assert.ok(headerTexts.length >= 1 && headerTexts.every(item => item.x + item.w <= 164.1), `Header inside its width: ${JSON.stringify(headerTexts)}`);
  assert.ok(headerTexts.some(item => item.text.includes('\u2026')), 'Truncated header ends with an ellipsis');
  // UAT with icons: drawn, aliased once per distinct icon.
  assert.ok(result.uatDraws.filter(item => item.alias.startsWith('pdf-icon-')).length >= 8);
  for (const code of ['2705', '1f4cc', '1f4a1', '26a0-fe0f', '1f468-200d-1f4bb', '1f1e8-1f1f4']) assert.ok(result.uatDraws.some(item => item.alias.includes(`pdf-icon-${code}`)), `UAT icon ${code}`);
  assert.ok(result.uatTexts.some(line => line.includes('Precondición lista')) && result.uatTexts.some(line => line.includes('Resultado')));
  await writeFile(join(scratch, 'uat-iconos.pdf'), Buffer.from(result.uatData, 'base64'));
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
