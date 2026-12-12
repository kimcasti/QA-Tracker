/**
 * Preferencia de tamaño de letra del panel.
 *
 * EXCEPCIÓN A LA REGLA DE NO PERSISTIR: es lo ÚNICO que la extensión guarda en `localStorage` de su propia página
 * (clave `FONT_SCALE_KEY`, solo un número de la lista permitida). Nunca guarda aquí tokens, enlaces, borradores ni la
 * sesión (eso sigue en `chrome.storage.session`), y no usa `chrome.storage.local/sync`. Se aplica con la variable CSS
 * `--font-scale`, de la que depende el `font-size` de `:root` (ver panel.css): todo el texto está en `rem`.
 */
export const FONT_SCALE_KEY = 'qa-assistant.font-scale';
export const FONT_SCALES = [0.8, 0.9, 1, 1.1, 1.2, 1.3, 1.4, 1.5] as const;
export type FontScale = (typeof FONT_SCALES)[number];
export const DEFAULT_FONT_SCALE: FontScale = 1;

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

function defaultStorage(): StorageLike | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** Devuelve el valor si está en la lista permitida; si no, 100 %. */
export function sanitizeFontScale(value: unknown): FontScale {
  const number = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  return FONT_SCALES.find(scale => scale === number) ?? DEFAULT_FONT_SCALE;
}

export function readFontScale(storage: StorageLike | null = defaultStorage()): FontScale {
  try {
    return sanitizeFontScale(storage?.getItem(FONT_SCALE_KEY));
  } catch {
    return DEFAULT_FONT_SCALE;
  }
}

/** Guarda la preferencia; si el almacenamiento falla, el cambio sigue valiendo para esta sesión. */
export function writeFontScale(scale: FontScale, storage: StorageLike | null = defaultStorage()): boolean {
  try {
    storage?.setItem(FONT_SCALE_KEY, String(scale));
    return !!storage;
  } catch {
    return false;
  }
}

/** Un paso arriba (`1`) o abajo (`-1`), con tope en los extremos de la lista. */
export function stepFontScale(scale: FontScale, direction: 1 | -1): FontScale {
  const index = FONT_SCALES.indexOf(scale) + direction;
  return FONT_SCALES[Math.min(FONT_SCALES.length - 1, Math.max(0, index))];
}

export const fontScalePercent = (scale: FontScale): number => Math.round(scale * 100);

function applyToDocument(scale: FontScale) {
  try {
    document.documentElement.style.setProperty('--font-scale', String(scale));
  } catch {
    // Sin documento (pruebas en Node): no hay nada que aplicar.
  }
}

let current: FontScale = DEFAULT_FONT_SCALE;
const listeners = new Set<() => void>();

/** Lee la preferencia y la aplica de forma síncrona; se llama una vez al arrancar, antes de pintar la interfaz. */
export function initFontScale(): FontScale {
  current = readFontScale();
  applyToDocument(current);
  return current;
}

export const getFontScale = (): FontScale => current;

export function subscribeFontScale(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Cambia el tamaño en vivo, lo guarda y avisa a quien lo muestre. */
export function setFontScale(next: FontScale): void {
  const scale = sanitizeFontScale(next);
  if (scale === current) return;
  current = scale;
  applyToDocument(scale);
  writeFontScale(scale);
  listeners.forEach(listener => listener());
}
