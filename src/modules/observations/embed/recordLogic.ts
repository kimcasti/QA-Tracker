/** Lógica pura (sin DOM) de la grabación de pantalla; se separa de record.ts para probarla con node:test. */

/** Duración máxima de la grabación. */
export const RECORDING_MAX_MS = 5000;
/** Por debajo de esto se considera que no se grabó nada útil. */
export const RECORDING_MIN_MS = 800;

export type RecordingContainer = 'video/webm' | 'video/mp4';

/** Preferencia: WebM (Chrome, Edge, Firefox) y, si no, MP4 (Safari). */
export const RECORDING_MIME_CANDIDATES = [
  'video/webm;codecs=vp9',
  'video/webm;codecs=vp8',
  'video/webm',
  'video/mp4',
] as const;

/** Primer tipo soportado según el predicado (normalmente `MediaRecorder.isTypeSupported`), o null. */
export function pickRecordingMime(isTypeSupported: (mime: string) => boolean): string | null {
  for (const mime of RECORDING_MIME_CANDIDATES) {
    try {
      if (isTypeSupported(mime)) return mime;
    } catch {
      // un predicado que lanza equivale a «no soportado»
    }
  }
  return null;
}

/** Contenedor sin `;codecs=`: es lo único que acepta el servidor en el data URL. */
export function containerOf(mime: string): RecordingContainer {
  return mime.trim().toLowerCase().startsWith('video/mp4') ? 'video/mp4' : 'video/webm';
}

/** Segundos que se muestran en la cuenta atrás (5, 4, 3, 2, 1; nunca negativo). */
export function remainingSeconds(elapsedMs: number, maxMs: number = RECORDING_MAX_MS): number {
  const left = Math.max(0, maxMs - Math.max(0, elapsedMs));
  return Math.ceil(left / 1000);
}

/** Lo grabado dura demasiado poco o el archivo está vacío. */
export function isRecordingTooShort(elapsedMs: number, blobSize: number): boolean {
  return blobSize <= 0 || elapsedMs < RECORDING_MIN_MS;
}

/** Parte base64 de un data URL (lo que hay tras `base64,`); cadena vacía si no hay. */
export function base64Of(dataUrl: string): string {
  const index = dataUrl.indexOf('base64,');
  return index === -1 ? '' : dataUrl.slice(index + 'base64,'.length);
}

/** Data URL con el contenedor limpio (sin `;codecs=`), sea cual sea el `type` del blob. */
export function buildRecordingDataUrl(container: RecordingContainer, base64: string): string {
  return `data:${container};base64,${base64}`;
}
