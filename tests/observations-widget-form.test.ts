import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDraft,
  buildSubmitForm,
  escapeHtml,
  resolveShortcutNote,
} from '../src/modules/observations/widget/formLogic';

const base = {
  reporterName: '  Ana  ',
  reporterEmail: ' ana@example.com ',
  result: 'observation' as const,
  category: 'lost',
  noteHtml: '<p>Me perdí</p>',
};

test('buildDraft incluye category cuando hay atajo', () => {
  const draft = buildDraft(base);
  assert.equal(draft.category, 'lost');
  assert.equal(draft.result, 'observation');
  assert.equal(draft.noteHtml, '<p>Me perdí</p>');
});

test('buildSubmitForm incluye category con result = observation', () => {
  assert.equal(buildSubmitForm(base).category, 'lost');
});

test('buildSubmitForm omite category con result = ok', () => {
  assert.equal(buildSubmitForm({ ...base, result: 'ok' }).category, undefined);
});

test('nota vacía produce noteHtml indefinido', () => {
  assert.equal(buildSubmitForm({ ...base, noteHtml: '<p></p>' }).noteHtml, undefined);
  assert.equal(buildSubmitForm({ ...base, noteHtml: undefined }).noteHtml, undefined);
  assert.equal(buildDraft({ ...base, noteHtml: '' }).noteHtml, undefined);
});

test('buildSubmitForm recorta nombre y correo y propaga la captura', () => {
  const form = buildSubmitForm(base, 'data:image/png;base64,AAAA');
  assert.equal(form.reporterName, 'Ana');
  assert.equal(form.reporterEmail, 'ana@example.com');
  assert.equal(form.screenshot, 'data:image/png;base64,AAAA');
  assert.equal(buildSubmitForm({ reporterName: undefined, reporterEmail: undefined }).reporterName, '');
});

test('result por defecto es observation', () => {
  assert.equal(buildSubmitForm({ ...base, result: undefined }).result, 'observation');
  assert.equal(buildDraft({ ...base, result: undefined }).result, 'observation');
});

const lost = { id: 'lost', label: 'Me perdí', starter: 'Me perdí en esta pantalla. Estaba intentando…' };
const missing = { id: 'missing', label: 'No encuentro', starter: "I can't find what I need & couldn't <fix> it" };
const plain = { id: 'other', label: 'Otro' };
const list = [lost, missing, plain];

test('resolveShortcutNote inserta el starter con la nota vacía', () => {
  assert.equal(resolveShortcutNote(undefined, lost, list), `<p>${escapeHtml(lost.starter)}</p>`);
  assert.equal(resolveShortcutNote('<p></p>', lost, list), `<p>${escapeHtml(lost.starter)}</p>`);
});

test('resolveShortcutNote reemplaza un starter sin editar', () => {
  assert.equal(
    resolveShortcutNote(`<p>${escapeHtml(lost.starter)}</p>`, missing, list),
    `<p>${escapeHtml(missing.starter)}</p>`,
  );
});

test('resolveShortcutNote tolera nbsp y espacios extra', () => {
  const html = '<p>Me perdí&nbsp;en esta  pantalla.\u00a0Estaba intentando…  </p>';
  assert.equal(resolveShortcutNote(html, missing, list), `<p>${escapeHtml(missing.starter)}</p>`);
});

test('resolveShortcutNote reconoce starters con caracteres escapados', () => {
  const inserted = resolveShortcutNote(undefined, missing, list);
  assert.ok(inserted);
  assert.equal(resolveShortcutNote(inserted, lost, list), `<p>${escapeHtml(lost.starter)}</p>`);
  assert.equal(resolveShortcutNote(inserted, null, list), '');
});

test('resolveShortcutNote no toca una nota editada', () => {
  assert.equal(resolveShortcutNote(`<p>${escapeHtml(lost.starter)} y algo más</p>`, missing, list), undefined);
  assert.equal(resolveShortcutNote('<p>Mi texto</p>', missing, list), undefined);
});

test('resolveShortcutNote ignora atajos sin starter', () => {
  assert.equal(resolveShortcutNote(undefined, plain, list), undefined);
  assert.equal(resolveShortcutNote(`<p>${escapeHtml(lost.starter)}</p>`, plain, list), undefined);
});

test('resolveShortcutNote al quitar el atajo vacía solo un starter sin editar', () => {
  assert.equal(resolveShortcutNote(`<p>${escapeHtml(lost.starter)}</p>`, null, list), '');
  assert.equal(resolveShortcutNote(`<p>${escapeHtml(lost.starter)} editado</p>`, null, list), undefined);
  assert.equal(resolveShortcutNote(undefined, null, list), undefined);
});
