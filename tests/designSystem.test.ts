import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  DESIGN_SYSTEM_OPTIONS, changeDraftLibrary, designSystemDraftSummary, designSystemFromDraft, designSystemLabel,
  draftFromDesignSystem, hasDesignSystemErrors, parseDesignSystem, revisionDesignSystem, validateDesignSystemDraft,
  type DesignSystem, type DesignSystemDraft,
} from '../src/services/designSystem';

const antd: DesignSystem = { library: 'antd', version: '5.x', customLibrary: null };
const custom: DesignSystem = { library: 'custom', version: '2.0', customLibrary: 'Mi librería' };

test('las opciones van en orden y «Sin librería» es la de por defecto', () => {
  assert.deepEqual(DESIGN_SYSTEM_OPTIONS.map(o => o.label), ['Sin librería', 'Ant Design', 'Material UI (MUI)', 'Chakra UI', 'Otra']);
  assert.deepEqual(DESIGN_SYSTEM_OPTIONS.map(o => o.value), ['none', 'antd', 'mui', 'chakra', 'custom']);
  assert.deepEqual(draftFromDesignSystem(null), { library: 'none', version: '', customLibrary: '' });
  assert.deepEqual(draftFromDesignSystem(undefined), { library: 'none', version: '', customLibrary: '' });
});

test('al cambiar de librería siempre se limpian la versión y el nombre personalizado', () => {
  const draft = draftFromDesignSystem(custom);
  assert.deepEqual(changeDraftLibrary(draft, 'mui'), { library: 'mui', version: '', customLibrary: '' });
  assert.deepEqual(changeDraftLibrary(draft, 'custom'), { library: 'custom', version: '', customLibrary: '' });
  assert.deepEqual(changeDraftLibrary(draftFromDesignSystem(antd), 'none'), { library: 'none', version: '', customLibrary: '' });
});

test('validaciones de versión y de nombre personalizado', () => {
  const v = (version: string): DesignSystemDraft => ({ library: 'antd', version, customLibrary: '' });
  for (const ok of ['', '5.24.0', '6.x', '^3.0', '~4', 'v2 beta', 'a'.repeat(30)]) assert.deepEqual(validateDesignSystemDraft(v(ok)), {}, ok);
  for (const bad of ['a'.repeat(31), '.5', '-1', '5<script>', 'v1/2']) assert.ok(validateDesignSystemDraft(v(bad)).version, bad);
  const c = (customLibrary: string): DesignSystemDraft => ({ library: 'custom', version: '', customLibrary });
  assert.ok(validateDesignSystemDraft(c('')).customLibrary);
  assert.ok(validateDesignSystemDraft(c('   ')).customLibrary);
  assert.ok(validateDesignSystemDraft(c('a'.repeat(61))).customLibrary);
  assert.ok(validateDesignSystemDraft(c('<b>')).customLibrary);
  for (const ok of ['Mi librería', '@org/ui (v2)', "O'Brien-UI", 'a'.repeat(60)]) assert.deepEqual(validateDesignSystemDraft(c(ok)), {}, ok);
  // Sin librería no se valida nada.
  assert.deepEqual(validateDesignSystemDraft({ library: 'none', version: '<<', customLibrary: '<<' }), {});
  assert.equal(hasDesignSystemErrors({}), false);
  assert.equal(hasDesignSystemErrors({ version: 'x' }), true);
});

test('etiqueta legible', () => {
  assert.equal(designSystemLabel(antd), 'Ant Design 5.x');
  assert.equal(designSystemLabel(custom), 'Mi librería 2.0');
  assert.equal(designSystemLabel({ library: 'chakra', version: null, customLibrary: null }), 'Chakra UI');
  assert.equal(designSystemLabel({ library: 'custom', version: null, customLibrary: 'Mi librería' }), 'Mi librería');
  assert.equal(designSystemLabel(null), 'Sin librería');
  assert.equal(designSystemDraftSummary(draftFromDesignSystem(antd)), 'Ant Design 5.x');
  assert.equal(designSystemDraftSummary({ library: 'custom', version: '', customLibrary: '' }), 'Otra');
  assert.equal(designSystemDraftSummary(draftFromDesignSystem(null)), 'Sin librería');
});

