import test from 'node:test';
import assert from 'node:assert/strict';
import { buildBoardSvg, buildScreenSvg, serializeSvg, type SvgNode } from '../src/components/about/sketch/sketchSvg';
import type { SketchBlock, SketchScreen } from '../src/services/sketchWireframeService';

const allBlocks: SketchBlock[] = [
  { type: 'heading', text: 'Título' },
  { type: 'text', lines: 3 },
  { type: 'field', label: 'Texto', kind: 'text', required: true },
  { type: 'field', label: 'Área', kind: 'textarea' },
  { type: 'field', label: 'Lista', kind: 'select' },
  { type: 'field', label: 'Fecha', kind: 'date' },
  { type: 'field', label: 'Marca', kind: 'checkbox' },
  { type: 'field', label: 'Opción', kind: 'radio' },
  { type: 'field', label: 'Archivo', kind: 'file' },
  { type: 'buttons', items: [{ label: 'Guardar', primary: true }, { label: 'Cancelar' }] },
  { type: 'table', columns: ['A', 'B', 'C'], rows: 3 },
  { type: 'list', items: ['Uno', 'Dos'] },
  { type: 'cards', items: ['A', 'B', 'C', 'D'] },
  { type: 'tabs', items: ['Uno', 'Dos', 'Tres'], active: 1 },
  { type: 'search', placeholder: 'Buscar' },
  { type: 'alert', text: 'Aviso' },
  { type: 'note', text: 'Nota' },
];
const screen = (extra: Partial<SketchScreen> = {}): SketchScreen => ({
  id: 's1', title: 'Listado', nav: { items: ['Inicio', 'Casos'], active: 1 }, blocks: allBlocks.slice(0, 14), ...extra,
});

const walk = (node: SvgNode, visit: (n: SvgNode) => void) => { visit(node); node.children?.forEach(c => typeof c !== 'string' && walk(c, visit)); };

test('el SVG es determinista: misma entrada, mismo string', () => {
  assert.equal(serializeSvg(buildScreenSvg(screen(), 2)), serializeSvg(buildScreenSvg(screen(), 2)));
  assert.equal(serializeSvg(buildBoardSvg([screen(), screen()])), serializeSvg(buildBoardSvg([screen(), screen()])));
  assert.notEqual(serializeSvg(buildScreenSvg(screen(), 0)), serializeSvg(buildScreenSvg(screen(), 1)));
});

test('los textos se escapan y no se puede inyectar marcado', () => {
  const hostile = '</text><script>alert(1)</script>';
  const svg = serializeSvg(buildScreenSvg(screen({
    title: hostile, module: '"onload="x', purpose: '&amp;',
    nav: { items: [hostile, '"onload="x'], active: 0 },
    blocks: [{ type: 'heading', text: hostile }, { type: 'note', text: '&amp; "onload="x' }, { type: 'field', label: hostile, kind: 'text' }],
  }), 0));
  assert.equal(/<script/i.test(svg), false);
  assert.ok(svg.includes('&lt;/text&gt;&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(svg.includes('&amp;amp;'));
  assert.ok(svg.includes('&lt;/TEXT&gt;&lt;SCRIPT&gt;ALERT(1)&lt;/SCRIPT&gt;'));
  // Atributos: comillas y apóstrofos escapados.
  const attr = serializeSvg({ tag: 'g', attrs: { id: `a"b'c<d>&` } });
  assert.equal(attr, '<g id="a&quot;b&#39;c&lt;d&gt;&amp;"/>');
});

test('el SVG no usa elementos ni atributos incompatibles con Figma', () => {
  const svg = serializeSvg(buildBoardSvg([screen(), screen({ nav: undefined, blocks: allBlocks.slice(0, 5) })]));
  for (const banned of ['foreignObject', '<style', 'href', '<image', '<script', 'class=', 'filter', 'mask', 'dominant-baseline']) assert.equal(svg.includes(banned), false, banned);
  assert.equal(/<[^>]*\son[a-z]+=/i.test(svg), false);
  assert.equal(/transform="(?!translate\()/.test(svg), false);
});

test('cada tipo de bloque del contrato se dibuja', () => {
  for (const block of allBlocks) {
    const svg = serializeSvg(buildScreenSvg(screen({ blocks: [block] }), 0));
    assert.ok(svg.startsWith('<svg'), block.type);
    assert.ok(svg.includes('s1-bloque-1-'), block.type);
  }
  assert.ok(serializeSvg(buildScreenSvg(screen({ nav: undefined, blocks: allBlocks }), 0)).includes('<path'));
});

test('buildBoardSvg contiene un grupo por pantalla y su ancho crece', () => {
  const width = (n: number) => {
    const node = buildBoardSvg(Array.from({ length: n }, () => screen()));
    const groups = (node.children ?? []).filter((c): c is SvgNode => typeof c !== 'string' && c.tag === 'g' && String(c.attrs.id).startsWith('pantalla-'));
    assert.equal(groups.length, n);
    return Number(node.attrs.width);
  };
  assert.ok(width(1) < width(2) && width(2) < width(4));
});

test('una pantalla con 14 bloques crece en alto y ningún texto sale del marco', () => {
  const heavy = screen({ blocks: Array.from({ length: 14 }, (): SketchBlock => ({ type: 'table', columns: ['a', 'b'], rows: 6 })) });
  const light = buildScreenSvg(screen({ blocks: [allBlocks[0]] }), 0);
  const tall = buildScreenSvg(heavy, 0);
  const heightOf = (n: SvgNode) => Number(String(n.attrs.viewBox).split(' ')[3]);
  assert.ok(heightOf(tall) > heightOf(light));
  walk(tall, n => { if (n.tag === 'text') assert.ok(Number(n.attrs.y) <= heightOf(tall)); });
});

test('las etiquetas larguísimas se truncan con «…»', () => {
  const long = 'Etiqueta '.repeat(30);
  const svg = serializeSvg(buildScreenSvg(screen({
    title: 'T'.repeat(60), nav: { items: [long], active: 0 },
    blocks: [{ type: 'heading', text: long }, { type: 'field', label: long, kind: 'text' }, { type: 'buttons', items: [{ label: long }] }, { type: 'tabs', items: [long, long], active: 0 }],
  }), 0));
  assert.ok(svg.includes('…'));
  assert.equal(svg.includes(long.trim()), false);
});

test('font-family se serializa sin comillas ni entidades', () => {
  const svg = serializeSvg(buildScreenSvg(screen(), 0));
  const families = svg.match(/font-family="[^"]*"/g) ?? [];
  assert.ok(families.length > 0);
  for (const f of families) assert.equal(/&#39;|&apos;/.test(f), false);
});
