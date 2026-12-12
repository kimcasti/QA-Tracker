/**
 * Página «Permitir micrófono para dictar» (mic-permission.html), abierta en una pestaña desde el panel.
 *
 * Chrome no muestra el aviso de permiso del micrófono en el panel lateral, pero sí en una pestaña. Aquí se pide el
 * permiso una sola vez con `getUserMedia`, se detienen de inmediato todas las pistas (no se graba ni se guarda audio)
 * y el permiso queda concedido al origen de la extensión, así que el panel ya puede dictar.
 */
import './mic-permission.css';
import {classifyMicError, queryMicPermission} from './mic-permission';
import {t} from './strings';

declare const chrome: any;

type MediaLike = {getUserMedia?: (constraints: {audio: boolean}) => Promise<{getTracks: () => Array<{stop: () => void}>}>};
type TabsLike = {getCurrent?: () => Promise<{id?: number} | undefined>; remove?: (id: number) => Promise<unknown> | void};
type Env = {
  mediaDevices?: MediaLike;
  permissions?: Parameters<typeof queryMicPermission>[0];
  tabs?: TabsLike;
  /** Tiempo que se deja ver el «Listo» antes de intentar cerrar la pestaña. */
  closeDelayMs?: number;
};

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text) node.textContent = text;
  return node;
}

export async function mountMicPermissionPage(root: HTMLElement, env: Env = {}) {
  const mediaDevices = env.mediaDevices ?? (navigator.mediaDevices as MediaLike | undefined);
  const tabs = env.tabs ?? (typeof chrome !== 'undefined' ? (chrome.tabs as unknown as TabsLike | undefined) : undefined);
  const closeDelay = env.closeDelayMs ?? 1000;

  document.title = t('mic.page.title');
  const main = element('main', 'mic-page');
  const title = element('h1', 'mic-title', t('mic.page.title'));
  title.tabIndex = -1;
  const status = element('p', 'mic-message');
  status.setAttribute('role', 'status');
  const problem = element('p', 'mic-message mic-problem');
  problem.setAttribute('role', 'alert');
  const action = element('button', 'btn btn-primary', t('mic.allow'));
  action.type = 'button';
  main.append(title, element('p', 'mic-text', t('mic.page.intro')), element('p', 'mic-text', t('mic.page.once')), action, status, problem);
  root.replaceChildren(main);
  title.focus();

  const fail = (text: string) => {
    status.textContent = '';
    problem.textContent = text;
    action.textContent = t('mic.page.retry');
    action.disabled = false;
    action.hidden = false;
  };

  async function request() {
    problem.textContent = '';
    status.textContent = t('mic.page.requesting');
    action.disabled = true;
    if (typeof mediaDevices?.getUserMedia !== 'function') {
      fail(t('mic.page.unsupported'));
      return;
    }
    let stream: Awaited<ReturnType<NonNullable<MediaLike['getUserMedia']>>>;
    try {
      stream = await mediaDevices.getUserMedia({audio: true});
    } catch (error) {
      const kind = classifyMicError(error);
      if (kind === 'no-device') fail(t('mic.page.noDevice'));
      else if (kind === 'not-allowed') fail(t((await queryMicPermission(env.permissions)).state === 'denied' ? 'mic.page.blocked' : 'mic.page.dismissed'));
      else fail(t('mic.page.failed'));
      return;
    }
    // Solo se necesitaba el permiso: no se graba ni se guarda nada.
    for (const track of stream.getTracks()) track.stop();
    status.textContent = t('mic.page.done');
    action.hidden = true;
    window.setTimeout(() => {
      void (async () => {
        try {
          const tab = await tabs?.getCurrent?.();
          if (tab?.id !== undefined) await tabs?.remove?.(tab.id);
        } catch {
          // Si no se puede cerrar, el mensaje se queda.
        }
      })();
    }, closeDelay);
  }

  action.addEventListener('click', () => void request());

  // Si el micrófono ya está bloqueado, se explica cómo desbloquearlo sin esperar a que la persona pulse.
  if ((await queryMicPermission(env.permissions)).state === 'denied') fail(t('mic.page.blocked'));
}

const root = typeof document === 'undefined' ? null : document.getElementById('root');
if (root) void mountMicPermissionPage(root);
