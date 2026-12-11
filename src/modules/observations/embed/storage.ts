/**
 * Borrador en sessionStorage del anfitrión (sin la captura de pantalla, que puede no caber)
 * y nombre/correo en localStorage para no pedirlos cada vez.
 * Todo con try/catch: si el almacenamiento está bloqueado, sigue funcionando en memoria.
 */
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
