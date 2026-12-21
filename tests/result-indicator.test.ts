import assert from 'node:assert/strict';
import test from 'node:test';
import './support/spanishI18n';
import { TestResult } from '../src/types';
import { getResultIndicator } from '../src/utils/resultIndicator';
import { getCycleStatusPresentation } from '../src/utils/cycleStatus';

test('cada resultado tiene su icono, color y texto accesible', () => {
  const passed = getResultIndicator(TestResult.PASSED);
  assert.equal(passed.icon, 'check');
  assert.match(passed.className, /emerald/);
  assert.equal(passed.label, 'Aprobado');

  const failed = getResultIndicator(TestResult.FAILED);
  assert.equal(failed.icon, 'close');
  assert.match(failed.className, /red/);
  assert.equal(failed.label, 'Fallido');

  const blocked = getResultIndicator(TestResult.BLOCKED);
  assert.equal(blocked.icon, 'pause');
  assert.match(blocked.className, /amber/);
  assert.equal(blocked.label, 'Bloqueado');

  const pending = getResultIndicator(TestResult.NOT_EXECUTED);
  assert.equal(pending.icon, 'clock');
  assert.match(pending.className, /qa-bg/);
  assert.equal(pending.label, 'No Ejecutado');
});

test('un resultado desconocido o ausente se trata como no ejecutado', () => {
  assert.equal(getResultIndicator(undefined).icon, 'clock');
  assert.equal(getResultIndicator('otro').label, 'No Ejecutado');
});

test('los cuatro resultados no comparten color', () => {
  const classes = Object.values(TestResult).map(result => getResultIndicator(result).className);
  assert.equal(new Set(classes).size, 4);
});

test('el estado de un ciclo usa los nombres y colores de la columna Estado', () => {
  assert.deepEqual(getCycleStatusPresentation('FINALIZADA'), { label: 'Finalizado', color: 'green' });
  assert.deepEqual(getCycleStatusPresentation('EN_PROGRESO'), { label: 'En progreso', color: 'blue' });
  assert.deepEqual(getCycleStatusPresentation(undefined), { label: 'En progreso', color: 'blue' });
});
