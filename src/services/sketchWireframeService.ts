import { Http, toApiError } from '../config/http';
import { tr } from '../i18n/format';
import { refreshAiUsage } from './geminiService';
import { parseDesignSystem, type DesignSystem } from './designSystem';

export type { DesignSystem } from './designSystem';

export type SketchFieldKind = 'text' | 'textarea' | 'select' | 'date' | 'checkbox' | 'radio' | 'file';

// `component` (opcional) nombra el componente de la librería de diseño que implementa el bloque
// («Table», «Form.Item + DatePicker»). Solo llega, y solo se conserva, en versiones con librería.
export type SketchBlock =
  | { type: 'heading'; text: string }
  | { type: 'text'; lines: number }
  | { type: 'field'; label: string; kind: SketchFieldKind; required?: boolean; component?: string }
  | { type: 'buttons'; items: Array<{ label: string; primary?: boolean }>; component?: string }
  | { type: 'table'; columns: string[]; rows: number; /** Solo `true`: fila de paginación bajo la tabla. */ pagination?: true; component?: string }
  | { type: 'list'; items: string[]; component?: string }
  | { type: 'cards'; items: string[]; component?: string }
  | { type: 'tabs'; items: string[]; active: number; component?: string }
  | { type: 'search'; placeholder?: string; component?: string }
  | { type: 'alert'; text: string; component?: string }
  | { type: 'breadcrumb'; items: string[]; component?: string }
  | { type: 'steps'; items: string[]; active: number; component?: string }
  | { type: 'stats'; items: string[]; component?: string }
  | { type: 'note'; text: string };

/** Pantalla que es un diálogo o un panel lateral sobre un fondo atenuado. */
export type SketchOverlay = { kind: 'modal' | 'drawer'; component?: string };

export type SketchScreen = {
  id: string;
  title: string;
  module?: string;
  purpose?: string;
  nav?: { items: string[]; active: number; component?: string };
  /** Una pantalla con overlay no usa `nav`. */
  overlay?: SketchOverlay;
  blocks: SketchBlock[];
};

export type SketchSpec = {
  version: 1;
  frame: 'desktop';
  screens: SketchScreen[];
  pending?: string[];
  /** Solo en versiones creadas al ampliar otra: qué se pidió y cuántas pantallas se añadieron (las últimas). */
  expansion?: SketchExpansion;
};

export type SketchExpansion = { sourceVersionId: string; request: string; addedScreens: number };

export type SketchVersion = { id: string; createdAt: string; spec: SketchSpec; /** Solo si la versión se generó con una librería de diseño. */ designSystem?: DesignSystem };

export const SKETCH_LIMITS = {
  // La generación normal produce hasta 12; una versión ampliada puede llegar a 20.
  screens: 20,
  expansionRequestMin: 3,
  expansionRequest: 500,
  expansionSourceId: 128,
  blocks: 14,
  pending: 12,
  pendingText: 160,
  title: 60,
  module: 60,
  purpose: 200,
  navItems: 10,
  navItem: 32,
  heading: 80,
  textLines: 4,
  fieldLabel: 48,
  buttons: 4,
  buttonLabel: 28,
  tableColumns: 6,
  tableColumn: 24,
  tableRows: 6,
  listItems: 6,
  listItem: 60,
  cards: 4,
  card: 32,
  tabs: 5,
  tab: 24,
  breadcrumbItems: 5,
  breadcrumbItem: 32,
  steps: 6,
  step: 24,
  stats: 4,
  stat: 32,
  placeholder: 40,
  alert: 120,
  note: 160,
  component: 40,
  versions: 10,
} as const;

// El servidor espera a la IA hasta 120 s; el margen cubre el respaldo y la red.
export const SKETCH_GENERATION_TIMEOUT_MS = 150_000;

const FIELD_KINDS: readonly SketchFieldKind[] = ['text', 'textarea', 'select', 'date', 'checkbox', 'radio', 'file'];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

const clean = (value: unknown, max: number): string =>
  typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '';

const int = (value: unknown, min: number, max: number, fallback: number): number => {
  const n = typeof value === 'number' && Number.isFinite(value) ? Math.trunc(value) : fallback;
  return Math.min(max, Math.max(min, n));
};

