import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { buildSync } from 'esbuild';
import { createRequire } from 'node:module';
import type { AxiosAdapter } from 'axios';

// The API now keeps every field that is absent from a PUT. Forms that blank a field used to rely on
// `undefined` disappearing from the JSON (the API then reset it); they must now send an explicit null.
type Loaded = {
  Http: typeof import('../src/config/http').Http;
  saveProject: typeof import('../src/modules/projects/services/projectsService').saveProject;
  saveBug: typeof import('../src/modules/bugs/services/bugsService').saveBug;
  saveTestRun: typeof import('../src/modules/test-runs/services/testRunsService').saveTestRun;
  saveTestCycle: typeof import('../src/modules/test-cycles/services/testCyclesService').saveTestCycle;
  saveSprint: typeof import('../src/modules/settings/services/settingsService').saveSprint;
  saveRole: typeof import('../src/modules/settings/services/settingsService').saveRole;
  saveMeetingNote: typeof import('../src/modules/meeting-notes/services/meetingNotesService').saveMeetingNote;
  saveDeliveryUnit: typeof import('../src/modules/delivery-units/services/deliveryUnitsService').saveDeliveryUnit;
  saveDeliveryActivityTemplate: typeof import('../src/modules/delivery-activity-templates/services/deliveryActivityTemplatesService').saveDeliveryActivityTemplate;
  saveProjectProposal: typeof import('../src/modules/project-proposals/services/projectProposalsService').saveProjectProposal;
  saveTestPlan: typeof import('../src/modules/test-plans/services/testPlansService').saveTestPlan;
  saveTestCase: typeof import('../src/modules/test-cases/services/testCasesService').saveTestCase;
  saveTestCaseTemplate: typeof import('../src/modules/test-case-templates/services/testCaseTemplatesService').saveTestCaseTemplate;
};
let loaded: Loaded | undefined;
function load() {
  if (loaded) return loaded;
  const scratch = process.env.QA_SECURITY_SCRATCH;
  assert.ok(scratch, 'QA_SECURITY_SCRATCH required outside Git');
  const dir = mkdtempSync(join(scratch, 'partial-put-'));
  const filename = join(dir, 'services.cjs');
  const bundle = buildSync({
    stdin: {
      contents: `export { Http } from './src/config/http';
export { saveProject } from './src/modules/projects/services/projectsService';
export { saveBug } from './src/modules/bugs/services/bugsService';
export { saveTestRun } from './src/modules/test-runs/services/testRunsService';
export { saveTestCycle } from './src/modules/test-cycles/services/testCyclesService';
export { saveSprint, saveRole } from './src/modules/settings/services/settingsService';
export { saveMeetingNote } from './src/modules/meeting-notes/services/meetingNotesService';
export { saveDeliveryUnit } from './src/modules/delivery-units/services/deliveryUnitsService';
export { saveDeliveryActivityTemplate } from './src/modules/delivery-activity-templates/services/deliveryActivityTemplatesService';
export { saveProjectProposal } from './src/modules/project-proposals/services/projectProposalsService';
export { saveTestPlan } from './src/modules/test-plans/services/testPlansService';
export { saveTestCase } from './src/modules/test-cases/services/testCasesService';
export { saveTestCaseTemplate } from './src/modules/test-case-templates/services/testCaseTemplatesService';`,
      resolveDir: process.cwd(), loader: 'ts',
    },
    bundle: true, platform: 'node', format: 'cjs', write: false, logLevel: 'silent',
    loader: { '.svg': 'dataurl', '.png': 'dataurl', '.json': 'json', '.css': 'empty' },
    define: { 'import.meta.env': JSON.stringify({ VITE_API_URL: 'http://put.invalid' }) },
  });
  writeFileSync(filename, bundle.outputFiles[0].text);
  loaded = createRequire(import.meta.url)(filename) as Loaded;
  test.after(() => rmSync(dir, { recursive: true, force: true }));
  return loaded;
}

