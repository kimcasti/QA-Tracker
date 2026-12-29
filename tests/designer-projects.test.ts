import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { buildSync } from 'esbuild';
import type { AxiosAdapter } from 'axios';
import { prepareBundledLocale } from './support/bundleLocale';

// El Designer crea y edita proyectos, pero la API responde 403 si el cuerpo trae datos comerciales.
const COMMERCIAL_KEYS = [
  'contractNumber', 'proposalNumber', 'proposalOwner', 'proposalType', 'proposalSentAt',
  'paymentTermsDays', 'currency', 'serviceBillingPhases', 'billingNotes',
];

const scratch = process.env.QA_SECURITY_SCRATCH;
assert.ok(scratch, 'QA_SECURITY_SCRATCH required outside Git');
const dir = mkdtempSync(join(scratch, 'designer-projects-'));
test.after(() => rmSync(dir, { recursive: true, force: true }));

function loadService() {
  const filename = join(dir, 'service.cjs');
  writeFileSync(filename, buildSync({
    stdin: {
      contents: `export { Http } from './src/config/http';
export { saveProject } from './src/modules/projects/services/projectsService';`,
      resolveDir: process.cwd(), loader: 'ts',
    },
    bundle: true, platform: 'node', format: 'cjs', write: false, logLevel: 'silent',
    loader: { '.svg': 'dataurl', '.png': 'dataurl', '.json': 'json', '.css': 'empty' },
    define: { 'import.meta.env': JSON.stringify({ VITE_API_URL: 'http://designer.invalid' }) },
  }).outputFiles[0].text);
  return createRequire(import.meta.url)(filename) as {
    Http: typeof import('../src/config/http').Http;
    saveProject: typeof import('../src/modules/projects/services/projectsService').saveProject;
  };
}

test('saveProject no envía ningún dato comercial al crear ni al editar, ni siquiera con null', async () => {
  const service = loadService();
  const existing = { documentId: 'project-a', key: 'PRJ', organization: { documentId: 'org-a', name: 'Org' } };
  const writes: Array<{ method: string; url: string; data: Record<string, unknown> }> = [];
  const adapter: AxiosAdapter = async config => {
    const reply = (body: unknown) => ({ config, data: body, status: 200, statusText: 'OK', headers: {} });
    if (config.url === '/api/me/project-contexts') return reply({ projects: [existing] });
    if (config.url === '/api/me/workspace') {
      return reply({ user: {}, memberships: [{ organization: { documentId: 'org-a' } }], projects: [existing] });
    }
    writes.push({ method: config.method!, url: config.url!, data: JSON.parse(config.data).data });
    return reply({ data: existing });
  };
  service.Http.defaults.adapter = adapter;

  // Aunque el proyecto en memoria trajera datos comerciales, no salen.
  const project = (id: string) => ({
    id, name: 'Proyecto', description: '', version: 'v1', status: 'active', teamMembers: [],
    ...Object.fromEntries(COMMERCIAL_KEYS.map(key => [key, 'x'])),
  }) as never;
  await service.saveProject(project('NEW-1'));
  await service.saveProject(project('PRJ'));

  assert.deepEqual(writes.map(write => [write.method, write.url]), [['post', '/api/projects'], ['put', '/api/projects/project-a']]);
  for (const write of writes) {
    assert.equal(write.data.name, 'Proyecto');
    for (const key of COMMERCIAL_KEYS) assert.equal(key in write.data, false, `${write.method} ${key}`);
  }
});

// El listado se empaqueta entero (React incluido) para renderizarlo con el hook de permisos real.
let renderer: ((role: string, quota?: Record<string, unknown>) => string) | undefined;
function renderProjectList(role: string, quota?: Record<string, unknown>) {
  if (!renderer) {
    const filename = join(dir, 'list.cjs');
    writeFileSync(filename, buildSync({
      stdin: {
        contents: `export { default as i18n } from './src/i18n/i18n';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import ProjectManagement from './src/components/ProjectManagement';
export function render(role, projectQuota) {
  const client = new QueryClient();
  client.setQueryData(['workspace'], {
    user: {},
    memberships: [{ role: { code: role }, organization: { documentId: 'org-a', name: 'Org', plan: 'starter' } }],
    projects: [],
    projectQuota,
  });
  client.setQueryData(['projects'], []);
  const html = renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <MemoryRouter><ProjectManagement onViewDetails={() => {}} onOpenCreateModal={() => {}} /></MemoryRouter>
    </QueryClientProvider>,
  );
  client.clear();
  return html;
}`,
        resolveDir: process.cwd(), loader: 'tsx',
      },
      bundle: true, platform: 'node', format: 'cjs', write: false, logLevel: 'silent', jsx: 'automatic',
      // `import.meta.glob` (locales) no existe en esbuild: el soporte de pruebas ya inicializa el español.
      loader: { '.svg': 'dataurl', '.png': 'dataurl', '.ico': 'dataurl', '.webp': 'dataurl', '.jpg': 'dataurl', '.json': 'json', '.css': 'empty' },
      define: { 'import.meta.env': JSON.stringify({ VITE_API_URL: 'http://designer.invalid' }) },
    }).outputFiles[0].text);
    const bundle = createRequire(import.meta.url)(filename) as {
      render: NonNullable<typeof renderer>;
      i18n: Parameters<typeof prepareBundledLocale>[0];
    };
    prepareBundledLocale(bundle.i18n);
    renderer = bundle.render;
  }
  return renderer(role, quota);
}

const quota = (allowedByRole: boolean, count: number) => ({
  plan: 'starter', allowedByRole, limit: 3, currentCount: count, limitReached: count >= 3,
  canCreate: allowedByRole && count < 3,
});

test('el Designer ve los botones de crear (cabecera y estado vacío); el Developer ninguno', () => {
  const designer = renderProjectList('designer', quota(true, 0));
  assert.match(designer, /Nuevo proyecto/);
  assert.match(designer, /Crear proyecto/);
  assert.match(designer, /Crea el primero/);

  const developer = renderProjectList('developer', quota(false, 0));
  assert.doesNotMatch(developer, /Nuevo proyecto|Crear proyecto/);
});

test('sin cupo en el workspace, el valor de reserva permite crear al Designer y no al Developer', () => {
  assert.match(renderProjectList('designer'), /Crear proyecto/);
  assert.doesNotMatch(renderProjectList('developer'), /Nuevo proyecto|Crear proyecto/);
});

test('con el límite alcanzado, el Designer ve el aviso informativo y nada de planes ni precios', () => {
  const html = renderProjectList('designer', quota(true, 3));
  assert.match(html, /alcanzó el límite de proyectos de su plan \(3\/3\)/);
  assert.match(html, /<button[^>]*disabled=""[^>]*>(?:(?!<\/button>).)*Nuevo proyecto/);
  const visibleText = html.replace(/<style[^>]*>[\s\S]*?<\/style>/g, "").replace(/<[^>]+>/g, " ");
  assert.doesNotMatch(visibleText, /Growth|\bCOP\b|\bUSD\b|whatsapp|Ver planes|Actualiza/i);
  assert.doesNotMatch(html, /wa\.me|whatsapp/i);
});
