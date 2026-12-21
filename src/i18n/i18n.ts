import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { mergeLocaleModules, type LocaleModules } from './resources';

export type AppLanguage = 'es' | 'en';
export const LS_LANG_KEY = 'qa_lang';

/**
 * Cada zona tiene su propio archivo `locales/<idioma>/<zona>.json` (así varias personas
 * pueden traducir a la vez sin chocar). Se fusionan todos en el namespace `translation`
 * y las claves siguen siendo planas (`zona.algo`). Para añadir una zona basta crear
 * `locales/es/<zona>.json` y `locales/en/<zona>.json`.
 * Fuera de Vite (pruebas en Node) `import.meta.glob` no existe: los recursos quedan vacíos
 * y las pruebas cargan los JSON por su cuenta.
 */
function loadLocaleModules(): LocaleModules {
  try {
    return import.meta.glob('./locales/*/*.json', { eager: true }) as LocaleModules;
  } catch {
    return {};
  }
}

const { resources, duplicates } = mergeLocaleModules(loadLocaleModules());
if (duplicates.length) {
  console.error(
    '[i18n] Claves repetidas entre archivos de textos:\n' +
      duplicates.map(d => `  ${d.language}: "${d.key}" en ${d.files.join(', ')}`).join('\n'),
  );
}

function detectInitialLanguage(): AppLanguage {
  try {
    if (typeof localStorage !== 'undefined') {
      const saved = localStorage.getItem(LS_LANG_KEY);
      if (saved === 'es' || saved === 'en') return saved;
    }
  } catch {
    // localStorage bloqueado: se detecta por el navegador.
  }
  const nav = (typeof navigator !== 'undefined' ? navigator.language || '' : 'es').toLowerCase();
  return nav.startsWith('es') ? 'es' : 'en';
}

export function setAppLanguage(lang: AppLanguage) {
  if (typeof localStorage !== 'undefined') localStorage.setItem(LS_LANG_KEY, lang);
  i18n.changeLanguage(lang);
}

// Initialize once (side-effect import from main.tsx).
i18n
  .use(initReactI18next)
  .init({
    resources,
    lng: detectInitialLanguage(),
    fallbackLng: 'es',
    interpolation: {
      escapeValue: false,
    },
  });

export default i18n;
