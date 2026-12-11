/** Entrada del bundle IIFE `observaciones.js`: expone window.QAObservaciones y hace auto-init con data-*. */
import { initObservaciones } from './loader';
import type { ObservationWidgetConfig, ObservationWidgetHandle } from './types';

export const VERSION = '1.0.0';

interface QAObservacionesGlobal {
  init: (config: ObservationWidgetConfig) => ObservationWidgetHandle;
  version: string;
  instance?: ObservationWidgetHandle;
}

declare global {
  interface Window {
    QAObservaciones?: QAObservacionesGlobal;
  }
}

function readScriptConfig(script: HTMLScriptElement): ObservationWidgetConfig | null {
  const d = script.dataset;
  if (!d.key) return null;
  let widgetUrl = d.widgetUrl;
  if (!widgetUrl) {
    try {
      widgetUrl = new URL(script.src, location.href).origin;
    } catch {
      widgetUrl = '';
    }
  }
  return {
    apiUrl: d.apiUrl || '',
    key: d.key,
    widgetUrl,
    app: { name: d.app || location.hostname, version: d.appVersion, environment: d.environment },
    lang: d.lang === 'en' ? 'en' : 'es',
    profile: d.profile === 'enfermeria' ? 'enfermeria' : 'general',
    position: d.position === 'bottom-left' ? 'bottom-left' : 'bottom-right',
  };
}

const api: QAObservacionesGlobal = {
  version: VERSION,
  init(config) {
    const handle = initObservaciones(config);
    api.instance = handle;
    return handle;
  },
};

if (typeof window !== 'undefined') {
  window.QAObservaciones = api;
  const script = document.currentScript;
  if (script instanceof HTMLScriptElement) {
    const config = readScriptConfig(script);
    if (config) {
      const start = () => api.init(config);
      if (document.body) start();
      else document.addEventListener('DOMContentLoaded', start, { once: true });
    }
  }
}
