// Dibujante PURO de bocetos de pantallas: sin React y sin DOM. Produce un árbol `SvgNode` que es la
// única fuente de verdad: lo pinta `SketchSvgView` en pantalla y `serializeSvg` lo vuelca al archivo
// que se descarga (y se arrastra a Figma). El trazo a mano sale de roughjs en modo generador.
import rough from 'roughjs';
import type { Drawable } from 'roughjs/bin/core';
import { tr } from '../../../i18n/format';
import type { SketchBlock, SketchScreen } from '../../../services/sketchWireframeService';
import { blockComponent, componentTag } from './components';
import { BLOCK_GAP, FRAME_W, isWide, MIN_FRAME_H, MODAL_TOP, NARROW_W, OVERLAY_HEAD_H, OVERLAY_PAD, overlayPanel, SIDEBAR_W, SKETCH_CLEAN, TITLE_H, TOPBAR_H, type Drawing, type SketchDrawOptions, type SvgNode } from './sketchLayout';
import { drawCleanScreen } from './cleanSvg';

// Las medidas y tipos compartidos viven en `sketchLayout.ts`; se reexportan aquí para no cambiar a los consumidores.
export { BLOCK_GAP, FRAME_W, isWide, MIN_FRAME_H, NARROW_W, SIDEBAR_W, SKETCH_CLEAN, TOPBAR_H };
export type { SketchDrawOptions, SvgNode };

/**
 * Colores DEL DIBUJO del boceto (contenido del wireframe, no interfaz). Van como literales porque el
 * SVG exportado no puede depender de variables CSS ni de clases: Figma necesita valores literales.
 */
export const SKETCH_INK = {
  ink: '#1F1F1F',
  highlight: '#F7D774',
  note: '#5B5B5B',
  paper: '#FFFFFF',
  /** Fondo atenuado de las pantallas con overlay (diálogo o panel lateral). */
  dim: '#E6E6E6',
} as const;

// Sin comillas: el importador de Figma no tiene que decodificar entidades (válido en SVG/CSS).
const FONT = 'Patrick Hand, Comic Sans MS, cursive';
const OUTER = 40;
const BOARD_GAP = 120;
export const STROKE = 2.2;
const ROUGHNESS = 1.2;
const CHAR_EM = 0.5;
// Anotación del componente de la librería: tamaño del texto, alto de su línea propia y bajada del menú.
const TAG_SIZE = 14;
const TAG_LINE_H = 22;
const NAV_TAG_SIZE = 13;
const NAV_TAG_H = 24;

const round1 = (n: number) => Math.round(n * 10) / 10;

// ---------- Texto sin medir DOM ----------

function fit(text: string, size: number, maxW: number): string {
  if (text.length * size * CHAR_EM <= maxW) return text;
  const maxChars = Math.floor(maxW / (size * CHAR_EM)) - 1;
  return maxChars <= 0 ? '…' : `${text.slice(0, maxChars).trimEnd()}…`;
}

function wrap(text: string, size: number, maxW: number, maxLines: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  let overflow = false;
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (next.length * size * CHAR_EM <= maxW) {
      current = next;
      continue;
    }
    if (current) lines.push(current);
    current = word;
    if (lines.length >= maxLines) { overflow = true; break; }
  }
  if (!overflow && current) lines.push(current);
  if (lines.length > maxLines) lines.length = maxLines;
  const clipped = overflow || lines.length > maxLines;
  return lines.slice(0, maxLines).map((line, i, all) => {
    const last = i === all.length - 1;
    return fit(last && clipped ? `${line} …` : line, size, maxW);
  });
}

function textNode(x: number, centerY: number, content: string, size: number, opts: { anchor?: 'middle' | 'end'; fill?: string } = {}): SvgNode {
  return {
    tag: 'text',
    attrs: {
      x: round1(x),
      // Sin `dominant-baseline`: la línea base se calcula a partir del centro vertical.
      y: round1(centerY + size * 0.34),
      'font-family': FONT,
      'font-size': size,
      fill: opts.fill ?? SKETCH_INK.ink,
      ...(opts.anchor ? { 'text-anchor': opts.anchor } : {}),
    },
    children: [content],
  };
}

// ---------- Trazo a mano ----------

type ShapeOpts = { fill?: boolean; roughness?: number; width?: number; dash?: string };

class Pen {
  private counter = 0;
  private readonly generator = rough.generator();

