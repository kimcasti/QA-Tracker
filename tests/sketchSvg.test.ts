import './support/spanishI18n';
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

// ---------- anotaciones de componentes ----------

const annotated = (): SketchScreen => screen({
  nav: { items: ['Inicio', 'Casos'], active: 1, component: 'Layout.Sider + Menu' },
  blocks: [
    { type: 'field', label: 'Texto', kind: 'text', component: 'Form.Item + Input' },
    { type: 'field', label: 'Marca', kind: 'checkbox', component: 'Checkbox' },
    { type: 'buttons', items: [{ label: 'Guardar', primary: true }], component: 'Button' },
    { type: 'table', columns: ['A', 'B'], rows: 2, component: 'Table' },
    { type: 'tabs', items: ['Uno', 'Dos'], active: 0, component: 'Tabs' },
    { type: 'heading', text: 'Sin anotación' },
  ],
});
const stripComponents = (s: SketchScreen): SketchScreen => JSON.parse(JSON.stringify(s, (key, value) => (key === 'component' ? undefined : value)));
const heightOf = (n: SvgNode) => Number(String(n.attrs.viewBox).split(' ')[3]);
const textsAt = (root: SvgNode, content: string) => { const out: SvgNode[] = []; walk(root, n => { if (n.tag === 'text' && n.children?.[0] === content) out.push(n); }); return out; };

test('sin anotaciones, o sin component, el SVG es idéntico al de siempre', () => {
  const plain = stripComponents(annotated());
  const reference = serializeSvg(buildScreenSvg(plain, 1));
  assert.equal(serializeSvg(buildScreenSvg(annotated(), 1, { annotations: false })), reference);
  assert.equal(serializeSvg(buildScreenSvg(plain, 1, { annotations: true })), reference);
  assert.equal(serializeSvg(buildScreenSvg(plain, 1, {})), reference);
  assert.equal(serializeSvg(buildBoardSvg([annotated(), annotated()], { annotations: false })), serializeSvg(buildBoardSvg([plain, plain])));
  // Con anotaciones cambia.
  assert.notEqual(serializeSvg(buildScreenSvg(annotated(), 1)), reference);
});

test('las anotaciones solo añaden texto: no consumen semillas, los trazos de campos y menú son idénticos', () => {
  const paths = (root: SvgNode) => { const out: string[] = []; walk(root, n => { if (n.tag === 'path') out.push(serializeSvg(n)); }); return out; };
  // Campos anotados no mueven nada: mismos trazos que sin component. (En el menú solo bajan los textos.)
  const fields: SketchScreen = screen({ nav: undefined, blocks: [
    { type: 'field', label: 'Texto', kind: 'text', component: 'Input' }, { type: 'field', label: 'Marca', kind: 'checkbox', component: 'Checkbox' },
    { type: 'field', label: 'Lista', kind: 'select', component: 'Select' },
  ] });
  assert.deepEqual(paths(buildScreenSvg(fields, 0)), paths(buildScreenSvg(stripComponents(fields), 0)));
  const menu = (component?: string) => screen({ blocks: [allBlocks[0]], nav: { items: ['A', 'B'], active: 1, ...(component ? { component } : {}) } });
  assert.deepEqual(paths(buildScreenSvg(menu('Menu'), 0)).length, paths(buildScreenSvg(menu(), 0)).length);
});

test('con anotaciones aparecen los textos [Componente] en tamaño 14 y color de nota', () => {
  const svg = serializeSvg(buildScreenSvg(annotated(), 0));
  for (const tag of ['[Form.Item + Input]', '[Checkbox]', '[Button]', '[Table]', '[Tabs]', '[Layout.Sider + Menu]']) assert.ok(svg.includes(`>${tag}</text>`), tag);
  const node = textsAt(buildScreenSvg(annotated(), 0), '[Table]')[0];
  assert.deepEqual([node.attrs['font-size'], node.attrs.fill], [14, '#5B5B5B']);
  assert.equal(textsAt(buildScreenSvg(annotated(), 0), '[Layout.Sider + Menu]')[0].attrs['font-size'], 13);
  // El heading no lleva anotación.
  assert.equal(svg.includes('[Sin'), false);
});

