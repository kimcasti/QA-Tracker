// Dibujante PURO del boceto «en el estilo de la librería»: líneas limpias y formas inspiradas en Ant Design, MUI o Chakra.
// Sin roughjs: geometría exacta y determinista. Produce el mismo árbol `SvgNode` que el dibujo a mano alzada, con el mismo
// marco, los mismos ids de grupo y solo colores literales (Figma importa el SVG: nada de variables CSS, clases ni filtros).
import type { SketchBlock, SketchScreen } from '../../../services/sketchWireframeService';
import { blockComponent, blockVariants } from './components';
import {
  BLOCK_GAP, FRAME_W, isWide, MIN_FRAME_H, MODAL_TOP, NARROW_W, OVERLAY_HEAD_H, OVERLAY_PAD, overlayPanel, SIDEBAR_W, SKETCH_CLEAN as C, TITLE_H, TOPBAR_H,
  type Drawing, type SketchDrawOptions, type SvgNode,
} from './sketchLayout';

// Sin comillas: el importador de Figma no tiene que decodificar entidades (válido en SVG/CSS).
const SANS = 'Inter, Arial, Helvetica, sans-serif';
const MONO = 'Roboto Mono, Consolas, monospace';
// Ancho medio de un carácter, en em: sans normal, sans en negrita, sans en mayúsculas y monoespaciada.
const EM = 0.56;
const EM_BOLD = 0.6;
const EM_UPPER = 0.7;
const EM_MONO = 0.6;
const SW = 1.5;
const CHIP_SIZE = 13;
const CHIP_H = 22;
const CHIP_LINE_H = 28;
const CHIP_PAD = 8;

type Library = NonNullable<SketchDrawOptions['library']>;
type Skin = { r: number; upper: boolean; outlined: boolean; searchLeft: boolean; plainHead: boolean };

const SKINS: Record<Library, Skin> = {
  antd: { r: 6, upper: false, outlined: false, searchLeft: false, plainHead: false },
  mui: { r: 4, upper: true, outlined: true, searchLeft: true, plainHead: false },
  chakra: { r: 6, upper: false, outlined: false, searchLeft: true, plainHead: true },
  custom: { r: 6, upper: false, outlined: false, searchLeft: true, plainHead: false },
};

const round1 = (n: number) => Math.round(n * 10) / 10;

// ---------- Texto sin medir DOM ----------

function fit(text: string, size: number, maxW: number, em = EM): string {
  if (text.length * size * em <= maxW) return text;
  const maxChars = Math.floor(maxW / (size * em)) - 1;
  return maxChars <= 0 ? '…' : `${text.slice(0, maxChars).trimEnd()}…`;
}

function wrap(text: string, size: number, maxW: number, maxLines: number, em = EM): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  let overflow = false;
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (next.length * size * em <= maxW) { current = next; continue; }
    if (current) lines.push(current);
    current = word;
    if (lines.length >= maxLines) { overflow = true; break; }
  }
  if (!overflow && current) lines.push(current);
  if (lines.length > maxLines) lines.length = maxLines;
  const clipped = overflow || lines.length > maxLines;
  return lines.slice(0, maxLines).map((line, i, all) => fit(i === all.length - 1 && clipped ? `${line} …` : line, size, maxW, em));
}

type TextOpts = { anchor?: 'middle' | 'end'; fill?: string; bold?: boolean; mono?: boolean };

function text(x: number, centerY: number, content: string, size: number, o: TextOpts = {}): SvgNode {
  return {
    tag: 'text',
    attrs: {
      x: round1(x),
      // Sin `dominant-baseline`: la línea base se calcula a partir del centro vertical.
      y: round1(centerY + size * 0.34),
      'font-family': o.mono ? MONO : SANS,
      'font-size': size,
      ...(o.bold ? { 'font-weight': 600 } : {}),
      fill: o.fill ?? C.ink,
      ...(o.anchor ? { 'text-anchor': o.anchor } : {}),
    },
    children: [content],
  };
}

// ---------- Formas exactas ----------

type Paint = { fill?: string; stroke?: string; sw?: number; dash?: string };

const strokeAttrs = (p: Paint) => ({
  stroke: p.stroke ?? 'none',
  ...(p.stroke ? { 'stroke-width': p.sw ?? SW } : {}),
  ...(p.stroke && p.dash ? { 'stroke-dasharray': p.dash } : {}),
});

