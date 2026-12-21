import i18n from '../../src/i18n/i18n';
import { mergedLocale } from './i18nFiles';

/**
 * Las pruebas corren en Node sin Vite: `import.meta.glob` no existe y el i18n global se queda
 * sin textos (`tr()` devolvería la clave). Este módulo carga los JSON reales y fija el idioma.
 * Importarlo (efecto de importación) deja el idioma en español; `setTestLanguage('en')` lo cambia.
 */
export function setTestLanguage(language: 'es' | 'en') {
  for (const lng of ['es', 'en']) {
    i18n.addResourceBundle(lng, 'translation', mergedLocale(lng), true, true);
  }
  void i18n.changeLanguage(language);
}

setTestLanguage('es');

export default i18n;
