import './support/spanishI18n';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { buildFigmaPayload, type FigmaFrame, type FigmaNode } from '../src/components/about/sketch/figmaLayout';
import { buildBoardSvg, serializeSvg } from '../src/components/about/sketch/sketchSvg';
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

const SVG_HASH = 'c17f57405218c2e7f371a49c01f4e9914636877058e7f58b968efadf82339912';
