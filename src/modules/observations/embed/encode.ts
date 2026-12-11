/**
 * Codificación JPEG compartida por la captura (capture.ts) y el editor de anotaciones.
 * Reescala a un ancho máximo y baja la calidad (y luego el tamaño) hasta que el data URL
 * cabe en OBSERVATION_LIMITS.screenshot.
 */
import { OBSERVATION_LIMITS } from '../types/contract';

export const ENCODE_MAX_WIDTH = 1600;
export const ENCODE_MIN_WIDTH = 480;
export const DEFAULT_QUALITIES: readonly number[] = [0.82, 0.7, 0.58, 0.45];

export class EncodeFailure extends Error {
  constructor() {
    super('encode-failed');
  }
}

/** Parte mínima de un canvas que necesita `encodeJpeg` (permite simularlo en pruebas). */
export interface EncodeCanvas {
  width: number;
  height: number;
  getContext(type: '2d'): { drawImage(source: never, x: number, y: number, w: number, h: number): void } | null;
  toDataURL(type: string, quality?: number): string;
}

export interface EncodeOptions {
  qualities?: readonly number[];
  limit?: number;
  createCanvas?: () => EncodeCanvas;
}

export function encodeJpeg(
  source: HTMLCanvasElement | HTMLVideoElement | HTMLImageElement,
  sw: number,
  sh: number,
  options: EncodeOptions = {},
): string {
  const qualities = options.qualities ?? DEFAULT_QUALITIES;
  const limit = options.limit ?? OBSERVATION_LIMITS.screenshot;
  const createCanvas = options.createCanvas ?? (() => document.createElement('canvas'));
  let width = Math.min(sw, ENCODE_MAX_WIDTH);
  for (;;) {
    const height = Math.max(1, Math.round((sh * width) / sw));
    const canvas = createCanvas();
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new EncodeFailure();
    ctx.drawImage(source as never, 0, 0, width, height);
    for (const quality of qualities) {
      const dataUrl = canvas.toDataURL('image/jpeg', quality);
      if (dataUrl.length <= limit) return dataUrl;
    }
    if (width <= ENCODE_MIN_WIDTH) throw new EncodeFailure();
    width = Math.max(ENCODE_MIN_WIDTH, Math.round(width * 0.8));
  }
}
