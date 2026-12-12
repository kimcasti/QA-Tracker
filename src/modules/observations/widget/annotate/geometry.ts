/** Geometría pura del editor (sin DOM). Coordenadas en píxeles de la imagen original. */
import type { Box, DrawTool, Point, Shape, Style, StrokeSize } from './types';

/** Color del rectángulo opaco de la herramienta «Tapar». */
export const COVER_COLOR = '#111827';

/** Un trazo más pequeño que esto (en píxeles de pantalla) se considera accidental. */
export const MIN_SHAPE_SCREEN_PX = 6;
export const MAX_TEXT_LENGTH = 200;
export const TEXT_LINE_HEIGHT = 1.25;

export function normalizeRect(a: Point, b: Point): Box {
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) };
}

export function clampToImage(p: Point, width: number, height: number): Point {
  return { x: Math.min(Math.max(p.x, 0), width), y: Math.min(Math.max(p.y, 0), height) };
}

/** `min` en píxeles de imagen. Cajas: se descartan si cualquiera de los lados es menor; líneas: por longitud. */
export function isTooSmall(kind: 'rect' | 'oval' | 'blur' | 'cover' | 'line' | 'arrow', a: Point, b: Point, min: number): boolean {
  if (kind === 'line' || kind === 'arrow') return Math.hypot(b.x - a.x, b.y - a.y) < min;
  const box = normalizeRect(a, b);
  return box.w < min || box.h < min;
}

const STROKE_BASE_DIVISOR = 320;

/** Grosor de trazo en píxeles de imagen; escala con el ancho para verse igual en pantalla y exportado. */
export function strokeWidth(size: StrokeSize, imageWidth: number): number {
  if (size === 'thin') return Math.max(2, Math.round(imageWidth / 640));
  if (size === 'thick') return Math.max(5, Math.round(imageWidth / 160));
  return Math.max(3, Math.round(imageWidth / STROKE_BASE_DIVISOR));
}

export function fontSize(size: StrokeSize, imageWidth: number): number {
  if (size === 'thin') return Math.max(13, Math.round(imageWidth / 80));
  if (size === 'thick') return Math.max(24, Math.round(imageWidth / 32));
  return Math.max(18, Math.round(imageWidth / 55));
}

/** Tamaño del bloque de pixelado: al menos 16 px y proporcional al ancho de la imagen. */
export function blurBlockSize(imageWidth: number): number {
  return Math.max(16, Math.round(imageWidth / 80));
}

export function shapeBounds(shape: Shape): Box {
  if (shape.type === 'line' || shape.type === 'arrow') {
    return normalizeRect({ x: shape.x1, y: shape.y1 }, { x: shape.x2, y: shape.y2 });
  }
  return { x: shape.x, y: shape.y, w: shape.w, h: shape.h };
}

function inBox(box: Box, p: Point, tol: number): boolean {
  return p.x >= box.x - tol && p.x <= box.x + box.w + tol && p.y >= box.y - tol && p.y <= box.y + box.h + tol;
}

export function distanceToSegment(p: Point, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lengthSq = dx * dx + dy * dy;
  if (lengthSq === 0) return Math.hypot(p.x - x1, p.y - y1);
  const t = Math.min(1, Math.max(0, ((p.x - x1) * dx + (p.y - y1) * dy) / lengthSq));
  return Math.hypot(p.x - (x1 + t * dx), p.y - (y1 + t * dy));
}

/** Rectángulo y óvalo: borde o interior. Línea y flecha: distancia al segmento. Texto, desenfoque y tapado: su caja. */
export function hitTest(shape: Shape, p: Point, tol: number): boolean {
  switch (shape.type) {
    case 'rect':
    case 'text':
    case 'blur':
    case 'cover':
      return inBox(shape, p, tol);
    case 'oval': {
      const rx = shape.w / 2 + tol;
      const ry = shape.h / 2 + tol;
      const dx = p.x - (shape.x + shape.w / 2);
      const dy = p.y - (shape.y + shape.h / 2);
      return (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) <= 1;
    }
    case 'line':
    case 'arrow':
      return distanceToSegment(p, shape.x1, shape.y1, shape.x2, shape.y2) <= tol;
  }
}

/** La forma más alta del orden de pintado bajo el punto. */
export function findShapeAt(shapes: readonly Shape[], p: Point, tol: number): Shape | undefined {
  for (let i = shapes.length - 1; i >= 0; i -= 1) {
    if (hitTest(shapes[i], p, tol)) return shapes[i];
  }
  return undefined;
}

export function moveShape<T extends Shape>(shape: T, dx: number, dy: number): T {
  if (shape.type === 'line' || shape.type === 'arrow') {
    return { ...shape, x1: shape.x1 + dx, y1: shape.y1 + dy, x2: shape.x2 + dx, y2: shape.y2 + dy };
  }
  return { ...shape, x: shape.x + dx, y: shape.y + dy };
}

/** Limita un desplazamiento para que la caja de la forma no salga de la imagen. */
export function clampMove(shape: Shape, dx: number, dy: number, width: number, height: number): Point {
  const b = shapeBounds(shape);
  return {
    x: Math.min(Math.max(dx, -b.x), Math.max(width - (b.x + b.w), -b.x)),
    y: Math.min(Math.max(dy, -b.y), Math.max(height - (b.y + b.h), -b.y)),
  };
}

export interface ArrowHead {
  tip: Point;
  left: Point;
  right: Point;
  /** Centro de la base de la punta: la línea de la flecha termina aquí. */
  base: Point;
}

/** Puntos de la punta de flecha en (x2, y2), con `length` de lado y apertura de ±`spread` radianes. */
export function arrowHead(x1: number, y1: number, x2: number, y2: number, length: number, spread = Math.PI / 7): ArrowHead {
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const tip = { x: x2, y: y2 };
  const wing = (sign: number): Point => ({
    x: x2 - length * Math.cos(angle + sign * spread),
    y: y2 - length * Math.sin(angle + sign * spread),
  });
  const left = wing(-1);
  const right = wing(1);
  return { tip, left, right, base: { x: (left.x + right.x) / 2, y: (left.y + right.y) / 2 } };
}

/** Crea la forma de un trazo de `a` a `b`, o null si es demasiado pequeña. `text` se crea aparte. */
export function buildShape(
  tool: Exclude<DrawTool, 'text'>,
  id: string,
  a: Point,
  b: Point,
  style: Style,
  minSize: number,
): Shape | null {
  if (isTooSmall(tool, a, b, minSize)) return null;
  if (tool === 'line' || tool === 'arrow') {
    return { id, type: tool, x1: a.x, y1: a.y, x2: b.x, y2: b.y, color: style.color, size: style.size };
  }
  const box = normalizeRect(a, b);
  if (tool === 'blur' || tool === 'cover') return { id, type: tool, ...box };
  return { id, type: tool, ...box, color: style.color, size: style.size };
}
