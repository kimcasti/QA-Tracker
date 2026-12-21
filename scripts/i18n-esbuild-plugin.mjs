// Ayuda para los scripts de navegador que empaquetan código de la app con esbuild (sin Vite).
// `src/i18n/i18n.ts` carga los textos con `import.meta.glob`, que solo existe en Vite: en un paquete
// de esbuild los recursos quedarían vacíos y la interfaz mostraría las claves. Este plugin sustituye
// esa llamada por los JSON reales de `src/i18n/locales`. Úsalo junto con `locale: 'es-CO'` al abrir la
// página (o `localStorage.qa_lang = 'es'`) para que la interfaz salga en español, como en la e2e.
import { readFile, readdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const GLOB = /import\.meta\.glob\(\s*'\.\/locales\/\*\/\*\.json'\s*,\s*\{\s*eager:\s*true\s*\}\s*\)/;

export function i18nLocalesPlugin(root = process.cwd()) {
  const localesDir = resolve(root, 'src', 'i18n', 'locales');
  return {
    name: 'i18n-locales',
    setup(build) {
      build.onLoad({ filter: /[\\/]src[\\/]i18n[\\/]i18n\.ts$/ }, async args => {
        const source = await readFile(args.path, 'utf8');
        if (!GLOB.test(source)) return null;
        const modules = {};
        for (const language of await readdir(localesDir)) {
          for (const file of (await readdir(join(localesDir, language))).filter(name => name.endsWith('.json'))) {
            modules[`./locales/${language}/${file}`] = { default: JSON.parse(await readFile(join(localesDir, language, file), 'utf8')) };
          }
        }
        return { contents: source.replace(GLOB, JSON.stringify(modules)), loader: 'ts', resolveDir: resolve(args.path, '..') };
      });
    },
  };
}
