import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { buildSync } from 'esbuild';
import { createRequire } from 'node:module';
import type { AxiosAdapter } from 'axios';
import { TestResult } from '../src/types';
import { findRepeatedReportReferences } from '../src/modules/test-runs/utils/repeatedReportReferences';
import { resolveExecutionRecordedCell } from '../src/modules/test-runs/utils/executionRecordedCell';
import { computeEditExcludedTestCaseIds } from '../src/modules/test-runs/utils/testRunEditScope';

type Loaded = {
  Http: typeof import('../src/config/http').Http;
  saveTestRun: typeof import('../src/modules/test-runs/services/testRunsService').saveTestRun;
};
let loaded: Loaded | undefined;
function load() {
  if (loaded) return loaded;
  const scratch = process.env.QA_SECURITY_SCRATCH;
  assert.ok(scratch, 'QA_SECURITY_SCRATCH required outside Git');
  const dir = mkdtempSync(join(scratch, 'execution-record-'));
  const filename = join(dir, 'services.cjs');
  const bundle = buildSync({
    stdin: {
      contents: `export { Http } from './src/config/http';
export { saveTestRun } from './src/modules/test-runs/services/testRunsService';`,
      resolveDir: process.cwd(), loader: 'ts',
    },
    bundle: true, platform: 'node', format: 'cjs', write: false, logLevel: 'silent',
    loader: { '.svg': 'dataurl', '.png': 'dataurl', '.json': 'json', '.css': 'empty' },
    define: { 'import.meta.env': JSON.stringify({ VITE_API_URL: 'http://record.invalid' }) },
  });
  writeFileSync(filename, bundle.outputFiles[0].text);
  loaded = createRequire(import.meta.url)(filename) as Loaded;
  test.after(() => rmSync(dir, { recursive: true, force: true }));
  return loaded;
}

// H-29: referencias repetidas del reporte
const report = (...groups: string[][]) => groups.map(referenceCandidates => ({ referenceCandidates }));

test('a report with several different tests reports no repeated references', () => {
  assert.deepEqual(findRepeatedReportReferences(report(['a'], ['b'], ['c']), ['a', 'b']), []);
});

test('a reference shared by two results is only reported when an automated case uses it', () => {
  const results = report(['login.spec'], ['login.spec', 'x'], ['other']);
  assert.deepEqual(findRepeatedReportReferences(results, ['Other']), []);
  assert.deepEqual(findRepeatedReportReferences(results, ['  Login.spec ', 'other']), ['Login.spec']);
});

test('a repeated reference is named once, as the case wrote it', () => {
  const results = report(['a'], ['A']);
  assert.deepEqual(findRepeatedReportReferences(results, ['A', 'a', '', null, undefined]), ['A']);
});

test('the same reference twice inside one result is not a repetition', () => {
  assert.deepEqual(findRepeatedReportReferences(report(['a', 'A'], ['b']), ['a']), []);
});

// H-22: estado de la columna Registrado
test('recorded cell states', () => {
  const synced = { result: TestResult.PASSED };
  assert.deepEqual(resolveExecutionRecordedCell({ result: TestResult.NOT_EXECUTED }, { result: TestResult.NOT_EXECUTED }), { kind: 'none' });
  assert.deepEqual(resolveExecutionRecordedCell({ result: TestResult.PASSED, executedAt: null }, synced), { kind: 'legacy' });
  assert.deepEqual(
    resolveExecutionRecordedCell({ result: TestResult.PASSED, executedAt: '2026-12-01T10:00:00.000Z', executedByName: ' Ana ' }, synced),
    { kind: 'recorded', executedAt: '2026-12-01T10:00:00.000Z', executedByName: 'Ana' },
  );
  assert.deepEqual(
    resolveExecutionRecordedCell({ result: TestResult.PASSED, executedAt: '2026-12-01T10:00:00.000Z' }, synced),
    { kind: 'recorded', executedAt: '2026-12-01T10:00:00.000Z', executedByName: null },
  );
});

