import { closeHistory } from '@tiptap/pm/history';
import type { EditorState, Transaction } from '@tiptap/pm/state';

/**
 * Lógica pura (sin React ni DOM de la página) para editar una captura ya insertada en las notas de evidencia:
 * descarga del original a data URL, data URL ↔ File, decisión «cambió / no cambió» y sustitución del `src`
 * de UNA imagen concreta del documento.
 */

export const EDIT_IMAGE_MAX_BYTES = 4 * 1024 * 1024;

const INLINE_IMAGE = /^data:(image\/(?:png|jpe?g|webp|gif));base64,([a-z0-9+/=\s]+)$/i;
const REMOTE_IMAGE_TYPE = /^image\/(?:png|jpe?g|webp|gif)$/i;

export type ImageDownloadErrorCode =
  | 'UNSUPPORTED_URL'
  | 'INVALID_DATA_URL'
  | 'NETWORK'
  | 'HTTP'
  | 'NOT_IMAGE'
  | 'TOO_LARGE';

export class ImageDownloadError extends Error {
  constructor(public readonly code: ImageDownloadErrorCode, message?: string) {
    super(message || code);
    this.name = 'ImageDownloadError';
  }
}

/** Bytes → base64 sin desbordar la pila con imágenes grandes. */
export function bytesToBase64(bytes: Uint8Array) {
  let binary = '';
  for (let index = 0; index < bytes.length; index += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  }
  return btoa(binary);
}

/** data URL de imagen (png/jpeg/webp/gif en base64) → File. Lanza `INVALID_DATA_URL` si no lo es. */
export function dataUrlToFile(dataUrl: string, name = 'captura-editada.jpg') {
  const match = INLINE_IMAGE.exec(dataUrl || '');
  if (!match) throw new ImageDownloadError('INVALID_DATA_URL');
  let binary: string;
  try {
    binary = atob(match[2].replace(/\s+/g, ''));
  } catch {
    throw new ImageDownloadError('INVALID_DATA_URL');
  }
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return new File([bytes], name, { type: match[1].toLowerCase().replace('image/jpg', 'image/jpeg') });
}

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

type DownloadOptions = {
  fetchImpl?: FetchLike;
  maxBytes?: number;
  baseUrl?: string;
  signal?: AbortSignal;
};

/**
 * Devuelve la imagen como data URL para que el lienzo de edición no quede «tainted».
 * - `data:` de imagen: se devuelve tal cual.
 * - https (o mismo origen): `fetch` sin credenciales; exige respuesta correcta, tipo imagen y ≤ `maxBytes`.
 * - Cualquier otra cosa (blob:, javascript:, http de otro origen…): `UNSUPPORTED_URL`.
 */
export async function fetchImageAsDataUrl(src: string, options: DownloadOptions = {}) {
  const { maxBytes = EDIT_IMAGE_MAX_BYTES, signal } = options;
  const raw = String(src || '').trim();
  if (/^data:/i.test(raw)) {
    if (!INLINE_IMAGE.test(raw)) throw new ImageDownloadError('INVALID_DATA_URL');
    return raw;
  }

  const base = options.baseUrl ?? (typeof location !== 'undefined' ? location.href : undefined);
  let url: URL;
  try {
    url = new URL(raw, base);
  } catch {
    throw new ImageDownloadError('UNSUPPORTED_URL');
  }
  const sameOrigin = base ? url.origin === new URL(base).origin : false;
  if (url.protocol !== 'https:' && !(sameOrigin && url.protocol === 'http:')) {
    throw new ImageDownloadError('UNSUPPORTED_URL');
  }

  const doFetch = options.fetchImpl ?? ((input, init) => fetch(input, init));
  let response: Response;
  try {
    response = await doFetch(url.href, { credentials: 'omit', mode: 'cors', signal });
  } catch {
    throw new ImageDownloadError('NETWORK');
  }
  if (!response.ok) throw new ImageDownloadError('HTTP');

  const declared = Number(response.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > maxBytes) throw new ImageDownloadError('TOO_LARGE');

  let bytes: Uint8Array;
  let type: string;
  try {
    const blob = await response.blob();
    type = (blob.type || response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (blob.size > maxBytes) throw new ImageDownloadError('TOO_LARGE');
    bytes = new Uint8Array(await blob.arrayBuffer());
  } catch (error) {
    if (error instanceof ImageDownloadError) throw error;
    throw new ImageDownloadError('NETWORK');
  }
  if (!REMOTE_IMAGE_TYPE.test(type)) throw new ImageDownloadError('NOT_IMAGE');
  if (bytes.length > maxBytes) throw new ImageDownloadError('TOO_LARGE');
  return `data:${type};base64,${bytesToBase64(bytes)}`;
}

/** Con marcas la imagen cambia; sin marcas el editor devuelve el original y la nota no debe tocarse. */
export function hasImageChanged(result: { shapes: readonly unknown[] }) {
  return result.shapes.length > 0;
}

/**
 * Pasa la imagen editada por la misma tubería que una imagen nueva (`resolveSource`: validación, subida o data URL).
 * Devuelve el nuevo `src`, o `null` si no hay cambios (no se llama a `resolveSource`).
 */
export async function prepareEditedImage(
  result: { dataUrl: string; shapes: readonly unknown[] },
  resolveSource: (file: File) => Promise<string>,
) {
  if (!hasImageChanged(result)) return null;
  return resolveSource(dataUrlToFile(result.dataUrl));
}

/**
 * Transacción que sustituye el `src` de la imagen que está en `pos` (y solo ésa). Devuelve `null` si en `pos` ya no
 * hay una imagen con `expectedSrc` (la nota cambió mientras se editaba). Es un único paso de historial.
 */
export function replaceImageSrc(
  state: EditorState,
  pos: number,
  expectedSrc: string,
  nextSrc: string,
): Transaction | null {
  if (!Number.isInteger(pos) || pos < 0 || pos > state.doc.content.size) return null;
  const node = state.doc.nodeAt(pos);
  if (!node || node.type.name !== 'image' || node.attrs.src !== expectedSrc) return null;
  const tr = state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, src: nextSrc });
  // Un solo paso de deshacer, aunque la imagen se hubiera insertado un instante antes.
  return closeHistory(tr);
}
