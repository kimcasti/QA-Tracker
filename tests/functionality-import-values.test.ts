import assert from 'node:assert/strict';
import './support/spanishI18n';
import test from 'node:test';
import {
  collectImportedValueSubstitutions,
  normalizeImportedImpactLevel,
  normalizeImportedPriority,
  normalizeImportedProbabilityLevel,
  normalizeImportedStatus,
  summarizeImportedValueSubstitutions,
} from '../src/utils/functionalityImportValues';
import { ImpactLevel, Priority, ProbabilityLevel, TestStatus } from '../src/types';

test('una exportación reimportada conserva estado, prioridad, impacto y probabilidad', () => {
  for (const status of Object.values(TestStatus)) {
    assert.equal(normalizeImportedStatus(status), status);
  }
  for (const priority of Object.values(Priority)) {
    assert.equal(normalizeImportedPriority(priority), priority);
  }
  for (const impact of Object.values(ImpactLevel)) {
    assert.equal(normalizeImportedImpactLevel(impact), impact);
  }
  for (const probability of Object.values(ProbabilityLevel)) {
    assert.equal(normalizeImportedProbabilityLevel(probability), probability);
  }
});

test('reconoce variantes de mayúsculas, tildes, género, inglés y valores de la API', () => {
  assert.equal(normalizeImportedStatus('  EN DESARROLLO '), TestStatus.IN_PROGRESS);
  assert.equal(normalizeImportedStatus('in_progress'), TestStatus.IN_PROGRESS);
  assert.equal(normalizeImportedStatus('post_mvp'), TestStatus.POST_MVP);
  assert.equal(normalizeImportedStatus('Fallido'), TestStatus.FAILED);
  assert.equal(normalizeImportedPriority('Alta'), Priority.HIGH);
  assert.equal(normalizeImportedPriority('critica'), Priority.CRITICAL);
  assert.equal(normalizeImportedPriority('CRÍTICA'), Priority.CRITICAL);
  assert.equal(normalizeImportedPriority('media'), Priority.MEDIUM);
  assert.equal(normalizeImportedPriority('Baja'), Priority.LOW);
  assert.equal(normalizeImportedImpactLevel('High'), ImpactLevel.HIGH);
  assert.equal(normalizeImportedImpactLevel('Alta'), ImpactLevel.HIGH);
  assert.equal(normalizeImportedProbabilityLevel('alto'), ProbabilityLevel.HIGH);
  assert.equal(normalizeImportedProbabilityLevel('Baja'), ProbabilityLevel.LOW);
});

test('un valor vacío usa el valor por defecto sin aviso; uno desconocido se avisa con la fila de Excel', () => {
  const rows = [
    { Estado: '', Prioridad: '', Impacto: undefined },
    { Estado: 'En desarrollo', Prioridad: 'Urgente', Probabilidad: 'Alta', __rowNum__: 2 },
    { Estado: 'Hecho', Impacto: 'Alto' },
  ];
  const substitutions = collectImportedValueSubstitutions(rows);
  assert.deepEqual(
    substitutions.map(item => [item.row, item.field, item.raw, item.replacement]),
    [
      [3, 'Prioridad', 'Urgente', Priority.MEDIUM],
      [4, 'Estado', 'Hecho', TestStatus.BACKLOG],
    ],
  );
  const summary = summarizeImportedValueSubstitutions(substitutions, 1);
  assert.equal(summary.lines.length, 1);
  assert.equal(summary.hidden, 1);
  assert.equal(summary.total, 2);
  assert.match(summary.lines[0], /^Fila 3 · Prioridad: «Urgente» se importará como Medio$/);
});
