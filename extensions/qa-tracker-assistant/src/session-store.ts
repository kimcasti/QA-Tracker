import {PROFILES} from './core';
declare const chrome: any;

/**
 * Todo lo que el panel recuerda vive solo en `chrome.storage.session` (se borra al cerrar el navegador).
 * Nunca se usa `storage.local` ni `storage.sync`.
 */
const CONNECTION_KEY = 'connection';
const LAST_KEY = 'assistantLast';
const DRAFTS_KEY = 'assistantDrafts';
const LEGACY_DRAFT_KEY = 'assistantDraft';
export const MAX_DRAFTS = 6;

export type StoredConnection = {profileId: string; jwt: string};
export type LastContext = {v: 1; mode: 'uat' | 'explorer'; profileId: string; runId?: string; uatUrl?: string; caseId?: string};
export type DraftEntry<T = unknown> = {v: 1; savedAt: number; payload: T};

const knownProfile = (id: unknown): id is string => typeof id === 'string' && PROFILES.some(profile => profile.id === id);
const optionalText = (value: unknown, max: number): string | undefined =>
  typeof value === 'string' && value.length > 0 && value.length <= max ? value : undefined;

// Las lecturas-escrituras de borradores se encadenan para que dos guardados seguidos no se pisen.
let queue: Promise<unknown> = Promise.resolve();
function enqueue<T>(operation: () => Promise<T>): Promise<T> {
  const result = queue.then(operation, operation);
  queue = result.catch(() => undefined);
  return result;
}

async function allowTrustedContextsOnly(browser: any): Promise<void> {
  try {
    await browser.storage.session.setAccessLevel?.({accessLevel: 'TRUSTED_CONTEXTS'});
  } catch {
    /* si no se puede fijar, el borrador sigue guardándose */
  }
}

/**
 * Serialización canónica: los objetos se escriben con las claves ordenadas en todos los niveles.
 * `chrome.storage.session` devuelve los objetos con otro orden de claves que el enviado,
 * así que comparar con `JSON.stringify` a secas daría falsos fallos.
 */
function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, item) =>
    item && typeof item === 'object' && !Array.isArray(item)
      ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
      : item,
  );
}

/** Claves de borrador por contexto. */
export const draftKey = {
  explorer: (profileId: string, runId: string) => `explorer|${profileId}|${runId}`,
  uat: (profileId: string, token: string, caseId: string) => `uat|${profileId}|${token}|${caseId}`,
};

export async function readConnection(browser = chrome): Promise<StoredConnection | undefined> {
  try {
    const stored = (await browser.storage.session.get(CONNECTION_KEY))?.[CONNECTION_KEY];
    if (!stored || typeof stored !== 'object') return undefined;
    const {profileId, jwt} = stored as Record<string, unknown>;
    if (!knownProfile(profileId) || typeof jwt !== 'string' || !jwt) return undefined;
    return {profileId, jwt};
  } catch {
    return undefined;
  }
}

/** Devuelve `false` si no se pudo borrar la sesión temporal. */
export async function clearConnection(browser = chrome): Promise<boolean> {
  try {
    await browser.storage.session.remove(CONNECTION_KEY);
    return true;
  } catch {
    return false;
  }
}

export async function readLast(browser = chrome): Promise<LastContext | undefined> {
  try {
    const stored = (await browser.storage.session.get(LAST_KEY))?.[LAST_KEY];
    if (!stored || typeof stored !== 'object') return undefined;
    const value = stored as Record<string, unknown>;
    if (value.v !== 1 || (value.mode !== 'uat' && value.mode !== 'explorer') || !knownProfile(value.profileId)) return undefined;
    const last: LastContext = {v: 1, mode: value.mode, profileId: value.profileId};
    const runId = optionalText(value.runId, 128);
    const uatUrl = optionalText(value.uatUrl, 4200);
    const caseId = optionalText(value.caseId, 128);
    if (runId) last.runId = runId;
    if (uatUrl) last.uatUrl = uatUrl;
    if (caseId) last.caseId = caseId;
    return last;
  } catch {
    return undefined;
  }
}

export async function writeLast(value: LastContext, browser = chrome): Promise<boolean> {
  try {
    await allowTrustedContextsOnly(browser);
    await browser.storage.session.set({[LAST_KEY]: value});
    return true;
  } catch {
    return false;
  }
}

export async function clearLast(browser = chrome): Promise<void> {
  try {
    await browser.storage.session.remove(LAST_KEY);
  } catch {
    /* nada que limpiar */
  }
}

const purgedBrowsers = new WeakSet<object>();
async function purgeLegacyDraft(browser: any): Promise<void> {
  if (purgedBrowsers.has(browser)) return;
  purgedBrowsers.add(browser);
  try {
    await browser.storage.session.remove(LEGACY_DRAFT_KEY);
  } catch {
    /* la clave antigua puede no existir */
  }
}

async function readDrafts(browser: any): Promise<Record<string, DraftEntry>> {
  const stored = (await browser.storage.session.get(DRAFTS_KEY))?.[DRAFTS_KEY];
  if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return {};
  const drafts: Record<string, DraftEntry> = {};
  for (const [key, entry] of Object.entries(stored as Record<string, any>)) {
    if (entry && entry.v === 1 && typeof entry.savedAt === 'number' && 'payload' in entry) drafts[key] = entry;
  }
  return drafts;
}

export async function readDraft<T = unknown>(key: string, browser = chrome): Promise<DraftEntry<T> | undefined> {
  return enqueue(async () => {
    try {
      await purgeLegacyDraft(browser);
      return (await readDrafts(browser))[key] as DraftEntry<T> | undefined;
    } catch {
      return undefined;
    }
  });
}

/** Guarda el borrador y lo relee para confirmarlo. Devuelve `false` si falla (cuota o almacenamiento). */
export async function writeDraft(key: string, payload: unknown, browser = chrome): Promise<boolean> {
  return enqueue(async () => {
    try {
      await purgeLegacyDraft(browser);
      await allowTrustedContextsOnly(browser);
      const drafts = await readDrafts(browser);
      delete drafts[key]; // al reescribirlo pasa a ser el más reciente
      const entry: DraftEntry = {v: 1, savedAt: Date.now(), payload};
      const next: Record<string, DraftEntry> = {...drafts, [key]: entry};
      const keys = Object.keys(next);
      const surplus = keys.length - MAX_DRAFTS;
      if (surplus > 0) {
        const oldestFirst = keys.filter(name => name !== key).sort((a, b) => next[a].savedAt - next[b].savedAt);
        for (const name of oldestFirst.slice(0, surplus)) delete next[name];
      }
      await browser.storage.session.set({[DRAFTS_KEY]: next});
      const confirmed = (await readDrafts(browser))[key];
      return !!confirmed && canonical(confirmed) === canonical(entry);
    } catch {
      return false;
    }
  });
}

export async function removeDraft(key: string, browser = chrome): Promise<void> {
  return enqueue(async () => {
    try {
      const drafts = await readDrafts(browser);
      if (!(key in drafts)) return;
      delete drafts[key];
      await browser.storage.session.set({[DRAFTS_KEY]: drafts});
    } catch {
      /* si no se puede borrar, el borrador caduca al cerrar el navegador */
    }
  });
}
