export const SKETCH_HELP_STORAGE_KEY = 'qa-tracker:bocetos-ayuda:v1';

/** Por defecto desplegada; solo «0» la deja plegada. Nunca lanza (modo privado, cuota, SSR). */
export function readSketchHelpOpen(): boolean {
  try {
    return globalThis.localStorage?.getItem(SKETCH_HELP_STORAGE_KEY) !== '0';
  } catch {
    return true;
  }
}

export function writeSketchHelpOpen(open: boolean): void {
  try {
    globalThis.localStorage?.setItem(SKETCH_HELP_STORAGE_KEY, open ? '1' : '0');
  } catch {
    // Sin almacenamiento: el estado vale solo para esta visita.
  }
}
