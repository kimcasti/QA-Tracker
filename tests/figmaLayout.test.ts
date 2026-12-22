import './support/spanishI18n';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { SKETCH_CLEAN, SKINS } from '../src/components/about/sketch/sketchLayout';
import { buildFigmaPayload, type FigmaFrame, type FigmaNode } from '../src/components/about/sketch/figmaLayout';
import { buildBoardSvg, serializeSvg, SKETCH_INK, type SketchDrawOptions } from '../src/components/about/sketch/sketchSvg';
import type { SketchBlock, SketchFieldKind, SketchScreen } from '../src/services/sketchWireframeService';
import { EXAMPLE_PROJECT, exampleScreens } from './figmaSamples';

const HEX = /^#[0-9A-F]{6}$/i;
const fieldKinds: SketchFieldKind[] = ['text', 'textarea', 'select', 'date', 'checkbox', 'radio', 'file'];
const oneOfEach: SketchBlock[] = [
  { type: 'heading', text: 'Título' },
  { type: 'text', lines: 4 },
  ...fieldKinds.map((kind): SketchBlock => ({ type: 'field', label: `Campo ${kind}`, kind, required: kind === 'text' })),
  { type: 'buttons', items: [{ label: 'Guardar', primary: true }, { label: 'Cancelar' }] },
  { type: 'table', columns: ['A', 'B', 'C'], rows: 3 },
  { type: 'list', items: ['Uno', 'Dos'] },
  { type: 'cards', items: ['A', 'B', 'C', 'D'] },
  { type: 'tabs', items: ['Uno', 'Dos', 'Tres'], active: 1 },
  { type: 'search', placeholder: 'Buscar' },
  { type: 'alert', text: 'Aviso' },
  { type: 'note', text: 'Nota' },
];
const screen = (extra: Partial<SketchScreen> = {}): SketchScreen => ({ id: 's1', title: 'Pantalla', blocks: oneOfEach, ...extra });
const nav = { items: ['Inicio', 'Casos'], active: 1 };

const finite = (value: unknown, where: string) => assert.ok(typeof value === 'number' && Number.isFinite(value) && value >= 0, `${where}: ${String(value)}`);

/** Invariantes del contrato v1, comprobados recursivamente. */
function check(node: FigmaNode, parent: FigmaFrame | null, path: string) {
  const where = `${path}/${node.name}`;
  assert.ok(node.name.length > 0 && node.name.length <= 120, `${where}: nombre`);
  if (node.type === 'text') {
    assert.ok(parent, `${where}: un texto necesita padre`);
    if (node.width === 'fill') assert.notEqual(parent.width, 'hug', `${where}: texto fill dentro de ancho hug`);
    finite(node.size, `${where} size`);
    assert.match(node.color, HEX);
    return;
  }
  if (node.type === 'svg') {
    finite(node.width, `${where} width`); finite(node.height, `${where} height`);
    assert.ok(node.svg.startsWith('<svg'), where);
    assert.equal(/script|foreignObject|href|\son[a-z]+\s*=/i.test(node.svg), false, `${where}: svg inseguro`);
    return;
  }
  for (const axis of ['width', 'height'] as const) {
    const value = node[axis];
    if (typeof value === 'number') finite(value, `${where} ${axis}`);
    else assert.ok(value === 'fill' || value === 'hug', `${where} ${axis}`);
    if (value === 'fill') {
      assert.ok(parent, `${where}: una pantalla no puede ser fill en ${axis}`);
      assert.notEqual(parent[axis], 'hug', `${where}: ${axis} fill dentro de un padre hug`);
    }
  }
  if (node.wrap !== undefined || node.crossGap !== undefined) assert.equal(node.direction, 'row', `${where}: wrap/crossGap solo en row`);
  for (const key of ['gap', 'crossGap', 'minWidth', 'maxWidth', 'minHeight', 'radius'] as const) if (node[key] !== undefined) finite(node[key], `${where} ${key}`);
  node.padding?.forEach(p => finite(p, `${where} padding`));
  if (node.fill !== undefined) assert.match(node.fill, HEX);
  if (node.stroke) { assert.match(node.stroke.color, HEX); finite(node.stroke.width, `${where} stroke`); node.stroke.dash?.forEach(d => finite(d, `${where} dash`)); }
  node.children.forEach(child => check(child, node, where));
}

const walk = (node: FigmaNode, visit: (n: FigmaNode, parent: FigmaFrame | null) => void, parent: FigmaFrame | null = null) => {
  visit(node, parent);
  if (node.type === 'frame') node.children.forEach(child => walk(child, visit, node));
};
const find = (root: FigmaNode, name: string | RegExp) => {
  const found: FigmaNode[] = [];
  walk(root, n => { if (typeof name === 'string' ? n.name === name : name.test(n.name)) found.push(n); });
  return found;
};
const frameOf = (root: FigmaNode, name: string | RegExp) => find(root, name).filter((n): n is FigmaFrame => n.type === 'frame');
const textsOf = (root: FigmaNode) => { const out: string[] = []; walk(root, n => { if (n.type === 'text') out.push(n.text); }); return out; };