const rect = (x: number, y: number, w: number, h: number, r: number, p: Paint = {}): SvgNode => ({
  tag: 'rect',
  attrs: { x: round1(x), y: round1(y), width: round1(Math.max(0, w)), height: round1(Math.max(0, h)), ...(r > 0 ? { rx: r } : {}), fill: p.fill ?? 'none', ...strokeAttrs(p) },
});

const circle = (cx: number, cy: number, r: number, p: Paint = {}): SvgNode => ({
  tag: 'circle', attrs: { cx: round1(cx), cy: round1(cy), r, fill: p.fill ?? 'none', ...strokeAttrs(p) },
});

const line = (x1: number, y1: number, x2: number, y2: number, stroke: string, sw = 1): SvgNode => ({
  tag: 'line', attrs: { x1: round1(x1), y1: round1(y1), x2: round1(x2), y2: round1(y2), stroke, 'stroke-width': sw, 'stroke-linecap': 'round' },
});

const path = (d: string, p: Paint = {}): SvgNode => ({
  tag: 'path', attrs: { d, fill: p.fill ?? 'none', ...strokeAttrs(p), ...(p.stroke ? { 'stroke-linecap': 'round', 'stroke-linejoin': 'round' } : {}) },
});

const group = (id: string, children: SvgNode[]): SvgNode => ({ tag: 'g', attrs: { id }, children });

/** Barra que simula texto o datos. */
const bar = (x: number, cy: number, w: number, h = 8): SvgNode => rect(x, cy - h / 2, w, h, h / 2, { fill: C.placeholder });

// ---------- Iconos ----------

const calendarIcon = (x: number, cy: number): SvgNode[] => [
  rect(x, cy - 9, 18, 18, 3, { stroke: C.border }),
  line(x, cy - 3, x + 18, cy - 3, C.border, SW),
  line(x + 5, cy - 12, x + 5, cy - 7, C.border, SW),
  line(x + 13, cy - 12, x + 13, cy - 7, C.border, SW),
];

const chevronDown = (x: number, cy: number): SvgNode => path(`M ${x - 6} ${cy - 3} L ${x} ${cy + 3} L ${x + 6} ${cy - 3}`, { stroke: C.ink, sw: SW });

const eyeIcon = (cx: number, cy: number): SvgNode[] => [
  path(`M ${cx - 10} ${cy} Q ${cx} ${cy - 9} ${cx + 10} ${cy} Q ${cx} ${cy + 9} ${cx - 10} ${cy} Z`, { stroke: C.border, sw: SW }),
  circle(cx, cy, 2.5, { fill: C.border }),
];

const magnifier = (cx: number, cy: number, color: string): SvgNode[] => [
  circle(cx, cy, 6, { stroke: color, sw: 1.8 }),
  line(cx + 4.5, cy + 4.5, cx + 10, cy + 10, color, 1.8),
];

// ---------- Etiqueta de componente ----------

/** Pastilla con el nombre del componente, alineada a la derecha en `xRight`; se recorta con «…» para no pasar de `maxW`. */
function chip(name: string, xRight: number, cy: number, maxW: number): { nodes: SvgNode[]; w: number } {
  const maxChars = Math.floor((maxW - CHIP_PAD * 2) / (CHIP_SIZE * EM_MONO));
  const label = name.length <= maxChars ? name : maxChars <= 1 ? '…' : `${name.slice(0, maxChars - 1).trimEnd()}…`;
  const w = label.length * CHIP_SIZE * EM_MONO + CHIP_PAD * 2;
  const x = xRight - w;
  return {
    w,
    nodes: [rect(x, cy - CHIP_H / 2, w, CHIP_H, 6, { fill: C.chipBg }), text(x + w / 2, cy, label, CHIP_SIZE, { anchor: 'middle', fill: C.chipText, mono: true })],
  };
}

// ---------- Bloques ----------

type Drawn = { nodes: SvgNode[]; h: number };
type Ctx = { skin: Skin };

function drawHeading(content: string, x: number, y: number, w: number): Drawn {
  return { nodes: [text(x, y + 18, fit(content, 28, w, EM_BOLD), 28, { bold: true })], h: 52 };
}

