import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSync } from 'esbuild';
import { createRequire } from 'node:module';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// Se empaqueta el servicio real (con su cliente Http) sin red: el adaptador se sustituye en cada prueba.
assert.ok(process.env.QA_SECURITY_SCRATCH);
mkdirSync(process.env.QA_SECURITY_SCRATCH, { recursive: true });
const dir = mkdtempSync(join(process.env.QA_SECURITY_SCRATCH, 'sketch-service-'));
const file = join(dir, 'service.cjs');
const bundle = buildSync({
  stdin: { contents: `export * from './src/services/sketchWireframeService'; export {Http} from './src/config/http';`, resolveDir: process.cwd(), loader: 'ts' },
  bundle: true, platform: 'node', format: 'cjs', write: false, logLevel: 'silent',
  define: { 'import.meta.env': JSON.stringify({ VITE_API_URL: 'https://sketch-fixture.invalid' }) },
});
writeFileSync(file, bundle.outputFiles[0].text);
const service = createRequire(import.meta.url)(file);
test.after(() => rmSync(dir, { recursive: true, force: true }));

const block = { type: 'heading', text: 'Hola' };
const screen = (extra: Record<string, unknown> = {}) => ({ id: 's1', title: 'Pantalla', blocks: [block], ...extra });
const version = (spec: unknown) => ({ id: 'v1', createdAt: '2026-01-01T00:00:00.000Z', spec });

test('parseSketchVersion rechaza entradas que no son objeto o sin pantallas válidas', () => {
  for (const value of [null, undefined, 'x', 3, [], {}, version(null), version({ screens: [] }), version({ screens: [{ id: 's1', title: 'x', blocks: [{ type: 'inventado' }] }] })]) {
    assert.equal(service.parseSketchVersion(value), null);
  }
  assert.equal(service.parseSketchVersion({ id: 'v', createdAt: 'no-fecha', spec: { screens: [screen()] } }), null);
});

test('parseSketchVersion descarta claves y tipos desconocidos', () => {
  const parsed = service.parseSketchVersion({
    ...version({ screens: [screen({ evil: '<script>', blocks: [block, { type: 'script', text: 'x' }, { type: 'field', label: 'Nombre', kind: 'raro', onclick: 'x' }] })], extra: 1 }),
    secret: 'x',
  });
  assert.deepEqual(Object.keys(parsed).sort(), ['createdAt', 'id', 'spec']);
  assert.deepEqual(Object.keys(parsed.spec).sort(), ['frame', 'screens', 'version']);
  assert.equal(parsed.spec.screens[0].evil, undefined);
  assert.deepEqual(parsed.spec.screens[0].blocks, [block, { type: 'field', label: 'Nombre', kind: 'text' }]);
});

test('parseSketchVersion acota a 20 pantallas (una versión ampliada completa no se recorta) y a 14 bloques', () => {
  const make = (n: number) => Array.from({ length: n }, (_, i) => screen({ id: `s${i + 1}`, blocks: Array.from({ length: 30 }, () => block) }));
  const full = service.parseSketchVersion(version({ screens: make(20) }));
  assert.equal(full.spec.screens.length, 20);
  assert.ok(full.spec.screens.every((s: any) => s.blocks.length === 14));
  assert.equal(service.parseSketchVersion(version({ screens: make(25) })).spec.screens.length, 20);
  assert.equal(service.SKETCH_LIMITS.screens, 20);
});

test('parseSketchVersion valida expansion con lista blanca y la descarta si es inválida', () => {
  const screens = Array.from({ length: 5 }, (_, i) => screen({ id: `s${i + 1}` }));
  const ok = { sourceVersionId: 'v0', request: 'Detalle de caso', addedScreens: 2 };
  const parsed = service.parseSketchVersion(version({ screens, expansion: { ...ok, evil: '<b>' } }));
  assert.deepEqual(parsed.spec.expansion, ok);
  assert.deepEqual(Object.keys(parsed.spec).sort(), ['expansion', 'frame', 'screens', 'version']);
  const long = service.parseSketchVersion(version({ screens, expansion: { ...ok, request: 'x'.repeat(900) } }));
  assert.equal(long.spec.expansion.request.length, 500);
  for (const bad of [null, 'x', [], {}, { ...ok, addedScreens: 0 }, { ...ok, addedScreens: 6 }, { ...ok, addedScreens: 1.5 }, { ...ok, addedScreens: '2' }, { ...ok, request: '  ' }, { ...ok, sourceVersionId: '' }, { ...ok, request: 5 }]) {
    const other = service.parseSketchVersion(version({ screens, expansion: bad }));
    assert.ok(other, 'la versión sigue siendo válida');
    assert.equal('expansion' in other.spec, false, JSON.stringify(bad));
  }
  assert.equal('expansion' in service.parseSketchVersion(version({ screens })).spec, false);
});