test('cada bloque y cada tipo de campo cumple las invariantes, con y sin barra lateral', () => {
  for (const withNav of [true, false]) {
    for (const blocks of [oneOfEach, ...oneOfEach.map(b => [b]), ...fieldKinds.map((kind): SketchBlock[] => [{ type: 'field', label: 'A', kind }, { type: 'field', label: 'B', kind }])]) {
      const payload = buildFigmaPayload([screen({ nav: withNav ? nav : undefined, blocks })], 'Proyecto');
      assert.equal(payload.screens.length, 1);
      payload.screens.forEach(s => check(s, null, ''));
    }
  }
  // Pantalla estrecha (sin menú y ≤ 7 bloques) y ancha.
  for (const count of [1, 7, 8, 14]) {
    const blocks = Array.from({ length: count }, (_, i) => oneOfEach[i % oneOfEach.length]);
    buildFigmaPayload([screen({ blocks })], 'P').screens.forEach(s => check(s, null, ''));
  }
});

test('el payload tiene el contrato v1 y es JSON puro', () => {
  const payload = buildFigmaPayload([screen(), screen({ nav })], '  Mi   proyecto ');
  assert.equal(payload.kind, 'qa-tracker/figma-wireframes');
  assert.equal(payload.version, 1);
  assert.equal(payload.project, 'Mi proyecto');
  assert.deepEqual(JSON.parse(JSON.stringify(payload)), payload);
  const [first] = payload.screens;
  assert.equal(first.width, 1280);
  assert.equal(first.height, 'hug');
  assert.equal(first.direction, 'column');
});

test('cada pantalla: título en mayúsculas, subtítulo, ventana y barra del navegador', () => {
  const [s] = buildFigmaPayload([screen({ title: 'Listado de casos', module: 'Casos', purpose: 'Revisar casos', nav })], 'P').screens;
  assert.equal(s.name, 'Pantalla: Listado de casos');
  const [title, subtitle, window] = s.children;
  assert.equal(title.type === 'text' && title.text, 'LISTADO DE CASOS');
  assert.equal(title.type === 'text' && title.size, 34);
  assert.ok(subtitle.type === 'text' && subtitle.text === 'Casos · Revisar casos' && subtitle.size === 16 && subtitle.color === '#5B5B5B');
  assert.ok(window.type === 'frame' && window.name === 'Ventana');
  assert.deepEqual([window.width, window.height, window.minHeight, window.radius, window.fill, window.stroke?.width], ['fill', 'hug', 800, 14, '#FFFFFF', 2.2]);
  const [bar] = (window as FigmaFrame).children as FigmaFrame[];
  assert.deepEqual([bar.height, bar.stroke?.sides], [56, ['bottom']]);
  assert.equal(frameOf(bar, /^Controles: /).length, 3);
  // Sin subtítulo no se crea el texto.
  const [bare] = buildFigmaPayload([screen({ module: undefined, purpose: undefined })], 'P').screens;
  assert.equal(bare.children.length, 2);
});

test('la barra lateral llega al fondo sin ningún hijo fill en altura', () => {
  const [s] = buildFigmaPayload([screen({ nav, blocks: [{ type: 'heading', text: 'Corto' }] })], 'P').screens;
  const [body] = frameOf(s, 'Cuerpo');
  assert.deepEqual([body.direction, body.width, body.height, body.minHeight], ['row', 'fill', 'hug', 744]);
  const [sidebar] = frameOf(s, 'Barra lateral');
  assert.deepEqual([sidebar.width, sidebar.height], [230, 'hug']);
  const [content] = frameOf(s, 'Contenido');
  assert.equal(content.minHeight, 744);
  assert.deepEqual(content.stroke?.sides, ['left']); // el filete del menú es el borde del contenido: mide como el cuerpo
  walk(s, (n, parent) => { if (n.type !== 'svg' && parent && n.type === 'frame') assert.notEqual(n.height, 'fill', n.name); });
  // 56 de barra + 744 de cuerpo = 800 de ventana.
  assert.equal(56 + (body.minHeight ?? 0), 800);
  // El elemento activo lleva fondo amarillo; los demás no.
  const items = frameOf(sidebar, /^Menú: /);
  assert.deepEqual(items.map(i => i.fill), [undefined, '#F7D774']);
});

test('sin menú y con ≤ 7 bloques el contenido es de 440, centrado y con margen superior 96', () => {
  const [s] = buildFigmaPayload([screen({ blocks: oneOfEach.slice(0, 7) })], 'P').screens;
  const [body] = frameOf(s, 'Cuerpo');
  assert.equal(body.justify, 'center');
  assert.deepEqual(body.padding, [96, 40, 48, 40]);
  const [content] = frameOf(s, 'Contenido');
  assert.equal(content.width, 440);
  // Con 8 bloques ocupa todo con padding 36/40.
  const [wide] = buildFigmaPayload([screen({ blocks: oneOfEach.slice(0, 8) })], 'P').screens;
  const [wideContent] = frameOf(wide, 'Contenido');
  assert.equal(wideContent.width, 'fill');
  assert.deepEqual(wideContent.padding, [36, 40, 48, 40]);
});

