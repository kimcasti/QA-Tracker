// Sistema de diseño opcional de los generadores de wireframes. Lógica pura, sin React ni red.
// Vive en services porque stitchService y sketchWireframeService necesitan el tipo y el parser,
// y services no debe depender de components.
//
// Los valores guardados (`'none'`, `'antd'`, … y `library`) no cambian nunca: solo se traduce lo que se pinta
// («Sin librería», «Otra» y los mensajes de validación) y se hace en el momento de usarlo. Los nombres propios
// (Ant Design, Material UI, Chakra UI) no se traducen.
import { tr } from '../i18n/format';

export type DesignSystemLibrary = 'antd' | 'mui' | 'chakra' | 'custom';

export type DesignSystem = {
  library: DesignSystemLibrary;
  version: string | null;
  customLibrary: string | null; // solo con library 'custom'
};

export type DesignSystemDraftLibrary = 'none' | DesignSystemLibrary;

export type DesignSystemDraft = {
  library: DesignSystemDraftLibrary;
  version: string;
  customLibrary: string;
};

export type DesignSystemErrors = { customLibrary?: string; version?: string };

type Option = { value: DesignSystemDraftLibrary; readonly label: string; /** Nombre que se muestra en etiquetas; la opción «Otra» usa el nombre escrito. */ readonly name: string };

/** Añadir una librería es añadir una entrada aquí (y su valor en `DesignSystemLibrary`). */
export const DESIGN_SYSTEM_OPTIONS: readonly Option[] = [
  { value: 'none', get label() { return tr('project.design_system.none'); }, get name() { return tr('project.design_system.none'); } },
  { value: 'antd', label: 'Ant Design', name: 'Ant Design' },
  { value: 'mui', label: 'Material UI (MUI)', name: 'Material UI' },
  { value: 'chakra', label: 'Chakra UI', name: 'Chakra UI' },
  { value: 'custom', get label() { return tr('project.design_system.other'); }, get name() { return tr('project.design_system.other'); } },
];

export const DEFAULT_DESIGN_SYSTEM_LIBRARY: DesignSystemDraftLibrary = 'none';

export const DESIGN_SYSTEM_LIMITS = { version: 30, customLibrary: 60 } as const;
const VERSION_PATTERN = /^[\p{L}\p{N}^~][\p{L}\p{N} ._+*^~-]*$/u;
const CUSTOM_PATTERN = /^[\p{L}\p{N}@][\p{L}\p{N} ._+&@/()'-]*$/u;

export const EMPTY_DESIGN_SYSTEM_DRAFT: DesignSystemDraft = { library: DEFAULT_DESIGN_SYSTEM_LIBRARY, version: '', customLibrary: '' };

/** Sin espacios ni puntos finales: «6.6.5.» y «6.6.5» son la misma versión. Vacía = sin versión. */
const normalizeVersion = (version: string) => version.trim().replace(/[.\s]+$/, '');

const findOption = (value: unknown) => DESIGN_SYSTEM_OPTIONS.find(option => option.value === value);

/** De la configuración guardada (o su ausencia) al borrador del formulario. */
export function draftFromDesignSystem(saved: DesignSystem | null | undefined): DesignSystemDraft {
  if (!saved) return { ...EMPTY_DESIGN_SYSTEM_DRAFT };
  return { library: saved.library, version: saved.version ?? '', customLibrary: saved.customLibrary ?? '' };
}

/** Al cambiar de librería se limpian siempre la versión y el nombre personalizado. */
export function changeDraftLibrary(draft: DesignSystemDraft, library: DesignSystemDraftLibrary): DesignSystemDraft {
  return { ...draft, library, version: '', customLibrary: '' };
}

export function validateDesignSystemDraft(draft: DesignSystemDraft): DesignSystemErrors {
  const errors: DesignSystemErrors = {};
  if (draft.library === 'none') return errors;
  const version = normalizeVersion(draft.version);
  if (version) {
    if (version.length > DESIGN_SYSTEM_LIMITS.version) errors.version = tr('project.design_system.version_max', { max: DESIGN_SYSTEM_LIMITS.version });
    else if (!VERSION_PATTERN.test(version)) errors.version = tr('project.design_system.version_pattern');
  }
  if (draft.library === 'custom') {
    const name = draft.customLibrary.trim();
    if (!name) errors.customLibrary = tr('project.design_system.custom_required');
    else if (name.length > DESIGN_SYSTEM_LIMITS.customLibrary) errors.customLibrary = tr('project.design_system.custom_max', { max: DESIGN_SYSTEM_LIMITS.customLibrary });
    else if (!CUSTOM_PATTERN.test(name)) errors.customLibrary = tr('project.design_system.custom_pattern');
  }
  return errors;
}

export const hasDesignSystemErrors = (errors: DesignSystemErrors) => Boolean(errors.customLibrary || errors.version);

/** Del borrador a lo que se envía: `null` sin librería (o con un borrador inválido). */
export function designSystemFromDraft(draft: DesignSystemDraft): DesignSystem | null {
  if (draft.library === 'none' || !findOption(draft.library)) return null;
  if (hasDesignSystemErrors(validateDesignSystemDraft(draft))) return null;
  const version = normalizeVersion(draft.version) || null;
  if (draft.library === 'custom') return { library: 'custom', version, customLibrary: draft.customLibrary.trim() };
  return { library: draft.library, version, customLibrary: null };
}

/** «Ant Design 5.x», «Mi librería 2.0»; sin versión, solo el nombre; sin librería, «Sin librería». */
export function designSystemLabel(value: DesignSystem | null | undefined): string {
  if (!value) return tr('project.design_system.none');
  const name = value.library === 'custom' ? (value.customLibrary ?? '') : (findOption(value.library)?.name ?? '');
  return [name, value.version].filter(Boolean).join(' ');
}

/**
 * Parseo defensivo de la respuesta del servidor. Un valor ausente o corrupto da `undefined`
 * y nunca lanza: no puede invalidar la versión que lo contiene.
 */
export function parseDesignSystem(value: unknown): DesignSystem | undefined {
  try {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
    const row = value as Record<string, unknown>;
    if (typeof row.library !== 'string' || row.library === 'none' || !findOption(row.library)) return undefined;
    const library = row.library as DesignSystemLibrary;
    const version = row.version === null || row.version === undefined ? '' : row.version;
    const custom = row.customLibrary === null || row.customLibrary === undefined ? '' : row.customLibrary;
    if (typeof version !== 'string' || typeof custom !== 'string') return undefined;
    if (library !== 'custom' && custom) return undefined;
    const draft: DesignSystemDraft = { library, version, customLibrary: custom };
    if (hasDesignSystemErrors(validateDesignSystemDraft(draft))) return undefined;
    return designSystemFromDraft(draft) ?? undefined;
  } catch {
    return undefined;
  }
}

/** Misma librería, versión y nombre tras normalizar (`null`/`undefined` = sin librería). */
export function sameDesignSystem(a: DesignSystem | null | undefined, b: DesignSystem | null | undefined): boolean {
  const key = (value: DesignSystem | null | undefined) => {
    const parsed = parseDesignSystem(value);
    return parsed ? [parsed.library, parsed.version ?? '', parsed.customLibrary ?? ''].join('\u0000') : '';
  };
  return key(a) === key(b);
}
