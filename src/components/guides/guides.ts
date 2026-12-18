import type { BugitoPose } from '../bugito/poses';

/** Un paso de la guía: título, un párrafo corto y, si ayuda, una lista breve. */
export interface GuideStep {
  id: string;
  title: string;
  body: string;
  items?: string[];
}

export interface ProductGuide {
  /** Identificador estable: forma parte de la clave de almacenamiento. */
  id: string;
  /** Sube la versión para que la guía vuelva a abrirse sola a quien ya la vio. */
  version: number;
  pose: BugitoPose;
  /** Título de la guía; también es el nombre accesible del diálogo. */
  title: string;
  /** Texto del botón corto o nombre accesible alternativo. */
  label: string;
  steps: GuideStep[];
}

/** Lo mínimo de `Storage` que usa la guía (permite probarla sin navegador). */
export interface GuideStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function guideStorageKey(guide: Pick<ProductGuide, 'id' | 'version'>, userId: string | number): string {
  return `qa_guide_${guide.id}_v${guide.version}:${userId}`;
}

/** `localStorage` si el navegador lo deja usar; `null` si no (modo privado, cookies bloqueadas...). */
export function getBrowserGuideStorage(): GuideStorage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

/** Con cualquier fallo de lectura se da por vista: ante la duda, la guía no se abre sola. */
export function hasSeenGuide(storage: GuideStorage | null, key: string): boolean {
  if (!storage) return true;
  try {
    return storage.getItem(key) !== null;
  } catch {
    return true;
  }
}

export function markGuideSeen(storage: GuideStorage | null, key: string): void {
  if (!storage) return;
  try {
    storage.setItem(key, new Date().toISOString());
  } catch {
    // Sin almacenamiento no se recuerda, y la guía no se abre sola, así que no molesta.
  }
}

/** Se abre sola solo si hay usuario y todavía no vio esta versión de la guía. */
export function shouldAutoOpenGuide(options: {
  guide: Pick<ProductGuide, 'id' | 'version'>;
  userId?: string | number | null;
  storage?: GuideStorage | null;
}): boolean {
  const { guide, userId } = options;
  if (userId === undefined || userId === null || userId === '') return false;
  const storage = options.storage === undefined ? getBrowserGuideStorage() : options.storage;
  return !hasSeenGuide(storage, guideStorageKey(guide, userId));
}

export function clampGuideStep(index: number, total: number): number {
  if (total <= 0) return 0;
  return Math.min(Math.max(Math.trunc(index) || 0, 0), total - 1);
}

export function nextGuideStep(index: number, total: number): number {
  return clampGuideStep(index + 1, total);
}

export function previousGuideStep(index: number, total: number): number {
  return clampGuideStep(index - 1, total);
}
