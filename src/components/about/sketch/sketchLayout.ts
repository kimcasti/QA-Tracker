// Tipos y medidas compartidas por los dos dibujantes de bocetos (a mano alzada y estilo de la librería).
// Vive aparte para que `sketchSvg.ts` y `cleanSvg.ts` no se importen en círculo.
import type { SketchBlock } from '../../../services/sketchWireframeService';

export type SvgNode = {
  tag: 'svg' | 'g' | 'path' | 'text' | 'rect' | 'circle' | 'line' | 'title';
  attrs: Record<string, string | number>;
  children?: Array<SvgNode | string>;
};

/** Un boceto dibujado: su árbol y el tamaño del marco con su título. */
export type Drawing = { node: SvgNode; width: number; height: number };

export const FRAME_W = 1280;
export const MIN_FRAME_H = 800;
export const TITLE_H = 76;
export const TOPBAR_H = 56;
export const SIDEBAR_W = 230;
export const BLOCK_GAP = 28;
export const NARROW_W = 440;

/** Los campos que ocupan el ancho completo en la rejilla de dos columnas. */
export const isWide = (block: SketchBlock) => block.type === 'field' && (block.kind === 'textarea' || block.kind === 'file');

/**
 * Opciones de dibujo. Con las de por defecto (`annotations` true, `style` 'sketch') la salida es la de siempre.
 * `library` solo cuenta con `style: 'library'`: elige la «piel» del dibujo limpio.
 */
export type SketchDrawOptions = {
  annotations?: boolean;
  style?: 'sketch' | 'library';
  library?: 'antd' | 'mui' | 'chakra' | 'custom';
};

/**
 * Colores del dibujo limpio (contenido del wireframe, no interfaz). Literales por la misma razón que
 * `SKETCH_INK`: Figma importa el SVG y no puede resolver variables CSS ni clases.
 */
export const SKETCH_CLEAN = {
  ink: '#1F1F1F',
  border: '#8C8C8C',
  fill: '#F5F5F5',
  placeholder: '#D9D9D9',
  note: '#5B5B5B',
  primaryFill: '#1F1F1F',
  primaryText: '#FFFFFF',
  chipBg: '#E8F8FC',
  chipText: '#123F68',
  paper: '#FFFFFF',
  /** Fondo atenuado de las pantallas con overlay (diálogo o panel lateral). */
  dim: '#E6E6E6',
} as const;

// ---------- Pantallas con overlay (diálogo o panel lateral) ----------

export const MODAL_W = 640;
export const DRAWER_W = 520;
/** Separación entre la barra superior y el diálogo. */
export const MODAL_TOP = 56;
/** Alto de la cabecera del panel (título, «✕» y separador). */
export const OVERLAY_HEAD_H = 60;
/** Margen interior del panel. */
export const OVERLAY_PAD = 28;

/** Ancho y posición horizontal del panel: el diálogo va centrado y el panel lateral pegado a la derecha. */
export function overlayPanel(kind: 'modal' | 'drawer'): { x: number; w: number } {
  return kind === 'modal' ? { x: (FRAME_W - MODAL_W) / 2, w: MODAL_W } : { x: FRAME_W - DRAWER_W, w: DRAWER_W };
}

// ---------- Pieles del estilo de la librería ----------

export type Library = NonNullable<SketchDrawOptions['library']>;

/** Diferencias pequeñas pero visibles entre librerías; las usan el dibujo SVG y el Auto Layout de Figma. */
export type Skin = { r: number; upper: boolean; outlined: boolean; searchLeft: boolean; plainHead: boolean };

export const SKINS: Record<Library, Skin> = {
  antd: { r: 6, upper: false, outlined: false, searchLeft: false, plainHead: false },
  mui: { r: 4, upper: true, outlined: true, searchLeft: true, plainHead: false },
  chakra: { r: 6, upper: false, outlined: false, searchLeft: true, plainHead: true },
  custom: { r: 6, upper: false, outlined: false, searchLeft: true, plainHead: false },
};

/** Sin librería indicada (o una desconocida) se usa la piel neutra `custom`. */
export const skinFor = (library?: Library): Skin => SKINS[library ?? 'custom'] ?? SKINS.custom;
