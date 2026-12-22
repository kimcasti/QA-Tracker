// Exportador PURO (sin React ni DOM) de los bocetos a marcos con Auto Layout para el plugin de Figma
// «QA Tracker · Bocetos». Reutiliza las medidas y colores de `sketchSvg.ts`, pero no recorta los textos:
// en Figma se ajustan solos. El plugin (`figma-plugin/`) valida este mismo contrato antes de crear nada.
//
// Dos estilos con la misma estructura, gobernados por un tema (`Theme`):
// - a mano alzada (por defecto): como siempre, `version: 1`, amarillo y garabatos;
// - «librería» (`style: 'library'`): líneas limpias y la paleta de `SKETCH_CLEAN`, como `cleanSvg.ts`; `version: 2` y
//   `font: 'sans'` (el plugin carga Inter en lugar de Patrick Hand). Las pieles por librería vienen de `sketchLayout.ts`.
import { tr } from '../../../i18n/format';
import type { SketchBlock, SketchScreen } from '../../../services/sketchWireframeService';
import { BLOCK_GAP, FRAME_W, isWide, MIN_FRAME_H, NARROW_W, SIDEBAR_W, SKETCH_INK, STROKE, TOPBAR_H, type SketchDrawOptions } from './sketchSvg';
import { blockComponent, blockVariants, componentTag } from './components';
import { OVERLAY_HEAD_H, OVERLAY_PAD, overlayPanel, SKETCH_CLEAN as C, skinFor, type Skin } from './sketchLayout';

export type FigmaSize = number | 'fill' | 'hug';
export type FigmaSide = 'top' | 'right' | 'bottom' | 'left';
export type FigmaFrame = {
  type: 'frame'; name: string; direction: 'row' | 'column'; width: FigmaSize; height: FigmaSize;
  gap?: number; crossGap?: number; wrap?: boolean; padding?: [number, number, number, number];
  align?: 'start' | 'center' | 'end'; justify?: 'start' | 'center' | 'end' | 'between';
  minWidth?: number; maxWidth?: number; minHeight?: number;
  fill?: string; stroke?: { color: string; width: number; sides?: FigmaSide[]; dash?: [number, number] };
  radius?: number; children: FigmaNode[];
};
/** `weight` solo se emite en el estilo de la librería (el plugin lo ignora en `font: 'hand'`). */
export type FigmaText = { type: 'text'; name: string; text: string; size: number; color: string; width: 'fill' | 'hug'; align?: 'left' | 'center'; weight?: 'bold' };
export type FigmaIcon = { type: 'svg'; name: string; svg: string; width: number; height: number };
export type FigmaNode = FigmaFrame | FigmaText | FigmaIcon;
/** Versión 1 = a mano alzada (sin `font`); versión 2 = estilo de la librería, con `font: 'sans'`. */
export type FigmaPayload = { kind: 'qa-tracker/figma-wireframes'; version: 1 | 2; project: string; font?: 'sans'; screens: FigmaFrame[] };

const { ink: INK, highlight: YELLOW, note: NOTE, paper: PAPER, dim: DIM } = SKETCH_INK;
const WINDOW_RADIUS = 14;
const BODY_MIN_H = MIN_FRAME_H - TOPBAR_H;
const FIELD_GAP = 22;
const COLUMN_GAP = 32;

// Nombres de capa de Figma: etiquetas de la interfaz, en el idioma activo. El contenido de ejemplo
// del boceto (textos de usuario, garabatos) no pasa por aquí.
const n = (key: string, vars?: Record<string, string | number>) => tr(`project.about.figma.${key}`, vars);

const round1 = (n: number) => Math.round(n * 10) / 10;
const label = (value: string) => value.replace(/\s+/g, ' ').trim().slice(0, 80);

// ---------- Tema ----------

type Theme = { clean: boolean; skin: Skin; ink: string; border: string; note: string; edge: number };

const HAND: Theme = { clean: false, skin: skinFor(), ink: INK, border: INK, note: NOTE, edge: STROKE };
const themeFor = (options: SketchDrawOptions): Theme =>
  options.style === 'library' ? { clean: true, skin: skinFor(options.library), ink: C.ink, border: C.border, note: C.note, edge: 1.5 } : HAND;

// ---------- Piezas ----------

type FrameOpts = Partial<Omit<FigmaFrame, 'type' | 'name' | 'direction' | 'width' | 'height' | 'children'>>;

const frame = (name: string, direction: 'row' | 'column', width: FigmaSize, height: FigmaSize, opts: FrameOpts = {}, children: FigmaNode[] = []): FigmaFrame =>
  ({ type: 'frame', name: label(name), direction, width, height, ...opts, children });

/** Borde. A mano alzada: tinta y el grosor pedido; en limpio: gris `border`, 1 para filetes finos (≤ 1.4) y 1.5 para el resto. */
const line = (t: Theme, width = t.edge, sides?: FigmaSide[], dash?: [number, number], color?: string): NonNullable<FigmaFrame['stroke']> =>
  ({ color: color ?? t.border, width: t.clean ? (width <= 1.4 ? 1 : 1.5) : width, ...(sides ? { sides } : {}), ...(dash ? { dash } : {}) });

