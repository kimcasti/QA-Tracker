/** Textos del botón y avisos del anfitrión (autocontenido; no usa los JSON de i18n de la app). */
import type { ObservationLang } from './types';

export interface HostMessages {
  button: string;
  buttonTitle: string;
  panelTitle: string;
  captureNotice: string;
  captureNow: string;
  cancel: string;
}

export const HOST_MESSAGES: Record<ObservationLang, HostMessages> = {
  es: {
    button: 'Registrar observación',
    buttonTitle: 'Registrar observación (Alt+Shift+O)',
    panelTitle: 'Registrar observación',
    captureNotice: 'Para tomar la foto de la pantalla, pulsa el botón.',
    captureNow: 'Capturar ahora',
    cancel: 'Cancelar',
  },
  en: {
    button: 'Add observation',
    buttonTitle: 'Add observation (Alt+Shift+O)',
    panelTitle: 'Add observation',
    captureNotice: 'To take a picture of the screen, press the button.',
    captureNow: 'Capture now',
    cancel: 'Cancel',
  },
};

export function hostMessages(lang: ObservationLang | undefined): HostMessages {
  return HOST_MESSAGES[lang === 'en' ? 'en' : 'es'];
}
