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

// ---------- component (librería de diseño) ----------

const withLibrary = { library: 'antd', version: '6.6.5', customLibrary: null };
const libraryVersion = (screens: unknown[], designSystem: unknown = withLibrary) => ({ ...version({ screens }), designSystem });

test('component: se conserva en los 8 tipos de bloque y en nav cuando la versión trae librería', () => {
  const blocks = [
    { type: 'field', label: 'Fecha', kind: 'date', component: 'Form.Item + DatePicker' },
    { type: 'buttons', items: [{ label: 'Guardar' }], component: 'Button' },
    { type: 'table', columns: ['A', 'B'], rows: 2, component: 'Table' },
    { type: 'list', items: ['Uno'], component: 'List' },
    { type: 'cards', items: ['Uno'], component: 'Card' },
    { type: 'tabs', items: ['Uno', 'Dos'], active: 0, component: 'Tabs' },
    { type: 'search', component: 'Input.Search' },
    { type: 'alert', text: 'Ojo', component: 'Alert' },
  ];
  const parsed = service.parseSketchVersion(libraryVersion([screen({ nav: { items: ['Inicio'], active: 0, component: ' Layout.Sider + Menu ' }, blocks })]));
  const s = parsed.spec.screens[0];
  assert.deepEqual(s.blocks.map((b: any) => b.component), ['Form.Item + DatePicker', 'Button', 'Table', 'List', 'Card', 'Tabs', 'Input.Search', 'Alert']);
  assert.equal(s.nav.component, 'Layout.Sider + Menu');
});

test('component: sin librería (o con librería corrupta) se descarta, también en nav, sin perder bloques', () => {
  const blocks = [{ type: 'table', columns: ['A', 'B'], rows: 2, component: 'Table' }];
  const nav = { items: ['Inicio'], active: 0, component: 'Menu' };
  for (const designSystem of [undefined, null, { library: 'none' }, { library: 'bootstrap' }, 'antd']) {
    const parsed = service.parseSketchVersion({ ...version({ screens: [screen({ nav, blocks })] }), designSystem });
    const s = parsed.spec.screens[0];
    assert.equal(s.blocks.length, 1, JSON.stringify(designSystem));
    assert.equal('component' in s.blocks[0], false, JSON.stringify(designSystem));
    assert.equal('component' in s.nav, false, JSON.stringify(designSystem));
  }
});

test('component: un formato inválido se descarta pero el bloque se conserva', () => {
  const bad: unknown[] = [5, null, {}, [], '', '   ', '+', 'A + B + C + D', '1Table', 'Ta ble', 'Table!', '<b>', 'A'.repeat(31), 'Table\nX', 'Aaaaaaaaaaaaaaaaaaaaaaaaaaaaaa + Bbbbbbbbbbbbbbbbbbbbbbbbbbbbbb'];
  for (const component of bad) {
    const parsed = service.parseSketchVersion(libraryVersion([screen({ nav: { items: ['Inicio'], active: 0, component }, blocks: [{ type: 'table', columns: ['A', 'B'], rows: 2, component }] })]));
    const s = parsed.spec.screens[0];
    assert.deepEqual(s.blocks[0], { type: 'table', columns: ['A', 'B'], rows: 2 }, JSON.stringify(component));
    assert.equal('component' in s.nav, false, JSON.stringify(component));
  }
  assert.equal(service.SKETCH_LIMITS.component, 40);
});

test('component: nunca llega a heading, text ni note', () => {
  const parsed = service.parseSketchVersion(libraryVersion([screen({ blocks: [
    { type: 'heading', text: 'H', component: 'Typography.Title' }, { type: 'text', lines: 2, component: 'Typography.Text' }, { type: 'note', text: 'N', component: 'Alert' },
  ] })]));
  assert.deepEqual(parsed.spec.screens[0].blocks, [{ type: 'heading', text: 'H' }, { type: 'text', lines: 2 }, { type: 'note', text: 'N' }]);
});

test('component: se normaliza el espaciado y se descartan los huecos', () => {
  const parsed = service.parseSketchVersion(libraryVersion([screen({ blocks: [{ type: 'search', component: '  Input.Search+  Button ++ ' }] })]));
  assert.equal(parsed.spec.screens[0].blocks[0].component, 'Input.Search + Button');
});

test('component: admite guiones (v-data-table, mat-table) pero no al inicio ni otros símbolos', () => {
  const parse = (component: unknown) => service.parseSketchVersion(libraryVersion([screen({ blocks: [{ type: 'table', columns: ['A', 'B'], rows: 1, component }] })])).spec.screens[0].blocks[0];
  assert.equal(parse('v-data-table').component, 'v-data-table');
  assert.equal(parse('mat-form-field + mat-select').component, 'mat-form-field + mat-select');
  for (const bad of ['-tabla', '<script>', 'v data-table', 'mat table', '"Table"', "it's", 'a-'.repeat(16)]) assert.equal('component' in parse(bad), false, bad);
});

