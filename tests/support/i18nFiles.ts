import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const LOCALES_DIR = new URL('../../src/i18n/locales/', import.meta.url);

/** Lee `locales/<idioma>/<zona>.json` desde disco (las pruebas corren en Node, sin Vite). */
export function localeFiles(language: string): Record<string, Record<string, string>> {
  const dir = new URL(`${language}/`, LOCALES_DIR);
  const out: Record<string, Record<string, string>> = {};
  for (const name of readdirSync(dir).filter(f => f.endsWith('.json')).sort()) {
    out[name.replace(/\.json$/, '')] = JSON.parse(readFileSync(fileURLToPath(new URL(name, dir)), 'utf8'));
  }
  return out;
}

/** Todos los textos de un idioma fusionados (como el namespace `translation`). */
export function mergedLocale(language: string): Record<string, string> {
  return Object.assign({}, ...Object.values(localeFiles(language)));
}
