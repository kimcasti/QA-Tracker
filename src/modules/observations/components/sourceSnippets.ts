/** Máximo de caracteres de `data-app`: el widget recorta `app.name` a 100 (embed/collectContext.ts). */
export const APP_NAME_MAX_LENGTH = 100;

/** Escapa un valor para ponerlo dentro de un atributo HTML entre comillas dobles. */
export function escapeHtmlAttribute(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/** Colapsa espacios y saltos de línea, recorta y limita la longitud (antes de escapar). */
export function normalizeAppName(value: string | null | undefined) {
  return (value ?? '').replace(/\s+/g, ' ').trim().slice(0, APP_NAME_MAX_LENGTH).trim();
}

export function buildEnvBlock(origin: string, api: string, key: string) {
  return [
    'VITE_OBSERVACIONES_ENABLED=true',
    `VITE_OBSERVACIONES_WIDGET_URL=${origin}`,
    `VITE_OBSERVACIONES_API_URL=${api}`,
    `VITE_OBSERVACIONES_KEY=${key}`,
  ].join('\n');
}

export function buildScriptTag(origin: string, api: string, key: string, appName: string) {
  const attr = (value: string) => escapeHtmlAttribute(value);
  return `<script async src="${attr(origin)}/observaciones.js" data-api-url="${attr(api)}" data-key="${attr(key)}" data-app="${attr(normalizeAppName(appName))}"></script>`;
}

/** Misma etiqueta que `buildScriptTag`, un atributo por línea (para pintarla en el PDF). */
export function buildScriptTagLines(origin: string, api: string, key: string, appName: string): string[] {
  const attr = (value: string) => escapeHtmlAttribute(value);
  return [
    '<script',
    '  async',
    `  src="${attr(origin)}/observaciones.js"`,
    `  data-api-url="${attr(api)}"`,
    `  data-key="${attr(key)}"`,
    `  data-app="${attr(normalizeAppName(appName))}"`,
    '></script>',
  ];
}