  constructor(private readonly screenIndex: number) {}

  private nextSeed(): number {
    this.counter += 1;
    return (((this.screenIndex + 1) * 7919 + this.counter * 104729) % 2147483646) + 1;
  }

  private options(o: ShapeOpts) {
    return {
      seed: this.nextSeed(),
      roughness: o.roughness ?? ROUGHNESS,
      stroke: SKETCH_INK.ink,
      strokeWidth: o.width ?? STROKE,
      fixedDecimalPlaceDigits: 1,
      ...(o.fill ? { fill: SKETCH_INK.highlight, fillStyle: 'solid' } : {}),
    };
  }

  private emit(drawable: Drawable, o: ShapeOpts): SvgNode[] {
    return this.generator.toPaths(drawable).map(info => {
      const d = info.d.replace(/-?\d+\.\d+/g, value => String(round1(Number(value))));
      if (info.stroke === 'none') return { tag: 'path', attrs: { d, fill: info.fill ?? 'none', stroke: 'none' } } as SvgNode;
      return {
        tag: 'path',
        attrs: {
          d,
          fill: 'none',
          stroke: info.stroke,
          'stroke-width': info.strokeWidth,
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round',
          ...(o.dash ? { 'stroke-dasharray': o.dash } : {}),
        },
      } as SvgNode;
    });
  }

  rect(x: number, y: number, w: number, h: number, o: ShapeOpts = {}) {
    return this.emit(this.generator.rectangle(x, y, w, h, this.options(o)), o);
  }

  rrect(x: number, y: number, w: number, h: number, r: number, o: ShapeOpts = {}) {
    const k = Math.min(r, h / 2, w / 2);
    const d = `M ${x + k} ${y} H ${x + w - k} A ${k} ${k} 0 0 1 ${x + w} ${y + k} V ${y + h - k} A ${k} ${k} 0 0 1 ${x + w - k} ${y + h} H ${x + k} A ${k} ${k} 0 0 1 ${x} ${y + h - k} V ${y + k} A ${k} ${k} 0 0 1 ${x + k} ${y} Z`;
    return this.emit(this.generator.path(d, this.options(o)), o);
  }

  line(x1: number, y1: number, x2: number, y2: number, o: ShapeOpts = {}) {
    return this.emit(this.generator.line(x1, y1, x2, y2, this.options(o)), o);
  }

  circle(cx: number, cy: number, diameter: number, o: ShapeOpts = {}) {
    return this.emit(this.generator.circle(cx, cy, diameter, this.options(o)), o);
  }

  poly(points: Array<[number, number]>, o: ShapeOpts = {}) {
    return this.emit(this.generator.linearPath(points, this.options(o)), o);
  }

  curve(points: Array<[number, number]>, o: ShapeOpts = {}) {
    return this.emit(this.generator.curve(points, this.options(o)), o);
  }

  /** Línea ondulada que simula texto o datos. */
  scribble(x: number, cy: number, w: number, o: ShapeOpts = {}) {
    const width = Math.max(12, w);
    const steps = Math.max(2, Math.round(width / 38));
    const points: Array<[number, number]> = [];
    for (let i = 0; i <= steps; i += 1) points.push([x + (width * i) / steps, cy + (i % 2 === 0 ? -2.2 : 2.2)]);
    return this.curve(points, { roughness: 0.8, width: 1.8, ...o });
  }
}

const group = (id: string, children: SvgNode[]): SvgNode => ({ tag: 'g', attrs: { id }, children });

// ---------- Bloques ----------

type Drawn = { nodes: SvgNode[]; h: number };

function drawHeading(pen: Pen, text: string, x: number, y: number, w: number): Drawn {
  const shown = fit(text, 30, w);
  const underline = Math.min(w, Math.max(80, shown.length * 30 * CHAR_EM));
  return {
    nodes: [textNode(x, y + 18, shown, 30), ...pen.line(x, y + 42, x + underline, y + 44, { roughness: 1.8 })],
    h: 52,
  };
}

function drawText(pen: Pen, lines: number, x: number, y: number, w: number): Drawn {
  const ratios = [1, 0.9, 0.96, 0.55];
  const nodes: SvgNode[] = [];
  for (let i = 0; i < lines; i += 1) {
    const ratio = i === lines - 1 && lines > 1 ? 0.55 : ratios[i % 3];
    nodes.push(...pen.scribble(x, y + 12 + i * 26, w * ratio));
  }
  return { nodes, h: lines * 26 + 6 };
}

