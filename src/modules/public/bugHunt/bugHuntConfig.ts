/**
 * Configuración de la cacería de bugs (huevo de pascua del sitio público).
 * De aquí leen tanto los componentes que pintan los bugs como el total del contador.
 */

export type MobileSlot = {
  left: number;
  /** Distancia en px a la franja inferior o superior libre de la superficie. */
  bottom?: number;
  top?: number;
  size: number;
  rotate: number;
};

/** Carácter del pulgón (decide qué imagen se pinta). */
export type PulgonKind = 'travieso' | 'malicioso' | 'destructor' | 'critico';

export type HuntBugSpec = {
  /** Id único en todo el sitio. */
  id: string;
  kind: PulgonKind;
  /** Posición del centro, en porcentaje del contenedor. */
  left: number;
  top: number;
  /** Lado en px. */
  size: number;
  /** Rotación en grados. */
  rotate: number;
  /** Opacidad del trazo en reposo. */
  opacity: number;
  /** Visible también por debajo de `sm`. */
  mobile: boolean;
  /** Por debajo de `sm` se ancla a una franja libre de la superficie. */
  mobileSlot?: MobileSlot;
};

export type LupaSpec = {
  left: number;
  top: number;
  size: number;
  rotate: number;
  opacity: number;
  mobile: boolean;
};

export type BackdropId = 'hero' | 'cierre' | 'acceso';
export type PricingPlanId = 'starter' | 'growth' | 'enterprise';
export type BugHuntGame = 'mobile' | 'desktop';

type BackdropConfig = { lupas: readonly LupaSpec[]; bugs: readonly HuntBugSpec[] };

// Lupas (franja superior, 0-38 %). Cristal hacia abajo.
const HERO_LUPAS: readonly LupaSpec[] = [
  { left: 96, top: 2, size: 150, rotate: 160, opacity: 0.05, mobile: true },
  { left: 58, top: 12, size: 72, rotate: 200, opacity: 0.06, mobile: false },
  { left: 30, top: 6, size: 100, rotate: 175, opacity: 0.05, mobile: false },
  { left: 8, top: 28, size: 56, rotate: 215, opacity: 0.07, mobile: true },
  { left: 78, top: 32, size: 44, rotate: 190, opacity: 0.08, mobile: false },
];

