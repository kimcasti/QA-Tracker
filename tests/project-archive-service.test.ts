import { prepareBundledLocale } from './support/bundleLocale';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { buildSync } from 'esbuild';

const scratch = process.env.QA_SECURITY_SCRATCH;
assert.ok(scratch, 'QA_SECURITY_SCRATCH required outside Git');
const dir = mkdtempSync(join(scratch, 'project-archive-'));
const filename = join(dir, 'service.cjs');
writeFileSync(filename, buildSync({ stdin: { contents: `export * from './src/modules/projects/services/projectsService'; export { Http } from './src/config/http'; export { invalidateWorkspaceCache, findProjectContext } from './src/modules/workspace/services/workspaceService'; export { default as i18n } from './src/i18n/i18n';`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, platform: 'node', format: 'cjs', write: false, logLevel: 'silent', define: { 'import.meta.env': JSON.stringify({ VITE_API_URL: 'http://project-archive.invalid' }) } }).outputFiles[0].text);
const service = createRequire(import.meta.url)(filename);
prepareBundledLocale(service.i18n);
test.after(() => rmSync(dir, { recursive: true, force: true }));

const org = { documentId: 'org-a', name: 'Org A' };
const active = { documentId: 'project-a', key: 'PROJECT-A', name: 'Reservas', organization: org, status: 'active' };
const archived = {
  documentId: 'project-b',
  key: 'PROJECT-B',
  name: 'Facturación',
  organization: org,
  status: 'active',
  archivedAt: '2026-12-10T15:00:00.000Z',
  archivedByName: 'Marta',
};

function fixture(listed: Record<string, unknown>[], reply?: (config: any) => unknown) {
  service.invalidateWorkspaceCache();
  const calls: Array<{ method: string; url: string }> = [];
  service.Http.defaults.adapter = async (config: any) => {
    const { url, method } = config;
    calls.push({ method, url });
    const ok = (body: unknown) => ({ config, data: body, status: 200, statusText: 'OK', headers: {} });
    if (method === 'post') {
      const custom = reply?.(config);
      if (custom) return custom;
      return ok({ data: { ...archived, archivedAt: null, archivedByName: null } });
    }
    if (url === '/api/me/workspace') {
      return ok({ projects: listed, memberships: [{ documentId: 'm1', organization: org }] });
    }
    if (url === '/api/me/project-contexts') return ok({ projects: listed });
    throw new Error(`Unexpected request: ${method} ${url}`);
  };
  return calls;
}

test('con una API antigua (sin campos de archivado) el proyecto no está archivado', async () => {
  fixture([active]);
  const [project] = await service.getProjects();
  assert.equal(project.archivedAt, null);
  assert.equal(project.archivedByName, null);
});

test('la fecha y quién archivó llegan al proyecto, y los archivados siguen en la lista', async () => {
  fixture([active, archived]);
  const projects = await service.getProjects();
  assert.equal(projects.length, 2);
  assert.equal(projects[1].archivedAt, '2026-12-10T15:00:00.000Z');
  assert.equal(projects[1].archivedByName, 'Marta');
});

test('el contexto de proyectos trae archivedAt y una API antigua lo deja en null', async () => {
  fixture([active, archived]);
  assert.equal((await service.findProjectContext('PROJECT-B')).archivedAt, '2026-12-10T15:00:00.000Z');
  assert.equal((await service.findProjectContext('PROJECT-A')).archivedAt, null);
});

test('archivar llama a POST /archive del proyecto y devuelve el proyecto', async () => {
  const calls = fixture([active, archived], () => ({
    config: {},
    data: { data: { ...active, archivedAt: '2026-12-17T10:00:00.000Z', archivedByName: 'Kim' } },
    status: 200,
    statusText: 'OK',
    headers: {},
  }));
  const saved = await service.archiveProject('PROJECT-A');
  assert.deepEqual(calls.filter(call => call.method === 'post'), [
    { method: 'post', url: '/api/projects/project-a/archive' },
  ]);
  assert.equal(saved.archivedAt, '2026-12-17T10:00:00.000Z');
  assert.equal(saved.archivedByName, 'Kim');
});

test('recuperar llama a POST /unarchive y el proyecto vuelve sin fecha', async () => {
  const calls = fixture([active, archived]);
  const saved = await service.unarchiveProject('PROJECT-B');
  assert.deepEqual(calls.filter(call => call.method === 'post'), [
    { method: 'post', url: '/api/projects/project-b/unarchive' },
  ]);
  assert.equal(saved.archivedAt, null);
});

test('después de archivar se vuelve a pedir el workspace, aunque la API falle', async () => {
  const calls = fixture([active]);
  await service.getProjects();
  await service.getProjects();
  assert.equal(calls.filter(call => call.url === '/api/me/workspace').length, 1);

  await service.archiveProject('PROJECT-A');
  await service.getProjects();
  assert.equal(calls.filter(call => call.url === '/api/me/workspace').length, 2);

  fixture([active], () => {
    const error: any = new Error('Request failed with status code 409');
    error.isAxiosError = true;
    error.response = { status: 409, data: { error: { details: { code: 'PROJECT_HAS_RUNNING_JOB' }, message: 'Hay una ejecución en curso.' } } };
    throw error;
  });
  await service.getProjects();
  await assert.rejects(() => service.archiveProject('PROJECT-A'));
  const reloaded = fixture([active]);
  await service.getProjects();
  assert.equal(reloaded.filter(call => call.url === '/api/me/workspace').length, 1);
});

test('un proyecto que no existe no llama a la API', async () => {
  const calls = fixture([active]);
  await assert.rejects(() => service.archiveProject('NO-EXISTE'), /No se encontró el proyecto/);
  assert.equal(calls.filter(call => call.method === 'post').length, 0);
});

test('el servicio ya no borra proyectos', async () => {
  assert.equal(typeof service.removeProject, 'undefined');
  assert.equal(typeof service.archiveProject, 'function');
  assert.equal(typeof service.unarchiveProject, 'function');
});
