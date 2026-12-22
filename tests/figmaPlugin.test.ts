import './support/spanishI18n';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createFigmaDouble, loadPlugin } from '../scripts/figma-plugin-double.mjs';
import { EXAMPLE_PROJECT, exampleScreens } from './figmaSamples';
import { buildFigmaPayload, type FigmaFrame, type FigmaNode, type FigmaPayload } from '../src/components/about/sketch/figmaLayout';

const read = (name: string) => readFileSync(new URL(`../figma-plugin/${name}`, import.meta.url), 'utf8');
const source = read('code.js');
const example: FigmaPayload = JSON.parse(read('ejemplo-bocetos.json'));
// Lo que sale del contexto `vm` tiene otros prototipos: se normaliza para comparar con deepStrictEqual.
const plain = <T,>(value: T): T => JSON.parse(JSON.stringify(value));

type DoubleOptions = Parameters<typeof createFigmaDouble>[0];
async function run(input: string | object, options: DoubleOptions = {}) {
  const double = createFigmaDouble(options);
  const plugin = loadPlugin(source, double);
  await plugin.send({ type: 'create', text: typeof input === 'string' ? input : JSON.stringify(input) });
  const results = double.messages.filter((m: { type: string }) => m.type === 'result');
  return { double, plugin, result: plain(results.at(-1)), results };
}

const screenWith = (children: FigmaNode[], extra: Partial<FigmaFrame> = {}): FigmaFrame =>
  ({ type: 'frame', name: 'Pantalla', direction: 'column', width: 1280, height: 'hug', children, ...extra });
const payloadWith = (...screens: FigmaFrame[]): FigmaPayload => ({ kind: 'qa-tracker/figma-wireframes', version: 1, project: 'P', screens });
const label = (extra: object = {}): FigmaNode => ({ type: 'text', name: 'T', text: 'Hola', size: 16, color: '#1F1F1F', width: 'fill', ...extra } as FigmaNode);

const sizingOf = (value: unknown) => (value === 'fill' ? 'FILL' : value === 'hug' ? 'HUG' : 'FIXED');
const rgb = (hex: string) => ({ r: parseInt(hex.slice(1, 3), 16) / 255, g: parseInt(hex.slice(3, 5), 16) / 255, b: parseInt(hex.slice(5, 7), 16) / 255 });