test('campos: pareja en dos columnas, uno suelto con ancho de columna, anchos a todo el ancho', () => {
  const field = (label: string, kind: SketchFieldKind = 'text'): SketchBlock => ({ type: 'field', label, kind });
  const build = (blocks: SketchBlock[], extra: Partial<SketchScreen> = {}) => buildFigmaPayload([screen({ nav, blocks, ...extra })], 'P').screens[0];
  const pairRows = (s: FigmaFrame) => frameOf(s, 'Fila de campos');

  const pair = build([field('A'), field('B')]);
  assert.equal(pairRows(pair).length, 1);
  assert.equal(pairRows(pair)[0].gap, 32);
  assert.deepEqual(pairRows(pair)[0].children.map(c => [c.type === 'frame' && c.width, c.type === 'frame' && c.maxWidth]), [['fill', undefined], ['fill', undefined]]);

  const single = build([field('A'), { type: 'heading', text: 'H' }]);
  assert.equal(pairRows(single).length, 0);
  const [lone] = frameOf(single, 'Campo: A');
  assert.deepEqual([lone.width, lone.maxWidth], ['fill', (970 - 32) / 2]);

  const three = build([field('A'), field('B'), field('C')]);
  assert.equal(pairRows(three).length, 1);
  assert.equal(frameOf(three, 'Campo: C')[0].maxWidth, (970 - 32) / 2);

  // textarea y archivo rompen la pareja y ocupan todo el ancho.
  const wide = build([field('A'), field('Área', 'textarea'), field('B'), field('Archivo', 'file')]);
  assert.equal(pairRows(wide).length, 0);
  assert.equal(frameOf(wide, 'Campo: Área')[0].maxWidth, undefined);
  assert.equal(frameOf(wide, 'Campo: Archivo')[0].maxWidth, undefined);

  // En la columna estrecha (440 < 600) no hay parejas ni maxWidth.
  const narrow = buildFigmaPayload([screen({ blocks: [field('A'), field('B')] })], 'P').screens[0];
  assert.equal(pairRows(narrow).length, 0);
  assert.equal(frameOf(narrow, 'Campo: A')[0].maxWidth, undefined);
});

test('separación: 22 tras los campos y 28 tras el resto', () => {
  const [s] = buildFigmaPayload([screen({ nav, blocks: [
    { type: 'field', label: 'A', kind: 'text' }, { type: 'heading', text: 'T' }, { type: 'note', text: 'N' }, { type: 'field', label: 'B', kind: 'text' },
  ] })], 'P').screens;
  const [content] = frameOf(s, 'Contenido');
  assert.equal(content.gap, 22);
  const [field1, heading, note, field2] = content.children as FigmaFrame[];
  // El campo y el último bloque no llevan relleno; el resto añade los 6 que separan 28 de 22.
  assert.equal(field1.name, 'Campo: A');
  assert.equal(heading.name, 'Bloque · Título');
  assert.deepEqual(heading.padding, [0, 0, 6, 0]);
  assert.deepEqual(note.padding, [0, 0, 6, 0]);
  assert.equal(field2.padding, undefined);
  const [last] = buildFigmaPayload([screen({ nav, blocks: [{ type: 'heading', text: 'T' }, { type: 'note', text: 'N' }] })], 'P').screens;
  assert.equal(frameOf(last, 'Nota').length, 1);
  assert.equal(frameOf(last, 'Contenido')[0].children.at(-1)?.name, 'Nota'); // el último bloque no se envuelve
});

test('nombres de capa legibles en español', () => {
  const [s] = buildFigmaPayload([screen({ nav, blocks: [
    { type: 'field', label: 'Correo', kind: 'text' }, { type: 'buttons', items: [{ label: 'Guardar', primary: true }] }, { type: 'table', columns: ['A'], rows: 1 },
  ] })], 'P').screens;
  for (const name of ['Campo: Correo', 'Botón: Guardar', 'Tabla', 'Barra lateral', 'Ventana', 'Barra del navegador']) assert.equal(find(s, name).length, 1, name);
});

test('los textos largos van COMPLETOS, sin recortes ni puntos suspensivos', () => {
  const long = 'Una etiqueta larguísima que en el SVG se recorta '.repeat(5).trim();
  const [s] = buildFigmaPayload([screen({
    title: long.slice(0, 60), module: long, purpose: long, nav: { items: [long], active: 0 },
    blocks: [
      { type: 'heading', text: long }, { type: 'field', label: long, kind: 'text', required: true }, { type: 'field', label: long, kind: 'checkbox' },
      { type: 'buttons', items: [{ label: long }] }, { type: 'table', columns: [long, long], rows: 1 }, { type: 'list', items: [long] },
      { type: 'cards', items: [long] }, { type: 'tabs', items: [long, long], active: 0 }, { type: 'search', placeholder: long },
      { type: 'alert', text: long }, { type: 'note', text: long },
    ],
  })], 'P').screens;
  const texts = textsOf(s);
  assert.equal(texts.some(t => t.includes('…')), false);
  assert.ok(texts.filter(t => t === long).length >= 13, `se esperaban ≥ 13 textos completos, hay ${texts.filter(t => t === long).length}`);
  assert.ok(texts.includes(`${long} *`));
  assert.ok(texts.includes(long.slice(0, 60).toUpperCase()));
  // Los textos largos se ajustan solos: el único texto con ancho fijo posible son los de «hug» de botones y pestañas.
  walk(s, n => { if (n.type === 'text' && n.text === long) assert.ok(['fill', 'hug'].includes(n.width)); });
});

