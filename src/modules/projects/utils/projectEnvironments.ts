import type { ProjectEnvironment } from '../../../types';
import { normalizeEnvironmentUrl } from './environmentUrl';

export const PROJECT_ENVIRONMENTS_MAX = 20;
export const PROJECT_ENVIRONMENT_NAME_MAX = 40;
export const PROJECT_ENVIRONMENT_ID_PATTERN = /^[A-Za-z0-9_-]{8,40}$/;

export function isValidEnvironmentId(value: unknown): value is string {
  return typeof value === 'string' && PROJECT_ENVIRONMENT_ID_PATTERN.test(value);
}

/** Id estable para un entorno nuevo (cumple `PROJECT_ENVIRONMENT_ID_PATTERN`). */
export function generateEnvironmentId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}

/** Trim y colapso de espacios internos. Un valor que no es texto da `''`. */
export function normalizeEnvironmentName(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.trim().replace(/\s+/g, ' ');
}

/** Lectura tolerante de la API: descarta lo que no sea un entorno válido. Nunca lanza. */
export function parseProjectEnvironments(value: unknown): ProjectEnvironment[] {
  if (!Array.isArray(value)) return [];

  const environments: ProjectEnvironment[] = [];
  for (const item of value) {
    if (typeof item !== 'object' || item === null) continue;
    const { id, name, url } = item as { id?: unknown; name?: unknown; url?: unknown };
    if (typeof name !== 'string' || !name.trim()) continue;
    const normalizedUrl = normalizeEnvironmentUrl(url);
    if (!normalizedUrl.ok || !normalizedUrl.value) continue;
    environments.push({
      id: isValidEnvironmentId(id) ? id : generateEnvironmentId(),
      name: name.trim(),
      url: normalizedUrl.value,
    });
  }
  return environments;
}

/** `host` (con puerto si lo hay) de una URL, o `''` si no se puede interpretar. */
export function environmentHost(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return '';
  }
}