test('a result changed on screen but not saved shows no old date', () => {
  const current = { result: TestResult.FAILED, executedAt: '2026-12-01T10:00:00.000Z', executedByName: 'Ana' };
  assert.deepEqual(resolveExecutionRecordedCell(current, { result: TestResult.PASSED }), { kind: 'unsaved' });
  assert.deepEqual(resolveExecutionRecordedCell(current, { result: TestResult.NOT_EXECUTED }), { kind: 'unsaved' });
  assert.deepEqual(resolveExecutionRecordedCell(current, undefined), { kind: 'unsaved' });
});

// H-21: alcance en edición
test('edit scope excludes the cases the run does not have', () => {
  const testCases = [
    { id: 'c1', functionalityId: 'f1' },
    { id: 'c2', functionalityId: 'f1' },
    { id: 'c3', functionalityId: 'f2' },
    { id: 'c4', functionalityId: 'f3' },
  ];
  const excluded = computeEditExcludedTestCaseIds(testCases, ['f1', 'f2'], [{ testCaseId: 'c1' }, { testCaseId: 'c3' }]);
  assert.deepEqual(excluded, ['c2']);
  assert.deepEqual(computeEditExcludedTestCaseIds(testCases, ['f1'], testCases.map(c => ({ testCaseId: c.id }))), []);
});

// H-22: lectura y escritura del servicio
test('read mapping exposes executedAt and executedByName and the PUT never sends them', async () => {
  const s = load();
  const calls: Array<{ method: string; url: string; data: any }> = [];
  const project = { documentId: 'project-a', key: 'PRJ', organization: { documentId: 'org-a', name: 'Org' } };
  s.Http.defaults.adapter = (async (config: any) => {
    const url = config.url as string;
    const data = config.data ? JSON.parse(config.data) : undefined;
    calls.push({ method: config.method, url, data });
    const reply = (body: unknown) => ({ config, data: body, status: 200, statusText: 'OK', headers: {} });
    if (url === '/api/me/project-contexts') return reply({ projects: [project] });
    if (url === '/api/me/workspace') return reply({ user: {}, memberships: [{ organization: { documentId: 'org-a' } }], projects: [project] });
    if (url === '/api/test-run-results/batch-sync') {
      return reply({
        data: {
          documentId: 'doc-run',
          project: { key: 'PRJ' },
          results: [
            { documentId: 'r1', result: 'Aprobado', functionality: { documentId: 'f', code: 'F-1' }, testCase: { documentId: 'c1', title: 't' }, executedAt: '2026-12-01T10:00:00.000Z', executedByName: 'Ana' },
            { documentId: 'r2', result: 'Aprobado', functionality: { documentId: 'f', code: 'F-1' }, testCase: { documentId: 'c2', title: 't' } },
          ],
        },
      });
    }
    if (config.method === 'get') return reply({ data: [{ documentId: 'doc-run', project: { key: 'PRJ' } }], meta: { pagination: { page: 1, pageSize: 100, total: 1, pageCount: 1 } } });
    return reply({ data: { documentId: 'doc-run', project: { key: 'PRJ' } } });
  }) as AxiosAdapter;

  const saved = await s.saveTestRun({
    id: 'doc-run', projectId: 'PRJ', title: 't', description: '', executionDate: '2026-01-01', status: 'Borrador', testType: 'Funcional', sprint: '', priority: 'Media', tester: '', selectedModules: [], selectedFunctionalities: [],
    results: [{ id: 'r1', functionalityId: 'F-1', testCaseId: 'c1', result: 'Aprobado', executedAt: '2020-01-01T00:00:00.000Z', executedByName: 'Otra' }],
  } as any);

  const batch = calls.find(call => call.url === '/api/test-run-results/batch-sync');
  assert.ok(batch);
  const item = batch.data.data.items[0].data;
  assert.equal(Object.hasOwn(item, 'executedAt'), false);
  assert.equal(Object.hasOwn(item, 'executedByName'), false);
  const put = calls.find(call => call.method === 'put' && call.url.startsWith('/api/test-runs/'));
  if (put) {
    assert.equal(JSON.stringify(put.data).includes('executedAt'), false);
  }
  const byId = Object.fromEntries(saved.results.map(r => [r.id, r]));
  assert.equal(byId.r1.executedAt, '2026-12-01T10:00:00.000Z');
  assert.equal(byId.r1.executedByName, 'Ana');
  assert.equal(byId.r2.executedAt, null);
  assert.equal(byId.r2.executedByName, null);
});
