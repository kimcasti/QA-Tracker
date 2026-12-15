import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { buildSync } from 'esbuild';

const scratch = process.env.QA_SECURITY_SCRATCH;
assert.ok(scratch, 'QA_SECURITY_SCRATCH required outside Git');
const dir = mkdtempSync(join(scratch, 'app-created-at-'));
const filename = join(dir, 'service.cjs');
writeFileSync(filename, buildSync({ stdin: { contents: `export * from './src/modules/projects/services/projectsService'; export { Http } from './src/config/http'; export { invalidateWorkspaceCache } from './src/modules/workspace/services/workspaceService';`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, platform: 'node', format: 'cjs', write: false, logLevel: 'silent', define: { 'import.meta.env': JSON.stringify({ VITE_API_URL: 'http://app-created-at.invalid' }) } }).outputFiles[0].text);
const service = createRequire(import.meta.url)(filename);
test.after(() => rmSync(dir, { recursive: true, force: true }));

const org = { documentId: 'org-a', name: 'Org A' };
const base = { documentId: 'project-a', key: 'PROJECT-A', name: 'Reservas', organization: org, status: 'active' };

function fixture(listed: Record<string, unknown>[]) {
  service.invalidateWorkspaceCache();
  const writes: any[] = [];
  service.Http.defaults.adapter = async (config: any) => {
    const { url, method } = config;
    const reply = (body: unknown) => ({ config, data: body, status: 200, statusText: 'OK', headers: {} });
    if (method !== 'get') {
      const data = JSON.parse(config.data).data;
      writes.push(data);
      return reply({ data: { ...base, ...data } });
    }
    if (url === '/api/me/workspace') {
      return reply({ projects: listed, memberships: [{ documentId: 'm1', organization: org }] });
    }
    if (url === '/api/me/project-contexts') return reply({ projects: listed });
    throw new Error(`Unexpected request: ${method} ${url}`);
  };
  return writes;
}

const project = { id: 'PROJECT-A', name: 'Reservas', description: '', version: 'v1', status: 'active', createdAt: '2026-01-01' };

test('lectura: null se mapea a cadena vacia y una fecha se conserva', async () => {
  fixture([{ ...base, applicationCreatedAt: null }]);
  assert.equal((await service.getProjects())[0].applicationCreatedAt, '');
  fixture([{ ...base, applicationCreatedAt: '2026-06-17' }]);
  assert.equal((await service.getProjects())[0].applicationCreatedAt, '2026-06-17');
});

test('escritura: undefined no envia la clave', async () => {
  const writes = fixture([base]);
  await service.saveProject({ ...project });
  assert.equal(writes.length, 1);
  assert.equal('applicationCreatedAt' in writes[0], false);
});

test('escritura: cadena vacia envia null', async () => {
  const writes = fixture([base]);
  await service.saveProject({ ...project, applicationCreatedAt: '' });
  assert.equal(writes[0].applicationCreatedAt, null);
});

test('escritura: una fecha se envia igual', async () => {
  const writes = fixture([base]);
  await service.saveProject({ ...project, applicationCreatedAt: '2026-06-17' });
  assert.equal(writes[0].applicationCreatedAt, '2026-06-17');
});

const environments = [
  { id: 'env-test-0001', name: 'Test', url: 'https://test.midominio.com' },
  { id: 'env-prod-0001', name: 'Producción', url: 'https://www.midominio.com' },
];

test('environments: lectura tolerante, null o basura dan lista vacia y se descartan filas invalidas', async () => {
  fixture([{ ...base, environments: null }]);
  assert.deepEqual((await service.getProjects())[0].environments, []);
  fixture([{ ...base, environments: [...environments, { name: 'Mala', url: 'pendiente' }, 7] }]);
  assert.deepEqual((await service.getProjects())[0].environments, environments);
});

test('environments: undefined no envia la clave', async () => {
  const writes = fixture([base]);
  await service.saveProject({ ...project });
  assert.equal('environments' in writes[0], false);
});

test('environments: lista vacia se envia como []', async () => {
  const writes = fixture([base]);
  await service.saveProject({ ...project, environments: [] });
  assert.deepEqual(writes[0].environments, []);
});

test('environments: una lista se envia tal cual', async () => {
  const writes = fixture([base]);
  await service.saveProject({ ...project, environments });
  assert.deepEqual(writes[0].environments, environments);
});

test('environments: la respuesta del guardado se mapea al proyecto', async () => {
  fixture([base]);
  const saved = await service.saveProject({ ...project, environments });
  assert.deepEqual(saved.environments, environments);
});
