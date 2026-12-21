import './support/spanishI18n';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  JIRA_COMMENT_MAX, buildExploratoryJiraComment, classifySendFailure, htmlToCommentText,
  newSendId, parseIssueInput, pdfLine, resolveSendIntent, setPdfLine,
} from '../src/modules/jira/utils/exploratoryJiraComment';

const functionalities: any[] = [
  { id: 'F1', documentId: 'd1', module: 'Pacientes', name: 'Alta' },
  { id: 'F2', documentId: 'd2', module: 'Citas', name: 'Agenda' },
];
const note = (id: string, functionalityId: string, type: string, title: string, extra: object = {}) =>
  ({ id, functionalityId, type, title, contentHtml: '', createdAt: `2026-03-0${id.length}T10:00:00`, updatedAt: '', ...extra });
const run = (notes: any[], conclusionsHtml = '', extra: object = {}): any => ({
  id: 'r1', title: 'Exploración de altas', tester: 'Ana', environment: 'QA', sprint: 'Sprint 7', status: 'Borrador',
  testType: 'Exploratoria', selectedFunctionalities: ['F1', 'F2'], results: [],
  exploratoryNotebook: { schemaVersion: 1, revision: 1, state: 'completed', functionalityStates: {}, notes, conclusionsHtml },
  ...extra,
});

test('default comment follows the agreed layout', () => {
  const notes = [
    ...Array.from({ length: 10 }, (_, index) => note(`c${'x'.repeat(index)}`, 'F1', 'Correcto', `Caso ${index}`, { contentHtml: index < 3 ? '<img src="a">'.repeat(index + 1) : '' })),
    note('b1', 'F2', 'Bug', 'Falla al guardar', { jiraIssueKey: 'LPAS-1', jiraIssueUrl: 'https://qa.atlassian.net/browse/LPAS-1' }),
  ];
  const text = buildExploratoryJiraComment({ testRun: run(notes, '<p>Todo bien.</p><ul><li><p>Revisar citas</p></li><li><p>Repetir alta</p></li></ul><p>Fin &amp; cierre</p>'), functionalities, withPdf: true });
  assert.equal(text, [
    'Exploración: Exploración de altas',
    'Tester: Ana · Ambiente: QA · Sprint: Sprint 7 · Estado: Finalizada',
    '11 notas: 10 correctas, 1 bug · 6 imágenes',
    '',
    'Bugs:',
    '- Falla al guardar (Citas / Agenda) https://qa.atlassian.net/browse/LPAS-1',
    '',
    'Conclusiones:',
    'Todo bien.',
    '',
    '- Revisar citas',
    '- Repetir alta',
    '',
    'Fin & cierre',
    '',
    pdfLine(),
  ].join('\n'));
});

test('omits empty metadata, empty sections and the PDF line; singular forms and gender', () => {
  const text = buildExploratoryJiraComment({
    testRun: run([note('a', 'F1', 'Observación', 'Una'), note('bb', 'F1', 'Mejora', 'Dos'), note('ccc', 'F1', 'Pregunta', 'Tres')], '', { tester: '', environment: '', sprint: ' ' }),
    functionalities, withPdf: false,
  });
  assert.equal(text, 'Exploración: Exploración de altas\nEstado: Finalizada\n3 notas: 1 observación, 1 mejora, 1 pregunta');
  const single = buildExploratoryJiraComment({ testRun: run([note('a', 'F1', 'Correcto', 'Uno', { contentHtml: '<img src="a">' })]), functionalities, withPdf: false });
  assert.match(single, /1 nota: 1 correcta · 1 imagen$/);
  const many = buildExploratoryJiraComment({ testRun: run([note('a', 'F1', 'Observación', 'x'), note('bb', 'F1', 'Observación', 'y'), note('ccc', 'F1', 'Bug', 'z'), note('dddd', 'F1', 'Bug', 'w'), note('e5555', 'F1', 'Bug', 'v')]), functionalities, withPdf: false });
  assert.match(many, /5 notas: 3 bugs, 2 observaciones$/m);
  assert.ok(!many.includes('Conclusiones'));
});

