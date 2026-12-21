import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';
import { buildSync } from 'esbuild';
import { createRequire } from 'node:module';
import './support/useLocale';
import { tr } from '../src/i18n/format';
import { TestType, TestStatus, ExecutionStatus, Priority, TestResult } from '../src/types';

const sourcePath = 'src/components/TestExecutionView.tsx';
function initializer(name: string) {
  const source = readFileSync(sourcePath, 'utf8');
  const ast = ts.createSourceFile(sourcePath, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let found: ts.Expression | undefined;
  function visit(node: ts.Node) {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.name.text === name) found = node.initializer;
    ts.forEachChild(node, visit);
  }
  visit(ast);
  assert.ok(found, `Actual execution declaration ${name} exists`);
  return ts.transpileModule('const extracted = ' + found.getText(ast), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None } }).outputText + '\nextracted;';
}
const functionality = { id: 'F-NO-CASES', projectId: 'DEMO', module: 'Patients', name: 'New functionality', status: TestStatus.IN_PROGRESS };
function creation(type: TestType, cases: any[] = [], uncertain = false) {
  const saves: any[] = [], errors: string[] = [];
  const noOp = () => undefined;
  const pendingExploratoryCreationRef = { current: null as { documentId: string; projectId: string } | null };
  const recoveries: string[] = []; let active: any; let recoveryFails = false;
  const scope = {
    t: (key: string, options?: Record<string, unknown>) => tr(key, options),
    TestType, TestResult, TestStatus, ExecutionStatus, Priority,
    form: { validateFields: async () => ({ title: 'Exploration', testType: type, executionDate: { format: () => '2026-01-01' }, priority: Priority.MEDIUM, tester: 'QA' }) },
    selectedTestType: type, selectedFuncIds: [functionality.id], selectedModules: ['Patients'], addedBySuggestionFunctionalities: [], selectedTestCaseCount: cases.length,
    projectId: 'DEMO', functionalityById: new Map([[functionality.id, functionality]]), selectedModuleOrder: new Map([['Patients', 0]]), selectedFunctionalityOrder: new Map([[functionality.id, 0]]),
    filteredTestCasesByFunctionality: new Map([[functionality.id, cases]]), excludedTestCaseIds: [],
    pendingExploratoryCreationRef, setPendingExploratoryCreation: noOp, setWorkspaceExploratoryDrafts: noOp,
    getTestRunById: async (id: string) => { recoveries.push(id); if (recoveryFails) throw new Error('Readback still unavailable'); return { ...saves[0], id }; },
    setIsSubmittingTestRun: noOp, setActiveTestRun: (run: any) => { active = run; }, setExecutionResults: noOp, setLastSyncedExecutionResults: noOp, resetTestRunModal: noOp,
    message: { loading: noOp, destroy: noOp, success: noOp, error: (text: string) => errors.push(text) },
    saveTestRun: async ({ testRun }: any) => { saves.push(testRun); if (uncertain) throw Object.assign(new Error('Readback failed'), { uncertain: true, documentId: 'saved-run' }); return { ...testRun, id: 'saved-run' }; }, console,
  };
  return { saves, errors, pendingExploratoryCreationRef, recoveries, active: () => active, failRecovery: (value: boolean) => { recoveryFails = value; }, execute: vm.runInNewContext(initializer('handleCreateTestRun'), scope) as () => Promise<void> };
}
test('exploratory creation accepts a functionality without any manual or automated cases', async () => {
  const f = creation(TestType.EXPLORATORY); await f.execute();
  assert.equal(f.saves.length, 1, f.errors.join('; '));
  assert.deepEqual(Array.from(f.saves[0].results), []);
});
test('exploratory creation does not materialize existing cases into execution results', async () => {
  const f = creation(TestType.EXPLORATORY, [{ id: 'auto-1', title: 'Existing automated case' }]); await f.execute();
  assert.equal(f.saves.length, 1); assert.equal(f.saves[0].results.length, 0);
});
test('ordinary creation still requires at least one compatible case', async () => {
  const f = creation(TestType.FUNCTIONAL); await f.execute();
  assert.equal(f.saves.length, 0); assert.match(f.errors[0], /caso/);
});
test('exploratory scope includes project functionality under development without cases', () => {
  const actual = vm.runInNewContext(initializer('scopeFunctionalities'), { useMemo: (f: () => unknown) => f(),
    functionalities: [functionality], completedFunctionalities: [], selectedTestType: TestType.EXPLORATORY, TestType,
    matchesFunctionalityToExecutionType: () => true });
  assert.equal(actual.length, 1); assert.equal(actual[0].id, functionality.id);
});

