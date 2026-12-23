/**
 * Indicador de carga del panel: desde que se crea el iframe hasta que envía `ready`.
 * Lo importan el cargador y el formulario: este módulo no debe importar nada.
 */

/** Bugito del indicador (archivo estático de `public/`) y su tamaño en pantalla. */
export const LOADING_IMAGE = { path: '/widget/bugito-cargando-v1.webp', width: 40, height: 64 } as const;

/** Plazo sin `ready` a partir del cual se avisa de la demora y se ofrece cerrar. */
export const SLOW_LOADING_MS = 15_000;

export type LoadingState = 'loading' | 'slow' | 'done';

export function createLoadingWatch(onChange: (state: LoadingState) => void) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const stop = () => {
    clearTimeout(timer);
    timer = undefined;
  };
  return {
    start() {
      stop();
      onChange('loading');
      timer = setTimeout(() => onChange('slow'), SLOW_LOADING_MS);
    },
    ready() {
      stop();
      onChange('done');
    },
    /** Abandona la carga en curso (se descarta el iframe): oculta el indicador. */
    reset() {
      stop();
      onChange('done');
    },
    /** Cancela el aviso pendiente sin notificar nada. */
    stop,
  };
}
