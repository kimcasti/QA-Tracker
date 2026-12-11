export type ObservationProfile = 'general' | 'enfermeria';
export type ObservationLang = 'es' | 'en';

export interface ObservationShortcut {
  id: string;
  label: string;
  /** Texto inicial que se propone en la nota. */
  starter?: string;
}

export interface ObservationReporter {
  name?: string;
  email?: string;
  externalId?: string;
}

export interface ObservationContextProviderResult {
  filters?: Record<string, unknown>;
  state?: Record<string, unknown>;
}

export interface ObservationWidgetConfig {
  /** URL base de la API de QA Tracker. */
  apiUrl: string;
  /** Clave de escritura del proyecto (qao_...). */
  key: string;
  /** Origen que sirve /widget.html (QA Tracker). */
  widgetUrl: string;
  app: { name: string; version?: string; environment?: string };
  /** Por defecto 'es'. */
  lang?: ObservationLang;
  /** Por defecto 'general'. */
  profile?: ObservationProfile;
  /** Sustituye a los atajos del perfil. */
  shortcuts?: ObservationShortcut[];
  /** Precarga nombre y correo si la app conoce al usuario. */
  reporter?: ObservationReporter;
  /**
   * Posición por defecto del botón (la persona puede moverlo y se recuerda).
   * El panel siempre abre en el lado derecho.
   */
  position?: 'bottom-right' | 'bottom-left';
  /** Distancias en px de la posición por defecto del botón (movible por el usuario). */
  offset?: { bottom?: number; side?: number };
  /** Por defecto true. */
  redactPathIds?: boolean;
  getModule?: (path: string) => string | undefined;
  getContext?: () => ObservationContextProviderResult | undefined;
}

export interface ObservationWidgetHandle {
  open(): void;
  close(): void;
  setReporter(r: ObservationReporter | null): void;
  setContextProvider(fn: ObservationWidgetConfig['getContext']): void;
  destroy(): void;
}
