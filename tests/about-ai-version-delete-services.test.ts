import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { buildSync } from 'esbuild';
import type { AxiosAdapter } from 'axios';

type Services = typeof import('../src/services/sketchWireframeService') &
  typeof import('../src/services/stitchService') & { Http: typeof import('../src/config/http').Http };

let loaded: Services | undefined;
function load(): Services {
  if (loaded) return loaded;
  const scratch = process.env.QA_SECURITY_SCRATCH;
  assert.ok(scratch, 'QA_SECURITY_SCRATCH required outside Git');
  const dir = mkdtempSync(join(scratch, 'ai-version-delete-'));
  const filename = join(dir, 'services.cjs');
  const bundle = buildSync({
    stdin: {
      contents: `export * from './src/services/sketchWireframeService'; export * from './src/services/stitchService'; export { Http } from './src/config/http';`,
      resolveDir: process.cwd(),
      loader: 'ts',
    },
    bundle: true, platform: 'node', format: 'cjs', write: false, logLevel: 'silent',
    define: { 'import.meta.env': JSON.stringify({ VITE_API_URL: 'http://ai-delete.invalid' }) },
  });
  writeFileSync(filename, bundle.outputFiles[0].text);
  loaded = createRequire(import.meta.url)(filename) as Services;
  test.after(() => rmSync(dir, { recursive: true, force: true }));
  return loaded;
}

function stubAdapter(reply: (config: Parameters<AxiosAdapter>[0]) => { status: number; data?: unknown }) {
  const requests: Array<{ method?: string; url?: string; params?: unknown }> = [];
  load().Http.defaults.adapter = async config => {
    requests.push({ method: config.method, url: config.url, params: config.params });
    const { status, data } = reply(config);
    const response = { config, data: data ?? '', status, statusText: String(status), headers: {} };
    if (status >= 400) throw Object.assign(new Error(`Request failed ${status}`), { isAxiosError: true, config, response });
    return response;
  };
  return requests;
}

test('borrar un boceto llama a DELETE con el projectId como parámetro', async () => {
  const requests = stubAdapter(() => ({ status: 204 }));
  await load().deleteSketchVersion('proj-doc', 'ver 1');
  assert.deepEqual(requests, [{ method: 'delete', url: '/api/ai/project/wireframe-sketches/ver%201', params: { projectId: 'proj-doc' } }]);
});

test('borrar una versión de Stitch llama a DELETE con el projectId como parámetro', async () => {
  const requests = stubAdapter(() => ({ status: 204 }));
  await load().deleteWireframeVersion('proj-doc', 'abc');
  assert.deepEqual(requests, [{ method: 'delete', url: '/api/ai/project/wireframes/abc', params: { projectId: 'proj-doc' } }]);
});

test('un 409 del servidor llega como Error con su mensaje en español', async () => {
  stubAdapter(() => ({ status: 409, data: { error: { message: 'La versión aún se está generando.' } } }));
  await assert.rejects(load().deleteWireframeVersion('p', 'v'), /aún se está generando/);
  await assert.rejects(load().deleteSketchVersion('p', 'v'), /aún se está generando/);
});
