/**
 * Geometría pura del widget (sin DOM): ancho del drawer y posición del botón flotante.
 * Se separa del cargador para poder probarla con node:test.
 */
export const DRAWER_DEFAULT_WIDTH = 420;
export const DRAWER_MIN_WIDTH = 360;
export const DRAWER_MAX_WIDTH = 760;
/** Ancho que debe quedar libre para la aplicación anfitriona. */
export const HOST_MIN_VISIBLE = 320;
export const DRAG_THRESHOLD_PX = 5;
export const BUTTON_MARGIN = 8;
export const BUTTON_DRAWER_GAP = 16;
export const MOBILE_MAX_WIDTH = 479;

export interface Size {
  width: number;
  height: number;
}

export interface Point {
  left: number;
  top: number;
}

/** Distancia en px al borde horizontal y vertical más cercano. */
export interface AnchoredPosition {
  h: 'left' | 'right';
  dx: number;
  v: 'top' | 'bottom';
  dy: number;
}

const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

export function drawerWidthBounds(viewportWidth: number): { min: number; max: number } {
  const min = DRAWER_MIN_WIDTH;
  const available = finite(viewportWidth) ? viewportWidth - HOST_MIN_VISIBLE : min;
  return { min, max: Math.max(min, Math.min(DRAWER_MAX_WIDTH, available)) };
}

export function clampDrawerWidth(width: number, viewportWidth: number): number {
  const { min, max } = drawerWidthBounds(viewportWidth);
  const value = finite(width) ? Math.round(width) : DRAWER_DEFAULT_WIDTH;
  return Math.min(max, Math.max(min, value));
}

export function exceedsDragThreshold(dx: number, dy: number, threshold: number = DRAG_THRESHOLD_PX): boolean {
  return Math.hypot(dx, dy) >= threshold;
}

export function clampPoint(point: Point, size: Size, viewport: Size, reservedRight = 0): Point {
  const minX = BUTTON_MARGIN;
  const minY = BUTTON_MARGIN;
  const maxX = Math.max(minX, viewport.width - (finite(reservedRight) ? reservedRight : 0) - BUTTON_MARGIN - size.width);
  const maxY = Math.max(minY, viewport.height - BUTTON_MARGIN - size.height);
  const left = finite(point.left) ? point.left : minX;
  const top = finite(point.top) ? point.top : minY;
  const x = Math.min(maxX, Math.max(minX, left));
  const y = Math.min(maxY, Math.max(minY, top));
  return { left: Number.isFinite(x) ? x : minX, top: Number.isFinite(y) ? y : minY };
}

export function toAnchored(point: Point, size: Size, viewport: Size): AnchoredPosition {
  const right = viewport.width - (point.left + size.width);
  const bottom = viewport.height - (point.top + size.height);
  const h = point.left + size.width / 2 < viewport.width / 2 ? 'left' : 'right';
  const v = point.top + size.height / 2 < viewport.height / 2 ? 'top' : 'bottom';
  return {
    h,
    dx: Math.max(0, h === 'left' ? point.left : right),
    v,
    dy: Math.max(0, v === 'top' ? point.top : bottom),
  };
}

export function fromAnchored(anchored: AnchoredPosition, size: Size, viewport: Size): Point {
  return {
    left: anchored.h === 'left' ? anchored.dx : viewport.width - size.width - anchored.dx,
    top: anchored.v === 'top' ? anchored.dy : viewport.height - size.height - anchored.dy,
  };
}

export function resolveButtonPoint(anchored: AnchoredPosition, size: Size, viewport: Size, reservedRight = 0): Point {
  return clampPoint(fromAnchored(anchored, size, viewport), size, viewport, reservedRight);
}

export function defaultAnchored(
  position: 'bottom-right' | 'bottom-left',
  offset: { bottom: number; side: number },
): AnchoredPosition {
  return { h: position === 'bottom-left' ? 'left' : 'right', dx: offset.side, v: 'bottom', dy: offset.bottom };
}

export function isAnchoredPosition(value: unknown): value is AnchoredPosition {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return (
    (v.h === 'left' || v.h === 'right') &&
    (v.v === 'top' || v.v === 'bottom') &&
    finite(v.dx) &&
    v.dx >= 0 &&
    finite(v.dy) &&
    v.dy >= 0
  );
}
