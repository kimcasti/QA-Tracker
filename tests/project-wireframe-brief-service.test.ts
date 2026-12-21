import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { buildSync } from 'esbuild';

const scratch = process.env.QA_SECURITY_SCRATCH;
assert.ok(scratch, 'QA_SECURITY_SCRATCH required outside Git');
const dir = mkdtempSync(join(scratch, 'project-brief-'));
const filename = join(dir, 'service.cjs');
writeFileSync(filename, buildSync({ stdin: { contents: `export * from './src/modules/projects/services/projectsService'; export { Http } from './src/config/http'; export { invalidateWorkspaceCache } from './src/modules/workspace/services/workspaceService';`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, platform: 'node', format: 'cjs', write: false, logLevel: 'silent', define: { 'import.meta.env': JSON.stringify({ VITE_API_URL: 'http://project-brief.invalid' }) } }).outputFiles[0].text);
const service = createRequire(import.meta.url)(filename);
test.after(() => rmSync(dir, { recursive: true, force: true }));

const org = { documentId: 'org-a', name: 'Org A' };
const project = { documentId: 'project-a', key: 'PROJECT-A', name: 'Reservas', organization: org, status: 'active' };

function fixture(reply?: (config: any) => unknown) {
  service.invalidateWorkspaceCache();
  const calls: Array<{ method: string; url: string; body?: any }> = [];
  service.Http.defaults.adapter = async (config: any) => {
    const { url, method } = config;
    calls.push({ method, url, body: config.data ? JSON.parse(config.data) : undefined });
    const ok = (body: unknown) => ({ config, data: body, status: 200, statusText: 'OK', headers: {} });
    if (method === 'put') {
      const custom = reply?.(config);
      if (custom) throw custom;
      return ok({ data: { documentId: 'project-a', aiWireframeBrief: 'Brief', aiWireframeBriefContextHash: 'a1b2c3d4e5f60718' } });
    }
    if (url === '/api/me/workspace') return ok({ projects: [project], memberships: [{ documentId: 'm1', organization: org }] });
    throw new Error(`Unexpected request: ${method} ${url}`);
  };
  return calls;
}

test('saveWireframeBrief llama a PUT /wireframe-brief con solo el brief y su hash', async () => {
  const calls = fixture();
  const saved = await service.saveWireframeBrief('project-a', 'Brief', 'a1b2c3d4e5f60718');
  assert.deepEqual(calls.filter(call => call.method === 'put'), [{
    method: 'put',
    url: '/api/projects/project-a/wireframe-brief',
    body: { data: { aiWireframeBrief: 'Brief', aiWireframeBriefContextHash: 'a1b2c3d4e5f60718' } },
  }]);
  assert.equal(saved.aiWireframeBrief, 'Brief');
});

test('después de guardar el brief se vuelve a pedir el workspace, aunque la API falle', async () => {
  const calls = fixture();
  await service.getProjects();
  await service.getProjects();
  assert.equal(calls.filter(call => call.url === '/api/me/workspace').length, 1);
  await service.saveWireframeBrief('project-a', 'Brief', '');
  await service.getProjects();
  assert.equal(calls.filter(call => call.url === '/api/me/workspace').length, 2);

  const failing = fixture(config => Object.assign(new Error('Request failed with status code 403'), { isAxiosError: true, config, response: { status: 403, data: {} } }));
  await service.getProjects();
  await assert.rejects(() => service.saveWireframeBrief('project-a', 'Brief', ''));
  await service.getProjects();
  assert.equal(failing.filter(call => call.url === '/api/me/workspace').length, 2);
});

test('saveProjectDesignSystem llama a PUT /design-system con solo el sistema de diseño (o null para quitarlo)', async () => {
  const calls = fixture();
  const designSystem = { library: 'antd', version: '5.x', customLibrary: null };
  await service.saveProjectDesignSystem('project-a', designSystem);
  await service.saveProjectDesignSystem('project-a', null);
  assert.deepEqual(calls.filter(call => call.method === 'put'), [
    { method: 'put', url: '/api/projects/project-a/design-system', body: { data: { designSystem } } },
    { method: 'put', url: '/api/projects/project-a/design-system', body: { data: { designSystem: null } } },
  ]);
});

test('después de guardar el sistema de diseño se vuelve a pedir el workspace, aunque la API falle', async () => {
  const calls = fixture();
  await service.getProjects();
  await service.saveProjectDesignSystem('project-a', null);
  await service.getProjects();
  assert.equal(calls.filter(call => call.url === '/api/me/workspace').length, 2);

  const failing = fixture(config => Object.assign(new Error('Request failed with status code 403'), { isAxiosError: true, config, response: { status: 403, data: {} } }));
  await service.getProjects();
  await assert.rejects(() => service.saveProjectDesignSystem('project-a', null));
  await service.getProjects();
  assert.equal(failing.filter(call => call.url === '/api/me/workspace').length, 2);
});

test('saveProjectContext llama a PUT /context con solo las claves del contexto', async () => {
  const calls = fixture();
  const designSystem = { library: 'antd', version: '5.x', customLibrary: null };
  await service.saveProjectContext('project-a', {
    purpose: 'Objetivo',
    coreRequirements: ['Login'],
    businessRules: 'Norma 1',
    applicationType: null,
    designSystem,
    // Claves ajenas al contexto: el servicio no debe enviarlas nunca.
    name: 'Otro nombre',
    aiWireframeBrief: 'x',
    projectStartAt: '2026-01-01',
  });
  const puts = calls.filter(call => call.method === 'put');
  assert.equal(puts.length, 1);
  assert.equal(puts[0].url, '/api/projects/project-a/context');
  assert.deepEqual(puts[0].body, {
    data: { purpose: 'Objetivo', coreRequirements: ['Login'], businessRules: 'Norma 1', applicationType: null, designSystem },
  });
});

test('saveProjectContext omite las claves no definidas y vuelve a pedir el workspace, aunque la API falle', async () => {
  const calls = fixture();
  await service.getProjects();
  await service.saveProjectContext('project-a', { purpose: 'Solo objetivo' });
  assert.deepEqual(calls.filter(call => call.method === 'put')[0].body, { data: { purpose: 'Solo objetivo' } });
  await service.getProjects();
  assert.equal(calls.filter(call => call.url === '/api/me/workspace').length, 2);

  const failing = fixture(config => Object.assign(new Error('Request failed with status code 403'), { isAxiosError: true, config, response: { status: 403, data: {} } }));
  await service.getProjects();
  await assert.rejects(() => service.saveProjectContext('project-a', { purpose: 'x' }));
  await service.getProjects();
  assert.equal(failing.filter(call => call.url === '/api/me/workspace').length, 2);
});