test('bug link only for a valid https reference; emoji and untitled notes are kept sensibly', () => {
  const text = buildExploratoryJiraComment({
    testRun: run([
      note('b1', 'F1', 'Bug', 'Bug 🐞 con emoji', { jiraIssueUrl: 'javascript:alert(1)' }),
      note('b22', 'F1', 'Bug', '', { contentHtml: '<p>Sin título ✅ propio</p>', jiraIssueUrl: 'http://inseguro.test/x' }),
    ], '<p>Conclusión 🎉 final</p>'), functionalities, withPdf: false,
  });
  assert.match(text, /- Bug 🐞 con emoji \(Pacientes \/ Alta\)\n/);
  assert.match(text, /- Sin título propio \(Pacientes \/ Alta\)\n/);
  assert.ok(!text.includes('javascript') && !text.includes('inseguro'));
  assert.match(text, /Conclusiones:\nConclusión 🎉 final$/);
});

test('long conclusions are cut with an ellipsis, keep the rest and never split an emoji', () => {
  const paragraphs = `<p>${'🎉'.repeat(20000)}</p>`;
  for (const withPdf of [true, false]) {
    const text = buildExploratoryJiraComment({ testRun: run([note('b1', 'F1', 'Bug', 'Falla')], paragraphs), functionalities, withPdf });
    assert.ok(text.length <= JIRA_COMMENT_MAX, `${text.length}`);
    assert.ok(text.includes('Bugs:\n- Falla (Pacientes / Alta)'));
    assert.ok(text.includes('Conclusiones:\n'));
    assert.equal(text.endsWith(pdfLine()), withPdf);
    const body = text.slice(text.indexOf('Conclusiones:\n') + 14).replace(`\n\n${pdfLine()}`, '');
    assert.ok(body.endsWith('…'));
    assert.ok(!/[\ud800-\udbff]…$/.test(body), 'No lone high surrogate before the ellipsis');
    assert.ok(!/(?:^|[^\ud800-\udbff])[\udc00-\udfff]/.test(body.replace(/[\ud800-\udbff][\udc00-\udfff]/g, '')), 'No lone low surrogate');
  }
});

test('too many bugs are summarised so the comment still fits', () => {
  const notes = Array.from({ length: 400 }, (_, index) => note(`b${index}`.padEnd(index % 7 + 3, 'x') + index, 'F1', 'Bug', `Bug número ${index} ${'texto '.repeat(10)}`));
  const text = buildExploratoryJiraComment({ testRun: run(notes, '<p>Conclusión</p>'), functionalities, withPdf: true });
  assert.ok(text.length <= JIRA_COMMENT_MAX);
  assert.match(text, /- … y \d+ más/);
  assert.ok(text.endsWith(pdfLine()));
});

test('html to text keeps paragraphs, lists, tables and entities', () => {
  assert.equal(htmlToCommentText('<p>Uno</p><p>Dos &lt;b&gt;</p>'), 'Uno\n\nDos <b>');
  assert.equal(htmlToCommentText('<p>Antes</p><ul><li>A</li><li>B</li></ul><p>Después</p>'), 'Antes\n\n- A\n- B\n\nDespués');
  assert.equal(htmlToCommentText('<table><tr><th>Área</th><th>Estado</th></tr><tr><td>Citas</td><td>Revisar</td></tr></table>'), 'Área | Estado\nCitas | Revisar');
  assert.equal(htmlToCommentText('<p>Línea<br>otra<img src="x"></p>'), 'Línea\notra');
  assert.equal(htmlToCommentText(''), '');
});

test('toggling the PDF only touches the last line and respects edits', () => {
  const base = buildExploratoryJiraComment({ testRun: run([note('a', 'F1', 'Bug', 'Falla')], '<p>Texto</p>'), functionalities, withPdf: false });
  const withLine = buildExploratoryJiraComment({ testRun: run([note('a', 'F1', 'Bug', 'Falla')], '<p>Texto</p>'), functionalities, withPdf: true });
  assert.equal(setPdfLine(withLine, false), base);
  assert.equal(setPdfLine(base, true), withLine);
  assert.equal(setPdfLine(withLine, true), withLine);
  assert.equal(setPdfLine(base, false), base);
  const edited = `${base}\n\nMi nota extra`;
  assert.equal(setPdfLine(edited, true), `${edited}\n\n${pdfLine()}`);
  assert.equal(setPdfLine(`${edited}\n\n${pdfLine()}\n`, false), edited);
  assert.equal(setPdfLine('', true), '');
  assert.equal(setPdfLine(`Mención de: ${pdfLine()} en medio`, false), `Mención de: ${pdfLine()} en medio`);
});

