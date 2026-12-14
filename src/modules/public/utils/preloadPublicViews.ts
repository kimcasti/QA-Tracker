type NetworkInformationLike = { saveData?: boolean };
type NavigatorWithConnection = Navigator & { connection?: NetworkInformationLike };

let hasPreloaded = false;

/**
 * Descarga en segundo plano los trozos de las vistas públicas vecinas para que el cambio de
 * vista sea inmediato. Vite deduplica los trozos: `lazy()` en App.tsx los encuentra ya cargados.
 */
export function preloadPublicViews(): void {
  if (hasPreloaded) return;
  if (typeof navigator !== 'undefined') {
    const connection = (navigator as NavigatorWithConnection).connection;
    if (connection?.saveData === true) return;
  }
  hasPreloaded = true;

  const imports = [
    () => import('../components/landing/LandingPage'),
    () => import('../../auth/components/AuthPage'),
    () => import('../../legal/components/TermsPage'),
    () => import('../../legal/components/PrivacyPage'),
    () => import('../../legal/components/AIPolicyPage'),
  ];
  imports.forEach(load => {
    load().catch(() => undefined);
  });
}