function stringList(value: unknown, minItems: number, maxItems: number, maxLen: number): string[] | null {
  if (!Array.isArray(value)) return null;
  const items = value.map(item => clean(item, maxLen)).filter(Boolean).slice(0, maxItems);
  return items.length >= minItems ? items : null;
}

const COMPONENT_NAME = /^[A-Za-z][A-Za-z0-9.-]{0,29}$/;
const COMPONENT_BLOCKS: ReadonlyArray<SketchBlock['type']> = ['field', 'buttons', 'table', 'list', 'cards', 'tabs', 'search', 'alert', 'breadcrumb', 'steps', 'stats'];

/** De 1 a 3 nombres unidos por « + », máximo 40 caracteres. Aquí solo se valida el formato; la lista de nombres por librería la aplica el servidor. */
function parseComponent(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const names = value.split('+').map(name => name.trim()).filter(Boolean);
  if (names.length < 1 || names.length > 3 || !names.every(name => COMPONENT_NAME.test(name))) return undefined;
  const joined = names.join(' + ');
  return joined.length > SKETCH_LIMITS.component ? undefined : joined;
}

/** Un `component` inválido, o en un bloque sin librería, se descarta sin perder el bloque. */
function parseBlock(value: unknown, withLibrary: boolean): SketchBlock | null {
  const block = parseBlockContent(value);
  if (!block || !withLibrary || !isRecord(value) || !COMPONENT_BLOCKS.includes(block.type)) return block;
  const component = parseComponent(value.component);
  return component ? ({ ...block, component } as SketchBlock) : block;
}

function parseBlockContent(value: unknown): SketchBlock | null {
  if (!isRecord(value)) return null;
  const L = SKETCH_LIMITS;
  switch (value.type) {
    case 'heading': {
      const text = clean(value.text, L.heading);
      return text ? { type: 'heading', text } : null;
    }
    case 'text':
      return { type: 'text', lines: int(value.lines, 1, L.textLines, 2) };
    case 'field': {
      const label = clean(value.label, L.fieldLabel);
      if (!label) return null;
      const kind = FIELD_KINDS.includes(value.kind as SketchFieldKind) ? (value.kind as SketchFieldKind) : 'text';
      return { type: 'field', label, kind, ...(value.required === true ? { required: true } : {}) };
    }
    case 'buttons': {
      if (!Array.isArray(value.items)) return null;
      const items = value.items
        .map(item => (isRecord(item) ? { label: clean(item.label, L.buttonLabel), primary: item.primary === true } : null))
        .filter((item): item is { label: string; primary: boolean } => Boolean(item?.label))
        .slice(0, L.buttons)
        .map(item => (item.primary ? { label: item.label, primary: true } : { label: item.label }));
      return items.length ? { type: 'buttons', items } : null;
    }
    case 'table': {
      const columns = stringList(value.columns, 2, L.tableColumns, L.tableColumn);
      return columns ? { type: 'table', columns, rows: int(value.rows, 1, L.tableRows, 3), ...(value.pagination === true ? { pagination: true as const } : {}) } : null;
    }
    case 'list': {
      const items = stringList(value.items, 1, L.listItems, L.listItem);
      return items ? { type: 'list', items } : null;
    }
    case 'cards': {
      const items = stringList(value.items, 1, L.cards, L.card);
      return items ? { type: 'cards', items } : null;
    }
    case 'tabs': {
      const items = stringList(value.items, 2, L.tabs, L.tab);
      return items ? { type: 'tabs', items, active: int(value.active, 0, items.length - 1, 0) } : null;
    }
    case 'breadcrumb': {
      const items = stringList(value.items, 2, L.breadcrumbItems, L.breadcrumbItem);
      return items ? { type: 'breadcrumb', items } : null;
    }
    case 'steps': {
      const items = stringList(value.items, 2, L.steps, L.step);
      return items ? { type: 'steps', items, active: int(value.active, 0, items.length - 1, 0) } : null;
    }
    case 'stats': {
      const items = stringList(value.items, 1, L.stats, L.stat);
      return items ? { type: 'stats', items } : null;
    }
    case 'search': {
      const placeholder = clean(value.placeholder, L.placeholder);
      return { type: 'search', ...(placeholder ? { placeholder } : {}) };
    }
    case 'alert': {
      const text = clean(value.text, L.alert);
      return text ? { type: 'alert', text } : null;
    }
    case 'note': {
      const text = clean(value.text, L.note);
      return text ? { type: 'note', text } : null;
    }
    default:
      return null;
  }
}

