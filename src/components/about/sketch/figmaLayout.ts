// Exportador PURO (sin React ni DOM) de los bocetos a marcos con Auto Layout para el plugin de Figma
// «QA Tracker · Bocetos». Reutiliza las medidas y colores de `sketchSvg.ts`, pero no recorta los textos:
// en Figma se ajustan solos. El plugin (`figma-plugin/`) valida este mismo contrato antes de crear nada.
import type { SketchBlock, SketchScreen } from '../../../services/sketchWireframeService';
import { BLOCK_GAP, FRAME_W, isWide, MIN_FRAME_H, NARROW_W, SIDEBAR_W, SKETCH_INK, STROKE, TOPBAR_H } from './sketchSvg';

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

const { ink: INK, highlight: YELLOW, note: NOTE, paper: PAPER } = SKETCH_INK;
const WINDOW_RADIUS = 14;
const BODY_MIN_H = MIN_FRAME_H - TOPBAR_H;
const FIELD_GAP = 22;
const COLUMN_GAP = 32;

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

const chevron = () => icon('Icono: desplegable', 14, 10, '<path d="M1 2L7 8L13 2"/>');
const calendar = () => icon('Icono: calendario', 22, 20, '<rect x="1" y="3" width="20" height="16"/><path d="M1 8H21M6 1V5M16 1V5"/>');
const upload = () => icon('Icono: subir archivo', 20, 24, '<path d="M10 21V6M4 12L10 5L16 12"/>');
const magnifier = () => icon('Icono: lupa', 20, 20, '<circle cx="8" cy="8" r="6"/><path d="M13 13L19 19"/>');
const chevronRight = () => icon('Icono: flecha', 10, 16, '<path d="M2 2L8 8L2 14"/>');
const noteArrow = () => icon('Icono: nota', 20, 24, '<path d="M3 4V14H17M12 9L17 14L12 19"/>', NOTE);
const underline = (width: number) => icon('Subrayado', width, 6, `<path d="M1 2.5L${width - 1} 3.5"/>`, INK, STROKE);
const cross = (width: number, height: number) => icon('Aspa', width, height, `<path d="M1 1L${width - 1} ${height - 1}M${width - 1} 1L1 ${height - 1}"/>`, INK, 1.4);

// ---------- Bloques ----------

type Field = Extract<SketchBlock, { type: 'field' }>;

function fieldNode(block: Field, maxWidth?: number): FigmaFrame {
  const name = `Campo: ${block.label}`;
  const caption = `${block.label}${block.required ? ' *' : ''}`;
  const limit = maxWidth ? { maxWidth: round1(maxWidth) } : {};
  if (block.kind === 'checkbox' || block.kind === 'radio') {
    const mark = frame(block.kind === 'checkbox' ? 'Casilla' : 'Opción', 'row', 22, 22, { stroke: line(), ...(block.kind === 'radio' ? { radius: 11 } : {}) });
    return frame(name, 'row', 'fill', 'hug', { gap: 14, align: 'center', ...limit }, [mark, text('Etiqueta', caption, 17)]);
  }
  // Texto, desplegable y fecha: relleno vertical 10 para que las tres cajas midan 44 (el icono de fecha mide 20). Área y archivo conservan 16.
  const base = { padding: [16, 16, 16, 16] as [number, number, number, number], stroke: line(), align: 'center' as const };
  const compact = { ...base, padding: [10, 16, 10, 16] as [number, number, number, number] };
  let box: FigmaFrame;
  if (block.kind === 'file') {
    box = frame('Zona de archivo', 'row', 'fill', 'hug', { ...base, stroke: line(STROKE, undefined, [9, 7]), minHeight: 68, justify: 'center' }, [upload()]);
  } else if (block.kind === 'textarea') {
    box = frame('Área de texto', 'row', 'fill', 'hug', { ...base, align: 'start', minHeight: 104 }, [scribble('Texto de ejemplo', 140)]);
  } else if (block.kind === 'select' || block.kind === 'date') {
    box = frame(block.kind === 'select' ? 'Lista desplegable' : 'Selector de fecha', 'row', 'fill', 'hug', { ...compact, minHeight: 44, justify: 'between' },
      [scribble('Texto de ejemplo', 120), block.kind === 'select' ? chevron() : calendar()]);
  } else {
    box = frame('Caja de texto', 'row', 'fill', 'hug', { ...compact, minHeight: 44 }, [scribble('Texto de ejemplo', 140)]);
  }
  return frame(name, 'column', 'fill', 'hug', { gap: 6, ...limit }, [text('Etiqueta', caption, 17), box]);
}