function drawText(lines: number, x: number, y: number, w: number): Drawn {
  const ratios = [1, 0.9, 0.96, 0.55];
  const nodes: SvgNode[] = [];
  for (let i = 0; i < lines; i += 1) {
    const ratio = i === lines - 1 && lines > 1 ? 0.55 : ratios[i % 3];
    nodes.push(rect(x, y + 8 + i * 26, w * ratio, 10, 5, { fill: C.placeholder }));
  }
  return { nodes, h: lines * 26 + 6 };
}

function drawField(ctx: Ctx, block: Extract<SketchBlock, { type: 'field' }>, x: number, y: number, w: number, annotation?: string): Drawn {
  const { skin } = ctx;
  const variants = blockVariants(block);
  const isMark = block.kind === 'checkbox' || block.kind === 'radio';
  const labelText = `${block.label}${block.required ? ' *' : ''}`;
  // La etiqueta del componente va a la derecha, en la línea de la etiqueta, con como mucho el 60 % del ancho; la etiqueta cede el resto.
  const tag = annotation ? chip(annotation, x + w, isMark ? y + 15 : y + 10, w * 0.6) : null;
  const tagRoom = tag ? tag.w + 12 : 0;

  if (isMark) {
    const offset = variants.toggle ? 52 : 32;
    const shape = variants.toggle
      ? [rect(x, y + 4, 40, 22, 11, { fill: C.ink }), circle(x + 29, y + 15, 8, { fill: C.paper })]
      : [block.kind === 'checkbox' ? rect(x, y + 5, 20, 20, 4, { fill: C.paper, stroke: C.border }) : circle(x + 10, y + 15, 10, { fill: C.paper, stroke: C.border })];
    return { nodes: [...shape, text(x + offset, y + 15, fit(labelText, 15, w - offset - tagRoom), 15), ...(tag?.nodes ?? [])], h: 30 };
  }

  const top = y + 26;
  const boxH = block.kind === 'textarea' ? 104 : block.kind === 'file' ? 68 : 44;
  const cy = top + boxH / 2;
  const nodes: SvgNode[] = [];
  if (skin.outlined) {
    // MUI «outlined»: la etiqueta pequeña se monta sobre el borde superior (un rect `paper` interrumpe el borde).
    const shown = fit(labelText, 12, w - 40);
    nodes.push(rect(x, top, w, boxH, skin.r, { fill: C.paper, stroke: C.border }),
      rect(x + 8, top - 8, shown.length * 12 * EM + 8, 16, 0, { fill: C.paper }), text(x + 12, top, shown, 12, { fill: C.note }));
  } else {
    nodes.push(text(x, y + 10, fit(labelText, 15, w - tagRoom), 15),
      rect(x, top, w, boxH, skin.r, { fill: C.paper, stroke: C.border, ...(block.kind === 'file' ? { dash: '6 5' } : {}) }));
  }
  if (tag) nodes.push(...tag.nodes);

  if (variants.range && !isWide(block)) {
    const slot = Math.max(30, (w - 14 - 56 - 28) / 2);
    const barW = Math.min(slot, 90);
    nodes.push(bar(x + 14, cy, barW), path(`M ${x + 14 + slot + 4} ${cy} H ${x + 14 + slot + 20} M ${x + 14 + slot + 15} ${cy - 4} L ${x + 14 + slot + 20} ${cy} L ${x + 14 + slot + 15} ${cy + 4}`, { stroke: C.border, sw: SW }),
      bar(x + 14 + slot + 28, cy, barW), ...calendarIcon(x + w - 36, cy));
  } else if (block.kind === 'select') {
    nodes.push(chevronDown(x + w - 24, cy));
  } else if (block.kind === 'date') {
    nodes.push(bar(x + 14, cy, Math.min(w * 0.3, 120)), ...calendarIcon(x + w - 36, cy));
  } else if (block.kind === 'file') {
    const mx = x + w / 2;
    nodes.push(path(`M ${mx} ${cy + 6} V ${cy - 10} M ${mx - 7} ${cy - 3} L ${mx} ${cy - 10} L ${mx + 7} ${cy - 3} M ${mx - 11} ${cy + 12} H ${mx + 11}`, { stroke: C.border, sw: SW }));
  } else if (block.kind === 'textarea') {
    [0.7, 0.55, 0.4].forEach((ratio, i) => nodes.push(bar(x + 14, top + 22 + i * 22, w * ratio)));
  } else {
    nodes.push(bar(x + 14, cy, Math.min(w * 0.35, 160)));
    if (variants.password) nodes.push(...eyeIcon(x + w - 28, cy));
  }
  return { nodes, h: 26 + boxH };
}