let runtime: any;
function loadService() {
  if (runtime) return runtime;
  assert.ok(process.env.QA_SECURITY_SCRATCH);
  const dir = mkdtempSync(join(process.env.QA_SECURITY_SCRATCH, 'exploratory-transport-'));
  const file = join(dir, 'transport.cjs');
  const bundle = buildSync({ stdin: { contents: "export * from './src/modules/test-runs/services/testRunsService'; export {Http} from './src/config/http';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, platform: 'node', format: 'cjs', write: false, logLevel: 'silent', define: { 'import.meta.env': JSON.stringify({ VITE_API_URL: 'http://exploratory.invalid' }) } });
  writeFileSync(file, bundle.outputFiles[0].text); runtime = createRequire(import.meta.url)(file);
  test.after(() => rmSync(dir, { recursive: true, force: true })); return runtime;
}
test('saving exploratory header never batch-syncs or removes historical case results', async () => {
  const s = loadService(), calls: string[] = [];
  const notebook = { schemaVersion: 1, revision: 2, state: 'active', conclusionsHtml: '', functionalityStates: {}, notes: [] };
  s.Http.defaults.adapter = async (config: any) => {
    calls.push(`${config.method} ${config.url}`);
    const response = (data: unknown) => ({ data, config, status: 200, statusText: 'OK', headers: {} });
    if (config.url === '/api/me/project-contexts') return response({ projects: [{ documentId: 'project-1', key: 'DEMO', organization: { documentId: 'org-1' } }] });
    if (config.url === '/api/test-runs/run-1' && config.method === 'put') return response({ data: { documentId: 'run-1', title: 'Saved', testType: 'exploratory', exploratoryNotebook: notebook } });
    if (config.url === '/api/test-runs/run-1') return response({ data: { documentId: 'run-1', title: 'Saved', testType: 'exploratory', project: { key: 'DEMO' }, selectedModules: ['Patients'], selectedFunctionalities: [functionality.id], exploratoryNotebook: notebook } });
    if (config.url === '/api/test-run-results') return response({ data: [{ documentId: 'historical-result', testRun: { documentId: 'run-1' }, functionality: { code: functionality.id }, testCase: { documentId: 'historic-case' }, result: 'passed', notes: '<p>Historical evidence</p>' }], meta: { pagination: { page: 1, pageSize: 100, pageCount: 1, total: 1 } } });
    if (config.url === '/api/test-run-results/batch-sync') return response({ data: { documentId: 'run-1', title: 'Saved', testType: 'exploratory', project: { key: 'DEMO' } } });
    throw new Error(`Unexpected transport ${config.url}`);
  };
  const saved = await s.saveTestRun({ id: 'run-1', projectId: 'DEMO', title: 'Saved', description: '', testType: TestType.EXPLORATORY, executionDate: '2026-01-01', status: ExecutionStatus.DRAFT,
    selectedModules: ['Patients'], selectedFunctionalities: [functionality.id], results: [], priority: Priority.MEDIUM, tester: 'QA', sprint: '' });
  assert.equal(calls.some(c => c.includes('batch-sync')), false, 'Exploratory writes must not synchronize test-case results');
  assert.equal(saved.exploratoryNotebook.revision, 2);
  assert.equal(saved.projectId, 'DEMO', 'A scalar upsert acknowledgement must not erase the project identity');
  assert.equal(saved.results.length, 1, 'Read back historical results before replacing the active run');
  assert.equal(saved.results[0].testCaseId, 'historic-case');
  assert.equal(saved.results[0].notes, '<p>Historical evidence</p>');
  const savedAgain = await s.saveTestRun(saved);
  assert.equal(savedAgain.projectId, 'DEMO');
  assert.equal(savedAgain.results.length, 1);
  assert.equal(calls.some(c => c.includes('batch-sync')), false);
});


test('acknowledged exploratory creation recovers the same ID instead of issuing a second create', async () => {
  const f = creation(TestType.EXPLORATORY, [], true);
  await f.execute();
  assert.equal(f.saves.length, 1);
  assert.equal(f.pendingExploratoryCreationRef.current?.documentId, 'saved-run');
  f.failRecovery(true); await f.execute();
  assert.equal(f.saves.length, 1, 'Failed recovery must not create another execution');
  assert.equal(f.pendingExploratoryCreationRef.current?.documentId, 'saved-run');
  f.failRecovery(false); await f.execute();
  assert.equal(f.saves.length, 1, 'Successful recovery must only read the acknowledged execution');
  assert.deepEqual(f.recoveries, ['saved-run', 'saved-run']);
  assert.equal(f.active()?.id, 'saved-run');
  assert.equal(f.pendingExploratoryCreationRef.current, null);
});

test('failed exploratory create readback retains its acknowledged documentId on the uncertainty error', async () => {
  const s = loadService(); const calls: string[] = [];
  s.Http.defaults.adapter = async (config: any) => {
    calls.push(`${config.method} ${config.url}`);
    const reply = (data: unknown) => ({ data, config, status: 200, statusText: 'OK', headers: {} });
    if (config.url === '/api/me/project-contexts') return reply({ projects: [{ documentId: 'project-1', key: 'DEMO', organization: { documentId: 'org-1' } }] });
    if (config.method === 'post' && config.url === '/api/test-runs') return reply({ data: { documentId: 'created-1', title: 'Created', testType: 'exploratory' } });
    if (config.url === '/api/test-run-results') return reply({ data: [], meta: { pagination: { page: 1, pageSize: 100, total: 0, pageCount: 0 } } });
    throw new Error('Verification read unavailable');
  };
  await assert.rejects(s.saveTestRun({ id: 'TR-new', projectId: 'DEMO', title: 'Created', description: '', testType: TestType.EXPLORATORY, executionDate: '2026-01-01', status: ExecutionStatus.DRAFT, selectedModules: ['Patients'], selectedFunctionalities: [functionality.id], results: [], priority: Priority.MEDIUM, tester: 'QA', sprint: '' }), (error: any) => {
    assert.equal(error.uncertain, true); assert.equal(error.documentId, 'created-1'); return true;
  });
  assert.equal(calls.filter(call => call.startsWith('post ')).length, 1);
});
