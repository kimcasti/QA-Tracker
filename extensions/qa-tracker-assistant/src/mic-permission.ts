/**
 * Permiso del micrófono para el dictado por voz.
 *
 * En el panel lateral Chrome no muestra el aviso de permiso del micrófono, así que el dictado falla con `not-allowed`
 * hasta que el origen de la extensión lo tenga concedido. El permiso se pide una sola vez desde una página de la
 * extensión abierta en una pestaña (`mic-permission.html`); aquí solo se consulta su estado y se abre esa página.
 * Nunca se graba ni se guarda audio.
 */

declare const chrome: any;

export const MIC_PERMISSION_PAGE = 'mic-permission.html';

export type MicState = 'granted' | 'prompt' | 'denied' | 'unavailable';

export type MicStatus = {
  state: MicState;
  /** Escucha los cambios del permiso (p. ej. al concederlo en otra pestaña). Devuelve la función para dejar de escuchar. */
  watch: (listener: (state: MicState) => void) => () => void;
};

type PermissionsLike = {query?: (descriptor: {name: string}) => Promise<{state: string; addEventListener?: (type: string, listener: () => void) => void; removeEventListener?: (type: string, listener: () => void) => void}>};

function normalize(state: string): MicState {
  return state === 'granted' || state === 'denied' ? state : 'prompt';
}

/**
 * Consulta el estado actual del permiso del micrófono. Si el navegador no sabe consultarlo (o la consulta falla),
 * el estado es `unavailable` y se trata igual que `prompt`: nunca se asume que está concedido.
 */
export async function queryMicPermission(permissions: PermissionsLike | undefined = globalThis.navigator?.permissions as PermissionsLike | undefined): Promise<MicStatus> {
  try {
    if (!permissions || typeof permissions.query !== 'function') return {state: 'unavailable', watch: () => () => {}};
    const status = await permissions.query({name: 'microphone'});
    return {
      state: normalize(status.state),
      watch: listener => {
        const handler = () => listener(normalize(status.state));
        status.addEventListener?.('change', handler);
        return () => status.removeEventListener?.('change', handler);
      },
    };
  } catch {
    return {state: 'unavailable', watch: () => () => {}};
  }
}

type TabsLike = {tabs?: {create?: (options: {url: string}) => Promise<unknown> | void}; runtime?: {getURL?: (path: string) => string}};

/** Abre la página de permiso en una pestaña nueva. Devuelve `false` si no se pudo abrir. */
export async function openMicPermissionPage(browser: TabsLike = chrome as unknown as TabsLike): Promise<boolean> {
  try {
    if (!browser.tabs?.create || !browser.runtime?.getURL) return false;
    await browser.tabs.create({url: browser.runtime.getURL(MIC_PERMISSION_PAGE)});
    return true;
  } catch {
    return false;
  }
}

/** Traduce el fallo de `getUserMedia` a lo que la persona debe hacer. */
export function classifyMicError(error: unknown): 'not-allowed' | 'no-device' | 'failed' {
  const name = typeof error === 'object' && error && 'name' in error ? String((error as {name: unknown}).name) : '';
  if (name === 'NotFoundError' || name === 'OverconstrainedError' || name === 'DevicesNotFoundError') return 'no-device';
  if (name === 'NotAllowedError' || name === 'SecurityError' || name === 'PermissionDeniedError') return 'not-allowed';
  return 'failed';
}
