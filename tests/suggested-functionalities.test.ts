import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  filterIncludableCandidates,
  groupListedFunctionalities,
  outsideModuleIds,
  reconcileSelection,
} from '../src/modules/test-runs/utils/suggestedFunctionalities';

const func = (id: string, module: string) => ({ id, module });

test('the suggestion pool only keeps functionalities that are in scope and executable', () => {
  const candidates = [func('F-1', 'A'), func('F-2', 'B'), func('F-3', 'B')];
  const result = filterIncludableCandidates(
    candidates,
    new Set(['F-1', 'F-2']),
    new Set(['F-2', 'F-3']),
  );
  assert.deepEqual(result.map(item => item.id), ['F-2']);
});

test('outsideModuleIds returns only functionalities from modules that were not chosen', () => {
  const ids = outsideModuleIds([func('F-1', 'A'), func('F-2', 'B')], ['A']);
  assert.deepEqual(ids, ['F-2']);
});

test('added functionalities are grouped under their own module without duplicates', () => {
  const groups = groupListedFunctionalities(
    [func('F-1', 'A')],
    [func('F-2', 'B'), func('F-1', 'A'), func('F-3', 'A')],
  );
  assert.deepEqual(Object.keys(groups), ['A', 'B']);
  assert.deepEqual(groups.A.map(item => item.id), ['F-1', 'F-3']);
  assert.deepEqual(groups.B.map(item => item.id), ['F-2']);
});

test('reconcileSelection keeps valid added functionalities from other modules', () => {
  const scope = [func('F-1', 'A'), func('F-2', 'B')];
  const result = reconcileSelection({
    availableExecutableIds: ['F-1'],
    addedBySuggestionIds: ['F-2'],
    selectedModules: ['A'],
    scopeFunctionalities: scope,
    executableIds: new Set(['F-1', 'F-2']),
  });
  assert.deepEqual(result.selectedIds, ['F-1', 'F-2']);
  assert.deepEqual(result.addedBySuggestionIds, ['F-2']);
});

test('reconcileSelection drops added functionalities that stopped being executable or left the scope', () => {
  const result = reconcileSelection({
    availableExecutableIds: ['F-1'],
    addedBySuggestionIds: ['F-2', 'F-9'],
    selectedModules: ['A'],
    scopeFunctionalities: [func('F-1', 'A'), func('F-2', 'B')],
    executableIds: new Set(['F-1']),
  });
  assert.deepEqual(result.selectedIds, ['F-1']);
  assert.deepEqual(result.addedBySuggestionIds, []);
});

test('an added functionality becomes a regular one when its module is chosen, and leaves with it', () => {
  const scope = [func('F-1', 'A'), func('F-2', 'B')];
  const executableIds = new Set(['F-1', 'F-2']);
  // The user chooses module B: F-2 now comes in through its module.
  const withModule = reconcileSelection({
    availableExecutableIds: ['F-1', 'F-2'],
    addedBySuggestionIds: ['F-2'],
    selectedModules: ['A', 'B'],
    scopeFunctionalities: scope,
    executableIds,
  });
  assert.deepEqual(withModule.selectedIds, ['F-1', 'F-2']);
  assert.deepEqual(withModule.addedBySuggestionIds, []);
  // Then removes module B: F-2 must not linger.
  const withoutModule = reconcileSelection({
    availableExecutableIds: ['F-1'],
    addedBySuggestionIds: withModule.addedBySuggestionIds,
    selectedModules: ['A'],
    scopeFunctionalities: scope,
    executableIds,
  });
  assert.deepEqual(withoutModule.selectedIds, ['F-1']);
});