type Call = { method: string; url: string; data: any };
function capture() {
  const s = load();
  const calls: Call[] = [];
  const project = { documentId: 'project-a', key: 'PRJ', organization: { documentId: 'org-a', name: 'Org' } };
  const adapter: AxiosAdapter = async config => {
    const method = config.method!;
    const url = config.url!;
    const data = config.data ? JSON.parse(config.data) : undefined;
    calls.push({ method, url, data });
    const reply = (body: unknown) => ({ config, data: body, status: 200, statusText: 'OK', headers: {} });
    if (url === '/api/me/project-contexts') return reply({ projects: [project] });
    if (url === '/api/me/workspace') {
      return reply({ user: {}, memberships: [{ organization: { documentId: 'org-a' } }], projects: [project] });
    }
    // Lookups by id/code find one existing row, so every save becomes a PUT.
    if (method === 'get') return reply({ data: [{ documentId: 'doc-1', project: { key: 'PRJ' } }], meta: { pagination: { page: 1, pageSize: 100, total: 0, pageCount: 1 } } });
    return reply({ data: { documentId: 'saved-1', project: { key: 'PRJ' }, results: [] } });
  };
  s.Http.defaults.adapter = adapter;
  return { s, calls };
}

// The mapping runs before the (stubbed) response is mapped; only the PUT body matters here.
async function putBody(run: (s: Loaded) => Promise<unknown>, endpoint: string) {
  const { s, calls } = capture();
  await run(s).catch(() => undefined);
  const put = calls.find(call => call.method === 'put' && call.url.startsWith(endpoint));
  assert.ok(put, `no PUT to ${endpoint}`);
  return put.data.data as Record<string, unknown>;
}

test('saving a project without a logo or icon sends an explicit empty value', async () => {
  const data = await putBody(
    s => s.saveProject({ id: 'PRJ', documentId: 'project-a', name: 'P', description: 'd', version: '1', status: 'Activo', createdAt: '2026-01-01' } as any),
    '/api/projects/',
  );
  assert.ok(Object.hasOwn(data, 'logoDataUrl') && data.logoDataUrl === null);
  assert.equal(data.icon, '');
  // Optional fields that the form never sends keep being omitted on purpose (absent = untouched).
  assert.equal(Object.hasOwn(data, 'applicationType'), false);
  assert.equal(Object.hasOwn(data, 'designSystem'), false);
  assert.equal(Object.hasOwn(data, 'environments'), false);
  assert.equal(Object.hasOwn(data, 'applicationCreatedAt'), false);
});

test('saving a project never sends the commercial fields (they live in the proposals)', async () => {
  const data = await putBody(
    s => s.saveProject({
      id: 'PRJ', documentId: 'project-a', name: 'P', description: 'd', version: '1', status: 'Activo', createdAt: '2026-01-01',
      serviceBillingPhases: [{ id: 'phase-1', phaseName: 'Fase 1', services: [] }],
      proposalType: 'Por fases', proposalSentAt: '2026-01-01', projectStartAt: '2026-02-01', contractNumber: 'C-1',
      proposalNumber: 'P-1', currency: 'USD', paymentTermsDays: 30, proposalOwner: 'Ana',
    } as any),
    '/api/projects/',
  );
  for (const key of ['serviceBillingPhases', 'proposalType', 'proposalSentAt', 'projectStartAt', 'contractNumber', 'proposalNumber', 'currency', 'paymentTermsDays', 'proposalOwner']) {
    assert.equal(Object.hasOwn(data, key), false, `project.${key} must not be sent`);
  }
});

test('saving a proposal sends the billing phases it is given', async () => {
  const phases = [{ id: 'phase-1', phaseName: 'Fase 1', services: [{ id: 'service-1', serviceName: 'QA', relatedProcesses: ['Login'], billingMode: 'monthly', monthlyCost: 100 }] }];
  const data = await putBody(
    s => s.saveProjectProposal({ documentId: 'doc-1', projectId: 'PRJ', name: 'n', serviceBillingPhases: phases } as any),
    '/api/project-proposals/',
  );
  assert.deepEqual(data.serviceBillingPhases, phases);
});