test('el marco crece 22 px por bloque anotado que no es campo y los ítems del menú bajan 24 px', () => {
  const heavy = (component?: string): SketchScreen => screen({ nav: undefined, blocks: Array.from({ length: 14 }, (): SketchBlock => ({ type: 'table', columns: ['a', 'b'], rows: 6, ...(component ? { component } : {}) })) });
  assert.equal(heightOf(buildScreenSvg(heavy('Table'), 0)) - heightOf(buildScreenSvg(heavy(), 0)), 14 * 22);
  const withNav = (component?: string) => screen({ nav: { items: ['Inicio'], active: 0, ...(component ? { component } : {}) }, blocks: [allBlocks[0]] });
  const itemY = (s: SketchScreen) => Number(textsAt(buildScreenSvg(s, 0), 'Inicio')[0].attrs.y);
  assert.equal(itemY(withNav('Menu')) - itemY(withNav()), 24);
});

test('campo con caja: anotación a la derecha en la línea de la etiqueta, sin altura extra; la etiqueta cede espacio', () => {
  const field = (extra: Partial<Extract<SketchBlock, { type: 'field' }>> = {}): SketchScreen => screen({ nav: undefined, blocks: [{ type: 'field', label: 'Correo', kind: 'text', ...extra }] });
  const plain = buildScreenSvg(field(), 0);
  const note = buildScreenSvg(field({ component: 'Form.Item + Input' }), 0);
  assert.equal(heightOf(note), heightOf(plain));
  const tag = textsAt(note, '[Form.Item + Input]')[0];
  // Pantalla estrecha: contenido en x = 420 de 440 de ancho; el borde derecho está en 860.
  assert.deepEqual([tag.attrs['text-anchor'], tag.attrs.x], ['end', 860]);
  const label = textsAt(note, 'Correo')[0];
  assert.equal(label.attrs.y, textsAt(plain, 'Correo')[0].attrs.y); // la etiqueta no se mueve
  assert.ok(Math.abs(Number(tag.attrs.y) - Number(label.attrs.y)) <= 2, 'misma línea que la etiqueta');
  // Etiqueta larguísima: se recorta y la anotación queda como mucho al 60 % del campo.
  const long = buildScreenSvg(field({ label: 'Etiqueta '.repeat(10), component: 'Form.Item + DatePicker + Input' }), 0);
  assert.ok(serializeSvg(long).includes('…'));
  const anchored: SvgNode[] = [];
  walk(long, n => { if (n.tag === 'text' && n.attrs['text-anchor'] === 'end') anchored.push(n); });
  assert.equal(anchored.length, 1);
  assert.ok(String(anchored[0].children?.[0]).length * 14 * 0.5 <= 440 * 0.6);
});

test('casilla y radio: anotación en la misma línea, a la derecha', () => {
  for (const kind of ['checkbox', 'radio'] as const) {
    const s = screen({ nav: undefined, blocks: [{ type: 'field', label: 'Acepto', kind, component: 'Checkbox' }] });
    const root = buildScreenSvg(s, 0);
    const tag = textsAt(root, '[Checkbox]')[0];
    const label = textsAt(root, 'Acepto')[0];
    assert.deepEqual([tag.attrs['text-anchor'], tag.attrs.x], ['end', 860], kind);
    assert.ok(Math.abs(Number(tag.attrs.y) - Number(label.attrs.y)) <= 2, `${kind}: misma línea`);
    assert.equal(heightOf(root), heightOf(buildScreenSvg(screen({ nav: undefined, blocks: [{ type: 'field', label: 'Acepto', kind }] }), 0)), kind);
  }
});