function drawButtons(ctx: Ctx, items: Array<{ label: string; primary?: boolean }>, x: number, y: number, w: number): Drawn {
  const { skin } = ctx;
  const nodes: SvgNode[] = [];
  let cx = x;
  let row = 0;
  for (const item of items) {
    const label = skin.upper ? item.label.toUpperCase() : item.label;
    const em = skin.upper ? EM_UPPER : item.primary ? EM_BOLD : EM;
    const bw = Math.min(w, Math.min(220, Math.max(110, label.length * 15 * em + 48)));
    if (cx > x && cx + bw > x + w) { cx = x; row += 1; }
    const by = y + row * 58;
    nodes.push(rect(cx, by, bw, 44, skin.r, item.primary ? { fill: C.primaryFill } : { fill: C.paper, stroke: C.border }),
      text(cx + bw / 2, by + 22, fit(label, 15, bw - 24, em), 15, { anchor: 'middle', bold: Boolean(item.primary), fill: item.primary ? C.primaryText : C.ink }));
    cx += bw + 16;
  }
  return { nodes, h: row * 58 + 44 };
}

function drawTable(ctx: Ctx, block: Extract<SketchBlock, { type: 'table' }>, x: number, y: number, w: number): Drawn {
  const { skin } = ctx;
  const variants = blockVariants(block);
  const cols = block.columns.length;
  const cw = w / cols;
  const headerH = skin.plainHead ? 40 : 44;
  const rowH = 40;
  const h = headerH + block.rows * rowH;
  const nodes: SvgNode[] = [];
  if (!skin.plainHead) {
    const r = skin.r;
    nodes.push(path(`M ${x} ${y + r} A ${r} ${r} 0 0 1 ${x + r} ${y} H ${x + w - r} A ${r} ${r} 0 0 1 ${x + w} ${y + r} V ${y + headerH} H ${x} Z`, { fill: C.fill }));
  }
  nodes.push(line(x, y + headerH, x + w, y + headerH, C.border, 1));
  block.columns.forEach((name, c) => {
    const label = skin.plainHead ? name.toUpperCase() : name;
    const size = skin.plainHead ? 12 : 15;
    nodes.push(text(x + c * cw + 12, y + headerH / 2, fit(label, size, cw - 24, skin.plainHead ? EM_UPPER : EM_BOLD), size, { bold: true }));
  });
  for (let r = 0; r < block.rows; r += 1) {
    const ry = y + headerH + r * rowH;
    for (let c = 0; c < cols; c += 1) nodes.push(bar(x + c * cw + 12, ry + rowH / 2, Math.min(cw - 24, cw * (0.35 + ((r * 3 + c * 5) % 4) * 0.12))));
    nodes.push(line(x, ry + rowH, x + w, ry + rowH, C.placeholder, 1));
  }
  if (!variants.pagination) return { nodes, h };
  // Paginación `‹ 1 2 3 ›` a la derecha, bajo la tabla; el 1 va recuadrado.
  const slot = 28;
  const gap = 4;
  const px = x + w - (5 * slot + 4 * gap);
  const py = y + h + 12;
  ['‹', '1', '2', '3', '›'].forEach((label, i) => {
    const sx = px + i * (slot + gap);
    if (label === '1') nodes.push(rect(sx, py, slot, slot, skin.r, { stroke: C.ink }));
    nodes.push(text(sx + slot / 2, py + slot / 2, label, 14, { anchor: 'middle', fill: label === '1' ? C.ink : C.note }));
  });
  return { nodes, h: h + 12 + slot };
}

function drawList(ctx: Ctx, items: string[], x: number, y: number, w: number): Drawn {
  const rowH = 48;
  const nodes: SvgNode[] = [rect(x, y, w, items.length * rowH, ctx.skin.r, { fill: C.paper, stroke: C.border })];
  items.forEach((item, i) => {
    const ry = y + i * rowH;
    const cy = ry + rowH / 2;
    if (i > 0) nodes.push(line(x, ry, x + w, ry, C.placeholder, 1));
    nodes.push(circle(x + 24, cy, 9, { fill: C.placeholder }), text(x + 44, cy, fit(item, 15, w - 44 - 48), 15),
      path(`M ${x + w - 28} ${cy - 6} L ${x + w - 21} ${cy} L ${x + w - 28} ${cy + 6}`, { stroke: C.border, sw: SW }));
  });
  return { nodes, h: items.length * rowH };
}