// ---------- fase 2: migas, pasos, cifras, paginación y overlay ----------

const withLib = { library: 'antd', version: null, customLibrary: null };
const parseBlocks = (blocks: unknown[], designSystem?: unknown, extra: Record<string, unknown> = {}) =>
  service.parseSketchVersion({ ...version({ screens: [screen({ blocks, ...extra })] }), ...(designSystem ? { designSystem } : {}) })?.spec.screens[0];

test('parseSketchVersion: breadcrumb, steps y stats válidos con sus límites', () => {
  const long = 'x'.repeat(60);
  const [crumb, steps, stats] = parseBlocks([
    { type: 'breadcrumb', items: ['Inicio', long, 'C', 'D', 'E', 'F'] },
    { type: 'steps', items: ['A', 'B', long, 'D', 'E', 'F', 'G'], active: 99 },
    { type: 'stats', items: ['Uno', 'Dos', 'Tres', 'Cuatro', 'Cinco', long] },
  ]).blocks;
  assert.deepEqual(crumb, { type: 'breadcrumb', items: ['Inicio', 'x'.repeat(32), 'C', 'D', 'E'] });
  assert.equal(steps.items.length, 6);
  assert.equal(steps.items[2].length, 24);
  assert.equal(steps.active, 5);
  assert.deepEqual(stats, { type: 'stats', items: ['Uno', 'Dos', 'Tres', 'Cuatro'] });
  assert.equal(parseBlocks([{ type: 'steps', items: ['A', 'B'], active: -3 }]).blocks[0].active, 0);
  assert.equal(parseBlocks([{ type: 'steps', items: ['A', 'B'], active: 'x' }]).blocks[0].active, 0);
});

test('parseSketchVersion: los bloques nuevos inválidos se descartan y solo se conserva la primera miga de pan', () => {
  const blocks = parseBlocks([
    block, { type: 'breadcrumb', items: ['Solo uno'] }, { type: 'steps', items: ['A'], active: 0 }, { type: 'stats', items: [] }, { type: 'stats', items: 'x' },
    { type: 'breadcrumb', items: ['A', 'B'] }, { type: 'breadcrumb', items: ['C', 'D'] },
  ]).blocks;
  assert.deepEqual(blocks.map((b: { type: string }) => b.type), ['heading', 'breadcrumb']);
  assert.deepEqual(blocks[1].items, ['A', 'B']);
});

test('parseSketchVersion: table.pagination solo con exactamente true', () => {
  const table = (extra: Record<string, unknown>) => parseBlocks([{ type: 'table', columns: ['A', 'B'], rows: 2, ...extra }]).blocks[0];
  assert.equal(table({ pagination: true }).pagination, true);
  for (const value of [false, 'true', 1, null, {}]) assert.equal('pagination' in table({ pagination: value }), false, String(value));
  assert.equal('pagination' in table({}), false);
});

test('parseSketchVersion: overlay válido, inválido y sin menú lateral', () => {
  const nav = { items: ['Inicio'], active: 0 };
  assert.deepEqual(parseBlocks([block], withLib, { overlay: { kind: 'modal', component: 'Modal', evil: 1 }, nav }).overlay, { kind: 'modal', component: 'Modal' });
  const drawer = parseBlocks([block], withLib, { overlay: { kind: 'drawer' }, nav });
  assert.deepEqual(drawer.overlay, { kind: 'drawer' });
  assert.equal('nav' in drawer, false);
  for (const overlay of [{ kind: 'popup' }, { kind: 1 }, {}, 'modal', null, []]) {
    const parsed = parseBlocks([block], withLib, { overlay, nav });
    assert.equal('overlay' in parsed, false, JSON.stringify(overlay));
    assert.deepEqual(parsed.nav, { items: ['Inicio'], active: 0 });
  }
});

test('parseSketchVersion: el component de los bloques nuevos y del overlay solo vive con librería y formato válido', () => {
  const blocks = [{ type: 'breadcrumb', items: ['A', 'B'], component: 'Breadcrumb' }, { type: 'steps', items: ['A', 'B'], active: 0, component: 'Steps' }, { type: 'stats', items: ['A'], component: 'Statistic + <x>' }];
  const withComponents = parseBlocks(blocks, withLib, { overlay: { kind: 'modal', component: 'Modal' } });
  assert.deepEqual(withComponents.blocks.map((b: { component?: string }) => b.component), ['Breadcrumb', 'Steps', undefined]);
  assert.equal(withComponents.overlay.component, 'Modal');
  const bad = parseBlocks([], withLib, { blocks: [block], overlay: { kind: 'modal', component: 'No válido!' } });
  assert.deepEqual(bad.overlay, { kind: 'modal' });
  const without = parseBlocks(blocks, undefined, { overlay: { kind: 'drawer', component: 'Drawer' } });
  assert.equal(without.blocks.some((b: { component?: string }) => 'component' in b), false);
  assert.deepEqual(without.overlay, { kind: 'drawer' });
});
