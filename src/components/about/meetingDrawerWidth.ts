export const MEETING_DRAWER_WIDTH_STORAGE_KEY = 'qa-tracker:about-meetings-drawer-width';
export const MEETING_DRAWER_DEFAULT_WIDTH = 520;
export const MEETING_DRAWER_MIN_WIDTH = 400;
export const MEETING_DRAWER_MAX_WIDTH = 860;

type StorageReader = Pick<Storage, 'getItem'>;
type StorageWriter = Pick<Storage, 'setItem'>;

/** Acota un ancho al rango permitido; cualquier valor no numérico devuelve el ancho inicial. */
export function clampMeetingDrawerWidth(value: unknown): number {
  const numeric = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;
  if (!Number.isFinite(numeric)) return MEETING_DRAWER_DEFAULT_WIDTH;
  return Math.min(MEETING_DRAWER_MAX_WIDTH, Math.max(MEETING_DRAWER_MIN_WIDTH, Math.round(numeric)));
}

/** Lee el ancho guardado; tolera ausencia, valores inválidos y un almacenamiento inaccesible. */
export function readStoredMeetingDrawerWidth(storage?: StorageReader | null): number {
  try {
    const raw = storage?.getItem(MEETING_DRAWER_WIDTH_STORAGE_KEY);
    return clampMeetingDrawerWidth(raw);
  } catch {
    return MEETING_DRAWER_DEFAULT_WIDTH;
  }
}

export function storeMeetingDrawerWidth(width: number, storage?: StorageWriter | null) {
  try {
    storage?.setItem(MEETING_DRAWER_WIDTH_STORAGE_KEY, String(clampMeetingDrawerWidth(width)));
  } catch {
    // Almacenamiento no disponible (modo privado, cuota): el ancho solo dura la sesión.
  }
}

export function getBrowserStorage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}