test('botones y pestañas: hug, mínimo, relleno amarillo solo en el principal/activo', () => {
  const [s] = buildFigmaPayload([screen({ nav, blocks: [{ type: 'buttons', items: [{ label: 'Guardar', primary: true }, { label: 'Cancelar' }] }, { type: 'tabs', items: ['A', 'B'], active: 1 }] })], 'P').screens;
  const [buttons] = frameOf(s, 'Botones');
  assert.deepEqual([buttons.wrap, buttons.gap, buttons.crossGap, buttons.width], [true, 16, 14, 'fill']);
  const [save, cancel] = frameOf(s, /^Botón: /);
  assert.deepEqual([save.width, save.height, save.minWidth, save.radius, save.padding, save.fill], ['hug', 44, 110, 10, [0, 24, 0, 24], '#F7D774']);
  assert.equal(cancel.fill, undefined);
  const tabs = frameOf(s, /^Pestaña: /);
  assert.deepEqual(tabs.map(t => t.fill), [undefined, '#F7D774']);
  assert.deepEqual(frameOf(s, 'Pestañas')[0].stroke?.sides, ['bottom']);
});

test('tabla: bordes internos por lado sin doble borde', () => {
  const [s] = buildFigmaPayload([screen({ nav, blocks: [{ type: 'table', columns: ['A', 'B', 'C'], rows: 3 }] })], 'P').screens;
  const [table] = frameOf(s, 'Tabla');
  assert.deepEqual(table.stroke?.sides, undefined); // borde exterior completo
  const rows = table.children as FigmaFrame[];
  assert.equal(rows.length, 4);
  assert.deepEqual(rows.map(r => r.stroke?.sides?.join() ?? '-'), ['bottom', 'bottom', 'bottom', '-']);
  assert.equal(rows[0].stroke?.width, 2.6);
  const cells = rows[1].children as FigmaFrame[];
  assert.deepEqual(cells.map(c => c.stroke?.sides?.join() ?? '-'), ['right', 'right', '-']);
  assert.equal(cells.every(c => c.width === 'fill'), true);
  assert.equal((rows[0].children as FigmaFrame[])[0].minHeight, 44);
  assert.equal(cells[0].minHeight, 40);
});

test('tarjetas: ancho fijo calculado como en el SVG', () => {
  const [s] = buildFigmaPayload([screen({ nav, blocks: [{ type: 'cards', items: ['A', 'B', 'C', 'D'] }] })], 'P').screens;
  const cards = frameOf(s, /^Tarjeta: /);
  // contentW 970, 20 de hueco, mínimo 160: caben 5 por fila → 4 tarjetas de (970 - 60) / 4.
  assert.deepEqual(cards.map(c => c.width), [227.5, 227.5, 227.5, 227.5]);
  const [row] = frameOf(s, 'Tarjetas');
  assert.deepEqual([row.wrap, row.gap, row.crossGap], [true, 20, 20]);
  const [narrow] = buildFigmaPayload([screen({ blocks: [{ type: 'cards', items: ['A', 'B', 'C'] }] })], 'P').screens;
  assert.deepEqual(frameOf(narrow, /^Tarjeta: /).map(c => c.width), [210, 210, 210]);
});

test('búsqueda, aviso y nota', () => {
  const [s] = buildFigmaPayload([screen({ nav, blocks: [{ type: 'search', placeholder: 'Buscar' }, { type: 'alert', text: 'Cuidado' }, { type: 'note', text: 'Ojo' }, { type: 'search' }] })], 'P').screens;
  const [search, bare] = frameOf(s, 'Búsqueda');
  assert.deepEqual([search.height, search.radius, search.maxWidth], [44, 22, 520]);
  assert.equal(bare.children.length, 1); // sin texto de ayuda solo queda la lupa
  const [alert] = frameOf(s, 'Aviso');
  assert.equal(alert.direction, 'row');
  assert.ok(textsOf(alert).includes('!') && textsOf(alert).includes('Cuidado'));
  const [note] = frameOf(s, 'Nota');
  const noteText = note.children.find(c => c.type === 'text');
  assert.ok(noteText?.type === 'text' && noteText.color === '#5B5B5B' && noteText.width === 'fill');
});

test('los iconos son SVG literales y los textos de usuario nunca entran en ellos', () => {
  const hostile = '</svg><script>alert(1)</script> onload="x" href="y"';
  const [s] = buildFigmaPayload([screen({ title: hostile, nav: { items: [hostile], active: 0 }, blocks: [
    { type: 'heading', text: hostile }, { type: 'field', label: hostile, kind: 'select' }, { type: 'field', label: hostile, kind: 'date' }, { type: 'field', label: hostile, kind: 'file' },
    { type: 'buttons', items: [{ label: hostile }] }, { type: 'table', columns: [hostile], rows: 1 }, { type: 'list', items: [hostile] }, { type: 'cards', items: [hostile] },
    { type: 'tabs', items: [hostile], active: 0 }, { type: 'search', placeholder: hostile }, { type: 'alert', text: hostile }, { type: 'note', text: hostile },
  ] })], hostile).screens;
  let icons = 0;
  walk(s, n => {
    if (n.type !== 'svg') return;
    icons += 1;
    assert.equal(n.svg.includes('alert'), false);
    assert.equal(/script|foreignObject|href|\son[a-z]+\s*=|<image|<use|<style/i.test(n.svg), false, n.svg);
    assert.match(n.svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="[\d.]+" height="[\d.]+" viewBox="[^"]+"/);
  });
  assert.ok(icons > 10);
  assert.ok(textsOf(s).includes(hostile)); // el texto sí va, como texto de Figma
});

