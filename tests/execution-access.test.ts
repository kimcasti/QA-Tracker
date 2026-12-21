import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import './support/useLocale';
import { mergedLocale } from './support/i18nFiles';
import {
  executionsEmptyCanPlan,
  executionsEmptyReadOnly,
  getExecutionReadOnlyBadge,
  getExecutionsEmptyDescription,
} from '../src/modules/test-runs/utils/executionAccess';

test('una ejecución editable no lleva etiqueta', () => {
  assert.equal(getExecutionReadOnlyBadge({ isReadOnly: false, isFinal: false, hasActivePublicUatSession: false }), null);
});

test('FINALIZADA solo si la ejecución está finalizada', () => {
  assert.deepEqual(getExecutionReadOnlyBadge({ isReadOnly: true, isFinal: true, hasActivePublicUatSession: false }), {
    label: 'FINALIZADA',
    color: 'success',
  });
});

test('una sesión UAT pública activa manda sobre FINALIZADA y SOLO LECTURA', () => {
  for (const isFinal of [true, false]) {
    assert.deepEqual(getExecutionReadOnlyBadge({ isReadOnly: true, isFinal, hasActivePublicUatSession: true }), {
      label: 'UAT PÚBLICA ACTIVA',
      color: 'processing',
    });
  }
});

test('SOLO LECTURA cuando es por el rol y la ejecución no está finalizada', () => {
  assert.deepEqual(getExecutionReadOnlyBadge({ isReadOnly: true, isFinal: false, hasActivePublicUatSession: false }), {
    label: 'SOLO LECTURA',
    color: 'default',
  });
});

test('el estado vacío solo invita a crear a quien puede planificar', () => {
  assert.equal(getExecutionsEmptyDescription(true), executionsEmptyCanPlan());
  assert.equal(getExecutionsEmptyDescription(false), executionsEmptyReadOnly());
  assert.match(executionsEmptyCanPlan(), /Nueva planificación/);
  assert.doesNotMatch(executionsEmptyReadOnly(), /Crea|Nueva planificación/);
  assert.equal(executionsEmptyReadOnly(), 'Todavía no hay ejecuciones. Cuando el equipo de QA cree una, la verás aquí.');
});

test('AccessDeniedState usa a Bugito ninja de 140 px y el texto por defecto', () => {
  const source = readFileSync(new URL('../src/components/system/AccessDeniedState.tsx', import.meta.url), 'utf8');
  assert.match(source, /<BugitoFigure pose="ninja" size=\{140\}/);
  assert.match(source, /workspace\.system\.denied_title/);
  assert.match(source, /workspace\.system\.denied_description/);
  const es = mergedLocale('es');
  assert.match(es['workspace.system.denied_title'], /Esta zona es de acceso restringido/);
  assert.match(es['workspace.system.denied_description'], /pídeselo al Owner de tu organización/);
  assert.equal((source.match(/<BugitoFigure/g) || []).length, 1);
});
