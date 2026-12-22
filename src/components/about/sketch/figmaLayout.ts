// Exportador PURO (sin React ni DOM) de los bocetos a marcos con Auto Layout para el plugin de Figma
// «QA Tracker · Bocetos». Reutiliza las medidas y colores de `sketchSvg.ts`, pero no recorta los textos:
// en Figma se ajustan solos. El plugin (`figma-plugin/`) valida este mismo contrato antes de crear nada.
import { tr } from '../../../i18n/format';
import type { SketchBlock, SketchScreen } from '../../../services/sketchWireframeService';
import { BLOCK_GAP, FRAME_W, isWide, MIN_FRAME_H, NARROW_W, SIDEBAR_W, SKETCH_INK, STROKE, TOPBAR_H, type SketchDrawOptions } from './sketchSvg';
import { blockComponent, componentTag } from './components';
import { OVERLAY_HEAD_H, OVERLAY_PAD, overlayPanel } from './sketchLayout';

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
export type FigmaText = { type: 'text'; name: string; text: string; size: number; color: string; width: 'fill' | 'hug'; align?: 'left' | 'center' };
export type FigmaIcon = { type: 'svg'; name: string; svg: string; width: number; height: number };
export type FigmaNode = FigmaFrame | FigmaText | FigmaIcon;
export type FigmaPayload = { kind: 'qa-tracker/figma-wireframes'; version: 1; project: string; screens: FigmaFrame[] };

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

// ---------- Piezas ----------

type FrameOpts = Partial<Omit<FigmaFrame, 'type' | 'name' | 'direction' | 'width' | 'height' | 'children'>>;

const frame = (name: string, direction: 'row' | 'column', width: FigmaSize, height: FigmaSize, opts: FrameOpts = {}, children: FigmaNode[] = []): FigmaFrame =>
  ({ type: 'frame', name: label(name), direction, width, height, ...opts, children });

const line = (width = STROKE, sides?: FigmaSide[], dash?: [number, number]): NonNullable<FigmaFrame['stroke']> =>
  ({ color: INK, width, ...(sides ? { sides } : {}), ...(dash ? { dash } : {}) });

const text = (name: string, content: string, size: number, color: string = INK, width: 'fill' | 'hug' = 'fill', align?: 'left' | 'center'): FigmaText =>
  ({ type: 'text', name: label(name), text: content, size, color, width, ...(align ? { align } : {}) });