/** Un texto. `bold` solo cuenta en limpio (a mano alzada el plugin tiene una sola fuente). */
const text = (t: Theme, name: string, content: string, size: number, color: string = t.ink, width: 'fill' | 'hug' = 'fill', align?: 'left' | 'center', bold = false): FigmaText =>
  ({ type: 'text', name: label(name), text: content, size, color, width, ...(align ? { align } : {}), ...(t.clean && bold ? { weight: 'bold' as const } : {}) });

// Iconos: SVG literales con números propios; ningún texto de usuario entra aquí.
const icon = (name: string, width: number, height: number, body: string, color: string, strokeWidth = 1.8): FigmaIcon => ({
  type: 'svg', name, width, height,
  svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" fill="none" stroke="${color}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`,
});
/** Trazo de los iconos: 1.8 a mano alzada y 1.5 en limpio. */
const sw = (t: Theme) => (t.clean ? 1.5 : 1.8);

/** Línea ondulada que simula texto o datos (equivale al garabato del SVG, sin trazo a mano). */
function scribble(t: Theme, name: string, width: number, height = 8, strokeWidth = 1.6): FigmaIcon {
  const w = Math.max(12, Math.round(width));
  const steps = Math.max(2, Math.round(w / 38));
  const seg = w / steps;
  const mid = height / 2;
  const amp = Math.min(2.2, mid - strokeWidth);
  let d = `M0 ${mid}`;
  for (let i = 0; i < steps; i += 1) d += ` Q${round1(seg * i + seg / 2)} ${round1(mid + (i % 2 === 0 ? -amp * 2 : amp * 2))} ${round1(seg * (i + 1))} ${mid}`;
  return icon(name, w, height, `<path d="${d}"/>`, t.ink, strokeWidth);
}

/**
 * Relleno que simula texto o datos. A mano alzada: el garabato de siempre. En limpio: una barra redondeada `placeholder`
 * (como `bar()` de cleanSvg); `barH` y `barR` fijan su alto y su radio (por defecto 8 y alto/2).
 */
function filler(t: Theme, name: string, width: number, height = 8, strokeWidth = 1.6, barH = 8, barR = barH / 2): FigmaNode {
  if (!t.clean) return scribble(t, name, width, height, strokeWidth);
  return frame(name, 'row', Math.max(12, Math.round(width)), barH, { fill: C.placeholder, radius: barR });
}

const chevron = (t: Theme) => icon(n('icon_dropdown'), 14, 10, '<path d="M1 2L7 8L13 2"/>', t.ink, sw(t));
const calendar = (t: Theme) => icon(n('icon_calendar'), 22, 20, '<rect x="1" y="3" width="20" height="16"/><path d="M1 8H21M6 1V5M16 1V5"/>', t.border, sw(t));
const upload = (t: Theme) => icon(n('icon_upload'), 20, 24, '<path d="M10 21V6M4 12L10 5L16 12"/>', t.border, sw(t));
const magnifier = (t: Theme, color: string = t.ink) => icon(n('icon_search'), 20, 20, '<circle cx="8" cy="8" r="6"/><path d="M13 13L19 19"/>', color, sw(t));
const chevronRight = (t: Theme) => icon(n('icon_arrow'), 10, 16, '<path d="M2 2L8 8L2 14"/>', t.border, sw(t));
const noteArrow = (t: Theme) => icon(n('icon_note'), 20, 24, '<path d="M3 4V14H17M12 9L17 14L12 19"/>', t.note, sw(t));
const underline = (width: number) => icon(n('underline'), width, 6, `<path d="M1 2.5L${width - 1} 3.5"/>`, INK, STROKE);
const cross = (width: number, height: number) => icon(n('cross'), width, height, `<path d="M1 1L${width - 1} ${height - 1}M${width - 1} 1L1 ${height - 1}"/>`, INK, 1.4);
const eye = (t: Theme) => icon(n('icon_eye'), 22, 14, '<path d="M1 7Q11 -2 21 7Q11 16 1 7Z"/><circle cx="11" cy="7" r="2.5"/>', t.border, sw(t));
const arrowRight = (t: Theme) => icon(n('icon_arrow_right'), 18, 10, '<path d="M1 5H17M13 1L17 5L13 9"/>', t.border, sw(t));
const mountain = (t: Theme, width: number, height: number) => icon(n('image'), width, height, `<path d="M${width / 2 - 16} ${height / 2 + 10}L${width / 2 - 5} ${height / 2 - 6}L${width / 2 + 3} ${height / 2 + 4}L${width / 2 + 9} ${height / 2 - 2}L${width / 2 + 16} ${height / 2 + 10}Z"/>`, t.border, sw(t));
const closeIcon = (t: Theme) => icon(n('icon_close'), 14, 14, '<path d="M1 1L13 13M13 1L1 13"/>', t.ink, sw(t));

// ---------- Bloques ----------

type Field = Extract<SketchBlock, { type: 'field' }>;

// Anotación del componente de la librería. A mano alzada: el texto `[Nombre]` (mismo tamaño y color que en el SVG).
// En limpio: la pastilla de cleanSvg (`chipBg` / `chipText`), con la fuente sans (el plugin no tiene monoespaciada).
const TAG_SIZE = 14;
const NAV_TAG_SIZE = 13;
function tagText(t: Theme, component: string, size = TAG_SIZE, width: 'fill' | 'hug' = 'hug'): FigmaNode {
  if (!t.clean) return text(t, n('component'), componentTag(component), size, NOTE, width);
  return frame(n('component'), 'row', 'hug', 22, { padding: [0, 8, 0, 8], align: 'center', radius: 6, fill: C.chipBg }, [text(t, n('component'), component, 13, C.chipText, 'hug')]);
}

/** Interruptor: pastilla con círculo (ya activado). */
const switchNode = (t: Theme) => frame(n('switch'), 'row', 40, 22, { padding: [3, 3, 3, 3], justify: 'end', align: 'center', radius: 11, fill: t.ink },
  [frame(n('switch_knob'), 'row', 16, 16, { radius: 8, fill: C.paper })]);

function fieldNode(t: Theme, block: Field, maxWidth?: number, component?: string): FigmaFrame {
  const { skin } = t;
  const v = t.clean ? blockVariants(block) : null;
  const name = n('field', { label: block.label });
  const caption = `${block.label}${block.required ? ' *' : ''}`;
  const limit = maxWidth ? { maxWidth: round1(maxWidth) } : {};
  const labelSize = t.clean ? 15 : 17;
  if (block.kind === 'checkbox' || block.kind === 'radio') {
    const mark = v?.toggle
      ? switchNode(t)
      : t.clean
        ? frame(block.kind === 'checkbox' ? n('checkbox') : n('option'), 'row', 20, 20, { stroke: line(t), fill: C.paper, radius: block.kind === 'radio' ? 10 : 4 })
        : frame(block.kind === 'checkbox' ? n('checkbox') : n('option'), 'row', 22, 22, { stroke: line(t), ...(block.kind === 'radio' ? { radius: 11 } : {}) });
    return frame(name, 'row', 'fill', 'hug', { gap: 14, align: 'center', ...limit }, [mark, text(t, n('label'), caption, labelSize), ...(component ? [tagText(t, component)] : [])]);
  }
  // MUI «outlined»: la etiqueta pequeña, junto a la caja (Auto Layout no puede montarla sobre el borde).
  const outlined = t.clean && skin.outlined;
  const labelNode = text(t, n('label'), caption, outlined ? 12 : labelSize, outlined ? t.note : t.ink);
  // Con anotación, la etiqueta pasa a ser una fila [etiqueta (fill), componente (hug)].
  const heading: FigmaNode = component
    ? frame(n('label_component'), 'row', 'fill', 'hug', { gap: 12, align: 'center' }, [labelNode, tagText(t, component)])
    : labelNode;
  // Texto, desplegable y fecha: relleno vertical 10 para que las tres cajas midan 44 (el icono de fecha mide 20). Área y archivo conservan 16.
  const edge = { stroke: line(t), ...(t.clean ? { fill: C.paper, radius: skin.r } : {}) };
  const base = { padding: [16, 16, 16, 16] as [number, number, number, number], ...edge, align: 'center' as const };
  const compact = { ...base, padding: [10, 16, 10, 16] as [number, number, number, number] };
  let box: FigmaFrame;
  if (block.kind === 'file') {
    box = frame(n('file_zone'), 'row', 'fill', 'hug', { ...base, stroke: t.clean ? line(t, 1.5, undefined, [6, 5]) : line(t, STROKE, undefined, [9, 7]), minHeight: 68, justify: 'center' }, [upload(t)]);
  } else if (block.kind === 'textarea') {
    const lines = t.clean
      ? [frame(n('sample_text'), 'column', 'fill', 'hug', { gap: 14 }, [0.7, 0.55, 0.4].map(ratio => filler(t, n('sample_text'), 600 * ratio)))]
      : [scribble(t, n('sample_text'), 140)];
    box = frame(n('textarea'), 'row', 'fill', 'hug', { ...base, align: 'start', minHeight: 104 }, lines);
  } else if (v?.range) {
    box = frame(n('date_picker'), 'row', 'fill', 'hug', { ...compact, minHeight: 44, justify: 'between', gap: 12 },
      [filler(t, n('sample_text'), 80), arrowRight(t), filler(t, n('sample_text'), 80), calendar(t)]);
  } else if (block.kind === 'select' || block.kind === 'date') {
    box = frame(block.kind === 'select' ? n('dropdown') : n('date_picker'), 'row', 'fill', 'hug', { ...compact, minHeight: 44, justify: 'between' },
      [filler(t, n('sample_text'), 120), block.kind === 'select' ? chevron(t) : calendar(t)]);
  } else {
    box = frame(n('text_box'), 'row', 'fill', 'hug', { ...compact, minHeight: 44, ...(v?.password ? { justify: 'between' as const } : {}) },
      [filler(t, n('sample_text'), 140), ...(v?.password ? [eye(t)] : [])]);
  }
  return frame(name, 'column', 'fill', 'hug', { gap: outlined ? 4 : 6, ...limit }, [heading, box]);
}

function headingNode(t: Theme, textValue: string, contentW: number): FigmaFrame {
  if (t.clean) return frame(n('title'), 'column', 'fill', 'hug', { gap: 4, padding: [0, 0, 6, 0] }, [text(t, n('title_text'), textValue, 28, C.ink, 'fill', undefined, true)]);
  const underlineW = Math.round(Math.min(contentW, Math.max(80, textValue.length * 15)));
  return frame(n('title'), 'column', 'fill', 'hug', { gap: 4, padding: [0, 0, 6, 0] }, [text(t, n('title_text'), textValue, 30), underline(underlineW)]);
}

function textNode(t: Theme, lines: number, contentW: number): FigmaFrame {
  const ratios = [1, 0.9, 0.96, 0.55];
  const children: FigmaNode[] = [];
  for (let i = 0; i < lines; i += 1) {
    const ratio = i === lines - 1 && lines > 1 ? 0.55 : ratios[i % 3];
    children.push(filler(t, n('line', { number: i + 1 }), contentW * ratio, 20, 1.8, 10));
  }
  return frame(n('text'), 'column', 'fill', 'hug', { gap: t.clean ? 16 : 6, padding: [6, 0, 6, 0] }, children);
}

function buttonsNode(t: Theme, items: Array<{ label: string; primary?: boolean }>): FigmaFrame {
  const buttons = items.map(item => {
    const caption = t.clean && t.skin.upper ? item.label.toUpperCase() : item.label;
    if (!t.clean) {
      return frame(n('button', { label: item.label }), 'row', 'hug', 44, {
        padding: [0, 24, 0, 24], minWidth: 110, align: 'center', justify: 'center', radius: 10, stroke: line(t), ...(item.primary ? { fill: YELLOW } : {}),
      }, [text(t, n('label'), caption, 18, INK, 'hug', 'center')]);
    }
    return frame(n('button', { label: item.label }), 'row', 'hug', 44, {
      padding: [0, 24, 0, 24], minWidth: 110, align: 'center', justify: 'center', radius: t.skin.r,
      ...(item.primary ? { fill: C.primaryFill } : { fill: C.paper, stroke: line(t) }),
    }, [text(t, n('label'), caption, 15, item.primary ? C.primaryText : C.ink, 'hug', 'center', Boolean(item.primary))]);
  });
  return frame(n('buttons'), 'row', 'fill', 'hug', { wrap: true, gap: 16, crossGap: 14 }, buttons);
}

/** Fila de paginación `‹ 1 2 3 ›`: pocos nodos a propósito (con 20 pantallas × 14 tablas, cada nodo cuenta contra el límite de 30000 del plugin). */
function pagerNode(t: Theme): FigmaFrame {
  const current = frame(n('page_first'), 'row', 28, 28, { align: 'center', justify: 'center', stroke: t.clean ? line(t, 1.5, undefined, undefined, C.ink) : line(t, 1.8), ...(t.clean ? { radius: t.skin.r } : {}) },
    [text(t, n('page_number'), '1', 16, t.ink, 'hug', 'center')]);
  return frame(n('pagination'), 'row', 'fill', 'hug', { gap: 8, justify: 'end', align: 'center' },
    [text(t, n('previous'), '‹', 16, t.note, 'hug'), current, text(t, n('next_pages'), '2    3    ›', 16, t.note, 'hug')]);
}

function tableNode(t: Theme, block: Extract<SketchBlock, { type: 'table' }>, contentW: number): FigmaFrame {
  const { skin } = t;
  const cols = block.columns.length;
  const cellW = contentW / cols;
  const plain = t.clean && skin.plainHead;
  // A mano alzada: cuadrícula completa. En limpio: sin líneas verticales y filas separadas por filetes finos.
  const cellBorder = (c: number) => (!t.clean && c < cols - 1 ? { stroke: line(t, 1.4, ['right']) } : {});
  const header = frame(n('header'), 'row', 'fill', 'hug', t.clean
    ? { stroke: line(t, 1.4, ['bottom']), ...(plain ? {} : { fill: C.fill, radius: skin.r }) }
    : { stroke: line(t, 2.6, ['bottom']) },
    block.columns.map((name, c) => frame(n('column', { name }), 'row', 'fill', 'hug', { minHeight: plain ? 40 : 44, padding: [8, 12, 8, 12], align: 'center', ...cellBorder(c) },
      [t.clean
        ? text(t, n('column_title'), plain ? name.toUpperCase() : name, plain ? 12 : 15, C.ink, 'fill', undefined, true)
        : text(t, n('column_title'), name, 17)])));
  const rows: FigmaNode[] = [header];
  for (let r = 0; r < block.rows; r += 1) {
    const cells = Array.from({ length: cols }, (_, c) => {
      const ratio = 0.35 + ((r * 3 + c * 5) % 4) * 0.12;
      return frame(n('cell', { row: r + 1, column: c + 1 }), 'row', 'fill', 'hug', { minHeight: 40, padding: [0, 12, 0, 12], align: 'center', ...cellBorder(c) },
        [filler(t, n('sample_data'), Math.min(cellW * ratio, cellW - 24), 8, 1.5)]);
    });
    rows.push(frame(n('row', { number: r + 1 }), 'row', 'fill', 'hug',
      t.clean ? { stroke: line(t, 1.4, ['bottom'], undefined, C.placeholder) } : r < block.rows - 1 ? { stroke: line(t, 1.4, ['bottom']) } : {}, cells));
  }
  const table = frame(n('table'), 'column', 'fill', 'hug', t.clean ? {} : { stroke: line(t) }, rows);
  // A mano alzada la paginación solo sale con `pagination: true` del contrato; en limpio, también por el nombre del componente.
  const paginate = t.clean ? blockVariants(block).pagination : block.pagination === true;
  if (!paginate) return table;
  return frame(n('table_pagination'), 'column', 'fill', 'hug', { gap: 12 }, [table, pagerNode(t)]);
}

function breadcrumbNode(t: Theme, items: string[]): FigmaFrame {
  const parts: FigmaNode[] = [];
  const size = t.clean ? 15 : 16;
  items.forEach((item, i) => {
    const last = i === items.length - 1;
    parts.push(text(t, n('crumb', { label: item }), item, size, last ? t.ink : t.note, 'hug', undefined, last));
    if (!last) parts.push(text(t, n('separator'), '/', size, t.clean ? t.border : t.note, 'hug'));
  });
  return frame(n('breadcrumb'), 'row', 'fill', 'hug', { wrap: true, gap: 12, crossGap: 6, align: 'center' }, parts);
}

function stepsNode(t: Theme, items: string[], active: number): FigmaFrame {
  const parts: FigmaNode[] = [];
  items.forEach((item, i) => {
    const on = i === active;
    const circle = frame(n('circle'), 'row', 28, 28, { align: 'center', justify: 'center', radius: 14, stroke: line(t, 1.8), ...(on ? { fill: t.clean ? C.ink : YELLOW } : t.clean ? { fill: C.paper } : {}) },
      [text(t, n('step_number'), String(i + 1), t.clean ? 13 : 15, t.clean ? (on ? C.primaryText : C.note) : INK, 'hug', 'center', true)]);
    parts.push(frame(n('step', { label: item }), 'column', 'hug', 'hug', { gap: 6, align: 'center' },
      [circle, text(t, n('step_text'), item, t.clean ? 14 : 15, t.clean && !on ? C.note : t.ink, 'hug', 'center', on)]));
    // La línea que une los pasos: un marco que ocupa el hueco y lleva el trazo en su borde inferior, a la altura del centro del círculo.
    if (i < items.length - 1) parts.push(frame(n('step_link'), 'row', 'fill', 14, { stroke: line(t, 1.8, ['bottom']) }));
  });
  return frame(n('steps'), 'row', 'fill', 'hug', { gap: 8, align: 'start' }, parts);
}

function statsNode(t: Theme, items: string[], contentW: number, name = n('stats')): FigmaFrame {
  const gap = 20;
  const perRow = Math.max(1, Math.min(items.length, Math.floor((contentW + gap) / (160 + gap))));
  const cardW = Math.floor(((contentW - gap * (perRow - 1)) / perRow) * 10) / 10;
  const cards = items.map(item => frame(n('stat', { label: item }), 'column', cardW, 'hug', { padding: [14, 14, 18, 14], gap: 12, stroke: line(t), ...(t.clean ? { radius: t.skin.r + 2, fill: C.paper } : {}) }, [
    text(t, n('stat_label'), item, t.clean ? 13 : 15, t.note),
    filler(t, n('stat_sample'), Math.min(cardW * 0.5, 120), 28, 5, 26, 6),
    ...(t.clean ? [filler(t, n('stat_sample'), Math.min(cardW * 0.3, 70))] : []),
  ]));
  return frame(name, 'row', 'fill', 'hug', { wrap: true, gap, crossGap: gap }, cards);
}

function listNode(t: Theme, items: string[]): FigmaFrame {
  const rows = items.map((item, i) => frame(n('item', { label: item }), 'row', 'fill', 'hug', {
    minHeight: 48, padding: [0, 14, 0, 14], gap: 14, align: 'center',
    ...(i < items.length - 1 ? { stroke: line(t, 1.4, ['bottom'], undefined, t.clean ? C.placeholder : undefined) } : {}),
  }, [t.clean ? frame(n('checkbox'), 'row', 18, 18, { radius: 9, fill: C.placeholder }) : frame(n('checkbox'), 'row', 18, 18, { stroke: line(t, 1.8) }),
    text(t, n('item_text'), item, t.clean ? 15 : 18), chevronRight(t)]));
  return frame(n('list'), 'column', 'fill', 'hug', { stroke: line(t), ...(t.clean ? { radius: t.skin.r, fill: C.paper } : {}) }, rows);
}

function cardsNode(t: Theme, block: Extract<SketchBlock, { type: 'cards' }>, contentW: number): FigmaFrame {
  // Estilo limpio con una anotación de estadística: tarjeta con título pequeño y cifra grande, sin recuadro de imagen.
  if (t.clean && blockVariants(block).stat) return statsNode(t, block.items, contentW, n('cards'));
  const items = block.items;
  const gap = 20;
  const perRow = Math.max(1, Math.min(items.length, Math.floor((contentW + gap) / (160 + gap))));
  // Hacia abajo: con un decimal de más la suma superaría el ancho y la última tarjeta saltaría de fila.
  const cardW = Math.floor(((contentW - gap * (perRow - 1)) / perRow) * 10) / 10;
  const cards = items.map(item => frame(n('card', { label: item }), 'column', cardW, 'hug', { padding: [10, 10, 18, 10], gap: 10, stroke: line(t), ...(t.clean ? { radius: t.skin.r + 2, fill: C.paper } : {}) }, [
    frame(n('image'), 'row', 'fill', 92, t.clean ? { fill: C.fill, radius: t.skin.r, align: 'center', justify: 'center' } : { stroke: line(t, 1.8), align: 'center', justify: 'center' },
      [t.clean ? mountain(t, 40, 40) : cross(Math.max(12, Math.round(cardW - 24)), 88)]),
    text(t, n('card_title'), item, t.clean ? 15 : 17),
  ]));
  return frame(n('cards'), 'row', 'fill', 'hug', { wrap: true, gap, crossGap: gap }, cards);
}

function tabsNode(t: Theme, block: Extract<SketchBlock, { type: 'tabs' }>): FigmaFrame {
  if (t.clean) {
    if (blockVariants(block).steps) return stepsNode(t, block.items, block.active);
    const tabs = block.items.map((item, i) => {
      const on = i === block.active;
      return frame(n('tab', { label: item }), 'row', 'hug', 44, {
        minWidth: 90, padding: [0, 20, 0, 20], align: 'center', justify: 'center', ...(on ? { stroke: line(t, 1.5, ['bottom'], undefined, C.ink) } : {}),
      }, [text(t, n('label'), t.skin.upper ? item.toUpperCase() : item, 15, on ? C.ink : C.note, 'hug', 'center', on)]);
    });
    return frame(n('tabs'), 'row', 'fill', 'hug', { wrap: true, gap: 8, crossGap: 8, stroke: line(t, 1.4, ['bottom'], undefined, C.placeholder) }, tabs);
  }
  const tabs = block.items.map((item, i) => frame(n('tab', { label: item }), 'row', 'hug', 44, {
    minWidth: 90, padding: [0, 20, 0, 20], align: 'center', justify: 'center', stroke: line(t), ...(i === block.active ? { fill: YELLOW } : {}),
  }, [text(t, n('label'), item, 17, INK, 'hug', 'center')]));
  return frame(n('tabs'), 'row', 'fill', 'hug', { wrap: true, gap: 8, crossGap: 8, stroke: line(t, STROKE, ['bottom']) }, tabs);
}

function searchNode(t: Theme, placeholder?: string): FigmaFrame {
  if (!t.clean) {
    return frame(n('search'), 'row', 'fill', 44, { maxWidth: 520, padding: [0, 20, 0, 20], gap: 12, align: 'center', radius: 22, stroke: line(t) },
      [magnifier(t), ...(placeholder ? [text(t, n('help_text'), placeholder, 17, NOTE)] : [])]);
  }
  const hint = placeholder ? [text(t, n('help_text'), placeholder, 15, C.note)] : [];
  if (t.skin.searchLeft) {
    return frame(n('search'), 'row', 'fill', 44, { maxWidth: 520, padding: [0, 14, 0, 14], gap: 10, align: 'center', radius: t.skin.r, fill: C.paper, stroke: line(t) }, [magnifier(t), ...hint]);
  }
  // Como `Input.Search`: caja con el botón de la lupa adosado a la derecha.
  const button = frame(n('search_button'), 'row', 44, 44, { align: 'center', justify: 'center', radius: t.skin.r, fill: C.primaryFill }, [magnifier(t, C.primaryText)]);
  return frame(n('search'), 'row', 'fill', 44, { maxWidth: 520, padding: [0, 0, 0, 14], align: 'center', justify: 'between', radius: t.skin.r, fill: C.paper, stroke: line(t) },
    [...(placeholder ? hint : [frame(n('sample_text'), 'row', 12, 1)]), button]);
}

function alertNode(t: Theme, content: string): FigmaFrame {
  const sign = t.clean
    ? frame(n('sign'), 'row', 22, 22, { align: 'center', justify: 'center', radius: 11, fill: C.ink }, [text(t, n('exclamation'), '!', 14, C.primaryText, 'hug', 'center', true)])
    : frame(n('sign'), 'row', 28, 28, { align: 'center', justify: 'center', radius: 14, stroke: line(t, 1.8) }, [text(t, n('exclamation'), '!', 20, INK, 'hug', 'center')]);
  return frame(n('alert'), 'row', 'fill', 'hug', { padding: [14, 16, 14, 16], gap: 14, align: 'center', radius: t.clean ? t.skin.r : 10, stroke: line(t), ...(t.clean ? { fill: C.fill } : {}) },
    [sign, text(t, n('alert_text'), content, t.clean ? 15 : 17)]);
}

function noteNode(t: Theme, content: string): FigmaFrame {
  if (t.clean) return frame(n('note'), 'row', 'fill', 'hug', { padding: [4, 0, 4, 0], gap: 10, align: 'center' }, [frame(n('icon_note'), 'row', 6, 6, { radius: 3, fill: C.note }), text(t, n('note_text'), content, 14, C.note)]);
  return frame(n('note'), 'row', 'fill', 'hug', { padding: [4, 0, 4, 0], gap: 12, align: 'start' }, [noteArrow(t), text(t, n('note_text'), content, 16, NOTE)]);
}

function blockNode(t: Theme, block: SketchBlock, contentW: number, component?: string): FigmaFrame {
  switch (block.type) {
    case 'heading': return headingNode(t, block.text, contentW);
    case 'text': return textNode(t, block.lines, contentW);
    case 'field': return fieldNode(t, block, undefined, component);
    case 'buttons': return buttonsNode(t, block.items);
    case 'table': return tableNode(t, block, contentW);
    case 'list': return listNode(t, block.items);
    case 'cards': return cardsNode(t, block, contentW);
    case 'tabs': return tabsNode(t, block);
    case 'search': return searchNode(t, block.placeholder);
    case 'alert': return alertNode(t, block.text);
    case 'note': return noteNode(t, block.text);
    case 'breadcrumb': return breadcrumbNode(t, block.items);
    case 'steps': return stepsNode(t, block.items, block.active);
    case 'stats': return statsNode(t, block.items, contentW);
  }
}

// ---------- Pantalla ----------

function contentNodes(t: Theme, blocks: SketchBlock[], contentW: number, annotate: boolean): FigmaNode[] {
  const componentOf = (block: SketchBlock) => (annotate ? blockComponent(block) : undefined);
  const twoColumns = contentW >= 600;
  const colW = (contentW - COLUMN_GAP) / 2;
  const out: FigmaNode[] = [];
  let i = 0;
  while (i < blocks.length) {
    const block = blocks[i];
    const last = i === blocks.length - 1;
    if (block.type === 'field' && twoColumns && !isWide(block)) {
      // Campos consecutivos no anchos: rejilla de dos columnas; uno suelto conserva el ancho de columna.
      const next = blocks[i + 1];
      const pair = next && next.type === 'field' && !isWide(next) ? next : null;
      out.push(pair
        ? frame(n('field_row'), 'row', 'fill', 'hug', { gap: COLUMN_GAP, align: 'start' }, [fieldNode(t, block, undefined, componentOf(block)), fieldNode(t, pair, undefined, componentOf(pair))])
        : fieldNode(t, block, colW, componentOf(block)));
      i += pair ? 2 : 1;
      continue;
    }
    const component = componentOf(block);
    const node = blockNode(t, block, contentW, component);
    // El hueco tras un campo es de 22 y tras el resto de 28: la columna usa 22 y el resto añade los 6 de diferencia.
    const spacing = BLOCK_GAP - FIELD_GAP;
    if (block.type === 'field') out.push(node);
    else if (component) {
      // Un solo marco hace de envoltorio del hueco y de la anotación (componente encima, hueco 4), sin añadir un nivel más.
      out.push(frame(`${node.name} · ${component}`, 'column', 'fill', 'hug', { gap: 4, ...(last ? {} : { padding: [0, 0, spacing, 0] as [number, number, number, number] }) }, [tagText(t, component, TAG_SIZE, 'fill'), node]));
    } else out.push(last ? node : frame(n('block', { name: node.name }), 'column', 'fill', 'hug', { padding: [0, 0, spacing, 0] }, [node]));
    i += 1;
  }
  return out;
}

function sidebarNode(t: Theme, nav: NonNullable<SketchScreen['nav']>, component?: string): FigmaFrame {
  const items = nav.items.map((item, k) => {
    const on = k === nav.active;
    const active = t.clean
      // Ítem activo: relleno suave y una barra de 3 px en el borde izquierdo.
      ? { fill: C.fill, radius: t.skin.r, stroke: { color: C.ink, width: 3, sides: ['left' as const] } }
      : { fill: YELLOW, stroke: line(t) };
    return frame(n('menu', { label: item }), 'row', 'fill', 'hug', { minHeight: 42, padding: [0, 16, 0, 16], align: 'center', ...(on ? active : {}) },
      [text(t, n('label'), item, t.clean ? 16 : 18, t.ink, 'fill', undefined, on)]);
  });
  return frame(n('sidebar'), 'column', SIDEBAR_W, 'hug', { padding: [28, 16, 28, 16], gap: 12 }, component ? [tagText(t, component, NAV_TAG_SIZE, 'fill'), ...items] : items);
}

/** Pantalla con diálogo o panel lateral: un cuerpo atenuado que contiene el marco del panel. */
function overlayBody(t: Theme, screen: SketchScreen, overlay: NonNullable<SketchScreen['overlay']>, annotate: boolean): FigmaFrame {
  const { w } = overlayPanel(overlay.kind);
  const modal = overlay.kind === 'modal';
  const component = annotate ? overlay.component : undefined;
  const head = frame(n('panel_header'), 'row', 'fill', OVERLAY_HEAD_H, { padding: [0, OVERLAY_PAD, 0, OVERLAY_PAD], gap: 16, align: 'center', stroke: t.clean ? line(t, 1.4, ['bottom'], undefined, C.placeholder) : line(t, 1.4, ['bottom']) },
    [text(t, n('panel_title'), screen.title, 20, t.ink, 'fill', undefined, true), ...(component ? [tagText(t, component)] : []), closeIcon(t)]);
  const content = frame(n('content'), 'column', 'fill', 'hug', { padding: [OVERLAY_PAD, OVERLAY_PAD, OVERLAY_PAD, OVERLAY_PAD], gap: FIELD_GAP }, contentNodes(t, screen.blocks, w - OVERLAY_PAD * 2, annotate));
  const panel = frame(modal ? n('dialog') : n('side_panel'), 'column', w, 'hug', {
    fill: t.clean ? C.paper : PAPER, stroke: line(t), radius: 12, ...(modal ? {} : { minHeight: BODY_MIN_H }),
  }, [head, content]);
  const dim = t.clean ? C.dim : DIM;
  // Diálogo: centrado y a 56 px de la barra (y 56 de margen abajo). Panel lateral: al final de la fila y a toda la altura.
  return frame(n('body'), 'row', 'fill', 'hug', modal
    ? { minHeight: BODY_MIN_H, padding: [56, 0, 56, 0], fill: dim, justify: 'center', align: 'start' }
    : { minHeight: BODY_MIN_H, fill: dim, justify: 'end', align: 'start' }, [panel]);
}

function screenNode(t: Theme, screen: SketchScreen, options: SketchDrawOptions): FigmaFrame {
  const annotate = options.annotations !== false;
  if (screen.overlay) return pageFrame(t, screen, overlayBody(t, screen, screen.overlay, annotate));
  const narrow = !screen.nav && screen.blocks.length <= 7;
  const left = (screen.nav ? SIDEBAR_W : 0) + 40;
  const contentW = narrow ? NARROW_W : FRAME_W - left - 40;
  const children = contentNodes(t, screen.blocks, contentW, annotate);

  // La barra lateral llega al fondo sin hijos `fill` en altura: el cuerpo y el contenido son `hug` con alto mínimo,
  // y el filete que separa el menú es el borde izquierdo del contenido, que siempre mide lo mismo que el cuerpo.
  let body: FigmaFrame;
  if (narrow) {
    body = frame(n('body'), 'row', 'fill', 'hug', { minHeight: BODY_MIN_H, padding: [96, 40, 48, 40], justify: 'center', align: 'start' },
      [frame(n('content'), 'column', NARROW_W, 'hug', { gap: FIELD_GAP }, children)]);
  } else {
    const content = frame(n('content'), 'column', 'fill', 'hug', {
      minHeight: BODY_MIN_H, padding: [36, 40, 48, 40], gap: FIELD_GAP, ...(screen.nav ? { stroke: line(t, t.clean ? 1 : STROKE, ['left']) } : {}),
    }, children);
    body = frame(n('body'), 'row', 'fill', 'hug', { minHeight: BODY_MIN_H, align: 'start' }, screen.nav ? [sidebarNode(t, screen.nav, annotate ? screen.nav.component : undefined), content] : [content]);
  }

  return pageFrame(t, screen, body);
}

function pageFrame(t: Theme, screen: SketchScreen, body: FigmaFrame): FigmaFrame {
  const dot = (name: string) => frame(name, 'row', 14, 14, { radius: 7, stroke: line(t, 1.8) });
  const bar = frame(n('browser_bar'), 'row', 'fill', TOPBAR_H, { padding: [0, 40, 0, 23], gap: 37, align: 'center', stroke: line(t, t.clean ? 1 : STROKE, ['bottom']) }, [
    frame(n('controls'), 'row', 'hug', 'hug', { gap: 14, align: 'center' }, [n('control_close'), n('control_minimize'), n('control_maximize')].map(dot)),
    frame(n('address_bar'), 'row', 'fill', 32, t.clean ? { radius: 16, fill: C.fill } : { radius: 16, stroke: line(t, 1.8) }),
  ]);
  const window = frame(n('window'), 'column', 'fill', 'hug', { minHeight: MIN_FRAME_H, radius: t.clean ? 12 : WINDOW_RADIUS, fill: t.clean ? C.paper : PAPER, stroke: line(t) }, [bar, body]);

  const subtitle = [screen.module, screen.purpose].filter(Boolean).join(' · ');
  return frame(n('screen', { title: screen.title }), 'column', FRAME_W, 'hug', { gap: 8 }, [
    t.clean ? text(t, n('screen_title'), screen.title, 28, C.ink, 'fill', undefined, true) : text(t, n('screen_title'), screen.title.toUpperCase(), 34),
    ...(subtitle ? [text(t, n('module_purpose'), subtitle, t.clean ? 15 : 16, t.note)] : []),
    window,
  ]);
}

export function buildFigmaPayload(screens: SketchScreen[], projectName: string, options: SketchDrawOptions = {}): FigmaPayload {
  const t = themeFor(options);
  const project = projectName.replace(/\s+/g, ' ').trim().slice(0, 120);
  const built = screens.map(screen => screenNode(t, screen, options));
  // A mano alzada: el formato de siempre, sin claves nuevas. Librería: versión 2 y fuente sans (el plugin cargará Inter).
  return t.clean
    ? { kind: 'qa-tracker/figma-wireframes', version: 2, project, font: 'sans', screens: built }
    : { kind: 'qa-tracker/figma-wireframes', version: 1, project, screens: built };
}
