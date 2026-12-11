import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = resolve(fileURLToPath(import.meta.url), '../..');
const pdfPath = resolve(root, 'src/modules/observations/assets/guia-integracion-widget.pdf');
const keys = ['guide_title', 'guide_hint', 'guide_download', 'jira_title', 'jira_hint', 'jira_download'].map(k => `observations.source.${k}`);

test('el PDF de la guía existe, es un PDF y pesa más de 50 KB', () => {
  assert.ok(statSync(pdfPath).size > 50 * 1024);
  assert.equal(readFileSync(pdfPath).subarray(0, 5).toString('latin1'), '%PDF-');
});

for (const locale of ['es', 'en']) {
  test(`${locale}.json define las claves de la guía`, () => {
    const messages = JSON.parse(readFileSync(resolve(root, `src/i18n/locales/${locale}.json`), 'utf8'));
    for (const key of keys) {
      assert.equal(typeof messages[key], 'string', key);
      assert.ok(messages[key].trim().length > 0, key);
    }
  });
}

test('ObservationSourceModal referencia el asset y el atributo download', () => {
  const source = readFileSync(resolve(root, 'src/modules/observations/components/ObservationSourceModal.tsx'), 'utf8');
  assert.ok(source.includes('guia-integracion-widget.pdf?url'));
  assert.match(source, /download="[^"]+\.pdf"/);
});

const fieldsPath = resolve(root, 'src/modules/observations/assets/guia-integracion-widget.fields.json');
const fieldNames = ['project', 'appName', 'qaUrl', 'apiUrl', 'key', 'scriptTag', 'generatedAt'];

test('fields.json define la página 1 y las 7 casillas con medidas positivas', () => {
  const layout = JSON.parse(readFileSync(fieldsPath, 'utf8'));
  assert.equal(layout.page, 1);
  for (const name of fieldNames) {
    for (const prop of ['x', 'y', 'width', 'height']) {
      const value = layout.fields[name]?.[prop];
      assert.equal(typeof value, 'number', `${name}.${prop}`);
      assert.ok(value > 0, `${name}.${prop}`);
    }
  }
});

test('buildScriptTagLines equivale a buildScriptTag y escapa appName', async () => {
  const { buildScriptTag, buildScriptTagLines } = await import('../src/modules/observations/components/sourceSnippets.ts');
  for (const app of ['Enfermedades Raras', 'A "b" <c> & d']) {
    const lines = buildScriptTagLines('https://qa.ejemplo.com', 'https://api.ejemplo.com', 'qao_abc', app);
    assert.equal(lines.length, 7);
    assert.equal(lines.map(l => l.trim()).join(' ').replace('" >', '">'), buildScriptTag('https://qa.ejemplo.com', 'https://api.ejemplo.com', 'qao_abc', app));
  }
  const escaped = buildScriptTagLines('o', 'a', 'k', 'x"<y>')[5];
  assert.equal(escaped, '  data-app="x&quot;&lt;y&gt;"');
});

test('toPdfSafeText y guideFileName', async () => {
  const { toPdfSafeText, guideFileName } = await import('../src/modules/observations/utils/integrationGuidePdf.ts');
  assert.equal(toPdfSafeText('Ñandú «más» —…'), 'Ñandú «más» —…');
  assert.equal(toPdfSafeText('a😀b日本\nc\u0007'), 'a?b??c');
  assert.equal(guideFileName('Departamento de Salud - Alzheimer'), 'Guia-integracion-widget-departamento-de-salud-alzheimer.pdf');
  assert.equal(guideFileName('Ñandú & Café!!'), 'Guia-integracion-widget-nandu-cafe.pdf');
  assert.equal(guideFileName(''), 'Guia-integracion-widget-QA-Tracker.pdf');
  assert.equal(guideFileName(undefined), 'Guia-integracion-widget-QA-Tracker.pdf');
  assert.equal(guideFileName('日本'), 'Guia-integracion-widget-QA-Tracker.pdf');
  const long = guideFileName('a'.repeat(200));
  assert.equal(long, `Guia-integracion-widget-${'a'.repeat(60)}.pdf`);
});

