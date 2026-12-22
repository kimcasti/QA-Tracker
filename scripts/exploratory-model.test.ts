import '../tests/support/useLocale';
import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyNotebook, newNote, saveNote, noteIsDirty, notebookCounts, safeReferenceUrl, splitByNotes, prepareExploratoryIssue, generalTemplate } from '../src/modules/test-runs/components/exploratoryNotebookModel';
import * as notebookModel from '../src/modules/test-runs/components/exploratoryNotebookModel';

test('new notes default to observation without inferring functionality progress', () => {
  const data = emptyNotebook();
  const note = newNote('F-2', 'new-id', '2026-12-08T12:00:00Z');
  assert.equal(note.type, 'Observación');
  assert.equal(note.functionalityId, 'F-2');
  const saved = saveNote(data, { ...note, contentHtml: '<p>Texto</p>' }, '2026-12-08T12:01:00Z');
  assert.deepEqual(saved.functionalityStates, {});
  assert.equal(saved.notes.length, 1);
  assert.equal(data.notes.length, 0);
  assert.equal(saved.notes[0].createdAt, note.createdAt);
});

test('dirty compares editable fields and counts use persisted notes only', () => {
  const data = emptyNotebook();
  const note = newNote('F-1', 'n1', 'now');
  assert.equal(noteIsDirty(note, undefined), false);
  assert.equal(noteIsDirty({ ...note, title: 'Título' }, undefined), true);
  const stored = saveNote(data, { ...note, type: 'Bug', contentHtml: '<p>Bug</p><img src="data:image/png;base64,YQ==">' }, 'later');
  assert.equal(noteIsDirty({ ...stored.notes[0], updatedAt: 'different' }, stored.notes[0]), false);
  assert.deepEqual(notebookCounts(stored), { notes: 1, bugs: 1, images: 1 });
  assert.equal(stored.revision, 0, 'only server increments revision');
});

test('summary groups persisted types and images by functionality without mutating legacy progress', () => {
  const data = emptyNotebook();
  data.functionalityStates = { 'F-unused': 'explored' };
  const specifications = [
    ['F-1', 'Observación', 0], ['F-1', 'Bug', 2], ['F-2', 'Correcto', 1],
    ['F-2', 'Mejora', 0], ['F-1', 'Pregunta', 0], ['F-2', 'Bug', 0],
  ] as const;
  data.notes = specifications.map(([feature, type, images], index) => ({ ...newNote(feature, `note-${index}`, 'now'), type, contentHtml: '<p>Guardado</p>' + '<img src="data:image/png;base64,YQ==">'.repeat(images) }));
  const before = structuredClone(data);
  const summary = notebookModel.notebookSummary(data);
  assert.deepEqual(summary.types, { 'Observación': 1, Bug: 2, Correcto: 1, Mejora: 1, Pregunta: 1 });
  assert.deepEqual(summary.functionalities, [
    { functionalityId: 'F-1', notes: 3, images: 2, types: { 'Observación': 1, Bug: 1, Correcto: 0, Mejora: 0, Pregunta: 1 } },
    { functionalityId: 'F-2', notes: 3, images: 1, types: { 'Observación': 0, Bug: 1, Correcto: 1, Mejora: 1, Pregunta: 0 } },
  ]);
  assert.deepEqual(data, before);
  const edited = saveNote(data, { ...data.notes[1], functionalityId: 'F-2', type: 'Mejora', contentHtml: '<p>Actualizado</p>' }, 'later');
  const updated = notebookModel.notebookSummary(edited);
  assert.equal(updated.types.Bug, 1);
  assert.equal(updated.types.Mejora, 2);
  assert.deepEqual(updated.functionalities.map(row => [row.functionalityId, row.notes, row.images]), [['F-1', 2, 0], ['F-2', 4, 1]]);
});

test('empty notebook summary has all five zero types and no invented functionality rows', () => {
  assert.deepEqual(notebookModel.notebookSummary(emptyNotebook()), { types: { 'Observación': 0, Bug: 0, Correcto: 0, Mejora: 0, Pregunta: 0 }, functionalities: [] });
});

test('Jira uses note context and safe inline evidence; unsafe URLs rejected', () => {
  const note = { ...newNote('F', 'note-id', 'now'), type: 'Bug' as const, title: 'Falla', contentHtml: '<p>A &amp; B</p><img src="javascript:alert(1)"><img src="data:image/png;base64,YQ==">' };
  assert.deepEqual(prepareExploratoryIssue('run-id', note), { testRunId: 'run-id', exploratoryNoteId: 'note-id', title: 'Falla', description: 'A & B', evidenceImage: 'data:image/png;base64,YQ==' });
  for (const url of ['http://jira.test/browse/QA-1', 'javascript:alert(1)', 'data:text/html,x', '//evil.test', 'https://user:pass@jira.test']) assert.equal(safeReferenceUrl(url), undefined);
  assert.equal(safeReferenceUrl('https://jira.test/browse/QA-1'), 'https://jira.test/browse/QA-1');
  assert.throws(() => prepareExploratoryIssue('r', { ...note, title: '' }));
  assert.equal((generalTemplate().match(/<strong>/g) || []).length, 4);
  assert.ok(generalTemplate().includes('[Describe'));
});

