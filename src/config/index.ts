export interface AppConfig {
  apiUrl: string;
  apiIdentifier: string;
  apiPassword: string;
  useServiceAuth: boolean;
}

function isLocalHostname(hostname: string) {
  return (
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '0.0.0.0' ||
    hostname.endsWith('.local')
  );
}

function resolveServiceAuthEnabled() {
  const requested = import.meta.env.VITE_USE_SERVICE_AUTH === 'true';

  if (!requested) {
    return false;
  }

  if (import.meta.env.DEV) {
    return true;
  }

  if (typeof window !== 'undefined' && isLocalHostname(window.location.hostname)) {
    return true;
  }

  console.warn(
    '[qa-tracker] VITE_USE_SERVICE_AUTH was ignored because service auth is disabled outside local development runtimes.',
  );
  return false;
}

const config: AppConfig = {
  apiUrl: (import.meta.env.VITE_API_URL || '').trim().replace(/\/$/, ''),
  apiIdentifier: (import.meta.env.VITE_API_IDENTIFIER || '').trim(),
  apiPassword: (import.meta.env.VITE_API_PASSWORD || '').trim(),
  useServiceAuth: resolveServiceAuthEnabled(),
};

export const { apiUrl, apiIdentifier, apiPassword, useServiceAuth } = config;

export interface ObservacionesConfig {
  /** true SOLO si VITE_OBSERVACIONES_ENABLED es exactamente 'true' y hay clave. */
  enabled: boolean;
  key: string;
  apiUrl: string;
  widgetUrl: string;
  profile: 'general' | 'enfermeria' | undefined;
}

function resolveObservacionesConfig(): ObservacionesConfig {
  const key = (import.meta.env.VITE_OBSERVACIONES_KEY || '').trim();
  const profile = (import.meta.env.VITE_OBSERVACIONES_PERFIL || '').trim();
  return {
    enabled: import.meta.env.VITE_OBSERVACIONES_ENABLED === 'true' && key.length > 0,
    key,
    apiUrl: (import.meta.env.VITE_OBSERVACIONES_API_URL || import.meta.env.VITE_API_URL || '').trim().replace(/\/$/, ''),
    widgetUrl: (
      import.meta.env.VITE_OBSERVACIONES_WIDGET_URL ||
      (typeof window !== 'undefined' ? window.location.origin : '')
    )
      .trim()
      .replace(/\/$/, ''),
    profile: profile === 'general' || profile === 'enfermeria' ? profile : undefined,
  };
}

export const observacionesConfig: ObservacionesConfig = resolveObservacionesConfig();

export default config;
