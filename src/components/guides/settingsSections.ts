export const SETTINGS_SECTION_KEYS = [
  'sprints',
  'integrations',
  'roles',
  'modules',
  'templates',
  'proposal',
] as const;

export type SettingsSectionKey = (typeof SETTINGS_SECTION_KEYS)[number];

export const DEFAULT_SETTINGS_SECTION: SettingsSectionKey = 'sprints';

/** Parámetro de la URL que guarda la sección activa de Configuración. */
export const SETTINGS_SECTION_PARAM = 'section';

/** Resuelve la sección a partir de `?section=`: ausente o desconocida cae en Sprints. */
export function resolveSettingsSection(raw: string | null | undefined): SettingsSectionKey {
  if (!raw) return DEFAULT_SETTINGS_SECTION;
  return SETTINGS_SECTION_KEYS.find(key => key === raw) ?? DEFAULT_SETTINGS_SECTION;
}
