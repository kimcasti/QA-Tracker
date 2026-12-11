/**
 * Recolección de contexto: centralizada, transparente y auditable.
 *
 * Lo que SE recoge está declarado en CAPTURED_FIELDS, que es la ÚNICA fuente de
 * verdad: la misma lista alimenta la recolección (collectContext) y el aviso
 * "¿Qué información se envía?" del formulario.
 *
 * Lo que NUNCA se recoge:
 *  - contenido de la página o del DOM
 *  - valores de campos de formulario
 *  - pulsaciones de teclado, movimientos o clics
 *  - cookies ni almacenamiento local de la aplicación
 *  - dirección IP ni geolocalización
 *  - contenido de respuestas de red
 *
 * Privacidad: sanitizeQuery / redactPath eliminan parámetros sensibles, valores con
 * forma de JWT o demasiado largos, y sustituyen identificadores de la ruta por `:id`.
 *
 * Sin efectos al importar: las lecturas de globales ocurren en readEnv().
 */
import { OBSERVATION_LIMITS, type ObservationContext } from '../types/contract';
import type { TrailTracker } from './trail';
import type { ObservationWidgetConfig } from './types';

type Bilingual = { es: string; en: string };

export interface CapturedField {
  /** Coincide con la clave de primer nivel del contexto enviado. */
  id: 'app' | 'page' | 'filters' | 'state' | 'trail' | 'device' | 'secondsOnPage' | 'capturedAt';
  label: Bilingual;
  description: Bilingual;
}

export const CAPTURED_FIELDS: readonly CapturedField[] = [
  {
    id: 'app',
    label: { es: 'Aplicación', en: 'Application' },
    description: {
      es: 'Nombre, versión y entorno de la aplicación donde estás.',
      en: 'Name, version and environment of the application you are using.',
    },
  },
  {
    id: 'page',
    label: { es: 'Pantalla', en: 'Screen' },
    description: {
      es: 'Ruta de la pantalla (sin números de identificación), su título, el módulo y los filtros que lleva la dirección web.',
      en: 'Screen path (without ID numbers), its title, the module and the filters carried by the web address.',
    },
  },
  {
    id: 'filters',
    label: { es: 'Filtros activos', en: 'Active filters' },
    description: {
      es: 'Filtros de la vista que la propia aplicación decide compartir.',
      en: 'View filters that the application itself chooses to share.',
    },
  },
  {
    id: 'state',
    label: { es: 'Otros datos de la vista', en: 'Other view data' },
    description: {
      es: 'Otros valores sencillos del estado de la vista que la aplicación decide compartir.',
      en: 'Other simple view-state values that the application chooses to share.',
    },
  },
  {
    id: 'trail',
    label: { es: 'Recorrido reciente', en: 'Recent path' },
    description: {
      es: 'Las últimas 5 pantallas que visitaste en esta sesión y cuánto tiempo estuviste en cada una.',
      en: 'The last 5 screens you visited in this session and how long you stayed on each.',
    },
  },
  {
    id: 'secondsOnPage',
    label: { es: 'Tiempo en esta pantalla', en: 'Time on this screen' },
    description: {
      es: 'Segundos que llevas en la pantalla actual.',
      en: 'Seconds you have spent on the current screen.',
    },
  },
  {
    id: 'device',
    label: { es: 'Dispositivo', en: 'Device' },
    description: {
      es: 'Tamaño de la ventana y de la pantalla, navegador, idioma y zona horaria.',
      en: 'Window and screen size, browser, language and time zone.',
    },
  },
  {
    id: 'capturedAt',
    label: { es: 'Fecha y hora', en: 'Date and time' },
    description: {
      es: 'Momento en que se registra la observación.',
      en: 'The moment the observation is recorded.',
    },
  },
];

const SENSITIVE_NAME =
  /(token|secret|password|passwd|pwd|auth|session|apikey|api_key|key|code|otp|jwt|signature|sig|email|correo|phone|telefono|dni|ssn)/i;