function drawField(pen: Pen, block: Extract<SketchBlock, { type: 'field' }>, x: number, y: number, w: number, component?: string): Drawn {
  const isMark = block.kind === 'checkbox' || block.kind === 'radio';
  // La anotación va a la derecha, en la línea de la etiqueta, y ocupa como mucho el 60 % del campo; la etiqueta cede el resto.
  const tag = component ? fit(componentTag(component), TAG_SIZE, w * 0.6) : '';
  const tagW = tag.length * TAG_SIZE * CHAR_EM;
  const label = fit(`${block.label}${block.required ? ' *' : ''}`, 17, (isMark ? w - 40 : w) - (tag ? tagW + 12 : 0));
  const annotation = (cy: number): SvgNode[] => (tag ? [textNode(x + w, cy, tag, TAG_SIZE, { anchor: 'end', fill: SKETCH_INK.note })] : []);
  if (isMark) {
    const shape = block.kind === 'checkbox' ? pen.rect(x, y + 4, 22, 22, { roughness: 0.8 }) : pen.circle(x + 11, y + 15, 22, { roughness: 0.8 });
    return { nodes: [...shape, textNode(x + 36, y + 15, label, 17), ...annotation(y + 15)], h: 30 };
  }
  const nodes: SvgNode[] = [textNode(x, y + 10, label, 17), ...annotation(y + 10)];
  const top = y + 26;
  const boxH = block.kind === 'textarea' ? 104 : block.kind === 'file' ? 68 : 44;
  nodes.push(...pen.rect(x, top, w, boxH, block.kind === 'file' ? { dash: '9 7' } : {}));
  const cy = top + boxH / 2;
  if (block.kind === 'select') {
    nodes.push(...pen.poly([[x + w - 36, cy - 4], [x + w - 26, cy + 5], [x + w - 16, cy - 4]], { roughness: 0.6 }));
  } else if (block.kind === 'date') {
    const ix = x + w - 40;
    nodes.push(...pen.rect(ix, cy - 10, 22, 20, { roughness: 0.6, width: 1.8 }), ...pen.line(ix, cy - 3, ix + 22, cy - 3, { roughness: 0.4, width: 1.8 }),
      ...pen.line(ix + 6, cy - 14, ix + 6, cy - 8, { roughness: 0.4, width: 1.8 }), ...pen.line(ix + 16, cy - 14, ix + 16, cy - 8, { roughness: 0.4, width: 1.8 }));
  } else if (block.kind === 'file') {
    const mx = x + w / 2;
    nodes.push(...pen.poly([[mx, cy + 10], [mx, cy - 10]], { roughness: 0.5 }), ...pen.poly([[mx - 8, cy - 2], [mx, cy - 11], [mx + 8, cy - 2]], { roughness: 0.5 }));
  } else {
    nodes.push(...pen.scribble(x + 16, cy, Math.min(w * 0.35, 160), { width: 1.4 }));
  }
  return { nodes, h: 26 + boxH };
}

function drawButtons(pen: Pen, items: Array<{ label: string; primary?: boolean }>, x: number, y: number, w: number): Drawn {
  const nodes: SvgNode[] = [];
  let cx = x;
  let row = 0;
  for (const item of items) {
    const bw = Math.min(w, Math.min(220, Math.max(110, item.label.length * 18 * CHAR_EM + 48)));
    if (cx > x && cx + bw > x + w) { cx = x; row += 1; }
    const by = y + row * 58;
    nodes.push(...pen.rrect(cx, by, bw, 44, 10, item.primary ? { fill: true } : {}), textNode(cx + bw / 2, by + 22, fit(item.label, 18, bw - 24), 18, { anchor: 'middle' }));
    cx += bw + 16;
  }
  return { nodes, h: row * 58 + 44 };
}

/** Fila `‹ 1 2 3 ›` a la derecha, bajo la tabla; el 1 va recuadrado. */
function drawPagination(pen: Pen, x: number, y: number, w: number): SvgNode[] {
  const slot = 28;
  const gap = 4;
  const px = x + w - (5 * slot + 4 * gap);
  const nodes: SvgNode[] = [];
  ['‹', '1', '2', '3', '›'].forEach((label, i) => {
    const sx = px + i * (slot + gap);
    if (label === '1') nodes.push(...pen.rect(sx, y, slot, slot, { roughness: 0.6, width: 1.8 }));
    nodes.push(textNode(sx + slot / 2, y + slot / 2, label, 16, { anchor: 'middle' }));
  });
  return nodes;
}