test('parseSketchVersion trunca strings y acota números', () => {
  const parsed = service.parseSketchVersion(version({
    screens: [screen({
      title: 'T'.repeat(200), module: 'M'.repeat(200), purpose: 'P'.repeat(500),
      nav: { items: Array.from({ length: 20 }, () => 'N'.repeat(99)), active: 99 },
      blocks: [{ type: 'text', lines: 99 }, { type: 'table', columns: ['a'.repeat(99), 'b', 'c', 'd', 'e', 'f', 'g'], rows: 50 }, { type: 'tabs', items: ['a', 'b'], active: 9 }, { type: 'note', text: 'n'.repeat(500) }],
    })],
    pending: Array.from({ length: 20 }, () => 'p'.repeat(400)),
  }));
  const s = parsed.spec.screens[0];
  assert.equal(s.title.length, 60);
  assert.equal(s.module.length, 60);
  assert.equal(s.purpose.length, 200);
  assert.equal(s.nav.items.length, 10);
  assert.equal(s.nav.items[0].length, 32);
  assert.equal(s.nav.active, -1);
  assert.equal(s.blocks[0].lines, 4);
  assert.equal(s.blocks[1].columns.length, 6);
  assert.equal(s.blocks[1].columns[0].length, 24);
  assert.equal(s.blocks[1].rows, 6);
  assert.equal(s.blocks[2].active, 1);
  assert.equal(s.blocks[3].text.length, 160);
  assert.equal(parsed.spec.pending.length, 12);
  assert.equal(parsed.spec.pending[0].length, 160);
});

test('generateSketches envía el contrato, valida la respuesta y distingue fallo sin respuesta', async () => {
  const sent: any[] = [];
  service.Http.defaults.adapter = async (config: any) => {
    sent.push({ url: config.url, body: JSON.parse(config.data) });
    return { config, status: 200, statusText: 'OK', headers: {}, data: { data: version({ screens: [screen()] }) } };
  };
  const created = await service.generateSketches('p1', 'req-1');
  assert.equal(created.spec.screens.length, 1);
  assert.equal(sent[0].url, '/api/ai/project/wireframe-sketches');
  assert.deepEqual(sent[0].body, { data: { projectId: 'p1', requestId: 'req-1' } });

  service.Http.defaults.adapter = async (config: any) => { throw Object.assign(new Error('Network Error'), { isAxiosError: true, config }); };
  await assert.rejects(service.generateSketches('p1', 'req-2'), (error: unknown) => service.hadServerResponse(error) === false);

  service.Http.defaults.adapter = async (config: any) => {
    const response = { config, status: 429, statusText: 'x', headers: {}, data: { error: { message: 'Límite de IA alcanzado.' } } };
    throw Object.assign(new Error('Request failed'), { isAxiosError: true, config, response });
  };
  await assert.rejects(service.generateSketches('p1', 'req-3'), (error: any) => service.hadServerResponse(error) === true && error.message === 'Límite de IA alcanzado.');
});

test('generateSketches envía la petición con el tiempo límite ampliado de 150 s', async () => {
  let timeout: unknown;
  service.Http.defaults.adapter = async (config: any) => {
    timeout = config.timeout;
    return { config, status: 200, statusText: 'OK', headers: {}, data: { data: version({ screens: [screen()] }) } };
  };
  await service.generateSketches('p1', 'req-timeout');
  assert.equal(service.SKETCH_GENERATION_TIMEOUT_MS, 150_000);
  assert.equal(timeout, service.SKETCH_GENERATION_TIMEOUT_MS);
});

test('loadSketches filtra versiones inválidas y limita a 10', async () => {
  const good = (n: number) => ({ id: `v${n}`, createdAt: '2026-01-01T00:00:00.000Z', spec: { screens: [screen()] } });
  service.Http.defaults.adapter = async (config: any) => ({ config, status: 200, statusText: 'OK', headers: {}, data: { data: { versions: [...Array.from({ length: 12 }, (_, i) => good(i)), null] } } });
  const loaded = await service.loadSketches('p1');
  assert.equal(loaded.length, 10);
});

test('generateSketches: respuesta 200 inválida lleva hasServerResponse y un fallo de caché no es fatal', async () => {
  service.Http.defaults.adapter = async (config: any) => ({ config, status: 200, statusText: 'OK', headers: {}, data: { data: { id: 'x', spec: {} } } });
  await assert.rejects(service.generateSketches('p1', 'req-4'), (error: unknown) => service.hadServerResponse(error) === true);
  service.Http.defaults.adapter = async (config: any) => ({ config, status: 200, statusText: 'OK', headers: {}, data: { data: version({ screens: [screen()] }) } });
  const created = await service.generateSketches('p1', 'req-5');
  assert.equal(created.id, 'v1');
});

