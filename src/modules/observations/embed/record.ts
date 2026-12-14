/**
 * Grabación de 5 segundos de la pestaña con getDisplayMedia + MediaRecorder (sin audio).
 * Reutiliza de capture.ts la clasificación de errores, la espera tras el diálogo del navegador y
 * el aviso de activación. Sin React ni dependencias.
 */
import { CaptureFailure, DIALOG_SETTLE_MS, isCaptureSupported, mapError, wait, type CaptureHooks, type DisplayMediaOptionsExt } from './capture';
import {
  RECORDING_MAX_MS,
  base64Of,
  buildRecordingDataUrl,
  containerOf,
  isRecordingTooShort,
  pickRecordingMime,
  remainingSeconds,
} from './recordLogic';
import { OBSERVATION_LIMITS } from '../types/contract';

export { RECORDING_MAX_MS, containerOf, pickRecordingMime };

const VIDEO_BITS_PER_SECOND = 1_000_000;
const TICK_MS = 200;

export interface RecordHooks extends CaptureHooks {
  /** Empieza a grabar: se muestra el indicador. `stop` detiene la grabación antes de tiempo. */
  onStart?(stop: () => void): void;
  /** Cuenta atrás en segundos (5, 4, 3, 2, 1). */
  onTick?(seconds: number): void;
  /** Termina (también si falla): se oculta el indicador. */
  onEnd?(): void;
}

export interface RecordOptions {
  /** Duración máxima en ms (por defecto 5000). */
  maxMs?: number;
}

function currentMime(): string | null {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') return null;
  return pickRecordingMime(mime => MediaRecorder.isTypeSupported(mime));
}

export function isRecordingSupported(): boolean {
  return isCaptureSupported() && typeof MediaRecorder !== 'undefined' && currentMime() !== null;
}

/** Blob → base64 sin romper con blobs grandes (FileReader, no String.fromCharCode(...bytes)). */
function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new CaptureFailure('failed'));
    reader.onload = () => resolve(typeof reader.result === 'string' ? base64Of(reader.result) : '');
    reader.readAsDataURL(blob);
  });
}

/**
 * Graba la pestaña actual. Lanza CaptureFailure. Siempre detiene las pistas y restaura la interfaz.
 * Se detiene al llegar al máximo, con `stop` (botón «Detener») o cuando la pista termina.
 */
export async function recordScreen(hooks: RecordHooks, opts: RecordOptions = {}): Promise<string> {
  const mime = currentMime();
  if (!isCaptureSupported() || typeof MediaRecorder === 'undefined' || !mime) throw new CaptureFailure('unsupported');
  const maxMs = opts.maxMs ?? RECORDING_MAX_MS;
  let stream: MediaStream | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;
  let started = false;
  hooks.hideUi();
  try {
    const options: DisplayMediaOptionsExt = {
      video: { displaySurface: 'browser', frameRate: { ideal: 15, max: 15 }, width: { max: 1280 } },
      preferCurrentTab: true,
      selfBrowserSurface: 'include',
      audio: false,
    };
    stream = await navigator.mediaDevices.getDisplayMedia(options);
    await wait(DIALOG_SETTLE_MS); // deja que desaparezca el diálogo del navegador

    const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: VIDEO_BITS_PER_SECOND });
    const chunks: Blob[] = [];
    recorder.ondataavailable = event => {
      if (event.data && event.data.size > 0) chunks.push(event.data);
    };
    const stopped = new Promise<void>((resolve, reject) => {
      recorder.onstop = () => resolve();
      recorder.onerror = () => reject(new CaptureFailure('failed'));
    });
    const stop = () => {
      if (recorder.state !== 'inactive') {
        try {
          recorder.stop();
        } catch {
          // ya detenido
        }
      }
    };
    // «Dejar de compartir» del navegador: la pista termina y se corta lo grabado hasta ese momento.
    stream.getTracks().forEach(track => track.addEventListener('ended', stop));

    const startedAt = Date.now();
    recorder.start();
    started = true;
    hooks.onStart?.(stop);
    hooks.onTick?.(remainingSeconds(0, maxMs));
    timer = setInterval(() => {
      const elapsed = Date.now() - startedAt;
      hooks.onTick?.(remainingSeconds(elapsed, maxMs));
      if (elapsed >= maxMs) stop();
    }, TICK_MS);

    await stopped;
    const elapsed = Date.now() - startedAt;
    stream.getTracks().forEach(track => track.stop());
    const container = containerOf(mime);
    const blob = new Blob(chunks, { type: container });
    if (isRecordingTooShort(elapsed, blob.size)) throw new CaptureFailure('failed');
    const base64 = await blobToBase64(blob);
    if (!base64) throw new CaptureFailure('failed');
    const dataUrl = buildRecordingDataUrl(container, base64);
    if (dataUrl.length > OBSERVATION_LIMITS.recording) throw new CaptureFailure('too_large');
    return dataUrl;
  } catch (error) {
    throw mapError(error);
  } finally {
    if (timer) clearInterval(timer);
    stream?.getTracks().forEach(track => track.stop());
    if (started) hooks.onEnd?.();
    hooks.showUi();
  }
}
