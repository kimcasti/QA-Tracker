import test from 'node:test';
import assert from 'node:assert/strict';
import './support/spanishI18n';
import { summarizeCompletion } from '../src/components/bugito/completionSummary';

const base = { kind: 'ciclo' as const, total: 0, passed: 0, failed: 0, blocked: 0 };

test('todo aprobado: reconocimiento, plural y caso único', () => {
  const many = summarizeCompletion({ ...base, total: 5, passed: 5 });
  assert.equal(many.pose, 'reconocimiento');
  assert.equal(many.title, '¡Todo aprobado!');
  assert.equal(many.detail, 'Los 5 casos quedaron aprobados.');
  assert.deepEqual(many.extras, []);

  const one = summarizeCompletion({ ...base, kind: 'ejecucion', total: 1, passed: 1 });
  assert.equal(one.pose, 'reconocimiento');
  assert.equal(one.title, '¡Todo aprobado!');
  assert.equal(one.detail, 'El único caso quedó aprobado.');
});

test('mitad exacta aprobada celebra', () => {
  const result = summarizeCompletion({ ...base, total: 4, passed: 2, failed: 2 });
  assert.equal(result.pose, 'celebrando');
  assert.equal(result.title, 'Ciclo finalizado');
  assert.equal(result.detail, '2 de 4 casos aprobados.');
  assert.deepEqual(result.extras, ['2 fallidos']);
});

test('menos de la mitad aprobada es neutro', () => {
  const result = summarizeCompletion({ ...base, total: 5, passed: 2, failed: 3 });
  assert.equal(result.pose, 'casos-de-prueba');
  assert.equal(result.detail, '2 de 5 casos aprobados.');
});

test('total cero es neutro y sin extras', () => {
  const result = summarizeCompletion(base);
  assert.equal(result.pose, 'casos-de-prueba');
  assert.equal(result.detail, 'Sin casos ejecutados.');
  assert.deepEqual(result.extras, []);
});

test('el título depende de kind', () => {
  assert.equal(summarizeCompletion({ ...base, total: 2, passed: 1 }).title, 'Ciclo finalizado');
  assert.equal(
    summarizeCompletion({ ...base, kind: 'ejecucion', total: 2, passed: 1 }).title,
    'Ejecución finalizada',
  );
});

test('extras con singular, plural y orden fallidos antes que bloqueados', () => {
  assert.deepEqual(
    summarizeCompletion({ ...base, total: 6, passed: 4, failed: 1, blocked: 1 }).extras,
    ['1 fallido', '1 bloqueado'],
  );
  assert.deepEqual(
    summarizeCompletion({ ...base, total: 8, passed: 3, failed: 3, blocked: 2 }).extras,
    ['3 fallidos', '2 bloqueados'],
  );
  assert.deepEqual(
    summarizeCompletion({ ...base, total: 3, passed: 2, blocked: 1 }).extras,
    ['1 bloqueado'],
  );
});