test('ida y vuelta guardado → borrador → envío', () => {
  assert.deepEqual(designSystemFromDraft(draftFromDesignSystem(antd)), antd);
  assert.deepEqual(designSystemFromDraft(draftFromDesignSystem(custom)), custom);
  const noVersion: DesignSystem = { library: 'mui', version: null, customLibrary: null };
  assert.deepEqual(designSystemFromDraft(draftFromDesignSystem(noVersion)), noVersion);
  assert.equal(designSystemFromDraft(draftFromDesignSystem(null)), null);
  // trim y vacío → null
  assert.deepEqual(designSystemFromDraft({ library: 'antd', version: '  6.x  ', customLibrary: '' }), { library: 'antd', version: '6.x', customLibrary: null });
  assert.deepEqual(designSystemFromDraft({ library: 'custom', version: '   ', customLibrary: '  Kit  ' }), { library: 'custom', version: null, customLibrary: 'Kit' });
  // un borrador inválido nunca se convierte en configuración
  assert.equal(designSystemFromDraft({ library: 'custom', version: '', customLibrary: '' }), null);
});

test('revisión: «Sin librería» con fuente que la tenía envía null; sin fuente con librería se omite', () => {
  assert.equal(revisionDesignSystem(null, antd), null);
  assert.equal(revisionDesignSystem(null, undefined), undefined);
  assert.equal(revisionDesignSystem(null, null), undefined);
  assert.deepEqual(revisionDesignSystem(custom, antd), custom);
});

test('parseDesignSystem es defensivo y nunca lanza', () => {
  assert.deepEqual(parseDesignSystem(antd), antd);
  assert.deepEqual(parseDesignSystem({ library: 'mui' }), { library: 'mui', version: null, customLibrary: null });
  assert.deepEqual(parseDesignSystem({ ...custom, extra: 'x' }), custom);
  const corrupt: unknown[] = [undefined, null, 'antd', 3, [], {}, { library: 'none' }, { library: 'bootstrap' }, { library: 7 },
    { library: 'antd', version: 5 }, { library: 'antd', version: '<x>' }, { library: 'antd', version: 'a'.repeat(31) },
    { library: 'antd', customLibrary: 'Otra' }, { library: 'custom', customLibrary: null }, { library: 'custom', customLibrary: {} }];
  for (const value of corrupt) assert.equal(parseDesignSystem(value), undefined, JSON.stringify(value));
  const hostile = { get library(): string { throw new Error('boom'); } };
  assert.equal(parseDesignSystem(hostile), undefined);
});

test('DesignSystemFields: resumen visible con el desplegable cerrado y estados', async () => {
  const { DesignSystemFields } = await import('../src/components/about/DesignSystemFields.tsx');
  const render = (props: Record<string, unknown>) => renderToStaticMarkup(React.createElement(DesignSystemFields, { onChange() {}, ...props } as never));
  const closed = render({ value: draftFromDesignSystem(antd) });
  assert.match(closed, /Sistema de diseño/);
  assert.match(closed, /Opcional/);
  assert.match(closed, /Ant Design 5\.x/);
  assert.doesNotMatch(closed, /Librería de diseño/, 'cerrado por defecto');
  assert.match(render({ value: draftFromDesignSystem(null) }), /Sin librería/);
  // Con error el desplegable arranca abierto y el error queda vinculado al campo.
  const failing = render({ value: { library: 'custom', version: '', customLibrary: '' }, errors: { customLibrary: 'Escribe el nombre de la librería.' } });
  assert.match(failing, /Librería de diseño/);
  assert.match(failing, /Nombre de la librería/);
  assert.match(failing, /Escribe el nombre de la librería\./);
  assert.match(failing, /aria-invalid="true"/);
  assert.match(failing, /aria-describedby="[^"]+-custom-error"/);
  assert.match(failing, /La librería seleccionada servirá como referencia/);
  const versionFailing = render({ value: draftFromDesignSystem(antd), errors: { version: 'mala' }, disabled: true });
  assert.match(versionFailing, /placeholder="Ej\.: 5\.24\.0, 6\.x, 3\.0"/);
  assert.match(versionFailing, /disabled=""/);
  assert.doesNotMatch(versionFailing, /Nombre de la librería/);
  const none = render({ value: draftFromDesignSystem(null), errors: { version: 'x' } });
  assert.doesNotMatch(none, /placeholder="Ej\./, 'sin librería no hay campo de versión');
});
