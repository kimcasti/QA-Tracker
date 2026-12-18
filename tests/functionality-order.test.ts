import assert from 'node:assert/strict';
import { test } from 'node:test';
import { moveFunctionalityToTarget, planFunctionalityOrder } from '../src/utils/functionalityOrder';

const item = (id: string, sortOrder?: number | null) => ({ id, documentId: `doc-${id}`, sortOrder });
const apply = (list: ReturnType<typeof item>[]) =>
  Object.fromEntries(planFunctionalityOrder(list).map(change => [change.id, change.sortOrder]));

test('sin mover nada no cambia ninguna funcionalidad', () => {
  const list = [item('CAT-01', 4), item('CAT-02', 5), item('CAT-03', 6), item('CAT-04', 7)];
  assert.deepEqual(planFunctionalityOrder(list), []);
});

test('mover una reutiliza los valores existentes y solo cambia las afectadas', () => {
  const [a, b, c, d] = [item('CAT-01', 4), item('CAT-02', 5), item('CAT-03', 6), item('CAT-04', 7)];
  assert.deepEqual(apply([a, c, b, d]), { 'CAT-03': 5, 'CAT-02': 6 });
  assert.deepEqual(apply([d, a, b, c]), { 'CAT-04': 4, 'CAT-01': 5, 'CAT-02': 6, 'CAT-03': 7 });
});

test('mover una entre dos con huecos no toca las que no se mueven', () => {
  const list = [item('A', 10), item('B', 20), item('C', 30), item('D', 40)];
  assert.deepEqual(apply([list[0], list[2], list[1], list[3]]), { C: 20, B: 30 });
});

test('con nulos asigna valores crecientes a continuación de los existentes', () => {
  assert.deepEqual(apply([item('A', 3), item('B', null), item('C', 5), item('D')]), { B: 5, C: 6, D: 7 });
  assert.deepEqual(apply([item('A'), item('B'), item('C')]), { A: 0, B: 1, C: 2 });
});

test('con repetidos sube lo mínimo para que sean estrictamente crecientes', () => {
  assert.deepEqual(apply([item('A', 3), item('B', 3), item('C', 3)]), { B: 4, C: 5 });
  assert.deepEqual(apply([item('A', 3), item('B', 3), item('C', 4)]), { B: 4, C: 5 });
});

test('las flechas con vecinas de igual valor sí cambian el orden', () => {
  const list = [item('A', 3), item('B', 3)];
  const moved = moveFunctionalityToTarget(list, 'B', 'A');
  assert.deepEqual(moved.map(i => i.id), ['B', 'A']);
  assert.deepEqual(apply(moved), { A: 4 });
});

test('subconjunto filtrado: se mueve respecto a la vecina visible sobre el módulo completo', () => {
  const full = [item('A', 1), item('B', 2), item('C', 3), item('D', 4)];
  // Visibles A y D; D sube respecto a A, que es la vecina visible.
  const moved = moveFunctionalityToTarget(full, 'D', 'A');
  assert.deepEqual(moved.map(i => i.id), ['D', 'A', 'B', 'C']);
  assert.deepEqual(apply(moved), { D: 1, A: 2, B: 3, C: 4 });
  // Bajar A respecto a D deja B y C delante.
  assert.deepEqual(moveFunctionalityToTarget(full, 'A', 'D').map(i => i.id), ['B', 'C', 'D', 'A']);
});

test('moveFunctionalityToTarget ignora ids desconocidos o iguales', () => {
  const list = [item('A', 1), item('B', 2)];
  assert.equal(moveFunctionalityToTarget(list, 'A', 'A'), list);
  assert.equal(moveFunctionalityToTarget(list, 'X', 'A'), list);
});