test('saving a project sends designSystem only when defined: object as is, null clears', async () => {
  const base = { id: 'PRJ', documentId: 'project-a', name: 'P', description: 'd', version: '1', status: 'Activo', createdAt: '2026-01-01' };
  const antd = { library: 'antd', version: '5.x', customLibrary: null };
  const withLibrary = await putBody(s => s.saveProject({ ...base, designSystem: antd } as any), '/api/projects/');
  assert.deepEqual(withLibrary.designSystem, antd);
  const cleared = await putBody(s => s.saveProject({ ...base, designSystem: null } as any), '/api/projects/');
  assert.ok(Object.hasOwn(cleared, 'designSystem') && cleared.designSystem === null);
});

test('saving a bug without severity sends severity null', async () => {
  const { s, calls } = capture();
  // An existing bug is found by its internal id so the save becomes a PUT.
  s.Http.defaults.adapter = (async (config: any) => {
    const url = config.url as string;
    calls.push({ method: config.method, url, data: config.data ? JSON.parse(config.data) : undefined });
    const reply = (body: unknown) => ({ config, data: body, status: 200, statusText: 'OK', headers: {} });
    if (url === '/api/me/project-contexts') return reply({ projects: [{ documentId: 'project-a', key: 'PRJ', organization: { documentId: 'org-a' } }] });
    if (config.method === 'get') return reply({ data: [{ documentId: 'bug-1' }], meta: { pagination: { page: 1, pageSize: 1, total: 1, pageCount: 1 } } });
    return reply({ data: { documentId: 'bug-1' } });
  }) as AxiosAdapter;
  await s.saveBug({ internalBugId: 'BUG-1', title: 't', origin: 'Ejecución General', projectId: 'PRJ', functionalityId: '', functionalityName: '', module: '', detectedAt: '2026-01-01', status: 'Pendiente' } as any).catch(() => undefined);
  const put = calls.find(call => call.method === 'put' && call.url === '/api/bugs/bug-1');
  assert.ok(put);
  assert.ok(Object.hasOwn(put.data.data, 'severity') && put.data.data.severity === null);
});

test('saving a test run without environment details sends explicit nulls', async () => {
  const runData = await putBody(
    s => s.saveTestRun({ id: 'doc-run', projectId: 'PRJ', title: 't', description: '', executionDate: '2026-01-01', status: 'Borrador', testType: 'Funcional', sprint: '', priority: 'Media', tester: '', selectedModules: [], selectedFunctionalities: [], results: [] } as any),
    '/api/test-runs/',
  );
  for (const key of ['environment', 'browser', 'deviceType', 'operatingSystem']) {
    assert.ok(Object.hasOwn(runData, key) && runData[key] === null, `test-run ${key}`);
  }
});

test('saving a test cycle without environment details sends explicit nulls', async () => {
  const { s, calls } = capture();
  const base = s.Http.defaults.adapter as AxiosAdapter;
  s.Http.defaults.adapter = (async (config: any) => {
    // An existing cycle with the same code turns the save into a PUT.
    if (config.method === 'get' && config.url === '/api/test-cycles') {
      calls.push({ method: 'get', url: config.url, data: undefined });
      return { config, data: { data: [{ documentId: 'cycle-1' }], meta: { pagination: { page: 1, pageSize: 1, total: 1, pageCount: 1 } } }, status: 200, statusText: 'OK', headers: {} };
    }
    return base(config);
  }) as AxiosAdapter;
  await s.saveTestCycle({ id: 'c', projectId: 'PRJ', cycleId: 'CY-1', date: '2026-01-01', totalTests: 0, passed: 0, failed: 0, blocked: 0, pending: 0, passRate: 0, note: '', status: 'EN_PROGRESO', executions: [] } as any).catch(() => undefined);
  const put = calls.find(call => call.method === 'put' && call.url === '/api/test-cycles/cycle-1');
  assert.ok(put);
  for (const key of ['environment', 'browser', 'deviceType', 'operatingSystem']) {
    assert.ok(Object.hasOwn(put.data.data, key) && put.data.data[key] === null, `test-cycle ${key}`);
  }
});

