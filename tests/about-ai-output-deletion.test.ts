import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildClearedAiOutput,
  getStitchDeleteState,
  nextVersionAfterDelete,
  removeVersionById,
} from '../src/components/about/aiOutputDeletion';

test('vaciar el análisis y el brief solo toca sus campos y sus hashes', () => {
  assert.deepEqual(buildClearedAiOutput('analysis'), { aiProjectInsights: '', aiProjectInsightsContextHash: '' });
  assert.deepEqual(buildClearedAiOutput('brief'), { aiWireframeBrief: '', aiWireframeBriefContextHash: '' });
});

test('al borrar la versión más reciente se selecciona la siguiente', () => {
  const versions = [{ id: 'c' }, { id: 'b' }, { id: 'a' }];
  assert.deepEqual(nextVersionAfterDelete(versions, 'c'), { id: 'b' });
  assert.deepEqual(nextVersionAfterDelete(versions, 'a'), { id: 'c' });
  assert.deepEqual(removeVersionById(versions, 'b'), [{ id: 'c' }, { id: 'a' }]);
});

test('al borrar la última versión queda el estado vacío', () => {
  assert.equal(nextVersionAfterDelete([{ id: 'a' }], 'a'), null);
  assert.deepEqual(removeVersionById([{ id: 'a' }], 'a'), []);
  assert.equal(nextVersionAfterDelete([], 'a'), null);
});

test('solo se pueden borrar versiones de Stitch completadas o con error', () => {
  assert.equal(getStitchDeleteState('completed').allowed, true);
  assert.equal(getStitchDeleteState('error').allowed, true);
  for (const status of ['generating', 'partial', 'uncertain'] as const) {
    const state = getStitchDeleteState(status);
    assert.equal(state.allowed, false);
    assert.ok(state.reason && state.reason.length > 0);
  }
});