function parseScreen(value: unknown, position: number, withLibrary: boolean): SketchScreen | null {
  if (!isRecord(value) || !Array.isArray(value.blocks)) return null;
  const L = SKETCH_LIMITS;
  let seenBreadcrumb = false;
  const blocks = value.blocks.map(block => parseBlock(block, withLibrary)).filter((block): block is SketchBlock => Boolean(block))
    // Como mucho una miga de pan por pantalla: se conserva la primera.
    .filter(block => { if (block.type !== 'breadcrumb') return true; const keep = !seenBreadcrumb; seenBreadcrumb = true; return keep; })
    .slice(0, L.blocks);
  if (!blocks.length) return null;
  const id = clean(value.id, 16).replace(/[^A-Za-z0-9_-]/g, '') || `s${position + 1}`;
  const module = clean(value.module, L.module);
  const purpose = clean(value.purpose, L.purpose);
  let overlay: SketchOverlay | undefined;
  if (isRecord(value.overlay) && (value.overlay.kind === 'modal' || value.overlay.kind === 'drawer')) {
    const component = withLibrary ? parseComponent(value.overlay.component) : undefined;
    overlay = { kind: value.overlay.kind, ...(component ? { component } : {}) };
  }
  let nav: SketchScreen['nav'];
  // Una pantalla con overlay no usa menú lateral: se descarta.
  if (!overlay && isRecord(value.nav)) {
    const items = stringList(value.nav.items, 1, L.navItems, L.navItem);
    if (items) {
      const raw = typeof value.nav.active === 'number' && Number.isFinite(value.nav.active) ? Math.trunc(value.nav.active) : -1;
      const component = withLibrary ? parseComponent(value.nav.component) : undefined;
      nav = { items, active: raw >= 0 && raw < items.length ? raw : -1, ...(component ? { component } : {}) };
    }
  }
  return {
    id,
    title: clean(value.title, L.title) || `Pantalla ${position + 1}`,
    ...(module ? { module } : {}),
    ...(purpose ? { purpose } : {}),
    ...(nav ? { nav } : {}),
    ...(overlay ? { overlay } : {}),
    blocks,
  };
}

/**
 * Parseo defensivo por lista blanca. Nunca se pinta contenido del servidor sin pasar por aquí:
 * reconstruye el objeto solo con claves conocidas, aplica los límites del contrato y descarta lo demás.
 */
export function parseSketchVersion(value: unknown): SketchVersion | null {
  if (!isRecord(value) || !isRecord(value.spec)) return null;
  const id = clean(value.id, 128);
  if (!id) return null;
  const createdAt = typeof value.createdAt === 'string' && Number.isFinite(Date.parse(value.createdAt)) ? value.createdAt : '';
  if (!createdAt) return null;
  const designSystem = parseDesignSystem(value.designSystem);
  const rawScreens = Array.isArray(value.spec.screens) ? value.spec.screens : [];
  const used = new Set<string>();
  const screens: SketchScreen[] = [];
  for (const raw of rawScreens.slice(0, SKETCH_LIMITS.screens)) {
    const screen = parseScreen(raw, screens.length, Boolean(designSystem));
    if (!screen) continue;
    // Los id de grupo del SVG deben ser únicos: si se repite, se renumera.
    let unique = screen.id;
    for (let n = screens.length + 1; used.has(unique); n++) unique = `s${n}`;
    used.add(unique);
    screens.push({ ...screen, id: unique });
  }
  if (!screens.length) return null;
  const pending = Array.isArray(value.spec.pending)
    ? value.spec.pending.map(item => clean(item, SKETCH_LIMITS.pendingText)).filter(Boolean).slice(0, SKETCH_LIMITS.pending)
    : [];
  const expansion = parseExpansion(value.spec.expansion, screens.length);
  return {
    id,
    createdAt,
    ...(designSystem ? { designSystem } : {}),
    spec: { version: 1, frame: 'desktop', screens, ...(pending.length ? { pending } : {}), ...(expansion ? { expansion } : {}) },
  };
}

