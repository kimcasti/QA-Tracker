/**
 * Único camino de render del editor: lo usa el lienzo visible (tamaño natural, escalado con CSS)
 * y la exportación (mismo dibujo sobre un canvas a tamaño natural).
 */
import { encodeJpeg } from '../../embed/encode';
import { arrowHead, blurBlockSize, COVER_COLOR, fontSize, shapeBounds, strokeWidth, TEXT_LINE_HEIGHT } from './geometry';
import type { Shape, StrokeSize, TextShape } from './types';

export interface RenderOptions {
  /** Forma seleccionada: se le dibuja un borde discontinuo (solo en pantalla). */
  selectedId?: string | null;
  /** Exportación: nunca se dibujan adornos de interfaz. */
  forExport?: boolean;
}

export const FLATTEN_QUALITIES = [0.9, 0.82, 0.7, 0.58, 0.45];
const FONT_FAMILY = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
const GUIDE_COLOR = '#17b6d3';

export function textFont(size: StrokeSize, imageWidth: number): string {
  return `600 ${fontSize(size, imageWidth)}px ${FONT_FAMILY}`;
}

/** Caja (en px de imagen) que ocupará un texto. */
export function measureText(text: string, size: StrokeSize, imageWidth: number): { w: number; h: number } {
  const ctx = document.createElement('canvas').getContext('2d');
  const fs = fontSize(size, imageWidth);
  if (!ctx) return { w: Math.ceil(text.length * fs * 0.6), h: Math.ceil(fs * TEXT_LINE_HEIGHT) };
  ctx.font = textFont(size, imageWidth);
  return { w: Math.ceil(ctx.measureText(text).width), h: Math.ceil(fs * TEXT_LINE_HEIGHT) };
}

function isDark(hex: string): boolean {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return true;
  const n = parseInt(m[1], 16);
  const luminance = 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
  return luminance < 140;
}

function drawBlur(ctx: CanvasRenderingContext2D, shape: Extract<Shape, { type: 'blur' }>) {
  const canvas = ctx.canvas;
  // Intersección con el lienzo (la forma puede quedar parcialmente fuera).
  const x = Math.max(0, Math.floor(shape.x));
  const y = Math.max(0, Math.floor(shape.y));
  const w = Math.min(canvas.width, Math.ceil(shape.x + shape.w)) - x;
  const h = Math.min(canvas.height, Math.ceil(shape.y + shape.h)) - y;
  if (w <= 0 || h <= 0) return;
  const block = blurBlockSize(canvas.width);
  const small = document.createElement('canvas');
  small.width = Math.max(1, Math.ceil(w / block));
  small.height = Math.max(1, Math.ceil(h / block));
  const sctx = small.getContext('2d');
  if (!sctx) {
    // Sin canvas auxiliar no se puede pixelar: se tapa la zona para no dejar el dato a la vista.
    ctx.save();
    ctx.fillStyle = '#64748b';
    ctx.fillRect(x, y, w, h);
    ctx.restore();
    return;
  }
  sctx.imageSmoothingEnabled = true;
  sctx.imageSmoothingQuality = 'high';
  // Lo que hay debajo en este momento del orden de pintado (imagen + formas anteriores).
  sctx.drawImage(canvas, x, y, w, h, 0, 0, small.width, small.height);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(small, 0, 0, small.width, small.height, x, y, small.width * block, small.height * block);
  ctx.restore();
}

/** Relleno opaco: los límites se redondean hacia fuera para no dejar píxeles a medias en los bordes. */
function drawCover(ctx: CanvasRenderingContext2D, shape: Extract<Shape, { type: 'cover' }>) {
  const x = Math.floor(shape.x);
  const y = Math.floor(shape.y);
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = COVER_COLOR;
  ctx.fillRect(x, y, Math.ceil(shape.x + shape.w) - x, Math.ceil(shape.y + shape.h) - y);
  ctx.restore();
}

function drawText(ctx: CanvasRenderingContext2D, shape: TextShape, imageWidth: number) {
  const fs = fontSize(shape.size, imageWidth);
  ctx.save();
  ctx.font = textFont(shape.size, imageWidth);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(2, fs / 4);
  ctx.strokeStyle = isDark(shape.color) ? '#ffffff' : '#0f172a';
  const cy = shape.y + shape.h / 2;
  ctx.strokeText(shape.text, shape.x, cy);
  ctx.fillStyle = shape.color;
  ctx.fillText(shape.text, shape.x, cy);
  ctx.restore();
}

function drawShape(ctx: CanvasRenderingContext2D, shape: Shape, imageWidth: number) {
  if (shape.type === 'blur') return drawBlur(ctx, shape);
  if (shape.type === 'cover') return drawCover(ctx, shape);
  if (shape.type === 'text') return drawText(ctx, shape, imageWidth);
  const width = strokeWidth(shape.size, imageWidth);
  ctx.save();
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = shape.color;
  ctx.fillStyle = shape.color;
  ctx.beginPath();
  if (shape.type === 'rect') {
    ctx.rect(shape.x, shape.y, shape.w, shape.h);
    ctx.stroke();
  } else if (shape.type === 'oval') {
    ctx.ellipse(shape.x + shape.w / 2, shape.y + shape.h / 2, shape.w / 2, shape.h / 2, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (shape.type === 'line') {
    ctx.moveTo(shape.x1, shape.y1);
    ctx.lineTo(shape.x2, shape.y2);
    ctx.stroke();
  } else {
    const head = arrowHead(shape.x1, shape.y1, shape.x2, shape.y2, Math.max(width * 4, 14));
    ctx.moveTo(shape.x1, shape.y1);
    ctx.lineTo(head.base.x, head.base.y);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(head.tip.x, head.tip.y);
    ctx.lineTo(head.left.x, head.left.y);
    ctx.lineTo(head.right.x, head.right.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function drawSelection(ctx: CanvasRenderingContext2D, shape: Shape, imageWidth: number) {
  const unit = Math.max(1, imageWidth / 480);
  const pad = 4 * unit;
  const b = shapeBounds(shape);
  ctx.save();
  ctx.lineWidth = 1.5 * unit;
  ctx.setLineDash([6 * unit, 4 * unit]);
  ctx.strokeStyle = GUIDE_COLOR;
  ctx.strokeRect(b.x - pad, b.y - pad, b.w + pad * 2, b.h + pad * 2);
  ctx.restore();
}

export function renderAnnotations(
  ctx: CanvasRenderingContext2D,
  image: CanvasImageSource,
  shapes: readonly Shape[],
  options: RenderOptions = {},
): void {
  const { width, height } = ctx.canvas;
  ctx.clearRect(0, 0, width, height);
  ctx.drawImage(image, 0, 0, width, height);
  for (const shape of shapes) drawShape(ctx, shape, width);
  if (options.forExport) return;
  const selected = options.selectedId ? shapes.find(s => s.id === options.selectedId) : undefined;
  if (selected) drawSelection(ctx, selected, width);
}

/** Aplana imagen + formas en un JPEG que cabe en el límite de envío. Lanza EncodeFailure si no cabe. */
export function flattenToDataUrl(image: HTMLImageElement, shapes: readonly Shape[]): string {
  const width = image.naturalWidth;
  const height = image.naturalHeight;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas-unavailable');
  renderAnnotations(ctx, image, shapes, { forExport: true });
  return encodeJpeg(canvas, width, height, { qualities: FLATTEN_QUALITIES });
}