// Iconos: SVG literales con números propios; ningún texto de usuario entra aquí.
const icon = (name: string, width: number, height: number, body: string, color: string = INK, strokeWidth = 1.8): FigmaIcon => ({
  type: 'svg', name, width, height,
  svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" fill="none" stroke="${color}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`,
});

/** Línea ondulada que simula texto o datos (equivale al garabato del SVG, sin trazo a mano). */
function scribble(name: string, width: number, height = 8, color: string = INK, strokeWidth = 1.6): FigmaIcon {
  const w = Math.max(12, Math.round(width));
  const steps = Math.max(2, Math.round(w / 38));
  const seg = w / steps;
  const mid = height / 2;
  const amp = Math.min(2.2, mid - strokeWidth);
  let d = `M0 ${mid}`;
  for (let i = 0; i < steps; i += 1) d += ` Q${round1(seg * i + seg / 2)} ${round1(mid + (i % 2 === 0 ? -amp * 2 : amp * 2))} ${round1(seg * (i + 1))} ${mid}`;
  return icon(name, w, height, `<path d="${d}"/>`, color, strokeWidth);
}

const chevron = () => icon(n('icon_dropdown'), 14, 10, '<path d="M1 2L7 8L13 2"/>');
const calendar = () => icon(n('icon_calendar'), 22, 20, '<rect x="1" y="3" width="20" height="16"/><path d="M1 8H21M6 1V5M16 1V5"/>');
const upload = () => icon(n('icon_upload'), 20, 24, '<path d="M10 21V6M4 12L10 5L16 12"/>');
const magnifier = () => icon(n('icon_search'), 20, 20, '<circle cx="8" cy="8" r="6"/><path d="M13 13L19 19"/>');
const chevronRight = () => icon(n('icon_arrow'), 10, 16, '<path d="M2 2L8 8L2 14"/>');
const noteArrow = () => icon(n('icon_note'), 20, 24, '<path d="M3 4V14H17M12 9L17 14L12 19"/>', NOTE);
const underline = (width: number) => icon(n('underline'), width, 6, `<path d="M1 2.5L${width - 1} 3.5"/>`, INK, STROKE);
const cross = (width: number, height: number) => icon(n('cross'), width, height, `<path d="M1 1L${width - 1} ${height - 1}M${width - 1} 1L1 ${height - 1}"/>`, INK, 1.4);

// ---------- Bloques ----------

type Field = Extract<SketchBlock, { type: 'field' }>;

// Anotación del componente de la librería (mismo texto, tamaño y color que en el SVG).
const TAG_SIZE = 14;
const NAV_TAG_SIZE = 13;
const tagText = (component: string, size = TAG_SIZE, width: 'fill' | 'hug' = 'hug') => text(n('component'), componentTag(component), size, NOTE, width);

function fieldNode(block: Field, maxWidth?: number, component?: string): FigmaFrame {
  const name = n('field', { label: block.label });
  const caption = `${block.label}${block.required ? ' *' : ''}`;
  const limit = maxWidth ? { maxWidth: round1(maxWidth) } : {};
  if (block.kind === 'checkbox' || block.kind === 'radio') {
    const mark = frame(block.kind === 'checkbox' ? n('checkbox') : n('option'), 'row', 22, 22, { stroke: line(), ...(block.kind === 'radio' ? { radius: 11 } : {}) });
    return frame(name, 'row', 'fill', 'hug', { gap: 14, align: 'center', ...limit }, [mark, text(n('label'), caption, 17), ...(component ? [tagText(component)] : [])]);
  }
  // Con anotación, la etiqueta pasa a ser una fila [etiqueta (fill), componente (hug)].
  const heading: FigmaNode = component
    ? frame(n('label_component'), 'row', 'fill', 'hug', { gap: 12, align: 'center' }, [text(n('label'), caption, 17), tagText(component)])
    : text(n('label'), caption, 17);
  // Texto, desplegable y fecha: relleno vertical 10 para que las tres cajas midan 44 (el icono de fecha mide 20). Área y archivo conservan 16.
  const base = { padding: [16, 16, 16, 16] as [number, number, number, number], stroke: line(), align: 'center' as const };
  const compact = { ...base, padding: [10, 16, 10, 16] as [number, number, number, number] };
  let box: FigmaFrame;
  if (block.kind === 'file') {
    box = frame(n('file_zone'), 'row', 'fill', 'hug', { ...base, stroke: line(STROKE, undefined, [9, 7]), minHeight: 68, justify: 'center' }, [upload()]);
  } else if (block.kind === 'textarea') {
    box = frame(n('textarea'), 'row', 'fill', 'hug', { ...base, align: 'start', minHeight: 104 }, [scribble(n('sample_text'), 140)]);
  } else if (block.kind === 'select' || block.kind === 'date') {
    box = frame(block.kind === 'select' ? n('dropdown') : n('date_picker'), 'row', 'fill', 'hug', { ...compact, minHeight: 44, justify: 'between' },
      [scribble(n('sample_text'), 120), block.kind === 'select' ? chevron() : calendar()]);
  } else {
    box = frame(n('text_box'), 'row', 'fill', 'hug', { ...compact, minHeight: 44 }, [scribble(n('sample_text'), 140)]);
  }
  return frame(name, 'column', 'fill', 'hug', { gap: 6, ...limit }, [heading, box]);
}

function headingNode(textValue: string, contentW: number): FigmaFrame {
  const underlineW = Math.round(Math.min(contentW, Math.max(80, textValue.length * 15)));
  return frame(n('title'), 'column', 'fill', 'hug', { gap: 4, padding: [0, 0, 6, 0] }, [text(n('title_text'), textValue, 30), underline(underlineW)]);
}

function textNode(lines: number, contentW: number): FigmaFrame {
  const ratios = [1, 0.9, 0.96, 0.55];
  const children: FigmaNode[] = [];
  for (let i = 0; i < lines; i += 1) {
    const ratio = i === lines - 1 && lines > 1 ? 0.55 : ratios[i % 3];
    children.push(scribble(n('line', { number: i + 1 }), contentW * ratio, 20, INK, 1.8));
  }
  return frame(n('text'), 'column', 'fill', 'hug', { gap: 6, padding: [6, 0, 6, 0] }, children);
}

function buttonsNode(items: Array<{ label: string; primary?: boolean }>): FigmaFrame {
  const buttons = items.map(item => frame(n('button', { label: item.label }), 'row', 'hug', 44, {
    padding: [0, 24, 0, 24], minWidth: 110, align: 'center', justify: 'center', radius: 10, stroke: line(), ...(item.primary ? { fill: YELLOW } : {}),
  }, [text(n('label'), item.label, 18, INK, 'hug', 'center')]));
  return frame(n('buttons'), 'row', 'fill', 'hug', { wrap: true, gap: 16, crossGap: 14 }, buttons);
}

function tableNode(block: Extract<SketchBlock, { type: 'table' }>, contentW: number): FigmaFrame {
  const cols = block.columns.length;
  const cellW = contentW / cols;
  const cellBorder = (c: number) => (c < cols - 1 ? { stroke: line(1.4, ['right']) } : {});
  const header = frame(n('header'), 'row', 'fill', 'hug', { stroke: line(2.6, ['bottom']) },
    block.columns.map((name, c) => frame(n('column', { name }), 'row', 'fill', 'hug', { minHeight: 44, padding: [8, 12, 8, 12], align: 'center', ...cellBorder(c) }, [text(n('column_title'), name, 17)])));
  const rows: FigmaNode[] = [header];
  for (let r = 0; r < block.rows; r += 1) {
    const cells = Array.from({ length: cols }, (_, c) => {
      const ratio = 0.35 + ((r * 3 + c * 5) % 4) * 0.12;
      return frame(n('cell', { row: r + 1, column: c + 1 }), 'row', 'fill', 'hug', { minHeight: 40, padding: [0, 12, 0, 12], align: 'center', ...cellBorder(c) },
        [scribble(n('sample_data'), Math.min(cellW * ratio, cellW - 24), 8, INK, 1.5)]);
    });
    rows.push(frame(n('row', { number: r + 1 }), 'row', 'fill', 'hug', r < block.rows - 1 ? { stroke: line(1.4, ['bottom']) } : {}, cells));
  }
  const table = frame(n('table'), 'column', 'fill', 'hug', { stroke: line() }, rows);
  // La paginación solo sale con `pagination: true` del contrato (igual que a mano alzada).
  if (block.pagination !== true) return table;
  // Pocos nodos a propósito: con 20 pantallas × 14 tablas, cada nodo de más cuenta contra el límite de 30000 del plugin.
  const current = frame(n('page_first'), 'row', 28, 28, { align: 'center', justify: 'center', stroke: line(1.8) }, [text(n('page_number'), '1', 16, INK, 'hug', 'center')]);
  const pager = frame(n('pagination'), 'row', 'fill', 'hug', { gap: 8, justify: 'end', align: 'center' },
    [text(n('previous'), '‹', 16, NOTE, 'hug'), current, text(n('next_pages'), '2    3    ›', 16, NOTE, 'hug')]);
  return frame(n('table_pagination'), 'column', 'fill', 'hug', { gap: 12 }, [table, pager]);
}

function breadcrumbNode(items: string[]): FigmaFrame {
  const parts: FigmaNode[] = [];
  items.forEach((item, i) => {
    const last = i === items.length - 1;
    parts.push(text(n('crumb', { label: item }), item, 16, last ? INK : NOTE, 'hug'));
    if (!last) parts.push(text(n('separator'), '/', 16, NOTE, 'hug'));
  });
  return frame(n('breadcrumb'), 'row', 'fill', 'hug', { wrap: true, gap: 12, crossGap: 6, align: 'center' }, parts);
}

function stepsNode(items: string[], active: number): FigmaFrame {
  const parts: FigmaNode[] = [];
  items.forEach((item, i) => {
    const on = i === active;
    const circle = frame(n('circle'), 'row', 28, 28, { align: 'center', justify: 'center', radius: 14, stroke: line(1.8), ...(on ? { fill: YELLOW } : {}) },
      [text(n('step_number'), String(i + 1), 15, INK, 'hug', 'center')]);
    parts.push(frame(n('step', { label: item }), 'column', 'hug', 'hug', { gap: 6, align: 'center' }, [circle, text(n('step_text'), item, 15, INK, 'hug', 'center')]));
    // La línea que une los pasos: un marco que ocupa el hueco y lleva el trazo en su borde inferior, a la altura del centro del círculo.
    if (i < items.length - 1) parts.push(frame(n('step_link'), 'row', 'fill', 14, { stroke: line(1.8, ['bottom']) }));
  });
  return frame(n('steps'), 'row', 'fill', 'hug', { gap: 8, align: 'start' }, parts);
}

function statsNode(items: string[], contentW: number): FigmaFrame {
  const gap = 20;
  const perRow = Math.max(1, Math.min(items.length, Math.floor((contentW + gap) / (160 + gap))));
  const cardW = Math.floor(((contentW - gap * (perRow - 1)) / perRow) * 10) / 10;
  const cards = items.map(item => frame(n('stat', { label: item }), 'column', cardW, 'hug', { padding: [14, 14, 18, 14], gap: 12, stroke: line() }, [
    text(n('stat_label'), item, 15, NOTE),
    scribble(n('stat_sample'), Math.min(cardW * 0.5, 120), 28, INK, 5),
  ]));
  return frame(n('stats'), 'row', 'fill', 'hug', { wrap: true, gap, crossGap: gap }, cards);
}

function listNode(items: string[]): FigmaFrame {
  const rows = items.map((item, i) => frame(n('item', { label: item }), 'row', 'fill', 'hug', {
    minHeight: 48, padding: [0, 14, 0, 14], gap: 14, align: 'center', ...(i < items.length - 1 ? { stroke: line(1.4, ['bottom']) } : {}),
  }, [frame(n('checkbox'), 'row', 18, 18, { stroke: line(1.8) }), text(n('item_text'), item, 18), chevronRight()]));
  return frame(n('list'), 'column', 'fill', 'hug', { stroke: line() }, rows);
}

function cardsNode(items: string[], contentW: number): FigmaFrame {
  const gap = 20;
  const perRow = Math.max(1, Math.min(items.length, Math.floor((contentW + gap) / (160 + gap))));
  // Hacia abajo: con un decimal de más la suma superaría el ancho y la última tarjeta saltaría de fila.
  const cardW = Math.floor(((contentW - gap * (perRow - 1)) / perRow) * 10) / 10;
  const cards = items.map(item => frame(n('card', { label: item }), 'column', cardW, 'hug', { padding: [10, 10, 18, 10], gap: 10, stroke: line() }, [
    frame(n('image'), 'row', 'fill', 92, { stroke: line(1.8), align: 'center', justify: 'center' }, [cross(Math.max(12, Math.round(cardW - 24)), 88)]),
    text(n('card_title'), item, 17),
  ]));
  return frame(n('cards'), 'row', 'fill', 'hug', { wrap: true, gap, crossGap: gap }, cards);
}

function tabsNode(block: Extract<SketchBlock, { type: 'tabs' }>): FigmaFrame {
  const tabs = block.items.map((item, i) => frame(n('tab', { label: item }), 'row', 'hug', 44, {
    minWidth: 90, padding: [0, 20, 0, 20], align: 'center', justify: 'center', stroke: line(), ...(i === block.active ? { fill: YELLOW } : {}),
  }, [text(n('label'), item, 17, INK, 'hug', 'center')]));
  return frame(n('tabs'), 'row', 'fill', 'hug', { wrap: true, gap: 8, crossGap: 8, stroke: line(STROKE, ['bottom']) }, tabs);
}

function searchNode(placeholder?: string): FigmaFrame {
  return frame(n('search'), 'row', 'fill', 44, { maxWidth: 520, padding: [0, 20, 0, 20], gap: 12, align: 'center', radius: 22, stroke: line() },
    [magnifier(), ...(placeholder ? [text(n('help_text'), placeholder, 17, NOTE)] : [])]);
}

function alertNode(content: string): FigmaFrame {
  const sign = frame(n('sign'), 'row', 28, 28, { align: 'center', justify: 'center', radius: 14, stroke: line(1.8) }, [text(n('exclamation'), '!', 20, INK, 'hug', 'center')]);
  return frame(n('alert'), 'row', 'fill', 'hug', { padding: [14, 16, 14, 16], gap: 14, align: 'center', radius: 10, stroke: line() }, [sign, text(n('alert_text'), content, 17)]);
}

function noteNode(content: string): FigmaFrame {
  return frame(n('note'), 'row', 'fill', 'hug', { padding: [4, 0, 4, 0], gap: 12, align: 'start' }, [noteArrow(), text(n('note_text'), content, 16, NOTE)]);
}

function blockNode(block: SketchBlock, contentW: number, component?: string): FigmaFrame {
  switch (block.type) {
    case 'heading': return headingNode(block.text, contentW);
    case 'text': return textNode(block.lines, contentW);
    case 'field': return fieldNode(block, undefined, component);
    case 'buttons': return buttonsNode(block.items);
    case 'table': return tableNode(block, contentW);
    case 'list': return listNode(block.items);
    case 'cards': return cardsNode(block.items, contentW);
    case 'tabs': return tabsNode(block);
    case 'search': return searchNode(block.placeholder);
    case 'alert': return alertNode(block.text);
    case 'note': return noteNode(block.text);
    case 'breadcrumb': return breadcrumbNode(block.items);
    case 'steps': return stepsNode(block.items, block.active);
    case 'stats': return statsNode(block.items, contentW);
  }
}

// ---------- Pantalla ----------

function contentNodes(blocks: SketchBlock[], contentW: number, annotate: boolean): FigmaNode[] {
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
        ? frame(n('field_row'), 'row', 'fill', 'hug', { gap: COLUMN_GAP, align: 'start' }, [fieldNode(block, undefined, componentOf(block)), fieldNode(pair, undefined, componentOf(pair))])
        : fieldNode(block, colW, componentOf(block)));
      i += pair ? 2 : 1;
      continue;
    }
    const component = componentOf(block);
    const node = blockNode(block, contentW, component);
    // El hueco tras un campo es de 22 y tras el resto de 28: la columna usa 22 y el resto añade los 6 de diferencia.
    const spacing = BLOCK_GAP - FIELD_GAP;
    if (block.type === 'field') out.push(node);
    else if (component) {
      // Un solo marco hace de envoltorio del hueco y de la anotación (componente encima, hueco 4), sin añadir un nivel más.
      out.push(frame(`${node.name} · ${component}`, 'column', 'fill', 'hug', { gap: 4, ...(last ? {} : { padding: [0, 0, spacing, 0] as [number, number, number, number] }) }, [tagText(component, TAG_SIZE, 'fill'), node]));
    } else out.push(last ? node : frame(n('block', { name: node.name }), 'column', 'fill', 'hug', { padding: [0, 0, spacing, 0] }, [node]));
    i += 1;
  }
  return out;
}

function sidebarNode(nav: NonNullable<SketchScreen['nav']>, component?: string): FigmaFrame {
  const items = nav.items.map((item, k) => frame(n('menu', { label: item }), 'row', 'fill', 'hug', {
    minHeight: 42, padding: [0, 16, 0, 16], align: 'center', ...(k === nav.active ? { fill: YELLOW, stroke: line() } : {}),
  }, [text(n('label'), item, 18)]));
  return frame(n('sidebar'), 'column', SIDEBAR_W, 'hug', { padding: [28, 16, 28, 16], gap: 12 }, component ? [tagText(component, NAV_TAG_SIZE, 'fill'), ...items] : items);
}

/** Pantalla con diálogo o panel lateral: un cuerpo atenuado que contiene el marco del panel. */
function overlayBody(screen: SketchScreen, overlay: NonNullable<SketchScreen['overlay']>, annotate: boolean): FigmaFrame {
  const { w } = overlayPanel(overlay.kind);
  const modal = overlay.kind === 'modal';
  const close = icon(n('icon_close'), 14, 14, '<path d="M1 1L13 13M13 1L1 13"/>');
  const component = annotate ? overlay.component : undefined;
  const head = frame(n('panel_header'), 'row', 'fill', OVERLAY_HEAD_H, { padding: [0, OVERLAY_PAD, 0, OVERLAY_PAD], gap: 16, align: 'center', stroke: line(1.4, ['bottom']) },
    [text(n('panel_title'), screen.title, 20), ...(component ? [tagText(component)] : []), close]);
  const content = frame(n('content'), 'column', 'fill', 'hug', { padding: [OVERLAY_PAD, OVERLAY_PAD, OVERLAY_PAD, OVERLAY_PAD], gap: FIELD_GAP }, contentNodes(screen.blocks, w - OVERLAY_PAD * 2, annotate));
  const panel = frame(modal ? n('dialog') : n('side_panel'), 'column', w, 'hug', {
    fill: PAPER, stroke: line(), radius: 12, ...(modal ? {} : { minHeight: BODY_MIN_H }),
  }, [head, content]);
  // Diálogo: centrado y a 56 px de la barra (y 56 de margen abajo). Panel lateral: al final de la fila y a toda la altura.
  return frame(n('body'), 'row', 'fill', 'hug', modal
    ? { minHeight: BODY_MIN_H, padding: [56, 0, 56, 0], fill: DIM, justify: 'center', align: 'start' }
    : { minHeight: BODY_MIN_H, fill: DIM, justify: 'end', align: 'start' }, [panel]);
}

function screenNode(screen: SketchScreen, options: SketchDrawOptions): FigmaFrame {
  const annotate = options.annotations !== false;
  if (screen.overlay) return pageFrame(screen, overlayBody(screen, screen.overlay, annotate));
  const narrow = !screen.nav && screen.blocks.length <= 7;
  const left = (screen.nav ? SIDEBAR_W : 0) + 40;
  const contentW = narrow ? NARROW_W : FRAME_W - left - 40;
  const children = contentNodes(screen.blocks, contentW, annotate);

  // La barra lateral llega al fondo sin hijos `fill` en altura: el cuerpo y el contenido son `hug` con alto mínimo,
  // y el filete que separa el menú es el borde izquierdo del contenido, que siempre mide lo mismo que el cuerpo.
  let body: FigmaFrame;
  if (narrow) {
    body = frame(n('body'), 'row', 'fill', 'hug', { minHeight: BODY_MIN_H, padding: [96, 40, 48, 40], justify: 'center', align: 'start' },
      [frame(n('content'), 'column', NARROW_W, 'hug', { gap: FIELD_GAP }, children)]);
  } else {
    const content = frame(n('content'), 'column', 'fill', 'hug', {
      minHeight: BODY_MIN_H, padding: [36, 40, 48, 40], gap: FIELD_GAP, ...(screen.nav ? { stroke: line(STROKE, ['left']) } : {}),
    }, children);
    body = frame(n('body'), 'row', 'fill', 'hug', { minHeight: BODY_MIN_H, align: 'start' }, screen.nav ? [sidebarNode(screen.nav, annotate ? screen.nav.component : undefined), content] : [content]);
  }

  return pageFrame(screen, body);
}

function pageFrame(screen: SketchScreen, body: FigmaFrame): FigmaFrame {
  const bar = frame(n('browser_bar'), 'row', 'fill', TOPBAR_H, { padding: [0, 40, 0, 23], gap: 37, align: 'center', stroke: line(STROKE, ['bottom']) }, [
    frame(n('controls'), 'row', 'hug', 'hug', { gap: 14, align: 'center' },
      [n('control_close'), n('control_minimize'), n('control_maximize')].map(name => frame(name, 'row', 14, 14, { radius: 7, stroke: line(1.8) }))),
    frame(n('address_bar'), 'row', 'fill', 32, { radius: 16, stroke: line(1.8) }),
  ]);
  const window = frame(n('window'), 'column', 'fill', 'hug', { minHeight: MIN_FRAME_H, radius: WINDOW_RADIUS, fill: PAPER, stroke: line() }, [bar, body]);

  const subtitle = [screen.module, screen.purpose].filter(Boolean).join(' · ');
  return frame(n('screen', { title: screen.title }), 'column', FRAME_W, 'hug', { gap: 8 }, [
    text(n('screen_title'), screen.title.toUpperCase(), 34),
    ...(subtitle ? [text(n('module_purpose'), subtitle, 16, NOTE)] : []),
    window,
  ]);
}

export function buildFigmaPayload(screens: SketchScreen[], projectName: string, options: SketchDrawOptions = {}): FigmaPayload {
  return { kind: 'qa-tracker/figma-wireframes', version: 1, project: projectName.replace(/\s+/g, ' ').trim().slice(0, 120), screens: screens.map(screen => screenNode(screen, options)) };
}