test('batch-synced run results send severity null when there is none', async () => {
  const { s, calls } = capture();
  await s.saveTestRun({ id: 'doc-run', projectId: 'PRJ', title: 't', description: '', executionDate: '2026-01-01', status: 'Borrador', testType: 'Funcional', sprint: '', priority: 'Media', tester: '', selectedModules: [], selectedFunctionalities: [], results: [{ id: 'doc-result', functionalityId: 'f', result: 'No Ejecutado' }] } as any).catch(() => undefined);
  const batch = calls.find(call => call.url === '/api/test-run-results/batch-sync');
  assert.ok(batch);
  const item = batch.data.data.items[0].data;
  assert.ok(Object.hasOwn(item, 'severity') && item.severity === null);
});

// Minimal objects: every optional field undefined. The body must still carry every scalar the API
// builder used to fill, and keys the API handles by presence must stay omitted.
const minimal: Array<{ name: string; endpoint: string; run: (s: Loaded) => Promise<unknown>; scalars: string[]; omitted?: string[] }> = [
  { name: 'sprint', endpoint: '/api/sprints/', run: s => s.saveSprint({ id: 'doc-1', projectId: 'PRJ', name: 'S', startDate: '', endDate: '', status: 'Planeado', objective: undefined } as any), scalars: ['name', 'status', 'objective'], omitted: ['startDate', 'endDate'] },
  { name: 'role', endpoint: '/api/project-persona-roles/', run: s => s.saveRole({ id: 'doc-1', projectId: 'PRJ', name: 'R', description: undefined } as any), scalars: ['name', 'description'] },
  { name: 'meeting-note', endpoint: '/api/meeting-notes/', run: s => s.saveMeetingNote({ id: 'doc-1', projectId: 'PRJ', title: 't', date: '2026-01-01', time: undefined, participants: undefined, notes: undefined } as any), scalars: ['title', 'date', 'time', 'participants', 'notes', 'aiSummary', 'aiDecisions', 'aiActions', 'aiNextSteps'] },
  { name: 'delivery-unit', endpoint: '/api/delivery-units/', run: s => s.saveDeliveryUnit({ documentId: 'doc-1', projectId: 'PRJ', name: 'n', type: undefined, status: undefined } as any), scalars: ['name', 'type', 'baseDescription', 'startDate', 'estimatedEndDate', 'periodLabel', 'amount', 'status', 'sortOrder'] },
  { name: 'delivery-activity-template', endpoint: '/api/delivery-activity-templates/', run: s => s.saveDeliveryActivityTemplate({ documentId: 'doc-1', projectId: 'PRJ', name: 'n', isActive: undefined } as any), scalars: ['name', 'category', 'isActive'] },
  { name: 'project-proposal', endpoint: '/api/project-proposals/', run: s => s.saveProjectProposal({ documentId: 'doc-1', projectId: 'PRJ', name: 'n', status: undefined, isPrimary: undefined } as any), scalars: ['name', 'status', 'serviceBillingPhases', 'proposalType', 'proposalSentAt', 'projectStartAt', 'contractNumber', 'proposalNumber', 'currency', 'paymentTermsDays', 'proposalOwner'], omitted: ['isPrimary'] },
  { name: 'test-plan', endpoint: '/api/test-plans/', run: s => s.saveTestPlan({ id: 'doc-1', projectId: 'PRJ', title: 't', date: '2026-01-01', description: undefined } as any), scalars: ['eventType', 'title', 'scope', 'impactModules', 'date', 'time', 'attendees', 'owner', 'testType', 'priority', 'jiraId', 'description'] },
  { name: 'test-case', endpoint: '/api/test-cases/', run: s => s.saveTestCase({ documentId: 'doc-1', id: 'doc-1', projectId: 'PRJ', functionalityId: 'F-1', title: 't', description: undefined, preconditions: undefined, testSteps: undefined, expectedResult: undefined, testType: undefined, priority: undefined } as any), scalars: ['title', 'description', 'preconditions', 'testSteps', 'expectedResult', 'testType', 'priority', 'isAutomated', 'automationStatus', 'automationType', 'automationTool', 'automationReference', 'automationOwner', 'lastAutomationStatus', 'lastAutomationRunAt', 'sortOrder'] },
  { name: 'test-case-template', endpoint: '/api/test-case-templates/', run: s => s.saveTestCaseTemplate({ id: 'doc-1', projectId: 'PRJ', moduleId: 'mod-1', name: 'n', description: undefined, preconditions: undefined, testSteps: undefined, expectedResult: undefined, testType: undefined, priority: undefined } as any), scalars: ['name', 'description', 'preconditions', 'testSteps', 'expectedResult', 'testType', 'priority', 'isAutomated', 'automationStatus', 'automationType', 'automationTool', 'automationReference', 'automationOwner'] },
  { name: 'test-run', endpoint: '/api/test-runs/', run: s => s.saveTestRun({ id: 'doc-run', projectId: 'PRJ', title: 't', description: undefined, executionDate: undefined, status: 'Borrador', testType: 'Funcional', priority: 'Media', tester: undefined, selectedModules: [], selectedFunctionalities: [], results: [] } as any), scalars: ['title', 'description', 'executionDate', 'status', 'testType', 'priority', 'tester', 'buildVersion', 'environment', 'browser', 'deviceType', 'operatingSystem', 'browserVersion', 'osVersion', 'resolution', 'identifiedRisks', 'exitCriteria', 'selectedModules', 'selectedFunctionalities'] },
  { name: 'test-cycle', endpoint: '/api/test-cycles/', run: s => s.saveTestCycle({ id: 'c', projectId: 'PRJ', cycleId: 'CY-1', date: undefined, totalTests: undefined, passed: undefined, failed: undefined, blocked: undefined, pending: undefined, passRate: undefined, note: undefined, status: 'EN_PROGRESO', executions: [] } as any), scalars: ['code', 'cycleType', 'date', 'totalTests', 'passed', 'failed', 'blocked', 'pending', 'passRate', 'note', 'status', 'tester', 'buildVersion', 'environment', 'browser', 'deviceType', 'operatingSystem', 'browserVersion', 'osVersion', 'resolution', 'identifiedRisks', 'exitCriteria'], omitted: ['sprint'] },
  { name: 'bug', endpoint: '/api/bugs/', run: s => s.saveBug({ internalBugId: 'BUG-1', title: 't', origin: undefined, projectId: 'PRJ', functionalityId: '', functionalityName: undefined, module: undefined, detectedAt: '', status: undefined } as any), scalars: ['internalBugId', 'externalBugId', 'title', 'description', 'severity', 'bugLink', 'evidenceImage', 'origin', 'functionalityName', 'moduleName', 'detectedAt', 'reportedBy', 'status', 'testCaseTitle', 'linkedSourceId'] },
  { name: 'project', endpoint: '/api/projects/', run: s => s.saveProject({ id: 'PRJ', documentId: 'project-a', name: 'P', description: undefined, version: undefined, status: 'Activo', createdAt: '2026-01-01' } as any), scalars: ['name', 'key', 'description', 'version', 'status', 'icon', 'logoDataUrl', 'teamMembers', 'purpose', 'coreRequirements', 'businessRules', 'aiProjectInsights', 'aiWireframeBrief', 'aiProjectInsightsContextHash', 'aiWireframeBriefContextHash'], omitted: ['applicationType', 'designSystem', 'applicationCreatedAt', 'environments', 'serviceBillingPhases', 'proposalType', 'proposalSentAt', 'projectStartAt', 'contractNumber', 'proposalNumber', 'currency', 'paymentTermsDays', 'proposalOwner'] },
];

for (const item of minimal) {
  test(`${item.name}: a minimal form sends every scalar the API builder used to fill`, async () => {
    const data = await putBody(item.run, item.endpoint);
    for (const key of item.scalars) {
      assert.ok(Object.hasOwn(data, key), `${item.name}.${key} missing`);
      assert.notEqual(data[key], undefined, `${item.name}.${key} undefined`);
    }
    for (const key of item.omitted ?? []) assert.equal(Object.hasOwn(data, key), false, `${item.name}.${key} must stay omitted`);
  });
}