function headingNode(textValue: string, contentW: number): FigmaFrame {
  const underlineW = Math.round(Math.min(contentW, Math.max(80, textValue.length * 15)));
  return frame('Título', 'column', 'fill', 'hug', { gap: 4, padding: [0, 0, 6, 0] }, [text('Texto del título', textValue, 30), underline(underlineW)]);
}

function textNode(lines: number, contentW: number): FigmaFrame {
  const ratios = [1, 0.9, 0.96, 0.55];
  const children: FigmaNode[] = [];
  for (let i = 0; i < lines; i += 1) {
    const ratio = i === lines - 1 && lines > 1 ? 0.55 : ratios[i % 3];
    children.push(scribble(`Línea ${i + 1}`, contentW * ratio, 20, INK, 1.8));
  }
  return frame('Texto', 'column', 'fill', 'hug', { gap: 6, padding: [6, 0, 6, 0] }, children);
}

function buttonsNode(items: Array<{ label: string; primary?: boolean }>): FigmaFrame {
  const buttons = items.map(item => frame(`Botón: ${item.label}`, 'row', 'hug', 44, {
    padding: [0, 24, 0, 24], minWidth: 110, align: 'center', justify: 'center', radius: 10, stroke: line(), ...(item.primary ? { fill: YELLOW } : {}),
  }, [text('Etiqueta', item.label, 18, INK, 'hug', 'center')]));
  return frame('Botones', 'row', 'fill', 'hug', { wrap: true, gap: 16, crossGap: 14 }, buttons);
}

function tableNode(block: Extract<SketchBlock, { type: 'table' }>, contentW: number): FigmaFrame {
  const cols = block.columns.length;
  const cellW = contentW / cols;
  const cellBorder = (c: number) => (c < cols - 1 ? { stroke: line(1.4, ['right']) } : {});
  const header = frame('Cabecera', 'row', 'fill', 'hug', { stroke: line(2.6, ['bottom']) },
    block.columns.map((name, c) => frame(`Columna: ${name}`, 'row', 'fill', 'hug', { minHeight: 44, padding: [8, 12, 8, 12], align: 'center', ...cellBorder(c) }, [text('Título de columna', name, 17)])));
  const rows: FigmaNode[] = [header];
  for (let r = 0; r < block.rows; r += 1) {
    const cells = Array.from({ length: cols }, (_, c) => {
      const ratio = 0.35 + ((r * 3 + c * 5) % 4) * 0.12;
      return frame(`Celda ${r + 1}.${c + 1}`, 'row', 'fill', 'hug', { minHeight: 40, padding: [0, 12, 0, 12], align: 'center', ...cellBorder(c) },
        [scribble('Dato de ejemplo', Math.min(cellW * ratio, cellW - 24), 8, INK, 1.5)]);
    });
    rows.push(frame(`Fila ${r + 1}`, 'row', 'fill', 'hug', r < block.rows - 1 ? { stroke: line(1.4, ['bottom']) } : {}, cells));
  }
  return frame('Tabla', 'column', 'fill', 'hug', { stroke: line() }, rows);
}

function listNode(items: string[]): FigmaFrame {
  const rows = items.map((item, i) => frame(`Elemento: ${item}`, 'row', 'fill', 'hug', {
    minHeight: 48, padding: [0, 14, 0, 14], gap: 14, align: 'center', ...(i < items.length - 1 ? { stroke: line(1.4, ['bottom']) } : {}),
  }, [frame('Casilla', 'row', 18, 18, { stroke: line(1.8) }), text('Texto del elemento', item, 18), chevronRight()]));
  return frame('Lista', 'column', 'fill', 'hug', { stroke: line() }, rows);
}

