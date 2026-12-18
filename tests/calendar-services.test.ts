import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { buildSync } from 'esbuild';
import { createRequire } from 'node:module';
import type { AxiosAdapter } from 'axios';

type Bundle = {
  Http: typeof import('../src/config/http').Http;
  saveTestPlan: typeof import('../src/modules/test-plans/services/testPlansService').saveTestPlan;
  getTestPlans: typeof import('../src/modules/test-plans/services/testPlansService').getTestPlans;
  getWorkspaceTestPlans: typeof import('../src/modules/test-plans/services/testPlansService').getWorkspaceTestPlans;
  getEventAvailability: typeof import('../src/modules/calendar/services/availabilityService').getEventAvailability;
  getParticipantDirectoryMembers: typeof import('../src/modules/participant-directory/services/participantDirectoryService').getParticipantDirectoryMembers;
};
let bundle: Bundle | undefined;
function load(): Bundle {
  if (bundle) return bundle;
  const scratch = process.env.QA_SECURITY_SCRATCH;
  assert.ok(scratch, 'QA_SECURITY_SCRATCH required outside Git');
  const dir = mkdtempSync(join(scratch, 'calendar-services-'));
  const filename = join(dir, 'service.cjs');
  const built = buildSync({
    stdin: {
      contents: `export { Http } from './src/config/http';
export { saveTestPlan, getTestPlans, getWorkspaceTestPlans } from './src/modules/test-plans/services/testPlansService';
export { getEventAvailability } from './src/modules/calendar/services/availabilityService';
export { getParticipantDirectoryMembers } from './src/modules/participant-directory/services/participantDirectoryService';`,
      resolveDir: process.cwd(), loader: 'ts',
    },
    bundle: true, platform: 'node', format: 'cjs', write: false, logLevel: 'silent',
    define: { 'import.meta.env': JSON.stringify({ VITE_API_URL: 'http://calendar.invalid' }) },
  });
  writeFileSync(filename, built.outputFiles[0].text);
  bundle = createRequire(import.meta.url)(filename) as Bundle;
  test.after(() => rmSync(dir, { recursive: true, force: true }));
  return bundle;
}

type Request = { method: string; url: string; params: any; data: any };

function useAdapter(handler: (request: Request) => unknown) {
  const s = load();
  const requests: Request[] = [];
  const adapter: AxiosAdapter = async config => {
    const request = { method: config.method!, url: config.url!, params: config.params, data: config.data ? JSON.parse(config.data) : undefined };
    requests.push(request);
    return { config, data: handler(request), status: 200, statusText: 'OK', headers: {} };
  };
  s.Http.defaults.adapter = adapter;
  return { s, requests };
}

const contexts = { projects: [{ documentId: 'proj-1', key: 'CAF', organization: { documentId: 'org-1', name: 'Org' } }] };
const baseHandler = (request: Request) => {
  if (request.url === '/api/me/project-contexts') return contexts;
  if (request.url === '/api/sprints') return { data: [], meta: { pagination: { page: 1, pageCount: 1, pageSize: 25, total: 0 } } };
  if (request.url.startsWith('/api/test-plans')) return { data: { documentId: 'plan-doc', title: 'x', date: '2026-03-10', ...request.data?.data } };
  throw new Error(`Unexpected HTTP ${request.method} ${request.url}`);
};

const plan = {
  id: 'plan-new', projectId: 'CAF', eventType: 'Reunión con cliente' as any, title: 'Demo', description: 'd',
  date: '2026-03-10', time: '10:00', endTime: '11:00', timezone: 'America/Bogota',
};

async function savedBody(extra: Record<string, unknown>) {
  const { s, requests } = useAdapter(baseHandler);
  await s.saveTestPlan({ ...plan, ...extra } as any);
  const write = requests.find(request => request.url.startsWith('/api/test-plans'))!;
  return write.data.data as Record<string, unknown>;
}

test('saving sends endTime and timezone, and omits ownerId/attendeeIds when undefined', async () => {
  const body = await savedBody({});
  assert.equal(body.endTime, '11:00');
  assert.equal(body.timezone, 'America/Bogota');
  assert.equal(Object.hasOwn(body, 'ownerId'), false);
  assert.equal(Object.hasOwn(body, 'attendeeIds'), false);
});

