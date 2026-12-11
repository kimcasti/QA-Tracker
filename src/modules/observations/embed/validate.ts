import type { ObservationWidgetConfig } from './types';

export const KEY_PATTERN = /^qao_[a-f0-9]{48}$/;

export type ConfigValidation =
  | { ok: true; config: ObservationWidgetConfig; widgetOrigin: string }
  | { ok: false; reason: string };

function parseHttpUrl(value: unknown): URL | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const url = new URL(value.trim());
    return url.protocol === 'https:' || url.protocol === 'http:' ? url : null;
  } catch {
    return null;
  }
}

export function validateConfig(input: ObservationWidgetConfig | null | undefined): ConfigValidation {
  if (!input || typeof input !== 'object') return { ok: false, reason: 'falta la configuración' };
  const api = parseHttpUrl(input.apiUrl);
  if (!api) return { ok: false, reason: '`apiUrl` no es una URL http(s) válida' };
  const widget = parseHttpUrl(input.widgetUrl);
  if (!widget) return { ok: false, reason: '`widgetUrl` no es una URL http(s) válida' };
  if (typeof input.key !== 'string' || !KEY_PATTERN.test(input.key)) {
    return { ok: false, reason: '`key` no tiene el formato esperado (qao_ + 48 caracteres hexadecimales)' };
  }
  if (!input.app || typeof input.app.name !== 'string' || !input.app.name.trim()) {
    return { ok: false, reason: '`app.name` es obligatorio' };
  }
  return {
    ok: true,
    widgetOrigin: widget.origin,
    config: {
      ...input,
      apiUrl: api.origin + api.pathname.replace(/\/+$/, ''),
      widgetUrl: widget.origin,
      lang: input.lang === 'en' ? 'en' : 'es',
      profile: input.profile === 'enfermeria' ? 'enfermeria' : 'general',
      position: input.position === 'bottom-left' ? 'bottom-left' : 'bottom-right',
    },
  };
}