test('ticket key and URL extraction', () => {
  const site = 'https://empresa.atlassian.net';
  assert.deepEqual(parseIssueInput(' lpas-123 ', site), { ok: true, key: 'LPAS-123' });
  assert.deepEqual(parseIssueInput('https://empresa.atlassian.net/browse/LPAS-9', site), { ok: true, key: 'LPAS-9' });
  assert.deepEqual(parseIssueInput('https://EMPRESA.atlassian.net/browse/LPAS-9?focusedCommentId=1', site), { ok: true, key: 'LPAS-9' });
  assert.deepEqual(parseIssueInput('https://empresa.atlassian.net/jira/software/projects/LPAS/boards/3?selectedIssue=LPAS-45', site), { ok: true, key: 'LPAS-45' });
  const other = parseIssueInput('https://otra.atlassian.net/browse/LPAS-9', site);
  assert.equal(other.ok, false);
  assert.match(other.error!, /otra\.atlassian\.net/);
  assert.equal(parseIssueInput('https://empresa.atlassian.net/jira/dashboards', site).ok, false);
  assert.equal(parseIssueInput('hola', site).ok, false);
  assert.equal(parseIssueInput('   ', site).ok, false);
  assert.equal(parseIssueInput('LPAS-', site).ok, false);
});

test('sendId is kept for every retry of the same ticket and renewed when the ticket changes', () => {
  let counter = 0;
  const make = () => `id-${++counter}`;
  const first = resolveSendIntent(null, 'LPAS-1', make);
  assert.equal(first.id, 'id-1');
  // Same ticket, whatever the comment or PDF checkbox: same id.
  assert.equal(resolveSendIntent(first, 'LPAS-1', make).id, 'id-1');
  assert.equal(resolveSendIntent(first, 'LPAS-1', make).id, 'id-1');
  assert.equal(resolveSendIntent(first, 'LPAS-2', make).id, 'id-2');
  // Dropping it (modal reopened, or review confirmed after an uncertain result) gives a new one.
  assert.equal(resolveSendIntent(null, 'LPAS-1', make).id, 'id-3');
});

test('sendId generator works with and without crypto.randomUUID', () => {
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
  assert.match(newSendId(), uuid);
  const original = Object.getOwnPropertyDescriptor(globalThis, 'crypto');
  try {
    for (const fake of [{ getRandomValues: (bytes: Uint8Array) => { bytes.fill(171); return bytes; } }, {}, undefined]) {
      Object.defineProperty(globalThis, 'crypto', { value: fake, configurable: true });
      assert.match(newSendId(), uuid);
    }
  } finally {
    if (original) Object.defineProperty(globalThis, 'crypto', original);
  }
  assert.notEqual(newSendId(), newSendId());
});

test('send failures are classified by code, never by message', () => {
  assert.equal(classifySendFailure({ status: 409, code: 'JIRA_SEND_UNCERTAIN' }), 'uncertain');
  assert.equal(classifySendFailure({ status: 409, code: 'JIRA_SEND_IN_PROGRESS' }), 'in-progress');
  assert.equal(classifySendFailure({ status: 502, code: 'JIRA_SEND_REJECTED' }), 'rejected');
  assert.equal(classifySendFailure({ status: undefined }), 'unknown');
  assert.equal(classifySendFailure({ status: 504 }), 'unknown');
  assert.equal(classifySendFailure({ status: 500 }), 'unknown');
  assert.equal(classifySendFailure({ status: 400 }), 'rejected');
  assert.equal(classifySendFailure({ status: 403 }), 'rejected');
});