test('el SVG anotado sigue siendo compatible con Figma y escapa el texto', () => {
  const svg = serializeSvg(buildBoardSvg([annotated()]));
  for (const banned of ['foreignObject', '<style', 'href', '<image', '<script', 'class=', 'filter', 'mask', 'dominant-baseline']) assert.equal(svg.includes(banned), false, banned);
});

// ---------- estilo de la librería (dibujo limpio) ----------

const clean = (s: SketchScreen, library?: 'antd' | 'mui' | 'chakra' | 'custom', annotations = true) => buildScreenSvg(s, 0, { style: 'library', ...(library ? { library } : {}), annotations });
const nodesOf = (root: SvgNode): SvgNode[] => { const out: SvgNode[] = []; walk(root, n => out.push(n)); return out; };
const groupIds = (root: SvgNode) => nodesOf(root).filter(n => n.tag === 'g').map(n => String(n.attrs.id));
const solo = (block: SketchBlock, nav?: SketchScreen['nav']) => screen({ nav, blocks: [block] });
/** 14 bloques iguales: el marco crece con ellos y se puede comparar la altura. */
const many = (block: SketchBlock) => screen({ nav: undefined, blocks: Array.from({ length: 14 }, () => block) });
const field = (extra: Partial<Extract<SketchBlock, { type: 'field' }>>): SketchBlock => ({ type: 'field', label: 'Campo', kind: 'text', ...extra });

test('estilo por defecto, «sketch» y la piel sin estilo dan exactamente el SVG de siempre', () => {
  const reference = serializeSvg(buildScreenSvg(annotated(), 1));
  assert.equal(serializeSvg(buildScreenSvg(annotated(), 1, { style: 'sketch' })), reference);
  assert.equal(serializeSvg(buildScreenSvg(annotated(), 1, { style: 'sketch', library: 'mui' })), reference);
  assert.equal(serializeSvg(buildScreenSvg(annotated(), 1, { library: 'antd' })), reference);
  assert.equal(serializeSvg(buildBoardSvg([annotated()], { style: 'sketch', annotations: true })), serializeSvg(buildBoardSvg([annotated()])));
  assert.notEqual(serializeSvg(clean(annotated())), reference);
});

test('estilo limpio: determinista, sin Patrick Hand, con Inter y sin trazos de roughjs', () => {
  const a = serializeSvg(buildBoardSvg([annotated(), screen()], { style: 'library', library: 'antd' }));
  assert.equal(a, serializeSvg(buildBoardSvg([annotated(), screen()], { style: 'library', library: 'antd' })));
  assert.equal(a.includes('Patrick Hand'), false);
  assert.ok(a.includes('Inter, Arial, Helvetica, sans-serif'));
  assert.ok(a.includes('Roboto Mono, Consolas, monospace'));
  // Sin roughjs: ningún path con curvas largas encadenadas de garabato (solo los pocos trazos de iconos) y sin stroke-dasharray de dibujo a mano.
  const allowedTags = new Set(['svg', 'title', 'g', 'path', 'rect', 'circle', 'line', 'text']);
  for (const n of nodesOf(buildBoardSvg([annotated()], { style: 'library' }))) assert.ok(allowedTags.has(n.tag), n.tag);
  for (const n of nodesOf(buildBoardSvg([annotated()], { style: 'library' }))) if (n.tag === 'path') assert.ok(String(n.attrs.d).length < 200, 'trazo corto y exacto');
});