test('saving sends null and values for ownerId/attendeeIds', async () => {
  const cleared = await savedBody({ ownerId: null, attendeeIds: [] });
  assert.equal(cleared.ownerId, null);
  assert.deepEqual(cleared.attendeeIds, []);
  const filled = await savedBody({ ownerId: '12', attendeeIds: ['12', 'external:abc'] });
  assert.equal(filled.ownerId, '12');
  assert.deepEqual(filled.attendeeIds, ['12', 'external:abc']);
});

test('saving without end time or zone sends explicit nulls', async () => {
  const body = await savedBody({ endTime: undefined, timezone: undefined });
  assert.equal(body.endTime, null);
  assert.equal(body.timezone, null);
});

test('reading maps the new fields', async () => {
  const { s } = useAdapter(request => {
    if (request.url === '/api/me/project-contexts') return contexts;
    return {
      data: [{ documentId: 'a', title: 'T', date: '2026-03-10', time: '10:00', endTime: '11:00', timezone: 'America/Lima',
        ownerId: '12', attendeeIds: ['external:abc'], project: { documentId: 'proj-1', key: 'CAF' } }],
      meta: { pagination: { page: 1, pageCount: 1, pageSize: 25, total: 1 } },
    };
  });
  const [mapped] = await s.getTestPlans('CAF');
  assert.equal(mapped.endTime, '11:00');
  assert.equal(mapped.timezone, 'America/Lima');
  assert.equal(mapped.ownerId, '12');
  assert.deepEqual(mapped.attendeeIds, ['external:abc']);
});

test('availability goes in batches of 50 with only the accepted keys and merges the answers', async () => {
  const { s, requests } = useAdapter(request => ({
    data: { people: String(request.params.people).split(',').slice(0, 1).map(id => ({ id, conflicts: [] })), unknownPeople: [] },
  }));
  const ids = Array.from({ length: 120 }, (_, index) => String(index + 1));
  const result = await s.getEventAvailability(
    { projectDocumentId: 'proj-1', date: '2026-03-10', time: '10:00', endTime: '11:00', timezone: 'America/Bogota', excludeEvent: 'ev1' }, ids);
  assert.equal(requests.length, 3);
  assert.deepEqual(requests.map(r => r.params.people.split(',').length).sort((a, b) => a - b), [20, 50, 50]);
  for (const request of requests) {
    assert.equal(request.url, '/api/test-plan-availability');
    assert.deepEqual(Object.keys(request.params).sort(), ['date', 'endTime', 'excludeEvent', 'people', 'project', 'time', 'timezone']);
  }
  assert.equal(result.people.length, 3);
});

test('directory members: organization is only sent when given', async () => {
  const { s, requests } = useAdapter(() => ({ data: [] }));
  await s.getParticipantDirectoryMembers();
  await s.getParticipantDirectoryMembers('org-1');
  assert.equal(requests[0].params, undefined);
  assert.deepEqual(requests[1].params, { organization: 'org-1' });
});

test('workspace events: no projects means no request; with projects every request is filtered by project and date', async () => {
  const { s, requests } = useAdapter(() => ({ data: [], meta: { pagination: { page: 1, pageCount: 1, pageSize: 100, total: 0 } } }));
  assert.deepEqual(await s.getWorkspaceTestPlans([], 2026), []);
  assert.equal(requests.length, 0);
  const idsList = Array.from({ length: 31 }, (_, index) => `doc-${index}`);
  await s.getWorkspaceTestPlans(idsList, 2026);
  assert.equal(requests.length, 2);
  for (const request of requests) {
    assert.equal(request.url, '/api/test-plans');
    assert.ok(Object.keys(request.params).some(key => key.startsWith('filters[project][documentId][$in]')));
    assert.equal(request.params['filters[date][$gte]'], '2025-12-18');
    assert.ok(!Object.keys(request.params).some(key => key.includes('organization')));
  }
});
