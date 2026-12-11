/**
 * Borrador en sessionStorage del anfitrión (sin la captura de pantalla, que puede no caber)
 * y nombre/correo en localStorage para no pedirlos cada vez.
 * Todo con try/catch: si el almacenamiento está bloqueado, sigue funcionando en memoria.
 */
import { isAnchoredPosition, type AnchoredPosition } from './placement';
import type { DraftData } from './protocol';

export const REPORTER_STORAGE_KEY = 'qa-observaciones:reporter';

export function draftStorageKey(apiKey: string) {
  return `qa-observaciones:draft:${apiKey.slice(-8)}`;
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export interface DraftStore {
  load(): DraftData | null;
  save(draft: DraftData): void;
  clear(): void;
  loadReporter(): { name?: string; email?: string } | null;
  saveReporter(name: string, email: string): void;
}

function defaultStorage(kind: 'sessionStorage' | 'localStorage'): StorageLike | null {
  try {
    return (globalThis as unknown as Record<string, StorageLike | undefined>)[kind] ?? null;
  } catch {
    return null;
  }
}

function str(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

export const UI_STORAGE_KEY = 'qa-observaciones:ui';

export interface UiPrefs {
  button?: AnchoredPosition;
  drawerWidth?: number;
}

export interface UiStore {
  load(): UiPrefs;
  saveButton(anchored: AnchoredPosition): void;
  saveDrawerWidth(width: number): void;
}

/** Preferencias de interfaz (posición del botón y ancho del panel) en localStorage; sin datos personales. */
export function createUiStore(local: StorageLike | null = defaultStorage('localStorage')): UiStore {
  let memory: UiPrefs = {};

  const read = (): UiPrefs => {
    try {
      const raw = local?.getItem(UI_STORAGE_KEY);
      if (!raw) return { ...memory };
      const parsed = JSON.parse(raw) as Record<string, unknown> | null;
      if (!parsed || typeof parsed !== 'object') return { ...memory };
      const prefs: UiPrefs = {};
      if (isAnchoredPosition(parsed.button)) {
        const b = parsed.button;
        prefs.button = { h: b.h, dx: b.dx, v: b.v, dy: b.dy };
      }
      if (typeof parsed.drawerWidth === 'number' && Number.isFinite(parsed.drawerWidth) && parsed.drawerWidth > 0) {
        prefs.drawerWidth = parsed.drawerWidth;
      }
      return prefs;
    } catch {
      return { ...memory };
    }
  };

  const write = (next: UiPrefs) => {
    memory = next;
    try {
      local?.setItem(UI_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // cuota llena o bloqueado: queda en memoria
    }
  };

  return {
    load() {
      const prefs = read();
      memory = prefs;
      return { ...prefs };
    },
    saveButton(anchored) {
      write({ ...read(), button: { h: anchored.h, dx: anchored.dx, v: anchored.v, dy: anchored.dy } });
    },
    saveDrawerWidth(width) {
      if (!Number.isFinite(width) || width <= 0) return;
      write({ ...read(), drawerWidth: Math.round(width) });
    },
  };
}

export function createDraftStore(
  apiKey: string,
  session: StorageLike | null = defaultStorage('sessionStorage'),
  local: StorageLike | null = defaultStorage('localStorage'),
): DraftStore {
  const key = draftStorageKey(apiKey);
  let memoryDraft: DraftData | null = null;

  return {
    load() {
      try {
        const raw = session?.getItem(key);
        if (raw) {
          const parsed = JSON.parse(raw) as Record<string, unknown>;
          if (parsed && typeof parsed === 'object') {
            const draft: DraftData = {
              reporterName: str(parsed.reporterName),
              reporterEmail: str(parsed.reporterEmail),
              result: parsed.result === 'ok' || parsed.result === 'observation' ? parsed.result : undefined,
              category: str(parsed.category),
              noteHtml: str(parsed.noteHtml),
            };
            memoryDraft = draft;
            return draft;
          }
        }
      } catch {
        // almacenamiento bloqueado o JSON dañado: se usa la copia en memoria
      }
      return memoryDraft;
    },
    save(draft) {
      memoryDraft = draft;
      try {
        session?.setItem(key, JSON.stringify(draft));
      } catch {
        // cuota llena o bloqueado: queda en memoria
      }
    },
    clear() {
      memoryDraft = null;
      try {
        session?.removeItem(key);
      } catch {
        // ignorar
      }
    },
    loadReporter() {
      try {
        const raw = local?.getItem(REPORTER_STORAGE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as Record<string, unknown>;
        return { name: str(parsed?.name), email: str(parsed?.email) };
      } catch {
        return null;
      }
    },
    saveReporter(name, email) {
      try {
        local?.setItem(REPORTER_STORAGE_KEY, JSON.stringify({ name, email }));
      } catch {
        // ignorar
      }
    },
  };
}