test('generateSketches envía designSystem solo con librería; sin ella la petición es idéntica a la actual', async () => {
  const sent: any[] = [];
  service.Http.defaults.adapter = async (config: any) => {
    sent.push(JSON.parse(config.data));
    return { config, status: 200, statusText: 'OK', headers: {}, data: { data: version({ screens: [screen()] }) } };
  };
  const custom = { library: 'custom', version: null, customLibrary: 'Mi librería' };
  await service.generateSketches('p1', 'r1');
  await service.generateSketches('p1', 'r2', null);
  await service.generateSketches('p1', 'r3', custom);
  assert.deepEqual(sent[0], { data: { projectId: 'p1', requestId: 'r1' } });
  assert.deepEqual(sent[1], { data: { projectId: 'p1', requestId: 'r2' } });
  assert.deepEqual(sent[2], { data: { projectId: 'p1', requestId: 'r3', designSystem: custom } });
});

test('parseSketchVersion conserva designSystem válido, lo omite si falta y uno corrupto no invalida la versión', () => {
  const spec = { screens: [screen()] };
  const ds = { library: 'antd', version: '5.x', customLibrary: null };
  const parsed = service.parseSketchVersion({ ...version(spec), designSystem: { ...ds, evil: 1 } });
  assert.deepEqual(parsed.designSystem, ds);
  assert.deepEqual(Object.keys(parsed).sort(), ['createdAt', 'designSystem', 'id', 'spec']);
  for (const value of [undefined, null, 'x', { library: 'bootstrap' }, { library: 'antd', version: '<b>' }]) {
    const other = service.parseSketchVersion({ ...version(spec), designSystem: value });
    assert.ok(other, 'la versión sigue siendo válida');
    assert.equal('designSystem' in other, false);
  }
});

test('expandSketches envía el contrato exacto, con designSystem objeto, null u omitido (hereda la fuente), y el tiempo límite de 150 s', async () => {
  const sent: any[] = [];
  let timeout: unknown;
  service.Http.defaults.adapter = async (config: any) => {
    sent.push({ url: config.url, method: config.method, body: JSON.parse(config.data) });
    timeout = config.timeout;
    return { config, status: 200, statusText: 'OK', headers: {}, data: { data: version({ screens: [screen(), screen({ id: 's2' })], expansion: { sourceVersionId: 'v0', request: 'Reportes', addedScreens: 1 } }) } };
  };
  const custom = { library: 'custom', version: null, customLibrary: 'Mi librería' };
  const created = await service.expandSketches('p1', 'r1', 'v0', 'Reportes', custom);
  await service.expandSketches('p1', 'r2', 'v0', 'Reportes', null);
  await service.expandSketches('p1', 'r3', 'v0', 'Reportes');
  assert.equal(sent[0].url, '/api/ai/project/wireframe-sketches');
  assert.equal(sent[0].method, 'post');
  assert.deepEqual(sent[0].body, { data: { projectId: 'p1', requestId: 'r1', sourceVersionId: 'v0', request: 'Reportes', designSystem: custom } });
  assert.deepEqual(sent[1].body, { data: { projectId: 'p1', requestId: 'r2', sourceVersionId: 'v0', request: 'Reportes', designSystem: null } });
  assert.deepEqual(sent[2].body, { data: { projectId: 'p1', requestId: 'r3', sourceVersionId: 'v0', request: 'Reportes' } });
  assert.equal('designSystem' in sent[2].body.data, false);
  assert.equal(timeout, service.SKETCH_GENERATION_TIMEOUT_MS);
  assert.deepEqual(created.spec.expansion, { sourceVersionId: 'v0', request: 'Reportes', addedScreens: 1 });
});

test('expandSketches distingue fallo sin respuesta, error 400/404 con mensaje y respuesta inválida', async () => {
  service.Http.defaults.adapter = async (config: any) => { throw Object.assign(new Error('Network Error'), { isAxiosError: true, config }); };
  await assert.rejects(service.expandSketches('p1', 'r1', 'v0', 'Reportes', null), (error: unknown) => service.hadServerResponse(error) === false);
  for (const [status, message] of [[400, 'La versión ya tiene 20 pantallas.'], [404, 'La versión de origen no existe.']] as const) {
    service.Http.defaults.adapter = async (config: any) => {
      const response = { config, status, statusText: 'x', headers: {}, data: { error: { message } } };
      throw Object.assign(new Error('Request failed'), { isAxiosError: true, config, response });
    };
    await assert.rejects(service.expandSketches('p1', 'r1', 'v0', 'Reportes', null), (error: any) => service.hadServerResponse(error) === true && error.message === message);
  }
  service.Http.defaults.adapter = async (config: any) => ({ config, status: 200, statusText: 'OK', headers: {}, data: { data: { id: 'x', spec: {} } } });
  await assert.rejects(service.expandSketches('p1', 'r1', 'v0', 'Reportes', null), (error: unknown) => service.hadServerResponse(error) === true);
});
