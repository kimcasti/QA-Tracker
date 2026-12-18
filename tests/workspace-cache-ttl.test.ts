import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { buildSync } from 'esbuild';

const scratch = process.env.QA_SECURITY_SCRATCH;
assert.ok(scratch, 'QA_SECURITY_SCRATCH required outside Git');
const dir = mkdtempSync(join(scratch, 'workspace-ttl-'));
const filename = join(dir, 'service.cjs');
writeFileSync(filename, buildSync({ stdin: { contents: `export { Http } from './src/config/http'; export * from './src/modules/workspace/services/workspaceService';`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, platform: 'node', format: 'cjs', write: false, logLevel: 'silent', define: { 'import.meta.env': JSON.stringify({ VITE_API_URL: 'http://workspace-ttl.invalid' }) } }).outputFiles[0].text);
const service = createRequire(import.meta.url)(filename);
test.after(() => rmSync(dir, { recursive: true, force: true }));

let now = 1_000_000;
let plan = 'starter';
let requests = 0;
const clock = mock.method(Date, 'now', () => now);
test.after(() => clock.mock.restore());

function fixture() {
  service.invalidateWorkspaceCache();
  requests = 0;
  plan = 'starter';
  service.Http.defaults.adapter = async (config: any) => {
    if (config.url !== '/api/me/workspace') throw new Error(`Unexpected request: ${config.url}`);
    requests += 1;
    await new Promise(resolve => setImmediate(resolve));
    const data = { user: { id: 1 }, memberships: [], projects: [], projectQuota: { plan, effectivePlan: plan, currentCount: 0, limit: 3 } };
    return { config, data, status: 200, statusText: 'OK', headers: {} };
  };
}

test('el workspace se reutiliza mientras no pasen 60 s', async () => {
  fixture();
  now = 1_000_000;
  await service.getWorkspace();
  now += 59_999;
  const second = await service.getWorkspace();
  assert.equal(requests, 1);
  assert.equal(second.projectQuota.plan, 'starter');
});

test('a los 60 s la caché caduca y se ve el plan nuevo sin recargar', async () => {
  fixture();
  now = 2_000_000;
  await service.getWorkspace();
  plan = 'growth';
  now += service.WORKSPACE_CACHE_TTL_MS;
  const refreshed = await service.getWorkspace();
  assert.equal(requests, 2);
  assert.equal(refreshed.projectQuota.plan, 'growth');
});

test('la constante compartida con useWorkspace es de 60 s', () => {
  assert.equal(service.WORKSPACE_CACHE_TTL_MS, 60_000);
});

test('las peticiones simultáneas no se duplican (también con la caché caducada)', async () => {
  fixture();
  now = 3_000_000;
  await Promise.all([service.getWorkspace(), service.getWorkspace(), service.getWorkspace()]);
  assert.equal(requests, 1);

  now += 120_000;
  await Promise.all([service.getWorkspace(), service.getWorkspace()]);
  assert.equal(requests, 2);
});

test('invalidateWorkspaceCache fuerza una petición nueva', async () => {
  fixture();
  now = 4_000_000;
  await service.getWorkspace();
  service.invalidateWorkspaceCache();
  await service.getWorkspace();
  assert.equal(requests, 2);
});

test('un reloj que retrocede no deja la caché «fresca» para siempre', () => {
  assert.equal(service.isWorkspaceCacheFresh(5_000, 4_000), false);
  assert.equal(service.isWorkspaceCacheFresh(5_000, 5_000), true);
  assert.equal(service.isWorkspaceCacheFresh(5_000, 5_000 + 60_000), false);
});