test('el boceto SVG no cambia: la exportación de Auto Layout no lo toca', () => {
  const before = serializeSvg(buildBoardSvg(exampleScreens));
  buildFigmaPayload(exampleScreens, EXAMPLE_PROJECT);
  const after = serializeSvg(buildBoardSvg(exampleScreens));
  assert.equal(after, before);
  // Huella del SVG generado antes de añadir el exportador (con las pantallas de ejemplo).
  assert.equal(createHash('sha256').update(after).digest('hex'), SVG_HASH);
});

test('figma-plugin/ejemplo-bocetos.json coincide con lo que genera el exportador y cubre los 11 bloques', () => {
  const file = new URL('../figma-plugin/ejemplo-bocetos.json', import.meta.url);
  const expected = `${JSON.stringify(buildFigmaPayload(exampleScreens, EXAMPLE_PROJECT), null, 2)}\n`;
  if (process.env.UPDATE_FIGMA_EXAMPLE === '1') writeFileSync(file, expected);
  assert.ok(existsSync(file), 'falta el ejemplo: ejecuta con UPDATE_FIGMA_EXAMPLE=1');
  assert.equal(readFileSync(file, 'utf8').replace(/\r\n/g, '\n'), expected, 'regenera con UPDATE_FIGMA_EXAMPLE=1 npm run test:unit');
  const types = new Set(exampleScreens.flatMap(s => s.blocks.map(b => b.type)));
  assert.equal(types.size, 11);
  assert.equal(exampleScreens.length, 3);
});

// ---------- anotaciones de componentes ----------

const COMPONENT_TYPES = new Set(['field', 'buttons', 'table', 'list', 'cards', 'tabs', 'search', 'alert']);
const withComponents = (s: SketchScreen): SketchScreen => ({
  ...s,
  ...(s.nav ? { nav: { ...s.nav, component: 'Layout.Sider + Menu' } } : {}),
  blocks: s.blocks.map(b => (COMPONENT_TYPES.has(b.type) ? { ...b, component: `Comp${b.type}` } as SketchBlock : b)),
});
const withoutComponents = (s: SketchScreen): SketchScreen => JSON.parse(JSON.stringify(s, (key, value) => (key === 'component' ? undefined : value)));

test('con annotations: false, o sin component, el payload es el de siempre', () => {
  const screens = [screen({ nav }), screen({ title: 'Otra' })];
  const reference = JSON.stringify(buildFigmaPayload(screens.map(withoutComponents), 'P'));
  assert.equal(JSON.stringify(buildFigmaPayload(screens, 'P')), reference);
  assert.equal(JSON.stringify(buildFigmaPayload(screens.map(withComponents), 'P', { annotations: false })), reference);
  assert.equal(JSON.stringify(buildFigmaPayload(screens.map(withoutComponents), 'P', { annotations: true })), reference);
  assert.equal(JSON.stringify(buildFigmaPayload(exampleScreens, EXAMPLE_PROJECT, { annotations: true })), JSON.stringify(buildFigmaPayload(exampleScreens, EXAMPLE_PROJECT)));
});

test('con anotaciones: textos [Componente] de tamaño 14 y color de nota, y las invariantes se mantienen', () => {
  for (const withNav of [true, false]) {
    for (const blocks of [oneOfEach, ...oneOfEach.map(b => [b])]) {
      const [s] = buildFigmaPayload([withComponents(screen({ nav: withNav ? nav : undefined, blocks }))], 'P', { annotations: true }).screens;
      check(s, null, '');
    }
  }
  const [s] = buildFigmaPayload([withComponents(screen({ nav }))], 'P').screens;
  const tags = find(s, 'Componente').filter((n): n is Extract<FigmaNode, { type: 'text' }> => n.type === 'text');
  assert.ok(tags.length >= 10);
  assert.ok(tags.every(t => /^\[[A-Za-z. +]+\]$/.test(t.text) && t.color === '#5B5B5B' && t.size === (t.text === '[Layout.Sider + Menu]' ? 13 : 14)));
  assert.ok(textsOf(s).includes('[Comptable]'));
});

test('campo con caja: la etiqueta pasa a una fila [etiqueta fill, componente hug]', () => {
  const [s] = buildFigmaPayload([screen({ nav, blocks: [{ type: 'field', label: 'Correo', kind: 'text', component: 'Form.Item + Input' }] })], 'P').screens;
  const [field] = frameOf(s, 'Campo: Correo');
  assert.equal(field.children.length, 2);
  const [head] = field.children as FigmaFrame[];
  assert.deepEqual([head.type, head.name, head.direction, head.width, head.height, head.align], ['frame', 'Etiqueta y componente', 'row', 'fill', 'hug', 'center']);
  const [label, tag] = head.children as Array<Extract<FigmaNode, { type: 'text' }>>;
  assert.deepEqual([label.text, label.width, tag.text, tag.width, tag.name, tag.size, tag.color], ['Correo', 'fill', '[Form.Item + Input]', 'hug', 'Componente', 14, '#5B5B5B']);
  // Sin anotaciones la etiqueta sigue siendo un texto suelto.
  const [plain] = frameOf(buildFigmaPayload([screen({ nav, blocks: [{ type: 'field', label: 'Correo', kind: 'text', component: 'X' }] })], 'P', { annotations: false }).screens[0], 'Campo: Correo');
  assert.equal(plain.children[0].type, 'text');
});

