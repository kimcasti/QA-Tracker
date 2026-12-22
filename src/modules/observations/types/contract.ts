/**
 * Contrato de datos del módulo Observaciones, compartido por el widget (ingesta)
 * y por el módulo de gestión en QA Tracker. Sin dependencias: lo importa también
 * el script de carga que se embebe en otras aplicaciones.
 */
export const OBSERVATION_RESULTS = ['ok', 'observation'] as const;
export type ObservationResult = (typeof OBSERVATION_RESULTS)[number];

export const OBSERVATION_STATUSES = ['pending', 'in_progress', 'resolved'] as const;
export type ObservationStatus = (typeof OBSERVATION_STATUSES)[number];

/** Ruta de ingesta en la API de QA Tracker (POST, Authorization: Bearer <clave qao_…>). */
export const OBSERVATION_INGEST_PATH = '/api/observation-widget/submit';

/** Configuración pública del widget (GET, Authorization: Bearer <clave qao_…>): `{ data: { recordingEnabled, uatEnabled } }`. */
export const OBSERVATION_CONFIG_PATH = '/api/observation-widget/config';

/** Límites que también valida el servidor. */
export const OBSERVATION_LIMITS = {
  reporterName: 120,
  reporterEmail: 254,
  category: 40,
  noteHtml: 2_000_000,
  screenshot: 2_800_000,
  /** Largo máximo (caracteres) del data URL de la grabación. */
  recording: 3_500_000,
  contextBytes: 16_384,
  conclusion: 5_000,
} as const;

/** Metadata de contexto recogida en segundo plano. Lista cerrada: el servidor descarta lo demás. */
export interface ObservationContext {
  schemaVersion: 1;
  app: { name: string; version?: string; environment?: string };
  page: { path: string; query?: Record<string, string>; hash?: string; title?: string; module?: string };
  /** Filtros activos de la vista, aportados por la aplicación anfitriona. */
  filters?: Record<string, string | number | boolean | string[]>;
  /** Otros parámetros de estado relevantes, aportados por la aplicación anfitriona. */
  state?: Record<string, string | number | boolean>;
  /** Últimas pantallas visitadas en la sesión (la más reciente al final). */
  trail?: Array<{ path: string; enteredAt: string; secondsOnPage: number }>;
  device?: {
    viewport?: { width: number; height: number };
    screen?: { width: number; height: number };
    pixelRatio?: number;
    userAgent?: string;
    language?: string;
    timezone?: string;
  };
  secondsOnPage?: number;
  capturedAt?: string;
}

/** Cuerpo (`data`) que el widget envía a la ruta de ingesta. */
export interface ObservationSubmitPayload {
  reporterName: string;
  reporterEmail: string;
  reporterExternalId?: string;
  result: ObservationResult;
  /** Id del atajo elegido (por ejemplo `lost`, `not_found`). */
  category?: string;
  /** HTML del editor de texto enriquecido. Obligatorio cuando result = 'observation'. */
  noteHtml?: string;
  /** Captura de pantalla como data URL (png, jpeg o webp), o null. */
  screenshot?: string | null;
  /** Grabación de 10 s como data URL `data:video/(webm|mp4);base64,…`. Excluyente con `screenshot`. */
  recording?: string | null;
  context?: ObservationContext;
}

export interface ObservationSubmitResponse {
  data: { documentId: string; createdAt: string };
}
