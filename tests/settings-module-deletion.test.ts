import './support/useLocale';
import './support/spanishI18n';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mergedLocale } from './support/i18nFiles';
import {
  buildModuleDeletionDescription,
  countFunctionalitiesInModule,
} from '../src/modules/settings/utils/moduleDeletion';
import { buildTestRunDeletionDetail } from '../src/modules/test-runs/utils/testRunDeletion';

const functionalities = [{ module: 'Pagos' }, { module: 'Pagos' }, { module: 'Login' }, { module: '' }];

test('cuenta solo las funcionalidades del módulo indicado', () => {
  assert.equal(countFunctionalitiesInModule('Pagos', functionalities), 2);
  assert.equal(countFunctionalitiesInModule('Login', functionalities), 1);
  assert.equal(countFunctionalitiesInModule('Reportes', functionalities), 0);
});

test('sin datos cargados el conteo es null, no 0', () => {
  assert.equal(countFunctionalitiesInModule('Pagos', undefined), null);
  assert.equal(countFunctionalitiesInModule('Pagos', null), null);
});

test('textos de confirmación del módulo según el conteo', () => {
  assert.equal(buildModuleDeletionDescription(0), 'Ninguna funcionalidad usa este módulo.');
  assert.equal(buildModuleDeletionDescription(1), '1 funcionalidad se quedará sin módulo. La funcionalidad no se elimina.');
  assert.equal(buildModuleDeletionDescription(3), '3 funcionalidades se quedarán sin módulo. Las funcionalidades no se eliminan.');
  assert.equal(buildModuleDeletionDescription(null), 'Las funcionalidades de este módulo se quedarán sin módulo.');
});

test('texto de confirmación de la ejecución según los resultados', () => {
  assert.equal(buildTestRunDeletionDetail(1), 'Se eliminará también el resultado de su caso de prueba. Esta acción no se puede deshacer.');
  assert.equal(buildTestRunDeletionDetail(12), 'Se eliminarán también los resultados de sus 12 casos de prueba. Esta acción no se puede deshacer.');
  assert.equal(buildTestRunDeletionDetail(undefined), 'Se eliminarán también sus resultados. Esta acción no se puede deshacer.');
  assert.equal(buildTestRunDeletionDetail(-3), 'Se eliminarán también sus resultados. Esta acción no se puede deshacer.');
  assert.equal(buildTestRunDeletionDetail(Number.NaN), 'Se eliminarán también sus resultados. Esta acción no se puede deshacer.');
  assert.equal(buildTestRunDeletionDetail(0), 'Se eliminarán también sus resultados. Esta acción no se puede deshacer.');
});

test('TestExecutionView no elimina una ejecución sin pasar por la confirmación', () => {
  const source = readFileSync(new URL('../src/components/TestExecutionView.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /onClick[^\n]*deleteTestRun\(record\.id\)/);
  assert.match(source, /confirmDeleteTestRun\(record\)/);
});

test('el campo Responsable de la propuesta usa un texto de ejemplo neutro', () => {
  const source = readFileSync(new URL('../src/modules/project-proposals/components/ProjectProposalManager.tsx', import.meta.url), 'utf8');
  assert.match(source, /name="proposalOwner"[\s\S]{0,160}placeholder=\{t\('project\.proposals\.owner_placeholder'\)\}/);
  assert.equal(mergedLocale('es')['project.proposals.owner_placeholder'], 'Nombre de la persona responsable');
});

test('useModules invalida las funcionalidades al guardar y al eliminar un módulo', () => {
  const source = readFileSync(new URL('../src/modules/settings/hooks/useModules.ts', import.meta.url), 'utf8');
  const matches = source.match(/queryKey: \['functionalities', projectId\]/g) ?? [];
  assert.ok(matches.length >= 2);
});