/** Lista blanca de `expansion`: si algo no cuadra se descarta entera (la versión sigue siendo válida). */
function parseExpansion(value: unknown, screenCount: number): SketchExpansion | null {
  if (!isRecord(value)) return null;
  const sourceVersionId = clean(value.sourceVersionId, SKETCH_LIMITS.expansionSourceId);
  const request = clean(value.request, SKETCH_LIMITS.expansionRequest);
  const added = value.addedScreens;
  if (!sourceVersionId || !request || typeof added !== 'number' || !Number.isInteger(added) || added < 1 || added > screenCount) return null;
  return { sourceVersionId, request, addedScreens: added };
}

export async function loadSketches(projectId: string): Promise<SketchVersion[]> {
  try {
    const response = await Http.get('/api/ai/project/wireframe-sketches', { params: { projectId } });
    const versions = response.data?.data?.versions;
    if (!Array.isArray(versions)) throw new Error(tr('project.services.invalid_sketches_response'));
    return versions
      .slice(0, SKETCH_LIMITS.versions)
      .map(parseSketchVersion)
      .filter((version): version is SketchVersion => Boolean(version));
  } catch (error) {
    throw new Error(toApiError(error).message);
  }
}

export async function generateSketches(projectId: string, requestId: string, designSystem?: DesignSystem | null): Promise<SketchVersion> {
  let data: unknown;
  try {
    const response = await Http.post('/api/ai/project/wireframe-sketches', { data: { projectId, requestId, ...(designSystem ? { designSystem } : {}) } }, { timeout: SKETCH_GENERATION_TIMEOUT_MS });
    data = response.data?.data;
  } catch (error) {
    // Se conserva la respuesta de axios para que la vista distinga «sin respuesta del servidor» (red/timeout).
    const apiError = toApiError(error);
    const failure = new Error(apiError.message) as Error & { hasServerResponse: boolean };
    failure.hasServerResponse = Boolean((error as { response?: unknown } | null)?.response);
    throw failure;
  }
  // La versión ya está guardada: un fallo al refrescar el contador no debe tumbar la generación.
  try { await refreshAiUsage(); } catch { /* no fatal */ }
  const version = parseSketchVersion(data);
  if (!version) {
    const invalid = new Error(tr('project.services.invalid_sketches_reload')) as Error & { hasServerResponse: boolean };
    invalid.hasServerResponse = true;
    throw invalid;
  }
  return version;
}

/** Amplía una versión con pantallas nuevas: crea una versión nueva y la fuente no cambia. Mismo contrato de errores que `generateSketches`. */
export async function expandSketches(projectId: string, requestId: string, sourceVersionId: string, request: string, designSystem?: DesignSystem | null): Promise<SketchVersion> {
  let data: unknown;
  try {
    // Sin la clave (lo habitual) el servidor hereda la librería de la versión fuente; solo se envía si se pasa de forma explícita.
    const response = await Http.post('/api/ai/project/wireframe-sketches', { data: { projectId, requestId, sourceVersionId, request, ...(designSystem !== undefined ? { designSystem } : {}) } }, { timeout: SKETCH_GENERATION_TIMEOUT_MS });
    data = response.data?.data;
  } catch (error) {
    const apiError = toApiError(error);
    const failure = new Error(apiError.message) as Error & { hasServerResponse: boolean };
    failure.hasServerResponse = Boolean((error as { response?: unknown } | null)?.response);
    throw failure;
  }
  try { await refreshAiUsage(); } catch { /* no fatal */ }
  const version = parseSketchVersion(data);
  if (!version) {
    const invalid = new Error(tr('project.services.invalid_sketches_reload')) as Error & { hasServerResponse: boolean };
    invalid.hasServerResponse = true;
    throw invalid;
  }
  return version;
}

/** Elimina una versión de bocetos. El servidor responde 204. */
export async function deleteSketchVersion(projectId: string, versionId: string): Promise<void> {
  try {
    await Http.delete(`/api/ai/project/wireframe-sketches/${encodeURIComponent(versionId)}`, { params: { projectId } });
  } catch (error) {
    throw new Error(toApiError(error).message);
  }
}

export function hadServerResponse(error: unknown): boolean {
  return Boolean(error && typeof error === 'object' && (error as { hasServerResponse?: unknown }).hasServerResponse === true);
}
