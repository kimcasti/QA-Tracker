import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AutomationResultStatus, TestResult } from '../src/types';
import {
  mapAutomationResultToExecutionResult,
  resolveImportedExecutionResult,
} from '../src/modules/test-runs/utils/automationImportResult';

test('a skipped automation case is not saved as blocked', () => {
  assert.equal(mapAutomationResultToExecutionResult(AutomationResultStatus.SKIPPED), TestResult.NOT_EXECUTED);
  assert.equal(mapAutomationResultToExecutionResult(AutomationResultStatus.UNKNOWN), TestResult.NOT_EXECUTED);
});

test('passed and failed map to their execution results', () => {
  assert.equal(mapAutomationResultToExecutionResult(AutomationResultStatus.PASSED), TestResult.PASSED);
  assert.equal(mapAutomationResultToExecutionResult(AutomationResultStatus.FAILED), TestResult.FAILED);
});

test('a skipped report does not overwrite a result already recorded by hand', () => {
  assert.equal(
    resolveImportedExecutionResult(AutomationResultStatus.SKIPPED, TestResult.PASSED),
    TestResult.PASSED,
  );
  assert.equal(
    resolveImportedExecutionResult(AutomationResultStatus.SKIPPED, TestResult.NOT_EXECUTED),
    TestResult.NOT_EXECUTED,
  );
});

test('a passed or failed report replaces the previous result', () => {
  assert.equal(resolveImportedExecutionResult(AutomationResultStatus.FAILED, TestResult.PASSED), TestResult.FAILED);
});
