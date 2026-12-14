/**
 * Captura de pantalla con la Screen Capture API (navigator.mediaDevices.getDisplayMedia).
 *
 * Por qué esta opción:
 *  - Captura los píxeles reales (mapas, gráficos, canvas, iframes, colores exactos).
 *  - No añade dependencias al script de carga.
 *  - El navegador pide permiso explícito cada vez (transparencia para la persona).
 *  html2canvas (presente en el repo) redibuja el DOM y falla con colores `oklch` de
 *  Tailwind 4, con teselas de mapas de otros dominios y con WebGL.
 *
 * Limitación conocida: no está disponible en navegadores móviles. En ese caso el
 * formulario lo indica (`captureSupported: false`) y la persona puede pegar una
 * imagen en la nota.
 */
import { EncodeFailure, encodeJpeg } from './encode';
import type { RecordError } from './protocol';

export interface CaptureHooks {
  /** Oculta el panel y el botón para que no salgan en la imagen. */
  hideUi(): void;
  /** Vuelve a mostrarlos (se llama también si falla). */
  showUi(): void;
}

export class CaptureFailure extends Error {
  constructor(public kind: RecordError | 'activation') {
    super(kind);
  }
}

// Opciones no estándar de getDisplayMedia (aún no están en lib.dom de TypeScript).
export interface DisplayMediaOptionsExt extends DisplayMediaStreamOptions {
  preferCurrentTab?: boolean;
  selfBrowserSurface?: 'include' | 'exclude';
  video?: boolean | (MediaTrackConstraints & { displaySurface?: 'browser' | 'monitor' | 'window' });
}

export const DIALOG_SETTLE_MS = 250;
const FRAME_TIMEOUT_MS = 5000;

export function isCaptureSupported(): boolean {
  try {
    return typeof navigator !== 'undefined' && typeof navigator.mediaDevices?.getDisplayMedia === 'function';
  } catch {
    return false;
  }
}

export const wait = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

export function mapError(error: unknown): CaptureFailure {
  if (error instanceof CaptureFailure) return error;
  const name = (error as { name?: string })?.name;
  const message = String((error as { message?: string })?.message ?? '');
  if (name === 'NotAllowedError') {
    // Chrome usa NotAllowedError también cuando falta la activación; se distingue por el mensaje.
    return new CaptureFailure(/activation|gesture/i.test(message) ? 'activation' : 'denied');
  }
  if (name === 'InvalidStateError' || (name === 'TypeError' && /activation|gesture/i.test(message))) {
    return new CaptureFailure('activation');
  }
  return new CaptureFailure('failed');
}

async function waitForFrame(video: HTMLVideoElement) {
  const started = Date.now();
  while (Date.now() - started < FRAME_TIMEOUT_MS) {
    if (video.videoWidth > 0 && video.videoHeight > 0 && video.readyState >= 2) return;
    await wait(40);
  }
  throw new CaptureFailure('failed');
}

function encode(source: HTMLCanvasElement | HTMLVideoElement, sw: number, sh: number): string {
  try {
    return encodeJpeg(source, sw, sh);
  } catch (error) {
    throw error instanceof EncodeFailure ? new CaptureFailure('failed') : error;
  }
}

/** Captura la pestaña actual. Lanza CaptureFailure. Siempre detiene las pistas y restaura la interfaz. */
export async function captureScreen(hooks: CaptureHooks): Promise<string> {
  if (!isCaptureSupported()) throw new CaptureFailure('unsupported');
  let stream: MediaStream | null = null;
  hooks.hideUi();
  try {
    const options: DisplayMediaOptionsExt = {
      video: { displaySurface: 'browser' },
      preferCurrentTab: true,
      selfBrowserSurface: 'include',
      audio: false,
    };
    stream = await navigator.mediaDevices.getDisplayMedia(options);
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.srcObject = stream;
    await video.play();
    await waitForFrame(video);
    await wait(DIALOG_SETTLE_MS); // deja que desaparezca el diálogo del navegador
    const width = video.videoWidth;
    const height = video.videoHeight;
    // Fotograma fijo en un canvas y paro inmediato de todas las pistas.
    const frame = document.createElement('canvas');
    frame.width = width;
    frame.height = height;
    frame.getContext('2d')?.drawImage(video, 0, 0, width, height);
    stream.getTracks().forEach(track => track.stop());
    video.srcObject = null;
    return encode(frame, width, height);
  } catch (error) {
    throw mapError(error);
  } finally {
    stream?.getTracks().forEach(track => track.stop());
    hooks.showUi();
  }
}

export interface FallbackTexts {
  message: string;
  button: string;
}

export type CreateNotice = (
  root: ShadowRoot,
  texts: FallbackTexts,
  onClick: () => void,
  onCancel: () => void,
) => () => void;

/**
 * Ejecuta `run` (captura o grabación); si el navegador exige activación de usuario (el clic ocurrió
 * dentro del iframe), muestra en el Shadow DOM del anfitrión un aviso con un botón y reintenta con ese clic.
 */
export async function withActivationFallback<T>(
  run: () => Promise<T>,
  root: ShadowRoot,
  texts: FallbackTexts,
  createNotice: CreateNotice,
): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (!(error instanceof CaptureFailure) || error.kind !== 'activation') throw error;
  }
  return new Promise<T>((resolve, reject) => {
    let dismiss: () => void = () => undefined;
    dismiss = createNotice(
      root,
      texts,
      () => {
        dismiss();
        run().then(resolve, err => {
          const failure = mapError(err);
          reject(failure.kind === 'activation' ? new CaptureFailure('failed') : failure);
        });
      },
      () => {
        dismiss();
        reject(new CaptureFailure('denied'));
      },
    );
  });
}

/** Captura con el aviso de activación (ver `withActivationFallback`). */
export function captureWithFallback(
  hooks: CaptureHooks,
  root: ShadowRoot,
  texts: FallbackTexts,
  createNotice: CreateNotice,
): Promise<string> {
  return withActivationFallback(() => captureScreen(hooks), root, texts, createNotice);
}