function drawCards(ctx: Ctx, items: string[], stat: boolean, x: number, y: number, w: number): Drawn {
  const { skin } = ctx;
  const gap = 20;
  const perRow = Math.max(1, Math.min(items.length, Math.floor((w + gap) / (160 + gap))));
  const cw = (w - gap * (perRow - 1)) / perRow;
  const cardH = stat ? 112 : 150;
  const nodes: SvgNode[] = [];
  items.forEach((item, i) => {
    const cx = x + (i % perRow) * (cw + gap);
    const cy = y + Math.floor(i / perRow) * (cardH + gap);
    nodes.push(rect(cx, cy, cw, cardH, skin.r + 2, { fill: C.paper, stroke: C.border }));
    if (stat) {
      nodes.push(text(cx + 14, cy + 26, fit(item, 13, cw - 28), 13, { fill: C.note }), rect(cx + 14, cy + 44, Math.min(cw * 0.5, 120), 26, 6, { fill: C.placeholder }), bar(cx + 14, cy + 90, Math.min(cw * 0.3, 70)));
      return;
    }
    const mx = cx + cw / 2;
    nodes.push(rect(cx + 10, cy + 10, cw - 20, 92, skin.r, { fill: C.fill }),
      path(`M ${mx - 16} ${cy + 66} L ${mx - 5} ${cy + 50} L ${mx + 3} ${cy + 60} L ${mx + 9} ${cy + 54} L ${mx + 16} ${cy + 66} Z`, { stroke: C.border, sw: SW }),
      text(cx + 12, cy + 126, fit(item, 15, cw - 24), 15));
  });
  const rows = Math.ceil(items.length / perRow);
  return { nodes, h: rows * cardH + (rows - 1) * gap };
}

function drawSteps(items: string[], active: number, x: number, y: number, w: number): Drawn {
  const sw = w / items.length;
  const nodes: SvgNode[] = [];
  items.forEach((_, i) => { if (i < items.length - 1) nodes.push(line(x + sw * (i + 0.5) + 17, y + 14, x + sw * (i + 1.5) - 17, y + 14, C.border, 2)); });
  items.forEach((item, i) => {
    const cx = x + sw * (i + 0.5);
    const on = i === active;
    nodes.push(circle(cx, y + 14, 14, on ? { fill: C.ink } : { fill: C.paper, stroke: C.border }),
      text(cx, y + 14, String(i + 1), 13, { anchor: 'middle', bold: true, fill: on ? C.primaryText : C.note }),
      text(cx, y + 44, fit(item, 14, sw - 8, on ? EM_BOLD : EM), 14, { anchor: 'middle', bold: on, fill: on ? C.ink : C.note }));
  });
  return { nodes, h: 58 };
}

function drawTabs(ctx: Ctx, block: Extract<SketchBlock, { type: 'tabs' }>, x: number, y: number, w: number): Drawn {
  if (blockVariants(block).steps) return drawSteps(block.items, block.active, x, y, w);
  const { skin } = ctx;
  const em = skin.upper ? EM_UPPER : EM_BOLD;
  const labels = block.items.map(item => (skin.upper ? item.toUpperCase() : item));
  const natural = labels.map(label => Math.min(200, Math.max(90, label.length * 15 * em + 40)));
  const total = natural.reduce((sum, n) => sum + n, 0) + (natural.length - 1) * 8;
  const scale = total > w ? (w - (natural.length - 1) * 8) / (total - (natural.length - 1) * 8) : 1;
  const nodes: SvgNode[] = [line(x, y + 44, x + w, y + 44, C.placeholder, 1)];
  let cx = x;
  labels.forEach((label, i) => {
    const tw = natural[i] * scale;
    const on = i === block.active;
    nodes.push(text(cx + tw / 2, y + 22, fit(label, 15, tw - 16, em), 15, { anchor: 'middle', bold: on, fill: on ? C.ink : C.note }));
    if (on) nodes.push(rect(cx, y + 42, tw, 3, 0, { fill: C.ink }));
    cx += tw + 8;
  });
  return { nodes, h: 44 };
}

