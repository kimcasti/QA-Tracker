import {profileFromUrl} from './browser';
import type {Profile} from './core';
import {resolveUatLink} from './uat-link';
declare const chrome: any;

/** Qué hay abierto en la pestaña activa del navegador. */
export type TabContext =
  | {kind: 'uat'; profile: Profile; url: string} // enlace público UAT válido
  | {kind: 'app'; profile: Profile; projectKey?: string} // QA Tracker
  | {kind: 'other'};

const PROJECT_KEY = /^[A-Za-z0-9_-]{1,64}$/;
const WATCH_DELAY_MS = 200;

function projectKeyFromUrl(value: string): string | undefined {
  try {
    const segments = new URL(value).pathname.split('/').filter(Boolean);
    const index = segments.indexOf('projects');
    const candidate = index >= 0 ? segments[index + 1] : undefined;
    return candidate && PROJECT_KEY.test(candidate) ? candidate : undefined;
  } catch {
    return undefined;
  }
}

/** Solo lee la URL de la pestaña activa: nunca toca credenciales ni inyecta scripts. */
export async function describeActiveTab(profiles: readonly Profile[], browser = chrome): Promise<TabContext> {
  try {
    const [tab] = await browser.tabs.query({active: true, currentWindow: true});
    const url = typeof tab?.url === 'string' ? tab.url : '';
    const uat = resolveUatLink(url, profiles);
    if (uat) return {kind: 'uat', profile: uat.profile, url: uat.url};
    const profile = profileFromUrl(url, profiles);
    if (profile) {
      const projectKey = projectKeyFromUrl(url);
      return projectKey ? {kind: 'app', profile, projectKey} : {kind: 'app', profile};
    }
  } catch {
    /* cualquier fallo se trata como "otra pestaña" */
  }
  return {kind: 'other'};
}

/** Avisa cuando cambia la pestaña activa (con antirrebote). Devuelve la función para dejar de escuchar. */
export function watchActiveTab(onChange: () => void, browser = chrome): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const schedule = () => {
    if (timer !== undefined) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = undefined;
      onChange();
    }, WATCH_DELAY_MS);
  };
  const onUpdated = (_tabId: number, changeInfo: {url?: string; status?: string} | undefined) => {
    if (changeInfo?.url !== undefined || changeInfo?.status === 'complete') schedule();
  };
  const sources: {event: any; listener: (...args: any[]) => void}[] = [
    {event: browser?.tabs?.onActivated, listener: schedule},
    {event: browser?.tabs?.onUpdated, listener: onUpdated},
    {event: browser?.windows?.onFocusChanged, listener: schedule},
  ];
  const active = sources.filter(source => typeof source.event?.addListener === 'function');
  for (const source of active) source.event.addListener(source.listener);
  return () => {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
    for (const source of active) source.event.removeListener?.(source.listener);
  };
}