function cardsNode(items: string[], contentW: number): FigmaFrame {
  const gap = 20;
  const perRow = Math.max(1, Math.min(items.length, Math.floor((contentW + gap) / (160 + gap))));
  // Hacia abajo: con un decimal de más la suma superaría el ancho y la última tarjeta saltaría de fila.
  const cardW = Math.floor(((contentW - gap * (perRow - 1)) / perRow) * 10) / 10;
  const cards = items.map(item => frame(`Tarjeta: ${item}`, 'column', cardW, 'hug', { padding: [10, 10, 18, 10], gap: 10, stroke: line() }, [
    frame('Imagen', 'row', 'fill', 92, { stroke: line(1.8), align: 'center', justify: 'center' }, [cross(Math.max(12, Math.round(cardW - 24)), 88)]),
    text('Título de la tarjeta', item, 17),
  ]));
  return frame('Tarjetas', 'row', 'fill', 'hug', { wrap: true, gap, crossGap: gap }, cards);
}

function tabsNode(block: Extract<SketchBlock, { type: 'tabs' }>): FigmaFrame {
  const tabs = block.items.map((item, i) => frame(`Pestaña: ${item}`, 'row', 'hug', 44, {
    minWidth: 90, padding: [0, 20, 0, 20], align: 'center', justify: 'center', stroke: line(), ...(i === block.active ? { fill: YELLOW } : {}),
  }, [text('Etiqueta', item, 17, INK, 'hug', 'center')]));
  return frame('Pestañas', 'row', 'fill', 'hug', { wrap: true, gap: 8, crossGap: 8, stroke: line(STROKE, ['bottom']) }, tabs);
}

function searchNode(placeholder?: string): FigmaFrame {
  return frame('Búsqueda', 'row', 'fill', 44, { maxWidth: 520, padding: [0, 20, 0, 20], gap: 12, align: 'center', radius: 22, stroke: line() },
    [magnifier(), ...(placeholder ? [text('Texto de ayuda', placeholder, 17, NOTE)] : [])]);
}

function alertNode(content: string): FigmaFrame {
  const sign = frame('Signo', 'row', 28, 28, { align: 'center', justify: 'center', radius: 14, stroke: line(1.8) }, [text('Signo de exclamación', '!', 20, INK, 'hug', 'center')]);
  return frame('Aviso', 'row', 'fill', 'hug', { padding: [14, 16, 14, 16], gap: 14, align: 'center', radius: 10, stroke: line() }, [sign, text('Texto del aviso', content, 17)]);
}

function noteNode(content: string): FigmaFrame {
  return frame('Nota', 'row', 'fill', 'hug', { padding: [4, 0, 4, 0], gap: 12, align: 'start' }, [noteArrow(), text('Texto de la nota', content, 16, NOTE)]);
}

function blockNode(block: SketchBlock, contentW: number): FigmaFrame {
  switch (block.type) {
    case 'heading': return headingNode(block.text, contentW);
    case 'text': return textNode(block.lines, contentW);
    case 'field': return fieldNode(block);
    case 'buttons': return buttonsNode(block.items);
    case 'table': return tableNode(block, contentW);
    case 'list': return listNode(block.items);
    case 'cards': return cardsNode(block.items, contentW);
    case 'tabs': return tabsNode(block);
    case 'search': return searchNode(block.placeholder);
    case 'alert': return alertNode(block.text);
    case 'note': return noteNode(block.text);
  }
}

// ---------- Pantalla ----------