function drawTable(pen: Pen, block: Extract<SketchBlock, { type: 'table' }>, x: number, y: number, w: number): Drawn {
  const cols = block.columns.length;
  const cw = w / cols;
  const headerH = 44;
  const rowH = 40;
  const h = headerH + block.rows * rowH;
  const nodes: SvgNode[] = [...pen.rect(x, y, w, h), ...pen.line(x, y + headerH, x + w, y + headerH, { roughness: 0.9, width: 2.6 })];
  for (let c = 1; c < cols; c += 1) nodes.push(...pen.line(x + c * cw, y, x + c * cw, y + h, { roughness: 0.7, width: 1.4 }));
  block.columns.forEach((name, c) => nodes.push(textNode(x + c * cw + 12, y + headerH / 2, fit(name, 17, cw - 24), 17)));
  for (let r = 0; r < block.rows; r += 1) {
    const ry = y + headerH + r * rowH;
    if (r > 0) nodes.push(...pen.line(x, ry, x + w, ry, { roughness: 0.7, width: 1.4 }));
    for (let c = 0; c < cols; c += 1) nodes.push(...pen.scribble(x + c * cw + 12, ry + rowH / 2, cw * (0.35 + ((r * 3 + c * 5) % 4) * 0.12), { width: 1.5 }));
  }
  // La paginación solo sale con `pagination: true` del contrato: las versiones ya generadas no cambian.
  if (block.pagination === true) return { nodes: [...nodes, ...drawPagination(pen, x, y + h + 12, w)], h: h + 12 + 28 };
  return { nodes, h };
}

function drawList(pen: Pen, items: string[], x: number, y: number, w: number): Drawn {
  const rowH = 48;
  const nodes: SvgNode[] = [...pen.rect(x, y, w, items.length * rowH)];
  items.forEach((item, i) => {
    const ry = y + i * rowH;
    if (i > 0) nodes.push(...pen.line(x, ry, x + w, ry, { roughness: 0.7, width: 1.4 }));
    nodes.push(...pen.rect(x + 14, ry + rowH / 2 - 9, 18, 18, { roughness: 0.6, width: 1.8 }), textNode(x + 46, ry + rowH / 2, fit(item, 18, w - 46 - 48), 18),
      ...pen.poly([[x + w - 30, ry + rowH / 2 - 7], [x + w - 22, ry + rowH / 2], [x + w - 30, ry + rowH / 2 + 7]], { roughness: 0.5 }));
  });
  return { nodes, h: items.length * rowH };
}

function drawCards(pen: Pen, items: string[], x: number, y: number, w: number): Drawn {
  const gap = 20;
  const perRow = Math.max(1, Math.min(items.length, Math.floor((w + gap) / (160 + gap))));
  const cw = (w - gap * (perRow - 1)) / perRow;
  const cardH = 150;
  const nodes: SvgNode[] = [];
  items.forEach((item, i) => {
    const cx = x + (i % perRow) * (cw + gap);
    const cy = y + Math.floor(i / perRow) * (cardH + gap);
    nodes.push(...pen.rect(cx, cy, cw, cardH), ...pen.rect(cx + 10, cy + 10, cw - 20, 92, { roughness: 0.9, width: 1.8 }),
      ...pen.line(cx + 10, cy + 10, cx + cw - 10, cy + 102, { roughness: 0.9, width: 1.4 }), ...pen.line(cx + cw - 10, cy + 10, cx + 10, cy + 102, { roughness: 0.9, width: 1.4 }),
      textNode(cx + 12, cy + 126, fit(item, 17, cw - 24), 17));
  });
  const rows = Math.ceil(items.length / perRow);
  return { nodes, h: rows * cardH + (rows - 1) * gap };
}