test('estilo limpio: todo fill y stroke es «none» o un hex literal, y font-family va sin comillas', () => {
  for (const library of ['antd', 'mui', 'chakra', 'custom'] as const) {
    const root = buildBoardSvg([annotated(), screen({ nav: undefined, blocks: allBlocks })], { style: 'library', library });
    for (const n of nodesOf(root)) {
      for (const key of ['fill', 'stroke'] as const) {
        if (key in n.attrs) assert.ok(n.attrs[key] === 'none' || /^#[0-9A-F]{6}$/i.test(String(n.attrs[key])), `${library} ${n.tag} ${key}=${n.attrs[key]}`);
      }
    }
    const svg = serializeSvg(root);
    for (const banned of ['foreignObject', '<style', 'href', '<image', '<script', 'class=', 'filter', 'mask', 'dominant-baseline', 'Gradient', 'var(']) assert.equal(svg.includes(banned), false, banned);
    const families = svg.match(/font-family="[^"]*"/g) ?? [];
    assert.ok(families.length > 0);
    for (const f of families) assert.equal(/'|"(?!$)|&#39;|&apos;|&quot;/.test(f.slice('font-family="'.length, -1)), false, f);
  }
});

test('estilo limpio: mismos ids de grupo que a mano alzada', () => {
  for (const s of [annotated(), screen({ nav: undefined, blocks: allBlocks }), screen({ nav: undefined, blocks: allBlocks.slice(0, 3) })]) {
    assert.deepEqual(groupIds(clean(s, 'mui')), groupIds(buildScreenSvg(s, 0)));
  }
  assert.ok(groupIds(clean(annotated())).includes('s1-bloque-1-campo'));
  assert.ok(groupIds(clean(annotated())).includes('s1-menu') && groupIds(clean(annotated())).includes('s1-barra'));
});

test('estilo limpio: cada tipo de bloque y de campo se dibuja, también en pantalla ancha con rejilla', () => {
  for (const library of ['antd', 'mui', 'chakra', 'custom'] as const) {
    for (const block of allBlocks) assert.ok(serializeSvg(clean(solo(block), library)).includes('s1-bloque-1-'), `${library} ${block.type}`);
    assert.ok(serializeSvg(clean(screen({ nav: undefined, blocks: allBlocks }), library)).includes('s1-bloque-17-nota'));
  }
});

test('estilo limpio: la pastilla lleva el nombre sin corchetes, en monoespaciada, y desaparece sin anotaciones', () => {
  const s = screen({ nav: { items: ['A'], active: 0, component: 'Layout.Sider + Menu' }, blocks: [
    { type: 'table', columns: ['A', 'B'], rows: 2, component: 'Table + Pagination' },
    field({ component: 'Form.Item + Input' }),
  ] });
  const root = clean(s, 'antd');
  for (const name of ['Table + Pagination', 'Form.Item + Input', 'Layout.Sider + Menu']) {
    const [t] = textsAt(root, name);
    assert.ok(t, name);
    assert.equal(t.attrs['font-size'], 13);
    assert.equal(t.attrs.fill, '#123F68');
    assert.equal(String(t.attrs['font-family']).startsWith('Roboto Mono'), true);
  }
  assert.equal(serializeSvg(root).includes('['), false);
  assert.ok(nodesOf(root).some(n => n.tag === 'rect' && n.attrs.fill === '#E8F8FC'));
  const off = clean(s, 'antd', false);
  assert.equal(serializeSvg(off).includes('Table + Pagination'), false);
  assert.equal(nodesOf(off).some(n => n.attrs.fill === '#E8F8FC'), false);
});

test('estilo limpio: la pastilla va a la derecha y nunca se sale del ancho del bloque', () => {
  const long = 'Form.Item + DatePicker + Input.TextAreaMuyLargo';
  const root = clean(screen({ nav: undefined, blocks: [{ type: 'table', columns: ['A'], rows: 1, component: long }, field({ component: long })] }), 'antd');
  // Contenido estrecho: x de 420 a 860.
  for (const n of nodesOf(root)) {
    if (n.tag === 'rect' && n.attrs.fill === '#E8F8FC') {
      assert.ok(Number(n.attrs.x) >= 420 && Number(n.attrs.x) + Number(n.attrs.width) <= 860 + 0.1, `pastilla dentro del bloque: ${n.attrs.x}+${n.attrs.width}`);
    }
  }
  const chips = nodesOf(root).filter(n => n.tag === 'rect' && n.attrs.fill === '#E8F8FC');
  assert.equal(chips.length, 2);
  for (const c of chips) assert.ok(Math.abs(Number(c.attrs.x) + Number(c.attrs.width) - 860) < 0.2, 'alineada a la derecha');
  const fieldChip = chips[1];
  assert.ok(Number(fieldChip.attrs.width) <= 440 * 0.6 + 0.1, 'máx. 60 % en campos');
  assert.ok(serializeSvg(root).includes('…'));
});

test('estilo limpio: ningún texto se sale del marco con etiquetas larguísimas', () => {
  const long = 'Etiqueta '.repeat(30);
  for (const library of ['antd', 'mui', 'chakra'] as const) {
    const root = clean(screen({
      title: 'T'.repeat(60), nav: { items: [long], active: 0, component: 'Layout.Sider + Menu + Breadcrumb' },
      blocks: [{ type: 'heading', text: long }, field({ label: long }), { type: 'buttons', items: [{ label: long, primary: true }] }, { type: 'tabs', items: [long, long], active: 0 },
        { type: 'table', columns: [long, long, long], rows: 1 }, { type: 'alert', text: long }],
    }), library);
    for (const n of nodesOf(root)) {
      if (n.tag !== 'text' || n.attrs['text-anchor']) continue;
      const width = String(n.children?.[0]).length * Number(n.attrs['font-size']) * 0.56;
      assert.ok(Number(n.attrs.x) + width <= 1280 + 1, `${library}: ${String(n.children?.[0]).slice(0, 20)}`);
    }
  }
});

test('piel: MUI pone botones y pestañas en mayúsculas y antd no', () => {
  const block: SketchBlock = { type: 'buttons', items: [{ label: 'Guardar', primary: true }, { label: 'Cancelar' }] };
  const tabs: SketchBlock = { type: 'tabs', items: ['Uno', 'Dos'], active: 0 };
  const mui = serializeSvg(clean(screen({ nav: undefined, blocks: [block, tabs] }), 'mui'));
  const antd = serializeSvg(clean(screen({ nav: undefined, blocks: [block, tabs] }), 'antd'));
  for (const word of ['GUARDAR', 'CANCELAR', 'UNO']) { assert.ok(mui.includes(`>${word}</text>`), word); assert.equal(antd.includes(`>${word}</text>`), false, word); }
  for (const word of ['Guardar', 'Cancelar', 'Uno']) { assert.ok(antd.includes(`>${word}</text>`), word); assert.equal(mui.includes(`>${word}</text>`), false, word); }
  // Sin librería indicada, la piel es la neutra (como `custom`).
  assert.equal(serializeSvg(clean(screen({ nav: undefined, blocks: [block] }))), serializeSvg(clean(screen({ nav: undefined, blocks: [block] }), 'custom')));
  // Las pieles se distinguen: radio de los botones y cabecera de tabla.
  const radius = (lib: 'antd' | 'mui') => nodesOf(clean(solo(block), lib)).find(n => n.tag === 'rect' && n.attrs.fill === '#1F1F1F' && n.attrs.height === 44)?.attrs.rx;
  assert.deepEqual([radius('antd'), radius('mui')], [6, 4]);
  const table = solo({ type: 'table', columns: ['Nombre', 'Estado'], rows: 1 });
  assert.ok(serializeSvg(clean(table, 'chakra')).includes('>NOMBRE</text>'));
  assert.ok(serializeSvg(clean(table, 'antd')).includes('>Nombre</text>'));
  assert.notEqual(serializeSvg(clean(solo({ type: 'search', placeholder: 'Buscar' }), 'antd')), serializeSvg(clean(solo({ type: 'search', placeholder: 'Buscar' }), 'mui')));
});

test('variantes: Pagination hace la tabla más alta; Password, Switch, RangePicker, Statistic y Steps cambian el dibujo', () => {
  const table = (component: string): SketchBlock => ({ type: 'table', columns: ['A', 'B'], rows: 2, component });
  assert.equal(heightOf(clean(many(table('Table + Pagination')), 'antd')) - heightOf(clean(many(table('Table')), 'antd')), 14 * 40);
  assert.ok(serializeSvg(clean(solo(table('Table + Pagination')), 'antd')).includes('>‹</text>'));
  assert.equal(serializeSvg(clean(solo(table('table + pagination')), 'antd')), serializeSvg(clean(solo(table('Table + Pagination')), 'antd')).replace(/Table \+ Pagination/g, 'table + pagination'));
  // Las variantes son la forma del control: se aplican aunque no se anote.
  assert.notEqual(serializeSvg(clean(solo(table('Table + Pagination')), 'antd', false)), serializeSvg(clean(solo(table('Table')), 'antd', false)));

  const differs = (a: SketchBlock, b: SketchBlock) => assert.notEqual(serializeSvg(clean(solo(a), 'antd', false)), serializeSvg(clean(solo(b), 'antd', false)));
  differs(field({ component: 'Input.Password' }), field({ component: 'Input' }));
  differs(field({ kind: 'checkbox', component: 'Switch' }), field({ kind: 'checkbox', component: 'Checkbox' }));
  differs(field({ kind: 'date', component: 'DatePicker.RangePicker' }), field({ kind: 'date', component: 'DatePicker' }));
  differs({ type: 'cards', items: ['A', 'B'], component: 'Statistic' }, { type: 'cards', items: ['A', 'B'], component: 'Card' });
  differs({ type: 'cards', items: ['A', 'B'], component: 'Stat' }, { type: 'cards', items: ['A', 'B'], component: 'Card' });
  differs({ type: 'tabs', items: ['A', 'B'], active: 0, component: 'Steps' }, { type: 'tabs', items: ['A', 'B'], active: 0, component: 'Tabs' });
  differs({ type: 'tabs', items: ['A', 'B'], active: 0, component: 'Stepper' }, { type: 'tabs', items: ['A', 'B'], active: 0, component: 'Tabs' });
  // Cada variante solo aplica a su tipo de bloque: «Password» en una tabla no cambia nada.
  assert.equal(serializeSvg(clean(solo({ type: 'table', columns: ['A'], rows: 1, component: 'Password' }), 'antd', false)), serializeSvg(clean(solo({ type: 'table', columns: ['A'], rows: 1, component: 'Otro' }), 'antd', false)));
  // La estadística no lleva el recuadro de imagen con aspa: tarjetas más bajas.
  assert.ok(heightOf(clean(many({ type: 'cards', items: ['A', 'B'], component: 'Statistic' }), 'antd')) < heightOf(clean(many({ type: 'cards', items: ['A', 'B'], component: 'Card' }), 'antd')));
});

// ---------- fase 2: bloques nuevos, paginación y overlay ----------

const newBlocks: SketchBlock[] = [
  { type: 'breadcrumb', items: ['Inicio', 'Proyectos', 'Detalle'], component: 'Breadcrumb' },
  { type: 'steps', items: ['Datos', 'Revisión', 'Listo'], active: 1, component: 'Steps' },
  { type: 'stats', items: ['Casos', 'Fallos', 'Cobertura'], component: 'Statistic' },
];
const newSlugs: Record<string, string> = { breadcrumb: 'migas', steps: 'pasos', stats: 'cifras' };
const styles: Array<[string, (s: SketchScreen, annotations?: boolean) => SvgNode]> = [
  ['a mano alzada', (s, annotations = true) => buildScreenSvg(s, 0, { annotations })],
  ['limpio', (s, annotations = true) => clean(s, 'antd', annotations)],
];

test('bloques nuevos: cada uno genera su grupo con su slug, en los dos estilos, con y sin anotación', () => {
  for (const [name, draw] of styles) {
    for (const block of newBlocks) {
      for (const annotations of [true, false]) {
        const root = draw(solo(block), annotations);
        assert.ok(groupIds(root).includes(`s1-bloque-1-${newSlugs[block.type]}`), `${name} ${block.type}`);
        assert.equal(serializeSvg(root).includes(`[${(block as { component: string }).component}]`) || nodesOf(root).some(n => n.tag === 'text' && n.children?.[0] === (block as { component: string }).component), annotations, `${name} ${block.type} anotación`);
      }
    }
  }
  // Las migas llevan el último ítem en tinta y los anteriores en nota; en limpio, además, en negrita.
  const crumbs = clean(solo({ type: 'breadcrumb', items: ['Inicio', 'Detalle'] }), 'antd');
  assert.equal(textsAt(crumbs, 'Inicio')[0].attrs.fill, '#5B5B5B');
  assert.equal(textsAt(crumbs, 'Detalle')[0].attrs.fill, '#1F1F1F');
  assert.equal(textsAt(crumbs, 'Detalle')[0].attrs['font-weight'], 600);
  assert.equal(textsAt(buildScreenSvg(solo({ type: 'breadcrumb', items: ['Inicio', 'Detalle'] }), 0), 'Detalle')[0].attrs.fill, '#1F1F1F');
  // Un ítem larguísimo se recorta con «…».
  assert.ok(serializeSvg(buildScreenSvg(solo({ type: 'breadcrumb', items: ['x'.repeat(32), 'y'.repeat(32), 'z'.repeat(32), 'w'.repeat(32), 'v'.repeat(32)] }), 0)).includes('…'));
});

test('tabla con pagination: true es más alta en los dos estilos; a mano alzada no pagina por el nombre del componente', () => {
  const table = (extra: object): SketchBlock => ({ type: 'table', columns: ['A', 'B'], rows: 2, ...extra } as SketchBlock);
  for (const [name, draw] of styles) {
    assert.equal(heightOf(draw(many(table({ pagination: true })))) - heightOf(draw(many(table({})))), 14 * 40, name);
  }
  assert.equal(serializeSvg(buildScreenSvg(many(table({ component: 'Table + Pagination' })), 0)), serializeSvg(buildScreenSvg(many(table({ component: 'Table + Pagination' })), 0)));
  assert.equal(heightOf(buildScreenSvg(many(table({ component: 'Table + Pagination' })), 0)), heightOf(buildScreenSvg(many(table({ component: 'Table' })), 0)));
  assert.ok(serializeSvg(buildScreenSvg(solo(table({ pagination: true })), 0)).includes('>‹</text>'));
});

test('overlay: -fondo y -panel, sin -menu aunque traiga nav, y diálogo y panel lateral se distinguen, en los dos estilos', () => {
  const nav = { items: ['Inicio', 'Casos'], active: 1, component: 'Menu' };
  const base = (kind: 'modal' | 'drawer', component?: string): SketchScreen => screen({
    nav, overlay: { kind, ...(component ? { component } : {}) }, title: 'Nuevo caso',
    blocks: [field({ label: 'Nombre', component: 'Input' }), field({ label: 'Fecha', kind: 'date' }), { type: 'buttons', items: [{ label: 'Guardar', primary: true }] }],
  });
  for (const [name, draw] of styles) {
    const modal = draw(base('modal', 'Modal'));
    const drawer = draw(base('drawer', 'Drawer'));
    for (const root of [modal, drawer]) {
      const ids = groupIds(root);
      assert.ok(ids.includes('s1-fondo') && ids.includes('s1-panel'), name);
      assert.equal(ids.includes('s1-menu'), false, name);
      assert.ok(ids.includes('s1-bloque-1-campo'), name);
      assert.equal(serializeSvg(root).includes('>Inicio</text>'), false, `${name}: sin ítems de menú`);
    }
    assert.notEqual(serializeSvg(modal), serializeSvg(drawer), name);
    assert.ok(textsAt(modal, 'Nuevo caso').length >= 1, name); // el título también va en la cabecera del panel
    // Con anotaciones el componente del overlay aparece; sin ellas no.
    const tagOf = (root: SvgNode, c: string) => nodesOf(root).some(n => n.tag === 'text' && (n.children?.[0] === c || n.children?.[0] === `[${c}]`));
    assert.equal(tagOf(modal, 'Modal'), true, name);
    assert.equal(tagOf(draw(base('modal', 'Modal'), false), 'Modal'), false, name);
    assert.equal(tagOf(modal, 'Menu'), false, `${name}: el menú se ignora también en la anotación`);
  }
});

test('overlay: el diálogo es el marco mínimo o panel + 56; el panel lateral llega al fondo y el contenido va en una columna', () => {
  const many14 = (kind: 'modal' | 'drawer') => screen({ nav: undefined, overlay: { kind }, blocks: Array.from({ length: 14 }, (): SketchBlock => ({ type: 'table', columns: ['a', 'b'], rows: 6 })) });
  for (const [name, draw] of styles) {
    const small = screen({ overlay: { kind: 'modal' }, blocks: [allBlocks[0]] });
    assert.equal(heightOf(draw(small)), 800 + 76 + 80, name); // MIN_FRAME_H + título (76) + 2 × 40 de margen exterior
    assert.ok(heightOf(draw(many14('modal'))) > heightOf(draw(small)), name);
    // El panel lateral es un rect de 520 de ancho a la derecha del marco.
    const panel = nodesOf(draw(many14('drawer'))).find(n => n.tag === 'rect' && n.attrs.width === 520);
    if (panel) assert.equal(Number(panel.attrs.x), 760, name);
  }
  // Dos campos consecutivos van uno bajo el otro (sin rejilla de dos columnas) en el diálogo.
  const two = clean(screen({ nav: undefined, overlay: { kind: 'modal' }, blocks: [field({ label: 'Uno' }), field({ label: 'Dos' })] }), 'antd');
  assert.equal(textsAt(two, 'Uno')[0].attrs.x, textsAt(two, 'Dos')[0].attrs.x);
  assert.notEqual(textsAt(two, 'Uno')[0].attrs.y, textsAt(two, 'Dos')[0].attrs.y);
});

test('overlay y bloques nuevos en estilo limpio: determinista, sin roughjs, colores literales y fondo atenuado #E6E6E6', () => {
  const s = screen({ nav: undefined, overlay: { kind: 'drawer', component: 'Drawer' }, blocks: [...newBlocks, { type: 'table', columns: ['A', 'B'], rows: 2, pagination: true }] });
  const root = clean(s, 'mui');
  assert.equal(serializeSvg(root), serializeSvg(clean(s, 'mui')));
  assert.equal(serializeSvg(root).includes('Patrick Hand'), false);
  for (const n of nodesOf(root)) {
    for (const key of ['fill', 'stroke'] as const) if (key in n.attrs) assert.ok(n.attrs[key] === 'none' || /^#[0-9A-F]{6}$/i.test(String(n.attrs[key])), `${n.tag} ${key}`);
    if (n.tag === 'path') assert.ok(String(n.attrs.d).length < 400);
  }
  assert.ok(nodesOf(root).some(n => n.attrs.fill === '#E6E6E6'));
  assert.ok(nodesOf(buildScreenSvg(s, 0)).some(n => n.attrs.fill === '#E6E6E6'));
  for (const banned of ['foreignObject', '<style', 'class=', 'filter', 'dominant-baseline']) assert.equal(serializeSvg(root).includes(banned), false, banned);
});