function contentNodes(blocks: SketchBlock[], contentW: number): FigmaNode[] {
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
        ? frame('Fila de campos', 'row', 'fill', 'hug', { gap: COLUMN_GAP, align: 'start' }, [fieldNode(block), fieldNode(pair)])
        : fieldNode(block, colW));
      i += pair ? 2 : 1;
      continue;
    }
    const node = blockNode(block, contentW);
    // El hueco tras un campo es de 22 y tras el resto de 28: la columna usa 22 y el resto añade los 6 de diferencia.
    out.push(block.type === 'field' || last ? node : frame(`Bloque · ${node.name}`, 'column', 'fill', 'hug', { padding: [0, 0, BLOCK_GAP - FIELD_GAP, 0] }, [node]));
    i += 1;
  }
  return out;
}

function sidebarNode(nav: NonNullable<SketchScreen['nav']>): FigmaFrame {
  const items = nav.items.map((item, k) => frame(`Menú: ${item}`, 'row', 'fill', 'hug', {
    minHeight: 42, padding: [0, 16, 0, 16], align: 'center', ...(k === nav.active ? { fill: YELLOW, stroke: line() } : {}),
  }, [text('Etiqueta', item, 18)]));
  return frame('Barra lateral', 'column', SIDEBAR_W, 'hug', { padding: [28, 16, 28, 16], gap: 12 }, items);
}

function screenNode(screen: SketchScreen): FigmaFrame {
  const narrow = !screen.nav && screen.blocks.length <= 7;
  const left = (screen.nav ? SIDEBAR_W : 0) + 40;
  const contentW = narrow ? NARROW_W : FRAME_W - left - 40;
  const children = contentNodes(screen.blocks, contentW);

  // La barra lateral llega al fondo sin hijos `fill` en altura: el cuerpo y el contenido son `hug` con alto mínimo,
  // y el filete que separa el menú es el borde izquierdo del contenido, que siempre mide lo mismo que el cuerpo.
  let body: FigmaFrame;
  if (narrow) {
    body = frame('Cuerpo', 'row', 'fill', 'hug', { minHeight: BODY_MIN_H, padding: [96, 40, 48, 40], justify: 'center', align: 'start' },
      [frame('Contenido', 'column', NARROW_W, 'hug', { gap: FIELD_GAP }, children)]);
  } else {
    const content = frame('Contenido', 'column', 'fill', 'hug', {
      minHeight: BODY_MIN_H, padding: [36, 40, 48, 40], gap: FIELD_GAP, ...(screen.nav ? { stroke: line(STROKE, ['left']) } : {}),
    }, children);
    body = frame('Cuerpo', 'row', 'fill', 'hug', { minHeight: BODY_MIN_H, align: 'start' }, screen.nav ? [sidebarNode(screen.nav), content] : [content]);
  }

  const bar = frame('Barra del navegador', 'row', 'fill', TOPBAR_H, { padding: [0, 40, 0, 23], gap: 37, align: 'center', stroke: line(STROKE, ['bottom']) }, [
    frame('Controles', 'row', 'hug', 'hug', { gap: 14, align: 'center' },
      ['Controles: cerrar', 'Controles: minimizar', 'Controles: ampliar'].map(name => frame(name, 'row', 14, 14, { radius: 7, stroke: line(1.8) }))),
    frame('Barra de direcciones', 'row', 'fill', 32, { radius: 16, stroke: line(1.8) }),
  ]);
  const window = frame('Ventana', 'column', 'fill', 'hug', { minHeight: MIN_FRAME_H, radius: WINDOW_RADIUS, fill: PAPER, stroke: line() }, [bar, body]);

  const subtitle = [screen.module, screen.purpose].filter(Boolean).join(' · ');
  return frame(`Pantalla: ${screen.title}`, 'column', FRAME_W, 'hug', { gap: 8 }, [
    text('Título de la pantalla', screen.title.toUpperCase(), 34),
    ...(subtitle ? [text('Módulo y propósito', subtitle, 16, NOTE)] : []),
    window,
  ]);
}

export function buildFigmaPayload(screens: SketchScreen[], projectName: string): FigmaPayload {
  return { kind: 'qa-tracker/figma-wireframes', version: 1, project: projectName.replace(/\s+/g, ' ').trim().slice(0, 120), screens: screens.map(screenNode) };
}