test('casilla y radio: el componente se añade al final de la fila', () => {
  for (const kind of ['checkbox', 'radio'] as const) {
    const [s] = buildFigmaPayload([screen({ nav, blocks: [{ type: 'field', label: 'Acepto', kind, component: 'Checkbox' }] })], 'P').screens;
    const [row] = frameOf(s, 'Campo: Acepto');
    assert.deepEqual(row.children.map(c => c.name), [kind === 'checkbox' ? 'Casilla' : 'Opción', 'Etiqueta', 'Componente'], kind);
    const tag = row.children[2];
    assert.ok(tag.type === 'text' && tag.text === '[Checkbox]' && tag.width === 'hug');
  }
});

test('resto de bloques: un solo marco columna con el componente encima y el bloque debajo, sin niveles de más', () => {
  const [s] = buildFigmaPayload([screen({ nav, blocks: [
    { type: 'table', columns: ['A', 'B'], rows: 1, component: 'Table' }, { type: 'heading', text: 'T' }, { type: 'buttons', items: [{ label: 'Ok' }], component: 'Button' },
  ] })], 'P').screens;
  const [content] = frameOf(s, 'Contenido');
  const [table, heading, buttons] = content.children as FigmaFrame[];
  assert.equal(table.name, 'Tabla · Table');
  assert.deepEqual([table.direction, table.width, table.height, table.gap, table.padding], ['column', 'fill', 'hug', 4, [0, 0, 6, 0]]);
  assert.deepEqual(table.children.map(c => c.name), ['Componente', 'Tabla']);
  assert.equal(heading.name, 'Bloque · Título'); // sin componente conserva su envoltorio de siempre
  // El último bloque no lleva el relleno del hueco.
  assert.equal(buttons.name, 'Botones · Button');
  assert.equal(buttons.padding, undefined);
});

test('menú: el componente (tamaño 13) es el primer hijo de la barra lateral', () => {
  const [s] = buildFigmaPayload([screen({ nav: { ...nav, component: 'Layout.Sider + Menu' }, blocks: [{ type: 'heading', text: 'T' }] })], 'P').screens;
  const [sidebar] = frameOf(s, 'Barra lateral');
  const [first, second] = sidebar.children;
  assert.ok(first.type === 'text' && first.text === '[Layout.Sider + Menu]' && first.size === 13 && first.color === '#5B5B5B' && first.name === 'Componente');
  assert.equal(second.name, 'Menú: Inicio');
});

const SVG_HASH = 'c17f57405218c2e7f371a49c01f4e9914636877058e7f58b968efadf82339912';

test('sin estilo y con «a mano alzada» el payload es idéntico, versión 1 y sin font ni weight', () => {
  const screens = [screen({ nav }), ...exampleScreens];
  const base = JSON.stringify(buildFigmaPayload(screens, EXAMPLE_PROJECT));
  assert.equal(JSON.stringify(buildFigmaPayload(screens, EXAMPLE_PROJECT, { style: 'sketch', library: 'antd', annotations: true })), base);
  assert.equal(JSON.stringify(buildFigmaPayload(screens, EXAMPLE_PROJECT, { style: 'sketch', library: 'mui' })), base);
  const payload = buildFigmaPayload(screens, EXAMPLE_PROJECT, { style: 'sketch' });
  assert.equal(payload.version, 1);
  assert.equal('font' in payload, false);
  assert.equal(base.includes('"weight"'), false);
  assert.equal(base.includes('"font"'), false);
  const off = JSON.stringify(buildFigmaPayload(screens, EXAMPLE_PROJECT, { annotations: false }));
  assert.equal(JSON.stringify(buildFigmaPayload(screens, EXAMPLE_PROJECT, { annotations: false, style: 'sketch', library: 'chakra' })), off);
});

// ---------- estilo «librería» ----------

const CLEAN_COLORS = new Set(Object.values(SKETCH_CLEAN).map(c => c.toUpperCase()));
const libraryScreens = (): SketchScreen[] => [
  withComponents(screen({ nav })),
  withComponents(screen({ title: 'Sin menú', blocks: oneOfEach.slice(0, 6) })),
  withComponents({ id: 's3', title: 'Casos', nav, blocks: [
    { type: 'breadcrumb', items: ['Inicio', 'Casos'] }, { type: 'steps', items: ['A', 'B', 'C'], active: 1 }, { type: 'stats', items: ['Total', 'Fallos'] },
    { type: 'table', columns: ['A', 'B'], rows: 2, pagination: true }, { type: 'buttons', items: [{ label: 'Guardar', primary: true }] },
  ] }),
  { id: 's4', title: 'Nuevo', overlay: { kind: 'modal', component: 'Modal' }, blocks: [{ type: 'field', label: 'Nombre', kind: 'text' }, { type: 'buttons', items: [{ label: 'Aceptar', primary: true }] }] },
  { id: 's5', title: 'Detalle', overlay: { kind: 'drawer', component: 'Drawer' }, blocks: [{ type: 'heading', text: 'Datos' }, { type: 'text', lines: 3 }] },
  ...exampleScreens,
];
const libraryPayload = (options: SketchDrawOptions = {}) => buildFigmaPayload(libraryScreens(), 'P', { style: 'library', library: 'antd', ...options });