function drawTabs(pen: Pen, block: Extract<SketchBlock, { type: 'tabs' }>, x: number, y: number, w: number): Drawn {
  const natural = block.items.map(item => Math.min(200, Math.max(90, item.length * 17 * CHAR_EM + 40)));
  const total = natural.reduce((sum, n) => sum + n, 0) + (natural.length - 1) * 8;
  const scale = total > w ? (w - (natural.length - 1) * 8) / (total - (natural.length - 1) * 8) : 1;
  const nodes: SvgNode[] = [...pen.line(x, y + 44, x + w, y + 44, { roughness: 0.9 })];
  let cx = x;
  block.items.forEach((item, i) => {
    const tw = natural[i] * scale;
    nodes.push(...pen.rect(cx, y, tw, 44, i === block.active ? { fill: true } : {}), textNode(cx + tw / 2, y + 22, fit(item, 17, tw - 16), 17, { anchor: 'middle' }));
    cx += tw + 8;
  });
  return { nodes, h: 44 };
}

function drawSearch(pen: Pen, placeholder: string | undefined, x: number, y: number, w: number): Drawn {
  const bw = Math.min(w, 520);
  const nodes: SvgNode[] = [...pen.rrect(x, y, bw, 44, 22), ...pen.circle(x + 28, y + 20, 14, { roughness: 0.6, width: 1.8 }), ...pen.line(x + 33, y + 25, x + 40, y + 32, { roughness: 0.4, width: 1.8 })];
  if (placeholder) nodes.push(textNode(x + 56, y + 22, fit(placeholder, 17, bw - 56 - 20), 17, { fill: SKETCH_INK.note }));
  return { nodes, h: 44 };
}

function drawAlert(pen: Pen, text: string, x: number, y: number, w: number): Drawn {
  const lines = wrap(text, 17, w - 76, 2);
  const h = 28 + lines.length * 24;
  const nodes: SvgNode[] = [...pen.rrect(x, y, w, h, 10), ...pen.circle(x + 30, y + h / 2, 28, { roughness: 0.7, width: 1.8 }), textNode(x + 30, y + h / 2, '!', 20, { anchor: 'middle' })];
  lines.forEach((line, i) => nodes.push(textNode(x + 58, y + 14 + 12 + i * 24, line, 17)));
  return { nodes, h };
}

function drawNote(pen: Pen, text: string, x: number, y: number, w: number): Drawn {
  const lines = wrap(text, 16, w - 36, 2);
  const nodes: SvgNode[] = [...pen.poly([[x + 2, y + 6], [x + 2, y + 18], [x + 18, y + 18]], { roughness: 0.6, width: 1.8 }), ...pen.poly([[x + 12, y + 12], [x + 19, y + 18], [x + 12, y + 24]], { roughness: 0.5, width: 1.8 })];
  lines.forEach((line, i) => nodes.push(textNode(x + 32, y + 14 + i * 22, line, 16, { fill: SKETCH_INK.note })));
  return { nodes, h: lines.length * 22 + 8 };
}

function drawBreadcrumb(items: string[], x: number, y: number, w: number): Drawn {
  const sepW = 24;
  const budget = Math.max(24, (w - sepW * (items.length - 1)) / items.length);
  const nodes: SvgNode[] = [];
  let cx = x;
  items.forEach((item, i) => {
    const last = i === items.length - 1;
    const shown = fit(item, 16, budget);
    nodes.push(textNode(cx, y + 12, shown, 16, { fill: last ? SKETCH_INK.ink : SKETCH_INK.note }));
    cx += shown.length * 16 * CHAR_EM;
    if (!last) { nodes.push(textNode(cx + sepW / 2, y + 12, '/', 16, { anchor: 'middle', fill: SKETCH_INK.note })); cx += sepW; }
  });
  return { nodes, h: 28 };
}

function drawSteps(pen: Pen, items: string[], active: number, x: number, y: number, w: number): Drawn {
  const sw = w / items.length;
  const nodes: SvgNode[] = [];
  items.forEach((_, i) => { if (i < items.length - 1) nodes.push(...pen.line(x + sw * (i + 0.5) + 17, y + 14, x + sw * (i + 1.5) - 17, y + 14, { roughness: 0.6, width: 1.8 })); });
  items.forEach((item, i) => {
    const cx = x + sw * (i + 0.5);
    nodes.push(...pen.circle(cx, y + 14, 28, i === active ? { fill: true, roughness: 0.6, width: 1.8 } : { roughness: 0.6, width: 1.8 }),
      textNode(cx, y + 14, String(i + 1), 15, { anchor: 'middle' }), textNode(cx, y + 46, fit(item, 15, sw - 8), 15, { anchor: 'middle' }));
  });
  return { nodes, h: 62 };
}