test('personalizeGuide escribe en la página 2 sin alterar el número de páginas', async () => {
  const { personalizeGuide } = await import('../src/modules/observations/utils/integrationGuidePdf.ts');
  const { buildScriptTagLines } = await import('../src/modules/observations/components/sourceSnippets.ts');
  const { PDFDocument } = await import('pdf-lib');
  const base = readFileSync(pdfPath);
  const layout = JSON.parse(readFileSync(fieldsPath, 'utf8'));
  const baseCount = (await PDFDocument.load(base)).getPageCount();
  const long = 'https://' + 'muy-largo-'.repeat(40) + '.example.com';
  for (const appName of ['App 😀 日本', 'x'.repeat(100), '']) {
    const out = await personalizeGuide(base, layout, {
      project: 'Departamento de Salud - Alzheimer',
      appName,
      qaUrl: long,
      apiUrl: 'https://api.qa.ejemplo.com',
      key: `qao_${'0123456789abcdef'.repeat(3)}`,
      scriptTagLines: buildScriptTagLines(long, long, 'qao_x', appName),
      generatedAt: new Date(),
    });
    assert.equal(Buffer.from(out.subarray(0, 5)).toString('latin1'), '%PDF-');
    assert.equal((await PDFDocument.load(out)).getPageCount(), baseCount);
    assert.notDeepEqual(Buffer.from(out), base);
  }
});

test('el PDF base tiene 14 páginas y el HTML de la guía no menciona Jira', async () => {
  const { PDFDocument } = await import('pdf-lib');
  assert.equal((await PDFDocument.load(readFileSync(pdfPath))).getPageCount(), 14);
  assert.ok(!/Jira/.test(readFileSync(resolve(root, 'docs/guia-integracion-widget.html'), 'utf8')));
});

test('ObservationSourceModal usa buildJiraTicketText', () => {
  const source = readFileSync(resolve(root, 'src/modules/observations/components/ObservationSourceModal.tsx'), 'utf8');
  assert.ok(source.includes('buildJiraTicketText'));
  assert.ok(source.includes('jiraTicketFileName'));
});

test('buildJiraTicketText rellena la plantilla, usa CRLF y no incluye la clave', async () => {
  const { buildJiraTicketText } = await import('../src/modules/observations/utils/jiraTicket.ts');
  const values = {
    projectName: 'Departamento de Salud - Alzheimer',
    appName: 'Enfermedades Raras',
    qaUrl: 'https://qa.ejemplo.com',
    apiUrl: 'https://api.qa.ejemplo.com',
    generatedAt: new Date(2026, 0, 5),
  };
  const text = buildJiraTicketText(values);
  assert.ok(text.includes('Integrar el widget «Enviar comentario» de QA Tracker en Enfermedades Raras'));
  assert.ok(text.includes('- URL de QA Tracker: https://qa.ejemplo.com\r\n'));
  assert.ok(text.includes('- URL de la API: https://api.qa.ejemplo.com\r\n'));
  assert.ok(text.includes('Proyecto en QA Tracker: Departamento de Salud - Alzheimer\r\n'));
  assert.ok(text.includes('Generado el 05/01/2026\r\n'));
  assert.ok(text.includes('## Criterios de aceptación'));
  assert.ok(text.includes('## Subtareas'));
  assert.ok(text.includes(`${'='.repeat(50)}\r\nTÍTULO\r\n`));
  assert.ok(!/(^|[^\r])\n/.test(text), 'no debe haber \\n sueltos');
  for (const forbidden of ['undefined', '{', 'qao_']) assert.ok(!text.includes(forbidden), forbidden);

  const noProject = buildJiraTicketText({ ...values, projectName: '' });
  assert.ok(noProject.includes('Proyecto en QA Tracker: Enfermedades Raras\r\n'));
});

test('jiraTicketFileName y guideFileName comparten slug', async () => {
  const { jiraTicketFileName } = await import('../src/modules/observations/utils/jiraTicket.ts');
  const { guideFileName } = await import('../src/modules/observations/utils/integrationGuidePdf.ts');
  assert.equal(jiraTicketFileName('Departamento de Salud - Alzheimer'), 'Ticket-Jira-widget-departamento-de-salud-alzheimer.txt');
  assert.equal(jiraTicketFileName('Ñandú & Café!!'), 'Ticket-Jira-widget-nandu-cafe.txt');
  assert.equal(jiraTicketFileName(''), 'Ticket-Jira-widget-QA-Tracker.txt');
  assert.equal(jiraTicketFileName(undefined), 'Ticket-Jira-widget-QA-Tracker.txt');
  assert.equal(guideFileName('Ñandú & Café!!'), 'Guia-integracion-widget-nandu-cafe.pdf');
  assert.equal(guideFileName('日本'), 'Guia-integracion-widget-QA-Tracker.pdf');
});