test('librería: versión 2, font sans y ningún color fuera de la paleta limpia (ni en los SVG)', () => {
  const payload = libraryPayload();
  assert.equal(payload.version, 2);
  assert.equal(payload.font, 'sans');
  const colors: string[] = [];
  const names: string[] = [];
  payload.screens.forEach(root => walk(root, node => {
    names.push(node.name);
    if (node.type === 'text') colors.push(node.color);
    if (node.type === 'frame') { if (node.fill) colors.push(node.fill); if (node.stroke) colors.push(node.stroke.color); }
    if (node.type === 'svg') colors.push(...[...node.svg.matchAll(/(?:stroke|fill)="(#[0-9A-Fa-f]{6})"/g)].map(m => m[1]));
  }));
  assert.ok(colors.length > 100);
  const outside = colors.filter(c => !CLEAN_COLORS.has(c.toUpperCase()));
  assert.deepEqual([...new Set(outside)], []);
  assert.equal(JSON.stringify(payload).includes(SKETCH_INK.highlight), false, 'sin amarillo');
  // Sin garabatos: ningún SVG ondulado ni capa «Texto de ejemplo» hecha de trazo.
  payload.screens.forEach(root => walk(root, node => {
    if (node.type === 'svg') assert.equal(/ Q[\d.]+ /.test(node.svg), false, `garabato: ${node.name}`);
  }));
  assert.equal(names.includes('Subrayado'), false);
  assert.equal(names.includes('Aspa'), false);
  payload.screens.forEach(root => check(root, null, ''));
});

test('librería: el botón principal lleva primaryFill, texto primaryText en negrita y los textos importantes también', () => {
  const [s] = buildFigmaPayload([screen({ blocks: [{ type: 'buttons', items: [{ label: 'Guardar', primary: true }, { label: 'Cancelar' }] }] })], 'P', { style: 'library', library: 'antd' }).screens;
  const [primary] = frameOf(s, 'Botón: Guardar');
  const [secondary] = frameOf(s, 'Botón: Cancelar');
  assert.equal(primary.fill, SKETCH_CLEAN.primaryFill);
  assert.deepEqual(primary.children[0], { type: 'text', name: 'Etiqueta', text: 'Guardar', size: 15, color: SKETCH_CLEAN.primaryText, width: 'hug', align: 'center', weight: 'bold' });
  assert.equal(secondary.fill, SKETCH_CLEAN.paper);
  assert.equal(secondary.stroke?.color, SKETCH_CLEAN.border);
  assert.equal(secondary.stroke?.width, 1.5);
  assert.equal((secondary.children[0] as Extract<FigmaNode, { type: 'text' }>).weight, undefined);
  const [t] = buildFigmaPayload([screen({ title: 'Mi pantalla', blocks: [{ type: 'heading', text: 'Título' }, { type: 'table', columns: ['Nombre'], rows: 1 }] })], 'P', { style: 'library' }).screens;
  const bold = (name: string) => find(t, name).length > 0 && find(t, name).every(node => node.type === 'text' && node.weight === 'bold');
  assert.ok(bold('Título de la pantalla') && bold('Texto del título') && bold('Título de columna'));
  assert.equal(textsOf(t).includes('MI PANTALLA'), false, 'el título no va en mayúsculas');
});