function drawSearch(ctx: Ctx, placeholder: string | undefined, x: number, y: number, w: number): Drawn {
  const { skin } = ctx;
  const bw = Math.min(w, 520);
  const nodes: SvgNode[] = [rect(x, y, bw, 44, skin.r, { fill: C.paper, stroke: C.border })];
  if (skin.searchLeft) {
    nodes.push(...magnifier(x + 20, y + 19, C.ink));
    if (placeholder) nodes.push(text(x + 44, y + 22, fit(placeholder, 15, bw - 44 - 14), 15, { fill: C.note }));
  } else {
    // Como `Input.Search`: botón adosado a la derecha con la lupa.
    const r = skin.r;
    const bx = x + bw - 44;
    nodes.push(path(`M ${bx} ${y} H ${x + bw - r} A ${r} ${r} 0 0 1 ${x + bw} ${y + r} V ${y + 44 - r} A ${r} ${r} 0 0 1 ${x + bw - r} ${y + 44} H ${bx} Z`, { fill: C.primaryFill }),
      ...magnifier(bx + 16, y + 19, C.primaryText));
    if (placeholder) nodes.push(text(x + 14, y + 22, fit(placeholder, 15, bw - 44 - 28), 15, { fill: C.note }));
  }
  return { nodes, h: 44 };
}

function drawAlert(ctx: Ctx, content: string, x: number, y: number, w: number): Drawn {
  const lines = wrap(content, 15, w - 72, 2);
  const h = Math.max(52, 24 + lines.length * 22);
  const nodes: SvgNode[] = [rect(x, y, w, h, ctx.skin.r, { fill: C.fill, stroke: C.border }), circle(x + 28, y + h / 2, 11, { fill: C.ink }),
    text(x + 28, y + h / 2, '!', 14, { anchor: 'middle', bold: true, fill: C.primaryText })];
  const first = y + h / 2 - ((lines.length - 1) * 22) / 2;
  lines.forEach((l, i) => nodes.push(text(x + 52, first + i * 22, l, 15)));
  return { nodes, h };
}

function drawNote(content: string, x: number, y: number, w: number): Drawn {
  const lines = wrap(content, 14, w - 24, 2);
  const nodes: SvgNode[] = [circle(x + 5, y + 11, 3, { fill: C.note })];
  lines.forEach((l, i) => nodes.push(text(x + 16, y + 11 + i * 22, l, 14, { fill: C.note })));
  return { nodes, h: lines.length * 22 + 8 };
}

function drawBreadcrumb(items: string[], x: number, y: number, w: number): Drawn {
  const sepW = 24;
  const budget = Math.max(24, (w - sepW * (items.length - 1)) / items.length);
  const nodes: SvgNode[] = [];
  let cx = x;
  items.forEach((item, i) => {
    const last = i === items.length - 1;
    const em = last ? EM_BOLD : EM;
    const shown = fit(item, 15, budget, em);
    nodes.push(text(cx, y + 12, shown, 15, { bold: last, fill: last ? C.ink : C.note }));
    cx += shown.length * 15 * em;
    if (!last) { nodes.push(text(cx + sepW / 2, y + 12, '/', 15, { anchor: 'middle', fill: C.border })); cx += sepW; }
  });
  return { nodes, h: 28 };
}

const BLOCK_SLUG: Record<SketchBlock['type'], string> = {
  heading: 'titulo', text: 'texto', field: 'campo', buttons: 'botones', table: 'tabla', list: 'lista',
  cards: 'tarjetas', tabs: 'pestanas', search: 'busqueda', alert: 'aviso', note: 'nota',
  breadcrumb: 'migas', steps: 'pasos', stats: 'cifras',
};

function drawBlockBody(ctx: Ctx, block: SketchBlock, x: number, y: number, w: number, annotation?: string): Drawn {
  switch (block.type) {
    case 'heading': return drawHeading(block.text, x, y, w);
    case 'text': return drawText(block.lines, x, y, w);
    case 'field': return drawField(ctx, block, x, y, w, annotation);
    case 'buttons': return drawButtons(ctx, block.items, x, y, w);
    case 'table': return drawTable(ctx, block, x, y, w);
    case 'list': return drawList(ctx, block.items, x, y, w);
    case 'cards': return drawCards(ctx, block.items, blockVariants(block).stat, x, y, w);
    case 'tabs': return drawTabs(ctx, block, x, y, w);
    case 'search': return drawSearch(ctx, block.placeholder, x, y, w);
    case 'alert': return drawAlert(ctx, block.text, x, y, w);
    case 'note': return drawNote(block.text, x, y, w);
    case 'breadcrumb': return drawBreadcrumb(block.items, x, y, w);
    case 'steps': return drawSteps(block.items, block.active, x, y, w);
    case 'stats': return drawCards(ctx, block.items, true, x, y, w);
  }
}

