/**
 * Persistencia del token de la sesión UAT en `sessionStorage` del propio iframe (clave dedicada, solo el token).
 * En un iframe de terceros el almacenamiento puede estar bloqueado: todo acceso va en try/catch y, si falla,
 * se trabaja en memoria (la persona tendrá que volver a pegar el enlace tras recargar).
 */
import { parseUatSessionCode } from './uatLogic';

export const UAT_STORAGE_KEY = 'qa-observaciones:uat-session';

export type UatStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function defaultStorage(): UatStorage | null {
  try {
    return typeof window !== 'undefined' ? window.sessionStorage : null;
  } catch {
    return null;
  }
}

export function loadUatToken(storage: UatStorage | null = defaultStorage()): string | null {
  try {
    const stored = storage?.getItem(UAT_STORAGE_KEY);
    return stored ? parseUatSessionCode(stored) : null;
  } catch {
    return null;
  }
}

export function saveUatToken(token: string, storage: UatStorage | null = defaultStorage()): void {
  try {
    storage?.setItem(UAT_STORAGE_KEY, token);
  } catch {
    // Bloqueado o lleno: se sigue en memoria.
  }
}

export function clearUatToken(storage: UatStorage | null = defaultStorage()): void {
  try {
    storage?.removeItem(UAT_STORAGE_KEY);
  } catch {
    // Bloqueado: no hay nada que borrar.
  }
}
