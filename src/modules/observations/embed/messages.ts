/** Textos del botón y avisos del anfitrión (autocontenido; no usa los JSON de i18n de la app). */
import type { ObservationLang } from './types';

export interface HostMessages {
  button: string;
  buttonTitle: string;
  panelTitle: string;
  captureNotice: string;
  captureNow: string;
  recordNotice: string;
  recordNow: string;
  recordingLabel: string;
  recordingStop: string;
  cancel: string;
  resizeHandle: string;
  /** Igual que `connecting` del formulario, para que el texto no salte al pasar de uno a otro. */
  loading: string;
  loadingSlow: string;
  close: string;
}

export const HOST_MESSAGES: Record<ObservationLang, HostMessages> = {
  es: {
    button: 'Enviar comentario',
    buttonTitle: 'Enviar comentario (Alt+Shift+O)',
    panelTitle: 'Enviar comentario',
    captureNotice: 'Para tomar la foto de la pantalla, pulsa el botón.',
    captureNow: 'Capturar ahora',
    recordNotice: 'Para grabar la pantalla durante 10 segundos, pulsa el botón.',
    recordNow: 'Grabar ahora',
    recordingLabel: 'Grabando…',
    recordingStop: 'Detener',
    cancel: 'Cancelar',
    resizeHandle: 'Cambiar el ancho del panel',
    loading: 'Preparando el formulario…',
    loadingSlow: 'Está tardando más de lo habitual. Comprueba tu conexión e inténtalo de nuevo.',
    close: 'Cerrar',
  },
  en: {
    button: 'Send feedback',
    buttonTitle: 'Send feedback (Alt+Shift+O)',
    panelTitle: 'Send feedback',
    captureNotice: 'To take a picture of the screen, press the button.',
    captureNow: 'Capture now',
    recordNotice: 'To record the screen for 10 seconds, press the button.',
    recordNow: 'Record now',
    recordingLabel: 'Recording…',
    recordingStop: 'Stop',
    cancel: 'Cancel',
    resizeHandle: 'Resize panel',
    loading: 'Preparing the form…',
    loadingSlow: 'This is taking longer than usual. Check your connection and try again.',
    close: 'Close',
  },
};

export function hostMessages(lang: ObservationLang | undefined): HostMessages {
  return HOST_MESSAGES[lang === 'en' ? 'en' : 'es'];
}
