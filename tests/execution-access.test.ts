import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  EXECUTIONS_EMPTY_CAN_PLAN,
  EXECUTIONS_EMPTY_READ_ONLY,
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
  assert.equal(getExecutionsEmptyDescription(true), EXECUTIONS_EMPTY_CAN_PLAN);
  assert.equal(getExecutionsEmptyDescription(false), EXECUTIONS_EMPTY_READ_ONLY);
  assert.match(EXECUTIONS_EMPTY_CAN_PLAN, /Nueva planificación/);
  assert.doesNotMatch(EXECUTIONS_EMPTY_READ_ONLY, /Crea|Nueva planificación/);
  assert.equal(EXECUTIONS_EMPTY_READ_ONLY, 'Todavía no hay ejecuciones. Cuando el equipo de QA cree una, la verás aquí.');
});

test('AccessDeniedState usa a Bugito ninja de 140 px y el texto por defecto', () => {
  const source = readFileSync(new URL('../src/components/system/AccessDeniedState.tsx', import.meta.url), 'utf8');
  assert.match(source, /<BugitoFigure pose="ninja" size=\{140\}/);
  assert.match(source, /Esta zona es de acceso restringido/);
  assert.match(source, /pídeselo al Owner de tu organización/);
  assert.equal((source.match(/<BugitoFigure/g) || []).length, 1);
});