/** Compara un nodo creado con su especificación: modos finales, tamaños fijos y propiedades. */
function verify(spec: FigmaNode, node: any, path: string, font = 'Patrick Hand', boldStyle?: string) {
  assert.equal(node.name, spec.name, path);
  assert.equal(node.removed, false, path);
  if (spec.type === 'text') {
    assert.equal(node.type, 'TEXT');
    assert.equal(node.characters, spec.text);
    assert.deepEqual(plain(node.fontName), { family: font, style: spec.weight === 'bold' && boldStyle ? boldStyle : 'Regular' });
    assert.equal(node.fontSize, spec.size);
    assert.deepEqual(plain(node.fills), [{ type: 'SOLID', color: rgb(spec.color) }]);
    assert.equal(node.layoutSizingHorizontal, sizingOf(spec.width), `${path} ancho`);
    assert.equal(node.layoutSizingVertical, 'HUG', `${path} alto`);
    assert.equal(node.textAutoResize, spec.width === 'fill' ? 'HEIGHT' : 'WIDTH_AND_HEIGHT', `${path} autoResize`);
    assert.equal(node.textAlignHorizontal, spec.align === 'center' ? 'CENTER' : 'LEFT');
    return;
  }
  if (spec.type === 'svg') {
    assert.equal(node.svg, spec.svg);
    assert.deepEqual([node.width, node.height], [spec.width, spec.height], path);
    assert.deepEqual([node.layoutSizingHorizontal, node.layoutSizingVertical], ['FIXED', 'FIXED'], `${path} modos`);
    return;
  }
  assert.equal(node.type, 'FRAME');
  assert.equal(node.layoutMode, spec.direction === 'row' ? 'HORIZONTAL' : 'VERTICAL', path);
  assert.equal(node.layoutSizingHorizontal, sizingOf(spec.width), `${path} ancho`);
  assert.equal(node.layoutSizingVertical, sizingOf(spec.height), `${path} alto`);
  if (typeof spec.width === 'number') assert.equal(node.width, spec.width, `${path} width`);
  if (typeof spec.height === 'number') assert.equal(node.height, spec.height, `${path} height`);
  assert.equal(node.clipsContent, false);
  assert.equal(node.itemSpacing, spec.gap ?? 0);
  assert.equal(node.layoutWrap, spec.wrap ? 'WRAP' : 'NO_WRAP');
  assert.equal(node.counterAxisSpacing, spec.wrap ? spec.crossGap ?? 0 : null);
  assert.deepEqual(plain([node.paddingTop, node.paddingRight, node.paddingBottom, node.paddingLeft]), spec.padding ?? [0, 0, 0, 0]);
  assert.equal(node.minWidth, spec.minWidth ?? null);
  assert.equal(node.maxWidth, spec.maxWidth ?? null);
  assert.equal(node.minHeight, spec.minHeight ?? null);
  assert.deepEqual(plain(node.fills), spec.fill ? [{ type: 'SOLID', color: rgb(spec.fill) }] : [], `${path} fills`);
  assert.equal(node.cornerRadius, spec.radius ?? 0);
  if (spec.stroke) {
    const sides = spec.stroke.sides ?? ['top', 'right', 'bottom', 'left'];
    assert.deepEqual(plain(node.strokes), [{ type: 'SOLID', color: rgb(spec.stroke.color) }]);
    assert.deepEqual([node.strokeTopWeight, node.strokeRightWeight, node.strokeBottomWeight, node.strokeLeftWeight],
      ['top', 'right', 'bottom', 'left'].map(side => (sides.includes(side as never) ? spec.stroke!.width : 0)), `${path} bordes`);
    assert.deepEqual(plain(node.dashPattern), spec.stroke.dash ?? []);
  } else assert.deepEqual(plain(node.strokes), []);
  assert.equal(node.children.length, spec.children.length, `${path} hijos`);
  spec.children.forEach((child, i) => verify(child, node.children[i], `${path}/${child.name}`, font, boldStyle));
}

const countNodes = (spec: FigmaNode): number => 1 + (spec.type === 'frame' ? spec.children.reduce((sum, c) => sum + countNodes(c), 0) : 0);

test('el ejemplo completo crea las tres pantallas con los modos finales correctos', async () => {
  const { double, result } = await run(example);
  assert.deepEqual(result, { type: 'result', ok: true, count: 3, warnings: [] });
  assert.equal(double.page.children.length, 3);
  example.screens.forEach((spec, i) => verify(spec, double.page.children[i], spec.name));
  assert.equal(double.created().length, example.screens.reduce((sum, s) => sum + countNodes(s), 0));
  // Identidad, no deepEqual: los nodos tienen referencias circulares (padre/hijos).
  assert.ok(double.page.selection.length === 3 && double.page.selection.every((n: unknown, i: number) => n === double.page.children[i]));
  assert.ok(double.calls.zoom.length === 1 && double.calls.zoom[0].every((n: unknown, i: number) => n === double.page.children[i]));
  assert.deepEqual(double.calls.loadFont, ['Patrick Hand|Regular']);
  assert.equal(double.calls.closed, 0);
  assert.deepEqual(plain(double.calls.shownUI[0].options), { width: 440, height: 400, themeColors: true });
});

test('sin Patrick Hand usa Inter y lo avisa; sin ninguna fuente no crea nada', async () => {
  const fallback = await run(example, { fonts: ['Inter|Regular'] });
  assert.equal(fallback.result.ok, true);
  assert.match(fallback.result.warnings[0], /Patrick Hand.*Inter/);
  example.screens.forEach((spec, i) => verify(spec, fallback.double.page.children[i], spec.name, 'Inter'));
  assert.deepEqual(fallback.double.calls.loadFont, ['Patrick Hand|Regular', 'Inter|Regular']);

  const none = await run(example, { fonts: [] });
  assert.equal(none.result.ok, false);
  assert.match(none.result.error, /ninguna fuente/);
  assert.equal(none.double.env.nodes.length, 0);
});

