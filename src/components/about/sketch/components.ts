// Componentes de la librería de diseño que el servidor asocia a cada bloque (`component`). Lógica PURA, sin React ni DOM.
import type { SketchBlock, SketchScreen } from '../../../services/sketchWireframeService';

/** «Form.Item + DatePicker» → ['Form.Item', 'DatePicker']. */
export function splitComponent(component: string): string[] {
  return component.split('+').map(name => name.trim()).filter(Boolean);
}

/** El `component` de un bloque, si su tipo lo admite y lo trae. */
export function blockComponent(block: SketchBlock): string | undefined {
  return 'component' in block ? block.component : undefined;
}

const unique = (names: string[]) => [...new Set(names)];

/** Nombres únicos de la pantalla, en orden de aparición: el menú, el overlay y luego los bloques. */
export function screenComponents(screen: SketchScreen): string[] {
  const all: string[] = [];
  if (screen.nav?.component) all.push(...splitComponent(screen.nav.component));
  if (screen.overlay?.component) all.push(...splitComponent(screen.overlay.component));
  for (const block of screen.blocks) {
    const component = blockComponent(block);
    if (component) all.push(...splitComponent(component));
  }
  return unique(all);
}

/** Nombres únicos de toda la versión. */
export function versionComponents(screens: SketchScreen[]): string[] {
  return unique(screens.flatMap(screenComponents));
}

export function hasComponents(screens: SketchScreen[]): boolean {
  return screens.some(screen => screenComponents(screen).length > 0);
}

/** El texto que se dibuja junto al bloque: «[Table]». */
export function componentTag(component: string): string {
  return `[${component}]`;
}

/** Formas especiales del dibujo en estilo de la librería, según el componente anotado del bloque. */
export type BlockVariants = {
  /** Tabla con paginación: fila `‹ 1 2 3 ›` bajo la tabla. */
  pagination: boolean;
  /** Campo de contraseña: icono de ojo. */
  password: boolean;
  /** Casilla que en realidad es un interruptor. */
  toggle: boolean;
  /** Selector de rango de fechas: dos huecos con una flecha. */
  range: boolean;
  /** Tarjetas de estadística: título pequeño y cifra grande. */
  stat: boolean;
  /** Pestañas que en realidad son pasos numerados. */
  steps: boolean;
};

const NO_VARIANTS: BlockVariants = { pagination: false, password: false, toggle: false, range: false, stat: false, steps: false };

/**
 * Qué forma toma el control según su `component`. Función pura: la comparación ignora mayúsculas y cada regla
 * solo vale para el tipo de bloque al que pertenece (una tabla no se vuelve interruptor).
 */
export function blockVariants(block: SketchBlock): BlockVariants {
  const component = blockComponent(block);
  // `pagination: true` del contrato basta aunque no haya componente anotado.
  if (!component) return block.type === 'table' && block.pagination === true ? { ...NO_VARIANTS, pagination: true } : NO_VARIANTS;
  const names = splitComponent(component).map(name => name.toLowerCase());
  const has = (...needles: string[]) => names.some(name => needles.some(needle => name.includes(needle)));
  return {
    pagination: block.type === 'table' && (block.pagination === true || has('pagination')),
    password: block.type === 'field' && has('password'),
    toggle: block.type === 'field' && block.kind === 'checkbox' && has('switch'),
    range: block.type === 'field' && has('rangepicker'),
    stat: block.type === 'cards' && (has('statistic') || names.some(name => name === 'stat' || name.startsWith('stat.') || name === 'statgroup' || name === 'statcard')),
    steps: block.type === 'tabs' && has('steps', 'stepper'),
  };
}
