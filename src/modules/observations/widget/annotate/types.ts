/** Modelo del editor de anotaciones. Todas las coordenadas están en píxeles de la imagen original. */
export type Tool = 'select' | 'rect' | 'oval' | 'line' | 'arrow' | 'text' | 'blur' | 'cover';
export type DrawTool = Exclude<Tool, 'select'>;
export type StrokeSize = 'thin' | 'medium' | 'thick';

export interface Point {
  x: number;
  y: number;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Styled {
  color: string;
  size: StrokeSize;
}

export interface RectShape extends Box, Styled {
  id: string;
  type: 'rect';
}

export interface OvalShape extends Box, Styled {
  id: string;
  type: 'oval';
}

interface Segment extends Styled {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface LineShape extends Segment {
  type: 'line';
}

export interface ArrowShape extends Segment {
  type: 'arrow';
}

/** `x`,`y` = esquina superior izquierda; `w`,`h` = caja medida al crear el texto. */
export interface TextShape extends Box, Styled {
  id: string;
  type: 'text';
  text: string;
}

export interface BlurShape extends Box {
  id: string;
  type: 'blur';
}

/** Rectángulo relleno y opaco (sin color ni grosor): oculta de verdad lo que hay debajo. */
export interface CoverShape extends Box {
  id: string;
  type: 'cover';
}

export type Shape = RectShape | OvalShape | LineShape | ArrowShape | TextShape | BlurShape | CoverShape;

export interface Style {
  color: string;
  size: StrokeSize;
}