test('un solo pantalla se cuenta en singular y la interfaz recibe warnings vacíos', async () => {
  const { result } = await run(payloadWith(screenWith([label()])));
  assert.deepEqual(result, { type: 'result', ok: true, count: 1, warnings: [] });
});

const hostile = (svg: string) => payloadWith(screenWith([{ type: 'svg', name: 'Icono', svg, width: 10, height: 10 }]));
const badCases: Array<[string, () => string | object, RegExp]> = [
  ['vacío', () => '   ', /nada pegado/],
  ['no es JSON', () => '{"kind": ', /no es un JSON válido/],
  ['texto suelto', () => 'hola', /no es un JSON válido/],
  ['un SVG pegado', () => '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"></svg>', /Copiar con Auto Layout/],
  ['un SVG con prólogo XML', () => '<?xml version="1.0"?><svg/>', /Copiar con Auto Layout/],
  ['JSON de otra cosa', () => ({ kind: 'otra-cosa', version: 1 }), /no es un boceto de QA Tracker/],
  ['un array', () => [], /no es un boceto de QA Tracker/],
  ['versión futura', () => ({ ...payloadWith(screenWith([])), version: 3 }), /Actualiza el plugin/],
  ['fuente desconocida', () => ({ ...payloadWith(screenWith([])), version: 2, font: 'otra' }), /«font» debe ser uno de: hand, sans/],
  ['peso desconocido', () => payloadWith(screenWith([label({ weight: 'otra' })])), /«weight» debe ser uno de: regular, bold/],
  ['versión inválida', () => ({ ...payloadWith(screenWith([])), version: 0 }), /versión/],
  ['sin pantallas', () => payloadWith(), /no tiene pantallas/],
  ['demasiadas pantallas', () => payloadWith(...Array.from({ length: 61 }, () => screenWith([]))), /demasiadas pantallas/],
  ['clave desconocida en la raíz', () => ({ ...payloadWith(screenWith([])), extra: 1 }), /clave «extra»/],
  ['clave desconocida en un nodo', () => payloadWith(screenWith([label({ onclick: 'x' })])), /clave «onclick»/],
  ['__proto__ como clave', () => '{"kind":"qa-tracker/figma-wireframes","version":1,"project":"P","screens":[{"type":"frame","name":"A","direction":"row","width":10,"height":10,"children":[],"__proto__":{"x":1}}]}', /clave «__proto__»/],
  ['tipo desconocido', () => payloadWith(screenWith([{ type: 'boton' } as never])), /tipo «boton»/],
  ['color inválido', () => payloadWith(screenWith([label({ color: 'rojo' })])), /#RRGGBB/],
  ['color con alfa', () => payloadWith(screenWith([], { fill: '#11223344' })), /#RRGGBB/],
  ['número negativo', () => payloadWith(screenWith([], { gap: -1 })), /mayor o igual que 0/],
  ['número no finito', () => '{"kind":"qa-tracker/figma-wireframes","version":1,"project":"P","screens":[{"type":"frame","name":"A","direction":"row","width":1e999,"height":10,"children":[]}]}', /mayor o igual que 0/],
  ['texto en lugar de número', () => payloadWith(screenWith([], { gap: '4' as never })), /número/],
  ['nombre vacío', () => payloadWith(screenWith([], { name: '' })), /name/],
  ['padding incompleto', () => payloadWith(screenWith([], { padding: [1, 2] as never })), /cuatro números/],
  ['lado de borde inválido', () => payloadWith(screenWith([], { stroke: { color: '#000000', width: 1, sides: ['arriba'] as never } })), /stroke\.sides/],
  ['hijo fill en ancho dentro de padre hug', () => payloadWith(screenWith([{ type: 'frame', name: 'Hug', direction: 'row', width: 'hug', height: 10, children: [label()] }])), /no puede estar dentro de un contenedor que se ajusta/],
  ['marco fill en alto dentro de padre hug', () => payloadWith(screenWith([{ type: 'frame', name: 'Hijo', direction: 'row', width: 10, height: 'fill', children: [] }])), /todo el alto/],
  ['pantalla fill', () => payloadWith(screenWith([], { width: 'fill' })), /una pantalla no puede/],
  ['wrap en vertical', () => payloadWith(screenWith([], { wrap: true })), /solo valen en filas/],
  ['crossGap en vertical', () => payloadWith(screenWith([], { crossGap: 4 })), /solo valen en filas/],
  ['svg con script', () => hostile('<svg><script>alert(1)</script></svg>'), /script/],
  ['svg con foreignObject', () => hostile('<svg><foreignObject/></svg>'), /foreignObject/],
  ['svg con href', () => hostile('<svg><a href="https://x"/></svg>'), /href/],
  ['svg con xlink:href', () => hostile('<svg><use xlink:href="#a"/></svg>'), /href/],
  ['svg con onload', () => hostile('<svg onload="x()"></svg>'), /on…/],
  ['svg con image', () => hostile('<svg><image/></svg>'), /externos/],
  ['svg que no empieza por svg', () => hostile('<g/>'), /empezar por <svg/],
  ['texto demasiado largo', () => payloadWith(screenWith([label({ text: 'a'.repeat(5001) })])), /«text»/],
  ['más de 12 MB', () => 'x'.repeat(12 * 1024 * 1024 + 1), /máximo 12 MB/],
  ['demasiados niveles', () => {
    let node: FigmaFrame = screenWith([label()]);
    for (let i = 0; i < 12; i += 1) node = screenWith([node], { width: 10 });
    return payloadWith(node);
  }, /niveles/],
  ['demasiados nodos', () => payloadWith(...Array.from({ length: 60 }, () => screenWith(Array.from({ length: 500 }, () => label())))), /máximo 30000/],
];

for (const [name, build, message] of badCases) {
  test(`rechaza sin crear nada: ${name}`, async () => {
    const { double, result } = await run(build());
    assert.equal(result.ok, false, JSON.stringify(result));
    assert.match(result.error, message);
    assert.equal(double.env.nodes.length, 0);
    assert.equal(double.page.children.length, 0);
    assert.deepEqual(double.calls.loadFont, []);
    assert.equal(double.calls.closed, 0);
  });
}

test('si algo falla a mitad se elimina lo creado, se explica y el plugin sigue abierto', async () => {
  let failed = false;
  const { double, plugin, result } = await run(example, { failOn: (_node: unknown, created: number) => { if (failed || created !== 60) return false; failed = true; return true; } });
  assert.equal(result.ok, false);
  assert.match(result.error, /Figma no pudo crear las pantallas.*Fallo simulado de Figma.*nada a medias/);
  assert.equal(double.env.nodes.length, 59); // el nodo 60 lanzó, así que no existe
  assert.equal(double.page.children.length, 0);
  assert.equal(double.created().length, 0);
  assert.equal(double.calls.closed, 0);
  assert.equal(double.page.selection.length, 0);
  // Tras el fallo se puede volver a intentar (el fallo simulado es de una sola vez).
  await plugin.send({ type: 'create', text: JSON.stringify(payloadWith(screenWith([label()]))) });
  assert.equal(double.messages.at(-1).ok, true);
});

test('un fallo tras crear la primera pantalla elimina también las anteriores', async () => {
  const one = screenWith([label()]);
  const payload = payloadWith(one, one);
  const total = countNodes(one);
  const { double, result } = await run(payload, { failOn: (_n: unknown, created: number) => created === total + 1 });
  assert.equal(result.ok, false);
  assert.equal(double.page.children.length, 0);
  assert.equal(double.created().length, 0);
});

test('las pantallas se colocan en fila a la derecha de lo que ya hay, sin pisarlo', async () => {
  const { double } = await run(example, { existing: [{ x: 0, y: 100, width: 500, height: 300 }, { x: 700, y: 50, width: 200, height: 100 }] });
  const created = double.page.children.slice(2);
  assert.deepEqual(created.map((n: any) => [n.x, n.y]), [[1020, 50], [1020 + 1280 + 120, 50], [1020 + 2 * (1280 + 120), 50]]);
  assert.equal(created.every((n: any) => n.x >= 900 + 120), true);
  assert.equal(double.page.selection.length, 3);
  // En una página vacía empiezan en el origen.
  const empty = await run(example);
  assert.deepEqual(empty.double.page.children.map((n: any) => [n.x, n.y]), [[0, 0], [1400, 0], [2800, 0]]);
});

test('un segundo envío mientras se crea se ignora', async () => {
  const double = createFigmaDouble();
  const plugin = loadPlugin(source, double);
  const text = JSON.stringify(payloadWith(screenWith([label()])));
  await Promise.all([plugin.send({ type: 'create', text }), plugin.send({ type: 'create', text })]);
  assert.equal(double.messages.filter((m: { type: string }) => m.type === 'result').length, 1);
  assert.equal(double.page.children.length, 1);
  await plugin.send({ type: 'create', text });
  assert.equal(double.page.children.length, 2);
  // Mensajes que no son de la interfaz se ignoran.
  await plugin.send({ type: 'otra-cosa' });
  await plugin.send(null);
  assert.equal(double.messages.length, 2);
});

test('el doble de Figma es estricto como la API real', () => {
  const { figma } = createFigmaDouble();
  const frame = figma.createFrame();
  assert.throws(() => { frame.layoutSizingHorizontal = 'FILL'; }, /FILL/);
  assert.throws(() => { frame.layoutSizingHorizontal = 'HUG'; }, /HUG/);
  assert.throws(() => { frame.layoutWrap = 'WRAP'; }, /HORIZONTAL/);
  frame.layoutMode = 'VERTICAL';
  assert.equal(frame.layoutSizingHorizontal, 'HUG'); // activar auto layout ajusta al contenido
  assert.throws(() => { frame.layoutWrap = 'WRAP'; }, /HORIZONTAL/);
  assert.throws(() => { frame.counterAxisSpacing = 4; }, /WRAP/);
  frame.resize(100, 50);
  assert.equal(frame.layoutSizingHorizontal, 'FIXED'); // resize deja el marco en FIXED
  const text = figma.createText();
  assert.throws(() => { text.characters = 'x'; }, /unloaded font/);
  assert.throws(() => { text.fontName = { family: 'Patrick Hand', style: 'Regular' }; }, /unloaded font/);
  assert.throws(() => { text.layoutSizingHorizontal = 'FILL'; }, /FILL/);
  const svg = figma.createNodeFromSvg('<svg width="3" height="4"></svg>');
  assert.throws(() => { svg.layoutSizingHorizontal = 'HUG'; }, /HUG/);
  assert.throws(() => { svg.minWidth = 4; }, /auto layout/);
  assert.throws(() => figma.createNodeFromSvg('hola'), /Invalid SVG/);
  assert.throws(() => figma.clientStorage, /clientStorage/);
});

test('el plugin no usa red, almacenamiento ni portapapeles y el manifiesto es el acordado', () => {
  for (const banned of ['fetch(', 'XMLHttpRequest', 'WebSocket', 'clientStorage', 'eval(', 'new Function', 'innerHTML', 'navigator.clipboard', 'importScripts']) {
    assert.equal(source.includes(banned), false, banned);
    assert.equal(read('ui.html').includes(banned), false, `ui.html ${banned}`);
  }
  assert.deepEqual(JSON.parse(read('manifest.json')), {
    name: 'QA Tracker · Bocetos', id: 'qa-tracker-bocetos-local', api: '1.0.0', main: 'code.js', ui: 'ui.html', editorType: ['figma'],
    documentAccess: 'dynamic-page', networkAccess: { allowedDomains: ['none'] },
  });
});

test('el peor caso de la API (20 pantallas × 14 tablas máximas, textos máximos) pasa la validación y se crea entero', async () => {
  const words = (n: number) => 'palabra larga '.repeat(20).slice(0, n).trim();
  const table = { type: 'table' as const, columns: Array.from({ length: 6 }, () => words(24)), rows: 6 };
  const screens = Array.from({ length: 20 }, (_, i) => ({
    id: `s${i}`, title: words(60), module: words(60), purpose: words(200), nav: { items: Array.from({ length: 10 }, () => words(32)), active: 0 },
    blocks: Array.from({ length: 14 }, () => table),
  }));
  const payload = buildFigmaPayload(screens, words(120));
  const text = JSON.stringify(payload);
  const nodes = payload.screens.reduce((sum, s) => sum + countNodes(s), 0);
  console.log(`peor caso: ${nodes} nodos, ${(text.length / 1048576).toFixed(2)} MB`);
  // Con 20 pantallas el peor caso ocupa ~89 % del límite de 30000 nodos del plugin: cabe, pero sin el margen 1.5 de las 12 pantallas.
  assert.ok(nodes < 30000 / 1.1, `margen de nodos: ${nodes}`);
  assert.ok(text.length < 12 * 1024 * 1024 / 1.5, `margen de tamaño: ${text.length}`);
  const { double, result } = await run(text);
  assert.deepEqual(result, { type: 'result', ok: true, count: 20, warnings: [] });
  assert.equal(double.created().length, nodes);
});

test('un boceto anotado con componentes (menú, formulario de dos columnas, tabla, pestañas y botones) pasa el validador real y se crea entero', async () => {
  const screen = {
    id: 's1', title: 'Casos', module: 'Pruebas', purpose: 'Revisar', nav: { items: ['Inicio', 'Casos'], active: 1, component: 'Layout.Sider + Menu' },
    blocks: [
      { type: 'tabs' as const, items: ['Datos', 'Historial'], active: 0, component: 'Tabs' },
      { type: 'field' as const, label: 'Nombre', kind: 'text' as const, required: true, component: 'Form.Item + Input' },
      { type: 'field' as const, label: 'Fecha', kind: 'date' as const, component: 'Form.Item + DatePicker' },
      { type: 'field' as const, label: 'Activo', kind: 'checkbox' as const, component: 'Checkbox' },
      { type: 'field' as const, label: 'Opción', kind: 'radio' as const, component: 'Radio' },
      { type: 'table' as const, columns: ['A', 'B', 'C'], rows: 3, component: 'Table' },
      { type: 'cards' as const, items: ['Uno', 'Dos'], component: 'Card' },
      { type: 'buttons' as const, items: [{ label: 'Guardar', primary: true }, { label: 'Cancelar' }], component: 'Button' },
    ],
  };
  for (const annotations of [true, false]) {
    const payload = buildFigmaPayload([screen], 'Proyecto', { annotations });
    const nodes = payload.screens.reduce((sum, s) => sum + countNodes(s), 0);
    const { double, result } = await run(JSON.stringify(payload));
    assert.deepEqual(result, { type: 'result', ok: true, count: 1, warnings: [] }, `annotations ${annotations}`);
    assert.equal(double.created().length, nodes);
    assert.equal(JSON.stringify(payload).includes('[Table]'), annotations);
  }
});

test('un boceto con migas, pasos, cifras, paginación y overlay (diálogo y panel lateral) pasa el validador real y se crea entero', async () => {
  const blocks = [
    { type: 'breadcrumb' as const, items: ['Inicio', 'Casos', 'Detalle'], component: 'Breadcrumb' },
    { type: 'steps' as const, items: ['Datos', 'Revisión', 'Listo'], active: 1, component: 'Steps' },
    { type: 'stats' as const, items: ['Casos', 'Fallos', 'Cobertura', 'Ciclos'], component: 'Statistic' },
    { type: 'field' as const, label: 'Nombre', kind: 'text' as const, component: 'Input' },
    { type: 'field' as const, label: 'Fecha', kind: 'date' as const },
    { type: 'table' as const, columns: ['A', 'B', 'C'], rows: 3, pagination: true as const, component: 'Table' },
    { type: 'buttons' as const, items: [{ label: 'Guardar', primary: true }, { label: 'Cancelar' }], component: 'Button' },
  ];
  const screens = [
    { id: 's1', title: 'Casos', nav: { items: ['Inicio'], active: 0 }, blocks },
    { id: 's2', title: 'Nuevo caso', nav: { items: ['Inicio'], active: 0 }, overlay: { kind: 'modal' as const, component: 'Modal' }, blocks },
    { id: 's3', title: 'Detalle del caso', overlay: { kind: 'drawer' as const, component: 'Drawer' }, blocks },
  ];
  for (const annotations of [true, false]) {
    const payload = buildFigmaPayload(screens, 'Proyecto', { annotations });
    const nodes = payload.screens.reduce((sum, s) => sum + countNodes(s), 0);
    const { double, result } = await run(JSON.stringify(payload));
    assert.deepEqual(result, { type: 'result', ok: true, count: 3, warnings: [] }, `annotations ${annotations}`);
    assert.equal(double.created().length, nodes);
    const json = JSON.stringify(payload);
    assert.equal(json.includes('[Modal]'), annotations);
    assert.equal(json.includes('[Statistic]'), annotations);
    assert.equal(json.includes('Paginación'), true);
    assert.equal(json.includes('#E6E6E6'), true);
    // El overlay sustituye al menú lateral y el diálogo y el panel lateral se distinguen.
    assert.equal(JSON.stringify(payload.screens[1]).includes('Barra lateral'), false);
    assert.equal(JSON.stringify(payload.screens[1]).includes('"Diálogo"'), true);
    assert.equal(JSON.stringify(payload.screens[2]).includes('Panel lateral'), true);
    assert.equal(json.includes('"version":1'), true);
  }
  // Una versión sin nada de esto genera el mismo payload que antes.
  const plain = [{ id: 's1', title: 'Casos', nav: { items: ['Inicio'], active: 0 }, blocks: blocks.filter(b => b.type === 'field' || b.type === 'buttons').map(b => ({ ...b, component: undefined })) }];
  assert.equal(JSON.stringify(buildFigmaPayload(plain as never, 'P')).includes('Paginación'), false);
});

test('el peor caso con paginación en todas las tablas (20 pantallas × 14 tablas) sigue por debajo del límite de 30000 nodos del plugin', async () => {
  const words = (n: number) => 'palabra larga '.repeat(20).slice(0, n).trim();
  const table = { type: 'table' as const, columns: Array.from({ length: 6 }, () => words(24)), rows: 6, pagination: true as const };
  const screens = Array.from({ length: 20 }, (_, i) => ({
    id: `s${i}`, title: words(60), module: words(60), purpose: words(200), nav: { items: Array.from({ length: 10 }, () => words(32)), active: 0 },
    blocks: Array.from({ length: 14 }, () => table),
  }));
  const payload = buildFigmaPayload(screens, words(120));
  const text = JSON.stringify(payload);
  const nodes = payload.screens.reduce((sum, s) => sum + countNodes(s), 0);
  console.log(`peor caso con paginación: ${nodes} nodos, ${(text.length / 1048576).toFixed(2)} MB`);
  assert.ok(nodes < 30000, `límite de nodos: ${nodes}`);
  assert.ok(text.length < 12 * 1024 * 1024 / 1.5, `margen de tamaño: ${text.length}`);
  const { double, result } = await run(text);
  assert.deepEqual(result, { type: 'result', ok: true, count: 20, warnings: [] });
  assert.equal(double.created().length, nodes);
});

// ---------- estilo «librería» (versión 2, font sans) ----------

const libraryPayload = () => buildFigmaPayload([
  ...exampleScreens,
  { id: 'b1', title: 'Casos', nav: { items: ['Inicio', 'Casos'], active: 1, component: 'Layout.Sider + Menu' }, blocks: [
    { type: 'breadcrumb', items: ['Inicio', 'Casos'] }, { type: 'steps', items: ['A', 'B'], active: 1 }, { type: 'stats', items: ['Total'] },
    { type: 'table', columns: ['A', 'B'], rows: 2, pagination: true, component: 'Table' }, { type: 'buttons', items: [{ label: 'Guardar', primary: true }], component: 'Button' },
  ] },
  { id: 'b2', title: 'Nuevo', overlay: { kind: 'modal', component: 'Modal' }, blocks: [{ type: 'field', label: 'Nombre', kind: 'text' }] },
], EXAMPLE_PROJECT, { style: 'library', library: 'antd' });

test('un boceto en estilo librería se crea con Inter, la negrita con Inter Semi Bold y sin avisos', async () => {
  const payload = libraryPayload();
  assert.equal(payload.version, 2);
  const { double, result } = await run(payload);
  assert.deepEqual(result, { type: 'result', ok: true, count: payload.screens.length, warnings: [] });
  payload.screens.forEach((spec, i) => verify(spec, double.page.children[i], spec.name, 'Inter', 'Semi Bold'));
  assert.deepEqual(double.calls.loadFont, ['Inter|Regular', 'Inter|Semi Bold']);
  const styles = new Set(double.created().filter((n: { type: string }) => n.type === 'TEXT').map((n: { fontName: { style: string } }) => n.fontName.style));
  assert.deepEqual([...styles].sort(), ['Regular', 'Semi Bold']);
  assert.equal(double.created().length, payload.screens.reduce((sum, s) => sum + countNodes(s), 0));
});

test('sin Semi Bold usa Bold; sin ninguna negrita crea con Regular y avisa; sin Inter no crea nada', async () => {
  const payload = libraryPayload();
  const bold = await run(payload, { fonts: ['Inter|Regular', 'Inter|Bold'] });
  assert.deepEqual(bold.result.warnings, []);
  payload.screens.forEach((spec, i) => verify(spec, bold.double.page.children[i], spec.name, 'Inter', 'Bold'));
  assert.deepEqual(bold.double.calls.loadFont, ['Inter|Regular', 'Inter|Semi Bold', 'Inter|Bold']);

  const regular = await run(payload, { fonts: ['Inter|Regular'] });
  assert.equal(regular.result.ok, true);
  assert.equal(regular.result.warnings.length, 1);
  assert.match(regular.result.warnings[0], /Semi Bold.*Regular/);
  payload.screens.forEach((spec, i) => verify(spec, regular.double.page.children[i], spec.name, 'Inter'));

  const none = await run(payload, { fonts: ['Patrick Hand|Regular'] });
  assert.equal(none.result.ok, false);
  assert.match(none.result.error, /fuente Inter/);
  assert.equal(none.double.env.nodes.length, 0);
});

test('un boceto de versión 1 sigue usando Patrick Hand e ignora weight', async () => {
  const { double, result } = await run(example);
  assert.equal(result.ok, true);
  assert.deepEqual(double.calls.loadFont, ['Patrick Hand|Regular']);
  const withWeight = await run(payloadWith(screenWith([label({ weight: 'bold' })])));
  assert.deepEqual(withWeight.result, { type: 'result', ok: true, count: 1, warnings: [] });
  assert.deepEqual(plain(withWeight.double.page.children[0].children[0].fontName), { family: 'Patrick Hand', style: 'Regular' });
  // `font: 'hand'` explícito equivale al valor por defecto, también en la versión 2.
  const explicit = await run({ ...payloadWith(screenWith([label({ weight: 'bold' })])), version: 2, font: 'hand' });
  assert.deepEqual(plain(explicit.double.page.children[0].children[0].fontName), { family: 'Patrick Hand', style: 'Regular' });
  assert.deepEqual(explicit.double.calls.loadFont, ['Patrick Hand|Regular']);
});

test('font y weight inválidos se rechazan antes de crear nada', async () => {
  for (const input of [
    { ...payloadWith(screenWith([label()])), version: 2, font: 'otra' },
    payloadWith(screenWith([label({ weight: 'otra' })])),
    { ...payloadWith(screenWith([label({ weight: 'bold' })])), version: 2, font: 'sans', extra: 1 },
  ]) {
    const { double, result } = await run(input);
    assert.equal(result.ok, false);
    assert.equal(double.env.nodes.length, 0);
    assert.equal(double.calls.loadFont.length, 0);
  }
  const future = await run({ ...payloadWith(screenWith([label()])), version: 3 });
  assert.match(future.result.error, /Actualiza el plugin/);
});

test('si falla a mitad con la fuente sans, se elimina lo creado', async () => {
  const { double, result } = await run(libraryPayload(), { failOn: (_node: unknown, created: number) => created === 40 });
  assert.equal(result.ok, false);
  assert.equal(double.created().length, 0);
  assert.equal(double.page.children.length, 0);
});