function drawStats(pen: Pen, items: string[], x: number, y: number, w: number): Drawn {
  const gap = 20;
  const perRow = Math.max(1, Math.min(items.length, Math.floor((w + gap) / (160 + gap))));
  const cw = (w - gap * (perRow - 1)) / perRow;
  const cardH = 110;
  const nodes: SvgNode[] = [];
  items.forEach((item, i) => {
    const cx = x + (i % perRow) * (cw + gap);
    const cy = y + Math.floor(i / perRow) * (cardH + gap);
    nodes.push(...pen.rect(cx, cy, cw, cardH), textNode(cx + 14, cy + 24, fit(item, 15, cw - 28), 15, { fill: SKETCH_INK.note }),
      ...pen.scribble(cx + 14, cy + 62, Math.min(cw * 0.5, 120), { width: 5 }), ...pen.scribble(cx + 14, cy + 92, Math.min(cw * 0.3, 70), { width: 1.8 }));
  });
  const rows = Math.ceil(items.length / perRow);
  return { nodes, h: rows * cardH + (rows - 1) * gap };
}

const BLOCK_SLUG: Record<SketchBlock['type'], string> = {
  heading: 'titulo', text: 'texto', field: 'campo', buttons: 'botones', table: 'tabla', list: 'lista',
  cards: 'tarjetas', tabs: 'pestanas', search: 'busqueda', alert: 'aviso', note: 'nota',
  breadcrumb: 'migas', steps: 'pasos', stats: 'cifras',
};

/** Los bloques que no son campo llevan la anotación en una línea propia encima y el bloque baja 22 px. */
function drawBlock(pen: Pen, block: SketchBlock, x: number, y: number, w: number, component?: string): Drawn {
  if (component && block.type !== 'field') {
    const drawn = drawBlockBody(pen, block, x, y + TAG_LINE_H, w);
    return { nodes: [textNode(x, y + 9, fit(componentTag(component), TAG_SIZE, w), TAG_SIZE, { fill: SKETCH_INK.note }), ...drawn.nodes], h: drawn.h + TAG_LINE_H };
  }
  return drawBlockBody(pen, block, x, y, w, component);
}

function drawBlockBody(pen: Pen, block: SketchBlock, x: number, y: number, w: number, component?: string): Drawn {
  switch (block.type) {
    case 'heading': return drawHeading(pen, block.text, x, y, w);
    case 'text': return drawText(pen, block.lines, x, y, w);
    case 'field': return drawField(pen, block, x, y, w, component);
    case 'buttons': return drawButtons(pen, block.items, x, y, w);
    case 'table': return drawTable(pen, block, x, y, w);
    case 'list': return drawList(pen, block.items, x, y, w);
    case 'cards': return drawCards(pen, block.items, x, y, w);
    case 'tabs': return drawTabs(pen, block, x, y, w);
    case 'search': return drawSearch(pen, block.placeholder, x, y, w);
    case 'alert': return drawAlert(pen, block.text, x, y, w);
    case 'note': return drawNote(pen, block.text, x, y, w);
    case 'breadcrumb': return drawBreadcrumb(block.items, x, y, w);
    case 'steps': return drawSteps(pen, block.items, block.active, x, y, w);
    case 'stats': return drawStats(pen, block.items, x, y, w);
  }
}

// ---------- Pantalla ----------