/** Los bloques que no son campo llevan la pastilla en una línea propia encima, a la derecha. */
function drawBlock(ctx: Ctx, block: SketchBlock, x: number, y: number, w: number, annotation?: string): Drawn {
  if (annotation && block.type !== 'field') {
    const drawn = drawBlockBody(ctx, block, x, y + CHIP_LINE_H, w);
    return { nodes: [...chip(annotation, x + w, y + CHIP_H / 2, w).nodes, ...drawn.nodes], h: drawn.h + CHIP_LINE_H };
  }
  return drawBlockBody(ctx, block, x, y, w, annotation);
}

// ---------- Pantalla ----------

export function drawCleanScreen(screen: SketchScreen, index: number, options: SketchDrawOptions = {}): Drawing {
  const ctx: Ctx = { skin: SKINS[options.library ?? 'custom'] ?? SKINS.custom };
  const { skin } = ctx;
  const annotate = options.annotations !== false;
  const componentOf = (block: SketchBlock) => (annotate ? blockComponent(block) : undefined);
  // Una pantalla con overlay (diálogo o panel lateral) no dibuja el menú lateral aunque traiga `nav`.
  const overlay = screen.overlay;
  const nav = overlay ? undefined : screen.nav;
  const navComponent = annotate ? nav?.component : undefined;
  const sid = `s${index + 1}`;
  const panel = overlay ? overlayPanel(overlay.kind) : null;
  const narrow = !overlay && !nav && screen.blocks.length <= 7;
  const left = (nav ? SIDEBAR_W : 0) + 40;
  const contentX = panel ? panel.x + OVERLAY_PAD : narrow ? (FRAME_W - NARROW_W) / 2 : left;
  const contentW = panel ? panel.w - OVERLAY_PAD * 2 : narrow ? NARROW_W : FRAME_W - left - 40;
  const panelTop = overlay?.kind === 'modal' ? TOPBAR_H + MODAL_TOP : TOPBAR_H;
  const twoColumns = contentW >= 600;
  const colGap = 32;
  const colW = (contentW - colGap) / 2;

  const content: SvgNode[] = [];
  let y = panel ? panelTop + OVERLAY_HEAD_H + OVERLAY_PAD : TOPBAR_H + (narrow ? 96 : 36);
  let n = 0;
  let i = 0;
  while (i < screen.blocks.length) {
    const block = screen.blocks[i];
    if (block.type === 'field' && twoColumns && !isWide(block)) {
      // Campos consecutivos: rejilla de 2 columnas; textarea y file ocupan el ancho completo.
      const next = screen.blocks[i + 1];
      const pair = next && next.type === 'field' && !isWide(next) ? next : null;
      const left1 = drawField(ctx, block, contentX, y, colW, componentOf(block));
      const right1 = pair ? drawField(ctx, pair, contentX + colW + colGap, y, colW, componentOf(pair)) : null;
      n += 1;
      content.push(group(`${sid}-bloque-${n}-${BLOCK_SLUG.field}`, left1.nodes));
      if (pair && right1) { n += 1; content.push(group(`${sid}-bloque-${n}-${BLOCK_SLUG.field}`, right1.nodes)); }
      y += Math.max(left1.h, right1?.h ?? 0) + 22;
      i += pair ? 2 : 1;
      continue;
    }
    const drawn = drawBlock(ctx, block, contentX, y, contentW, componentOf(block));
    n += 1;
    content.push(group(`${sid}-bloque-${n}-${BLOCK_SLUG[block.type]}`, drawn.nodes));
    y += drawn.h + (block.type === 'field' ? 22 : BLOCK_GAP);
    i += 1;
  }
  // Diálogo: el marco llega 56 px más abajo que el panel. Panel lateral y pantallas normales: 48 px bajo el último bloque.
  const panelBottom = y - BLOCK_GAP + OVERLAY_PAD;
  const frameH = Math.max(MIN_FRAME_H, Math.ceil(overlay?.kind === 'modal' ? panelBottom + MODAL_TOP : y - BLOCK_GAP + 48));

  const chrome: SvgNode[] = [
    rect(0, 0, FRAME_W, frameH, 12, { fill: C.paper, stroke: C.border }),
    line(0, TOPBAR_H, FRAME_W, TOPBAR_H, C.border, 1),
    circle(30, TOPBAR_H / 2, 7, { stroke: C.border }),
    circle(58, TOPBAR_H / 2, 7, { stroke: C.border }),
    circle(86, TOPBAR_H / 2, 7, { stroke: C.border }),
    rect(130, 12, FRAME_W - 130 - 40, 32, 16, { fill: C.fill }),
  ];
  const parts: SvgNode[] = [group(`${sid}-barra`, chrome)];

  if (overlay && panel) {
    const bottom = overlay.kind === 'modal' ? panelBottom : frameH;
    const r = 12;
    const dim = `M 0 ${TOPBAR_H} H ${FRAME_W} V ${frameH - r} A ${r} ${r} 0 0 1 ${FRAME_W - r} ${frameH} H ${r} A ${r} ${r} 0 0 1 0 ${frameH - r} Z`;
    parts.push(group(`${sid}-fondo`, [path(dim, { fill: C.dim })]));
    const closeX = panel.x + panel.w - OVERLAY_PAD - 8;
    const closeY = panelTop + OVERLAY_HEAD_H / 2;
    const tag = annotate && overlay.component ? chip(overlay.component, closeX - 8 - 16, closeY, panel.w * 0.4) : null;
    parts.push(group(`${sid}-panel`, [
      rect(panel.x, panelTop, panel.w, bottom - panelTop, 12, { fill: C.paper, stroke: C.border }),
      text(panel.x + OVERLAY_PAD, closeY, fit(screen.title, 20, panel.w - OVERLAY_PAD * 2 - 40 - (tag ? tag.w + 16 : 0), EM_BOLD), 20, { bold: true }),
      ...(tag?.nodes ?? []),
      line(closeX - 7, closeY - 7, closeX + 7, closeY + 7, C.ink, 1.8), line(closeX + 7, closeY - 7, closeX - 7, closeY + 7, C.ink, 1.8),
      line(panel.x, panelTop + OVERLAY_HEAD_H, panel.x + panel.w, panelTop + OVERLAY_HEAD_H, C.placeholder, 1),
    ]));
  }

  if (nav) {
    const menu: SvgNode[] = [line(SIDEBAR_W, TOPBAR_H, SIDEBAR_W, frameH, C.border, 1)];
    // Con anotación: la pastilla al inicio de la barra y los ítems bajan 28 px.
    if (navComponent) menu.push(...chip(navComponent, SIDEBAR_W - 16, TOPBAR_H + 20, SIDEBAR_W - 32).nodes);
    const shift = navComponent ? CHIP_LINE_H : 0;
    nav.items.forEach((item, k) => {
      const iy = TOPBAR_H + 28 + shift + k * 54;
      const on = k === nav.active;
      // Ítem activo: relleno suave y una barra de 3 px en el borde.
      if (on) menu.push(rect(16, iy, SIDEBAR_W - 32, 42, skin.r, { fill: C.fill }), rect(16, iy, 3, 42, 0, { fill: C.ink }));
      menu.push(text(32, iy + 21, fit(item, 16, SIDEBAR_W - 64, on ? EM_BOLD : EM), 16, { bold: on }));
    });
    parts.push(group(`${sid}-menu`, menu));
  }
  parts.push(...content);

  const subtitle = [screen.module, screen.purpose].filter(Boolean).join(' · ');
  const header: SvgNode[] = [text(0, 22, fit(screen.title, 28, FRAME_W, EM_BOLD), 28, { bold: true })];
  if (subtitle) header.push(text(0, 56, fit(subtitle, 15, FRAME_W), 15, { fill: C.note }));

  const node: SvgNode = group(sid, [
    group(`${sid}-titulo`, header),
    { tag: 'g', attrs: { id: `${sid}-marco`, transform: `translate(0 ${TITLE_H})` }, children: parts },
  ]);
  return { node, width: FRAME_W, height: TITLE_H + frameH };
}
