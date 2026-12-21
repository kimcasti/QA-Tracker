import { mergedLocale } from './i18nFiles';

/**
 * Las pruebas que empaquetan un servicio con esbuild cargan su propia copia de i18n, sin textos
 * (en Node no existe `import.meta.glob`). Exportar `i18n` desde el paquete y pasarlo aquí le
 * carga los JSON reales y fija el idioma.
 */
export function prepareBundledLocale(
  i18n: {
    addResourceBundle: (lng: string, ns: string, resources: object, deep?: boolean, overwrite?: boolean) => unknown;
    changeLanguage: (lng: string) => unknown;
  },
  language: 'es' | 'en' = 'es',
) {
  for (const lng of ['es', 'en']) i18n.addResourceBundle(lng, 'translation', mergedLocale(lng), true, true);
  void i18n.changeLanguage(language);
}