function drawScreen(screen: SketchScreen, index: number, options: SketchDrawOptions = {}): Drawing {
  // Estilo de la librería: dibujo limpio y determinista, sin roughjs. Sin él, todo sigue igual que siempre.
  if (options.style === 'library') return drawCleanScreen(screen, index, options);
  const pen = new Pen(index);
  const annotate = options.annotations !== false;
  const componentOf = (block: SketchBlock) => (annotate ? blockComponent(block) : undefined);
  const sid = `s${index + 1}`;
  // Una pantalla con overlay (diálogo o panel lateral) no dibuja el menú lateral aunque traiga `nav`.
  const overlay = screen.overlay;
  const nav = overlay ? undefined : screen.nav;
  const navComponent = annotate ? nav?.component : undefined;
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
      const left1 = drawField(pen, block, contentX, y, colW, componentOf(block));
      const right1 = pair ? drawField(pen, pair, contentX + colW + colGap, y, colW, componentOf(pair)) : null;
      n += 1;
      content.push(group(`${sid}-bloque-${n}-${BLOCK_SLUG.field}`, left1.nodes));
      if (pair && right1) { n += 1; content.push(group(`${sid}-bloque-${n}-${BLOCK_SLUG.field}`, right1.nodes)); }
      y += Math.max(left1.h, right1?.h ?? 0) + 22;
      i += pair ? 2 : 1;
      continue;
    }
    const drawn = drawBlock(pen, block, contentX, y, contentW, componentOf(block));
    n += 1;
    content.push(group(`${sid}-bloque-${n}-${BLOCK_SLUG[block.type]}`, drawn.nodes));
    y += drawn.h + (block.type === 'field' ? 22 : BLOCK_GAP);
    i += 1;
  }
  // Diálogo: el marco llega 56 px más abajo que el panel. Panel lateral y pantallas normales: 48 px bajo el último bloque.
  const panelBottom = y - BLOCK_GAP + OVERLAY_PAD;
  const frameH = Math.max(MIN_FRAME_H, Math.ceil(overlay?.kind === 'modal' ? panelBottom + MODAL_TOP : y - BLOCK_GAP + 48));

  const chrome: SvgNode[] = [
    ...pen.rrect(0, 0, FRAME_W, frameH, 14),
    ...pen.line(0, TOPBAR_H, FRAME_W, TOPBAR_H, { roughness: 0.9 }),
    ...pen.circle(30, TOPBAR_H / 2, 14, { roughness: 0.6, width: 1.8 }),
    ...pen.circle(58, TOPBAR_H / 2, 14, { roughness: 0.6, width: 1.8 }),
    ...pen.circle(86, TOPBAR_H / 2, 14, { roughness: 0.6, width: 1.8 }),
    ...pen.rrect(130, 12, FRAME_W - 130 - 40, 32, 16, { roughness: 0.8, width: 1.8 }),
  ];
  const parts: SvgNode[] = [group(`${sid}-barra`, chrome)];

  if (overlay && panel) {
    const bottom = overlay.kind === 'modal' ? panelBottom : frameH;
    const r = 14;
    const dim = `M 0 ${TOPBAR_H} H ${FRAME_W} V ${frameH - r} A ${r} ${r} 0 0 1 ${FRAME_W - r} ${frameH} H ${r} A ${r} ${r} 0 0 1 0 ${frameH - r} Z`;
    parts.push(group(`${sid}-fondo`, [{ tag: 'path', attrs: { d: dim, fill: SKETCH_INK.dim, stroke: 'none' } }]));
    const closeX = panel.x + panel.w - OVERLAY_PAD - 8;
    const closeY = panelTop + OVERLAY_HEAD_H / 2;
    const tag = annotate && overlay.component ? fit(componentTag(overlay.component), TAG_SIZE, panel.w * 0.4) : '';
    const tagW = tag.length * TAG_SIZE * CHAR_EM;
    const head: SvgNode[] = [
      { tag: 'rect', attrs: { x: panel.x, y: panelTop, width: panel.w, height: bottom - panelTop, rx: 12, fill: SKETCH_INK.paper, stroke: 'none' } },
      ...pen.rrect(panel.x, panelTop, panel.w, bottom - panelTop, 12),
      textNode(panel.x + OVERLAY_PAD, closeY, fit(screen.title, 20, panel.w - OVERLAY_PAD * 2 - 40 - (tag ? tagW + 16 : 0)), 20),
      ...pen.line(closeX - 8, closeY - 8, closeX + 8, closeY + 8, { roughness: 0.5, width: 1.8 }),
      ...pen.line(closeX + 8, closeY - 8, closeX - 8, closeY + 8, { roughness: 0.5, width: 1.8 }),
      ...pen.line(panel.x, panelTop + OVERLAY_HEAD_H, panel.x + panel.w, panelTop + OVERLAY_HEAD_H, { roughness: 0.7, width: 1.4 }),
    ];
    if (tag) head.push(textNode(closeX - 8 - 16, closeY, tag, TAG_SIZE, { anchor: 'end', fill: SKETCH_INK.note }));
    parts.push(group(`${sid}-panel`, head));
  }

  if (nav) {
    const menu: SvgNode[] = [...pen.line(SIDEBAR_W, TOPBAR_H, SIDEBAR_W, frameH, { roughness: 0.9 })];
    // Con anotación: una línea al inicio de la barra y los ítems bajan 24 px.
    if (navComponent) menu.push(textNode(16, TOPBAR_H + 20, fit(componentTag(navComponent), NAV_TAG_SIZE, SIDEBAR_W - 32), NAV_TAG_SIZE, { fill: SKETCH_INK.note }));
    const navShift = navComponent ? NAV_TAG_H : 0;
    nav.items.forEach((item, k) => {
      const iy = TOPBAR_H + 28 + navShift + k * 54;
      if (k === nav.active) menu.push(...pen.rect(16, iy, SIDEBAR_W - 32, 42, { fill: true }));
      menu.push(textNode(32, iy + 21, fit(item, 18, SIDEBAR_W - 64), 18));
    });
    parts.push(group(`${sid}-menu`, menu));
  }
  parts.push(...content);

  const subtitle = [screen.module, screen.purpose].filter(Boolean).join(' · ');
  const header: SvgNode[] = [textNode(0, 24, fit(screen.title.toUpperCase(), 34, FRAME_W), 34)];
  if (subtitle) header.push(textNode(0, 56, fit(subtitle, 16, FRAME_W), 16, { fill: SKETCH_INK.note }));

  const node: SvgNode = group(sid, [
    group(`${sid}-titulo`, header),
    { tag: 'g', attrs: { id: `${sid}-marco`, transform: `translate(0 ${TITLE_H})` }, children: parts },
  ]);
  return { node, width: FRAME_W, height: TITLE_H + frameH };
}

