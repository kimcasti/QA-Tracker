export const IA_SECTIONS_STORAGE_KEY = 'qa-tracker:about-ia-sections';

export type IaSectionKey = 'insights' | 'sketches' | 'wireframes';
export type IaSectionsState = Record<IaSectionKey, boolean>;

export const IA_SECTION_KEYS: readonly IaSectionKey[] = ['insights', 'sketches', 'wireframes'];

/** Por defecto: Insights desplegada; bocetos y wireframes plegados. */
export const DEFAULT_IA_SECTIONS: IaSectionsState = {
  insights: true,
  sketches: false,
  wireframes: false,
};

/** Lee el estado guardado. Tolera ausentes, JSON roto o valores que no sean booleanos (por clave). */
export function parseIaSections(raw: string | null | undefined): IaSectionsState {
  const fallback = { ...DEFAULT_IA_SECTIONS };
  if (!raw) return fallback;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return fallback;
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return fallback;
  const record = parsed as Record<string, unknown>;
  for (const key of IA_SECTION_KEYS) {
    if (typeof record[key] === 'boolean') fallback[key] = record[key];
  }
  return fallback;
}

export function serializeIaSections(state: IaSectionsState): string {
  return JSON.stringify({
    insights: Boolean(state.insights),
    sketches: Boolean(state.sketches),
    wireframes: Boolean(state.wireframes),
  });
}

/** Acceso a localStorage que nunca lanza (modo privado, cuota, SSR). */
export function loadIaSections(): IaSectionsState {
  try {
    return parseIaSections(globalThis.localStorage?.getItem(IA_SECTIONS_STORAGE_KEY));
  } catch {
    return { ...DEFAULT_IA_SECTIONS };
  }
}

export function saveIaSections(state: IaSectionsState): void {
  try {
    globalThis.localStorage?.setItem(IA_SECTIONS_STORAGE_KEY, serializeIaSections(state));
  } catch {
    // Sin almacenamiento disponible: el estado vive solo en memoria.
  }
}