test('clearing optional references omits empty URL values accepted by neither transport nor server', () => {
  const note = { ...newNote('F', 'n', '2026-12-08T12:00:00Z'), title: 'Bug', jiraIssueKey: '', jiraIssueUrl: '' };
  const saved = saveNote(emptyNotebook(), note, '2026-12-08T12:01:00Z').notes[0];
  assert.equal(Object.hasOwn(saved, 'jiraIssueKey'), false);
  assert.equal(Object.hasOwn(saved, 'jiraIssueUrl'), false);
});

test('splitByNotes separates scope by saved notes, keeps order and counts per functionality', () => {
  const scope = [{ id: 'F-1' }, { id: 'F-2' }, { id: 'F-3' }, { id: 'F-4' }];
  const data = emptyNotebook();
  data.notes = [newNote('F-3', 'a', 'now'), newNote('F-1', 'b', 'now'), newNote('F-3', 'c', 'now')];
  const result = splitByNotes(scope, data);
  assert.deepEqual(result.withoutNotes.map(item => item.id), ['F-2', 'F-4']);
  assert.deepEqual(result.withNotes.map(item => item.id), ['F-1', 'F-3']);
  assert.equal(result.noteCounts['F-3'], 2);
  assert.equal(result.noteCounts['F-1'], 1);
  assert.equal(result.noteCounts['F-2'], undefined);
});

test('splitByNotes handles all noted, none noted and notes outside the scope', () => {
  const scope = [{ id: 'F-1' }, { id: 'F-2' }];
  assert.deepEqual(splitByNotes(scope, emptyNotebook()), { withoutNotes: scope, withNotes: [], noteCounts: {} });
  const all = { ...emptyNotebook(), notes: [newNote('F-2', 'a', 'now'), newNote('F-1', 'b', 'now')] };
  const full = splitByNotes(scope, all);
  assert.deepEqual(full.withoutNotes, []);
  assert.deepEqual(full.withNotes.map(item => item.id), ['F-1', 'F-2']);
  const outside = { ...emptyNotebook(), notes: [newNote('F-9', 'x', 'now')] };
  const result = splitByNotes(scope, outside);
  assert.deepEqual(result.withoutNotes.map(item => item.id), ['F-1', 'F-2']);
  assert.deepEqual(result.withNotes, []);
  assert.deepEqual(splitByNotes([], outside).withoutNotes, []);
});

test('AI conclusions use the template sections with each list as <ul>', () => {
  const html = notebookModel.conclusionHtml({ objective: 'Validar el acceso', results: ['Login correcto', 'Error al salir'], pending: ['Móvil'], nextSteps: ['Repetir'], notesUsed: 2, notesTotal: 2 });
  assert.equal(html, '<p><strong>Objetivo y alcance</strong></p><p>Validar el acceso</p>'
    + '<p><strong>Resultados relevantes</strong></p><ul><li>Login correcto</li><li>Error al salir</li></ul>'
    + '<p><strong>Pendientes y limitaciones</strong></p><ul><li>Móvil</li></ul>'
    + '<p><strong>Siguientes pasos</strong></p><ul><li>Repetir</li></ul>');
});

test('AI conclusions omit empty sections, headings included', () => {
  assert.equal(notebookModel.conclusionHtml({ objective: ' ', results: ['Uno'], pending: [], nextSteps: ['  '] }),
    '<p><strong>Resultados relevantes</strong></p><ul><li>Uno</li></ul>');
});

test('AI text is always escaped, never interpreted as HTML', () => {
  const html = notebookModel.conclusionHtml({ objective: '<script>alert(1)</script>', results: ['<img src=x onerror="alert(1)">', `a & 'b'`] });
  assert.ok(!/<(script|img)/i.test(html));
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(html.includes('&lt;img src=x onerror=&quot;alert(1)&quot;&gt;'));
  assert.ok(html.includes('a &amp; &#39;b&#39;'));
});

test('malformed AI responses yield no conclusions', () => {
  for (const value of [undefined, null, 'texto', 7, [], {}, { objective: 3, results: 'no', pending: [null, 4, {}], nextSteps: {} }]) {
    assert.equal(notebookModel.conclusionHtml(value), '', JSON.stringify(value));
  }
});