const paper = (width: number, height: number): SvgNode => ({
  tag: 'rect',
  attrs: { x: 0, y: 0, width, height, fill: SKETCH_INK.paper },
});

const rootAttrs = (width: number, height: number) => ({
  xmlns: 'http://www.w3.org/2000/svg',
  viewBox: `0 0 ${width} ${height}`,
  width,
  height,
});

export function buildScreenSvg(screen: SketchScreen, index: number, options?: SketchDrawOptions): SvgNode {
  const drawing = drawScreen(screen, index, options);
  const width = drawing.width + OUTER * 2;
  const height = drawing.height + OUTER * 2;
  return {
    tag: 'svg',
    attrs: rootAttrs(width, height),
    children: [
      { tag: 'title', attrs: {}, children: [screen.title] },
      paper(width, height),
      { tag: 'g', attrs: { id: 'boceto', transform: `translate(${OUTER} ${OUTER})` }, children: [drawing.node] },
    ],
  };
}

export function buildBoardSvg(screens: SketchScreen[], options?: SketchDrawOptions): SvgNode {
  const drawings = screens.map((screen, index) => drawScreen(screen, index, options));
  const width = OUTER * 2 + drawings.length * FRAME_W + Math.max(0, drawings.length - 1) * BOARD_GAP;
  const height = OUTER * 2 + Math.max(TITLE_H + MIN_FRAME_H, ...drawings.map(d => d.height));
  return {
    tag: 'svg',
    attrs: rootAttrs(width, height),
    children: [
      { tag: 'title', attrs: {}, children: [tr('project.about.sketch.title')] },
      paper(width, height),
      ...drawings.map((drawing, k): SvgNode => ({
        tag: 'g',
        attrs: { id: `pantalla-${k + 1}`, transform: `translate(${OUTER + k * (FRAME_W + BOARD_GAP)} ${OUTER})` },
        children: [drawing.node],
      })),
    ],
  };
}

// ---------- Serialización ----------

// eslint-disable-next-line no-control-regex
const XML_INVALID = /[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g;

const escapeText = (value: string) => value.replace(XML_INVALID, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escapeAttr = (value: string) => escapeText(value).replace(/"/g, '&quot;').replace(/'/g, '&#39;');

export function serializeSvg(node: SvgNode): string {
  const attrs = Object.entries(node.attrs).map(([key, value]) => ` ${key}="${escapeAttr(String(value))}"`).join('');
  const children = node.children ?? [];
  if (!children.length) return `<${node.tag}${attrs}/>`;
  const onlyText = children.every(child => typeof child === 'string');
  const inner = children.map(child => (typeof child === 'string' ? escapeText(child) : serializeSvg(child))).join(onlyText ? '' : '\n');
  return onlyText ? `<${node.tag}${attrs}>${inner}</${node.tag}>` : `<${node.tag}${attrs}>\n${inner}\n</${node.tag}>`;
}