const MAX_PARAMS = 30;
const MAX_VALUE = 200;
const MAX_STRING = 500;

function clip(value: string, max = MAX_STRING) {
  return value.length > max ? value.slice(0, max) : value;
}

function isSafeValue(value: string) {
  return !value.startsWith('eyJ') && value.length <= MAX_VALUE;
}

export function sanitizeQuery(params: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  let count = 0;
  for (const [name, value] of Object.entries(params)) {
    if (count >= MAX_PARAMS) break;
    if (SENSITIVE_NAME.test(name) || typeof value !== 'string' || !isSafeValue(value)) continue;
    out[clip(name, 100)] = clip(value);
    count += 1;
  }
  return out;
}

type Primitive = string | number | boolean;

/** Filtra claves sensibles y valores no primitivos; los arrays de strings solo se admiten si `allowArrays`. */
export function sanitizeRecord(
  input: Record<string, unknown> | undefined,
  allowArrays: boolean,
): Record<string, Primitive | string[]> | undefined {
  if (!input || typeof input !== 'object') return undefined;
  const out: Record<string, Primitive | string[]> = {};
  let count = 0;
  for (const [name, value] of Object.entries(input)) {
    if (count >= MAX_PARAMS) break;
    if (SENSITIVE_NAME.test(name)) continue;
    if (typeof value === 'string') {
      if (!isSafeValue(value)) continue;
      out[clip(name, 100)] = clip(value);
    } else if (typeof value === 'number') {
      if (!Number.isFinite(value)) continue;
      out[clip(name, 100)] = value;
    } else if (typeof value === 'boolean') {
      out[clip(name, 100)] = value;
    } else if (allowArrays && Array.isArray(value)) {
      const items = value.filter((v): v is string => typeof v === 'string' && isSafeValue(v)).slice(0, 20).map(v => clip(v));
      out[clip(name, 100)] = items;
    } else {
      continue;
    }
    count += 1;
  }
  return Object.keys(out).length ? out : undefined;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NUMERIC = /^\d+$/;
const OPAQUE = /^[A-Za-z0-9]{16,}$/;

export function redactPath(path: string, redact = true): string {
  if (!redact) return clip(path);
  const redacted = path
    .split('/')
    .map(segment => {
      if (!segment) return segment;
      if (NUMERIC.test(segment) || UUID.test(segment) || (OPAQUE.test(segment) && /\d/.test(segment))) return ':id';
      return segment;
    })
    .join('/');
  return clip(redacted);
}

/** Entorno inyectable (una "foto" de los globales del navegador). */
export interface ContextEnv {
  pathname: string;
  search: string;
  hash: string;
  title: string;
  userAgent?: string;
  language?: string;
  timezone?: string;
  screenWidth?: number;
  screenHeight?: number;
  innerWidth?: number;
  innerHeight?: number;
  pixelRatio?: number;
  nowMs: number;
}

export function readEnv(): ContextEnv {
  let timezone: string | undefined;
  try {
    timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    timezone = undefined;
  }
  return {
    pathname: location.pathname,
    search: location.search,
    hash: location.hash,
    title: document.title,
    userAgent: navigator.userAgent,
    language: navigator.language,
    timezone,
    screenWidth: screen.width,
    screenHeight: screen.height,
    innerWidth: window.innerWidth,
    innerHeight: window.innerHeight,
    pixelRatio: window.devicePixelRatio,
    nowMs: Date.now(),
  };
}

function parseQuery(search: string): Record<string, string> {
  const out: Record<string, string> = {};
  const raw = search.startsWith('?') ? search.slice(1) : search;
  if (!raw) return out;
  for (const part of raw.split('&')) {
    if (!part) continue;
    const eq = part.indexOf('=');
    const decode = (s: string) => {
      try {
        return decodeURIComponent(s.replace(/\+/g, ' '));
      } catch {
        return s;
      }
    };
    const name = decode(eq === -1 ? part : part.slice(0, eq));
    if (name && !(name in out)) out[name] = eq === -1 ? '' : decode(part.slice(eq + 1));
  }
  return out;
}

/** Ruta lógica actual: con enrutado por hash (`#/ruta`) usa esa ruta; si no, el pathname. */
export function resolveRoute(env: Pick<ContextEnv, 'pathname' | 'search' | 'hash'>): {
  path: string;
  query: Record<string, string>;
} {
  const query = parseQuery(env.search);
  if (env.hash.startsWith('#/')) {
    const inner = env.hash.slice(1);
    const q = inner.indexOf('?');
    const path = q === -1 ? inner : inner.slice(0, q);
    if (q !== -1) Object.assign(query, parseQuery(inner.slice(q)));
    return { path: path || '/', query };
  }
  return { path: env.pathname || '/', query };
}

function jsonBytes(value: unknown) {
  return new TextEncoder().encode(JSON.stringify(value)).length;
}

export function collectContext(
  config: Pick<ObservationWidgetConfig, 'app' | 'redactPathIds' | 'getModule' | 'getContext'>,
  env: ContextEnv,
  tracker?: TrailTracker,
): ObservationContext {
  const redact = config.redactPathIds !== false;
  const route = resolveRoute(env);
  const path = redactPath(route.path, redact);

  let module: string | undefined;
  try {
    module = config.getModule?.(route.path);
  } catch {
    module = undefined;
  }
  if (module === undefined) {
    const first = path.split('/').filter(Boolean)[0];
    module = first && first !== ':id' ? first : undefined;
  }

  const query = sanitizeQuery(route.query);
  const page: ObservationContext['page'] = { path };
  if (Object.keys(query).length) page.query = query;
  if (env.title) page.title = clip(env.title);
  if (module) page.module = clip(module, 100);

  const app: ObservationContext['app'] = { name: clip(config.app.name, 100) };
  if (config.app.version) app.version = clip(config.app.version, 50);
  if (config.app.environment) app.environment = clip(config.app.environment, 50);

  let provided: ReturnType<NonNullable<ObservationWidgetConfig['getContext']>>;
  try {
    provided = config.getContext?.();
  } catch {
    provided = undefined;
  }

  const context: ObservationContext = { schemaVersion: 1, app, page };
  const filters = sanitizeRecord(provided?.filters, true) as ObservationContext['filters'];
  const state = sanitizeRecord(provided?.state, false) as ObservationContext['state'];
  if (filters) context.filters = filters;
  if (state) context.state = state;

  if (tracker) {
    const trail = tracker.snapshot(env.nowMs, p => redactPath(p, redact));
    if (trail.length) context.trail = trail;
    const seconds = tracker.secondsOnCurrent(env.nowMs);
    if (seconds !== undefined) context.secondsOnPage = seconds;
  }

  const device: NonNullable<ObservationContext['device']> = {};
  if (env.innerWidth && env.innerHeight) device.viewport = { width: env.innerWidth, height: env.innerHeight };
  if (env.screenWidth && env.screenHeight) device.screen = { width: env.screenWidth, height: env.screenHeight };
  if (env.pixelRatio) device.pixelRatio = env.pixelRatio;
  if (env.userAgent) device.userAgent = clip(env.userAgent);
  if (env.language) device.language = clip(env.language, 35);
  if (env.timezone) device.timezone = clip(env.timezone, 64);
  if (Object.keys(device).length) context.device = device;

  context.capturedAt = new Date(env.nowMs).toISOString();

  // Si excede el límite del servidor, se recorta primero el recorrido y luego estado y filtros.
  const limit = OBSERVATION_LIMITS.contextBytes;
  for (const key of ['trail', 'state', 'filters'] as const) {
    if (jsonBytes(context) <= limit) break;
    delete context[key];
  }
  if (jsonBytes(context) > limit && context.page.query) delete context.page.query;
  return context;
}
