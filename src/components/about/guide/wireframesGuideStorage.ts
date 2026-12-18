export const WIREFRAMES_GUIDE_STORAGE_KEY = 'qa-tracker:guia-wireframes:v1';

/** `true` si la persona ya vio la invitación o la guía. Nunca lanza (modo privado, cuota, SSR). */
export function hasSeenWireframesGuide(): boolean {
  try {
    return globalThis.localStorage?.getItem(WIREFRAMES_GUIDE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

/** Marca la guía como vista. Sin almacenamiento disponible, solo vale hasta recargar. */
export function markWireframesGuideSeen(): void {
  try {
    globalThis.localStorage?.setItem(WIREFRAMES_GUIDE_STORAGE_KEY, '1');
  } catch {
    // Sin almacenamiento: la invitación volverá a aparecer en la próxima carga.
  }
}
