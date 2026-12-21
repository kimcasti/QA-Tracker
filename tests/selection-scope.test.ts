import assert from 'node:assert/strict';
import './support/spanishI18n';
import { test } from 'node:test';
import {
  countSelectedOutsideFilter,
  formatSelectionSummary,
  pruneSelectedKeys,
} from '../src/utils/selectionScope';

test('cuenta las seleccionadas que no se ven con el filtro actual', () => {
  assert.equal(countSelectedOutsideFilter(['a', 'b', 'c', 'd', 'e', 'f', 'g'], ['a', 'b', 'c', 'd', 'e']), 2);
  assert.equal(countSelectedOutsideFilter(['a'], ['a', 'b']), 0);
  assert.equal(countSelectedOutsideFilter([], ['a']), 0);
  assert.equal(countSelectedOutsideFilter([1, 2], ['1']), 1);
});

test('el aviso solo aparece si hay alguna fuera del filtro', () => {
  assert.equal(formatSelectionSummary('5 seleccionadas', 0), '5 seleccionadas');
  assert.equal(formatSelectionSummary('5 seleccionadas', 2), '5 seleccionadas · 2 fuera del filtro actual');
  assert.equal(formatSelectionSummary('5 selected', 2, '2 outside the filter'), '5 selected · 2 outside the filter');
});

test('descarta de la selección las filas que ya no existen', () => {
  assert.deepEqual(pruneSelectedKeys(['a', 'b', 'z'], ['a', 'b', 'c']), ['a', 'b']);
});