export const BACKDROPS: Record<BackdropId, BackdropConfig> = {
  hero: {
    lupas: HERO_LUPAS,
    bugs: [
      { id: 'hero-1', kind: 'travieso', left: 10, top: 96, size: 80, rotate: -20, opacity: 0.05, mobile: true, mobileSlot: { left: 18, bottom: 6, size: 32, rotate: -20 } },
      { id: 'hero-2', kind: 'malicioso', left: 38, top: 98, size: 64, rotate: 25, opacity: 0.06, mobile: false },
      { id: 'hero-3', kind: 'destructor', left: 62, top: 94, size: 36, rotate: 140, opacity: 0.08, mobile: false },
      { id: 'hero-4', kind: 'travieso', left: 82, top: 96, size: 56, rotate: -50, opacity: 0.06, mobile: true, mobileSlot: { left: 78, bottom: 6, size: 30, rotate: 35 } },
      { id: 'hero-5', kind: 'travieso', left: 96, top: 93, size: 28, rotate: 70, opacity: 0.08, mobile: false },
    ],
  },
  // Sección baja (~480 px): 2 lupas pequeñas arriba y 6 bugs por las zonas libres.
  cierre: {
    lupas: [
      { left: 22, top: 9, size: 52, rotate: 190, opacity: 0.06, mobile: false },
      { left: 72, top: 10, size: 44, rotate: 205, opacity: 0.07, mobile: true },
    ],
    bugs: [
      { id: 'cierre-1', kind: 'travieso', left: 3, top: 42, size: 40, rotate: 80, opacity: 0.07, mobile: false },
      { id: 'cierre-2', kind: 'malicioso', left: 40, top: 8, size: 34, rotate: -30, opacity: 0.08, mobile: false, mobileSlot: { left: 50, top: 10, size: 32, rotate: -30 } },
      { id: 'cierre-3', kind: 'destructor', left: 92, top: 12, size: 56, rotate: 150, opacity: 0.06, mobile: false },
      { id: 'cierre-4', kind: 'travieso', left: 62, top: 91, size: 30, rotate: 70, opacity: 0.08, mobile: false },
      { id: 'cierre-5', kind: 'critico', left: 30, top: 93, size: 64, rotate: -60, opacity: 0.05, mobile: false, mobileSlot: { left: 20, bottom: 6, size: 34, rotate: -60 } },
      { id: 'cierre-6', kind: 'travieso', left: 97, top: 82, size: 44, rotate: 110, opacity: 0.06, mobile: false, mobileSlot: { left: 80, bottom: 6, size: 30, rotate: 35 } },
    ],
  },
  // Acceso: solo margen izquierdo y franjas superior e inferior (el panel blanco ocupa la derecha).
  acceso: {
    lupas: HERO_LUPAS,
    bugs: [
      { id: 'acceso-1', kind: 'travieso', left: 20, top: 3, size: 40, rotate: -30, opacity: 0.06, mobile: false },
      { id: 'acceso-2', kind: 'malicioso', left: 48, top: 4, size: 30, rotate: 110, opacity: 0.08, mobile: false },
      { id: 'acceso-3', kind: 'travieso', left: 1.5, top: 45, size: 44, rotate: 80, opacity: 0.06, mobile: false },
      { id: 'acceso-4', kind: 'malicioso', left: 30, top: 96, size: 56, rotate: 25, opacity: 0.05, mobile: true, mobileSlot: { left: 18, bottom: 6, size: 32, rotate: -20 } },
      { id: 'acceso-5', kind: 'travieso', left: 52, top: 95, size: 34, rotate: -70, opacity: 0.07, mobile: true, mobileSlot: { left: 78, bottom: 6, size: 30, rotate: 35 } },
    ],
  },
};

/** Bugs del reverso de cada tarjeta de precios (posición en % de la cara trasera). */
export const PRICING_BUGS: Record<PricingPlanId, readonly HuntBugSpec[]> = {
  starter: [
    { id: 'precios-starter-1', kind: 'travieso', left: 28, top: 55, size: 52, rotate: -25, opacity: 0.6, mobile: true },
    { id: 'precios-starter-2', kind: 'malicioso', left: 70, top: 68, size: 44, rotate: 40, opacity: 0.6, mobile: true },
  ],
  growth: [
    { id: 'precios-growth-1', kind: 'malicioso', left: 22, top: 52, size: 48, rotate: -40, opacity: 0.6, mobile: true },
    { id: 'precios-growth-2', kind: 'travieso', left: 68, top: 50, size: 56, rotate: 30, opacity: 0.6, mobile: true },
    { id: 'precios-growth-3', kind: 'destructor', left: 45, top: 72, size: 40, rotate: 160, opacity: 0.6, mobile: true },
  ],
  enterprise: [
    { id: 'precios-enterprise-1', kind: 'travieso', left: 30, top: 58, size: 56, rotate: 20, opacity: 0.6, mobile: true },
    { id: 'precios-enterprise-2', kind: 'travieso', left: 72, top: 66, size: 44, rotate: -50, opacity: 0.6, mobile: true },
  ],
};

export function isVisibleOnMobile(bug: HuntBugSpec): boolean {
  return bug.mobile || bug.mobileSlot !== undefined;
}

export function allBugSpecs(): HuntBugSpec[] {
  return [
    ...Object.values(BACKDROPS).flatMap(backdrop => backdrop.bugs),
    ...Object.values(PRICING_BUGS).flat(),
  ];
}

const idsCache = new Map<BugHuntGame, readonly string[]>();

/** Ids de los bugs que existen en el sitio para el juego «móvil» (< sm) o «escritorio». */
export function bugIdsForGame(game: BugHuntGame): readonly string[] {
  const cached = idsCache.get(game);
  if (cached) return cached;
  const ids = allBugSpecs()
    .filter(bug => game === 'desktop' || isVisibleOnMobile(bug))
    .map(bug => bug.id);
  idsCache.set(game, ids);
  return ids;
}
