/**
 * Fusión de los archivos de textos por zona (sin React ni Vite, para poder probarla en Node).
 * Las rutas esperadas son `./locales/<idioma>/<zona>.json`.
 */
export type LocaleMessages = Record<string, string>;
export type LocaleModules = Record<string, unknown>;

export interface MergedResources {
  resources: Record<string, { translation: LocaleMessages }>;
  /** Claves definidas en más de un archivo de la misma lengua. */
  duplicates: Array<{ language: string; key: string; files: string[] }>;
}

export function mergeLocaleModules(modules: LocaleModules): MergedResources {
  const resources: MergedResources['resources'] = {};
  const owners: Record<string, Record<string, string[]>> = {};

  for (const path of Object.keys(modules).sort()) {
    const match = /locales\/([^/]+)\/([^/]+)\.json$/.exec(path);
    if (!match) continue;
    const [, language, file] = match;
    const raw = modules[path] as { default?: unknown };
    const content = (raw && typeof raw === 'object' && 'default' in raw ? raw.default : raw) as LocaleMessages;
    resources[language] ??= { translation: {} };
    owners[language] ??= {};
    for (const [key, value] of Object.entries(content ?? {})) {
      (owners[language][key] ??= []).push(file);
      resources[language].translation[key] = value;
    }
  }

  const duplicates: MergedResources['duplicates'] = [];
  for (const [language, keys] of Object.entries(owners)) {
    for (const [key, files] of Object.entries(keys)) {
      if (files.length > 1) duplicates.push({ language, key, files });
    }
  }
  return { resources, duplicates };
}
