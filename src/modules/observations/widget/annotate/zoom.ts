// Lógica pura (sin DOM) del zoom del editor de captura.
// El zoom es relativo al "ajustar al ancho": 1 = la imagen ocupa todo el ancho útil del escenario.

export const ZOOM_LEVELS = [0.5, 0.75, 1, 1.5, 2, 3, 4, 5] as const;
export const DEFAULT_ZOOM = 1;
/** La vista ajustada al ancho nunca amplía por encima de 2 veces el tamaño natural. */
export const MAX_FIT_SCALE = 2;
const MIN_FIT_SCALE = 0.01;
const EPSILON = 1e-6;

/** Siguiente nivel de zoom (o el anterior), aunque `current` no sea un nivel exacto. En los extremos se queda. */
export function nextZoom(current: number, direction: 'in' | 'out'): number {
  const first = ZOOM_LEVELS[0];
  const last = ZOOM_LEVELS[ZOOM_LEVELS.length - 1];
  if (!Number.isFinite(current)) return DEFAULT_ZOOM;
  if (direction === 'in') {
    const found = ZOOM_LEVELS.find(level => level > current + EPSILON);
    return found ?? last;
  }
  for (let i = ZOOM_LEVELS.length - 1; i >= 0; i -= 1) {
    if (ZOOM_LEVELS[i] < current - EPSILON) return ZOOM_LEVELS[i];
  }
  return first;
}

/** Escala (px de pantalla por px de imagen) que ajusta la imagen al ancho útil del escenario. */
export function fitWidthScale(stageWidth: number, padding: number, naturalWidth: number): number {
  if (!(naturalWidth > 0)) return 1;
  const available = (Number.isFinite(stageWidth) ? stageWidth : 0) - 2 * padding;
  return Math.max(MIN_FIT_SCALE, Math.min(MAX_FIT_SCALE, available / naturalWidth));
}

export interface ScrollForZoomInput {
  /** Desplazamiento actual en este eje. */
  scroll: number;
  /** Posición del punto de anclaje dentro de la vista visible (0 = borde). */
  anchor: number;
  /** Tamaño de la imagen en pantalla antes y después del zoom. */
  oldSize: number;
  newSize: number;
  /** Relleno alrededor de la imagen dentro del contenido desplazable. */
  padding: number;
  /** Tamaño visible del escenario en este eje. */
  viewportSize: number;
}

/** Nuevo scroll (un eje) que mantiene bajo el anclaje el mismo punto de la imagen. */
export function scrollForZoom({ scroll, anchor, oldSize, newSize, padding, viewportSize }: ScrollForZoomInput): number {
  if (!(oldSize > 0) || !(newSize > 0)) return 0;
  // Cuando el contenido es menor que la vista queda centrado: ese margen no es scroll.
  const offsetOld = Math.max(0, (viewportSize - oldSize - 2 * padding) / 2);
  const offsetNew = Math.max(0, (viewportSize - newSize - 2 * padding) / 2);
  const imagePoint = Math.min(oldSize, Math.max(0, scroll + anchor - padding - offsetOld));
  const wanted = (imagePoint / oldSize) * newSize + padding + offsetNew - anchor;
  const max = Math.max(0, newSize + 2 * padding - viewportSize);
  return Math.min(max, Math.max(0, wanted));
}