test('librería: la piel de cada librería cambia radios, mayúsculas, cabecera de tabla, búsqueda y campo', () => {
  const blocks: SketchBlock[] = [
    { type: 'buttons', items: [{ label: 'Guardar', primary: true }] }, { type: 'tabs', items: ['Uno', 'Dos'], active: 0 },
    { type: 'table', columns: ['Nombre'], rows: 1 }, { type: 'search', placeholder: 'Buscar' }, { type: 'field', label: 'Correo', kind: 'text' },
  ];
  const build = (library: 'antd' | 'mui' | 'chakra' | 'custom') => buildFigmaPayload([screen({ blocks })], 'P', { style: 'library', library, annotations: false }).screens[0];
  const antd = build('antd'); const mui = build('mui'); const chakra = build('chakra'); const custom = build('custom');
  const btn = (root: FigmaFrame) => frameOf(root, 'Botón: Guardar')[0];
  assert.equal((btn(antd).children[0] as Extract<FigmaNode, { type: 'text' }>).text, 'Guardar');
  assert.equal((btn(mui).children[0] as Extract<FigmaNode, { type: 'text' }>).text, 'GUARDAR');
  assert.deepEqual([antd, mui, chakra, custom].map(r => btn(r).radius), [SKINS.antd.r, SKINS.mui.r, SKINS.chakra.r, SKINS.custom.r]);
  assert.notEqual(btn(antd).radius, btn(mui).radius);
  const tab = (root: FigmaFrame) => (frameOf(root, 'Pestaña: Uno')[0].children[0] as Extract<FigmaNode, { type: 'text' }>).text;
  assert.deepEqual([tab(antd), tab(mui)], ['Uno', 'UNO']);
  const header = (root: FigmaFrame) => frameOf(root, 'Cabecera')[0];
  assert.equal(header(antd).fill, SKETCH_CLEAN.fill);
  assert.equal(header(chakra).fill, undefined);
  assert.equal(header(chakra).children[0].type === 'frame' && (header(chakra).children[0] as FigmaFrame).children[0].type === 'text' && ((header(chakra).children[0] as FigmaFrame).children[0] as Extract<FigmaNode, { type: 'text' }>).text, 'NOMBRE');
  // antd: la lupa va en un botón adosado a la derecha; el resto, a la izquierda.
  assert.equal(frameOf(antd, 'Botón de búsqueda').length, 1);
  assert.equal(frameOf(mui, 'Botón de búsqueda').length, 0);
  assert.equal(frameOf(custom, 'Búsqueda')[0].children[0].type, 'svg');
  // MUI: etiqueta pequeña (12) junto a la caja; antd: 15.
  const caption = (root: FigmaFrame) => (frameOf(root, 'Campo: Correo')[0].children[0] as Extract<FigmaNode, { type: 'text' }>).size;
  assert.deepEqual([caption(antd), caption(mui)], [15, 12]);
  // Sin librería indicada se usa la piel neutra.
  const none = buildFigmaPayload([screen({ blocks })], 'P', { style: 'library', annotations: false }).screens[0];
  assert.equal(JSON.stringify(none), JSON.stringify(custom));
});

test('librería: la pastilla del componente usa chipBg/chipText y annotations: false la quita', () => {
  const withTags = libraryPayload();
  const chips: FigmaFrame[] = [];
  withTags.screens.forEach(root => walk(root, node => { if (node.type === 'frame' && node.name === 'Componente') chips.push(node); }));
  assert.ok(chips.length > 10);
  for (const chip of chips) {
    assert.equal(chip.fill, SKETCH_CLEAN.chipBg);
    const [label] = chip.children as Extract<FigmaNode, { type: 'text' }>[];
    assert.equal(label.color, SKETCH_CLEAN.chipText);
    assert.equal(label.text.startsWith('['), false);
  }
  const without = libraryPayload({ annotations: false });
  let any = false;
  without.screens.forEach(root => walk(root, node => { if (node.name === 'Componente') any = true; }));
  assert.equal(any, false);
  assert.equal(without.version, 2);
  assert.equal(without.font, 'sans');
  assert.equal(JSON.stringify(without), JSON.stringify(buildFigmaPayload(libraryScreens().map(withoutComponents), 'P', { style: 'library', library: 'antd' })));
});

test('librería: una pantalla con migas, pasos, cifras, tabla paginada y overlay pasa las invariantes', () => {
  for (const library of ['antd', 'mui', 'chakra', 'custom'] as const) {
    const payload = libraryPayload({ library });
    payload.screens.forEach(root => check(root, null, library));
    const dialog = payload.screens[3];
    assert.equal(frameOf(dialog, 'Diálogo').length, 1);
    assert.equal(frameOf(dialog, 'Cuerpo')[0].fill, SKETCH_CLEAN.dim);
    assert.equal(frameOf(payload.screens[4], 'Panel lateral').length, 1);
    const page = payload.screens[2];
    for (const name of ['Migas de pan', 'Pasos', 'Cifras', 'Paginación']) assert.equal(find(page, name).length, 1, name);
    const bold = (name: string) => find(page, name).some(node => node.type === 'text' && node.weight === 'bold');
    assert.ok(bold('Texto del paso'));
  }
});

test('los nombres de capa nuevos (migas, pasos, cifras, paginación y overlay) salen del idioma activo', async () => {
  const { setTestLanguage } = await import('./support/useLocale');
  const screens: SketchScreen[] = [{
    id: 's1', title: 'Casos', overlay: { kind: 'drawer', component: 'Drawer' },
    blocks: [
      { type: 'breadcrumb', items: ['Inicio', 'Casos'] }, { type: 'steps', items: ['A', 'B'], active: 0 }, { type: 'stats', items: ['Total'] },
      { type: 'table', columns: ['A', 'B'], rows: 1, pagination: true },
    ],
  }];
  const names = (language: 'es' | 'en') => {
    setTestLanguage(language);
    const out: string[] = [];
    const walk = (node: FigmaNode) => { out.push(node.name); if (node.type === 'frame') node.children.forEach(walk); };
    buildFigmaPayload(screens, 'P').screens.forEach(walk);
    return out;
  };
  try {
    const es = names('es');
    for (const name of ['Panel lateral', 'Migas de pan', 'Pasos', 'Cifras', 'Tabla con paginación', 'Paginación', 'Cabecera del panel']) assert.ok(es.includes(name), `es: ${name}`);
    const en = names('en');
    for (const name of ['Side panel', 'Breadcrumb', 'Steps', 'Figures', 'Table with pagination', 'Pagination', 'Panel header']) assert.ok(en.includes(name), `en: ${name}`);
    assert.equal(en.some(name => name.startsWith('project.about.figma.')), false, 'ninguna clave sin traducir');
  } finally {
    setTestLanguage('es');
  }
});
