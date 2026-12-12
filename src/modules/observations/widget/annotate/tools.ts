/** Herramientas del editor (sin DOM). «Tapar» solo está disponible si el anfitrión lo activa. */
import type { Tool } from './types';

export const BASE_TOOLS: readonly { tool: Tool; key: string }[] = [
  { tool: 'select', key: 'V' },
  { tool: 'rect', key: 'R' },
  { tool: 'oval', key: 'O' },
  { tool: 'line', key: 'L' },
  { tool: 'arrow', key: 'A' },
  { tool: 'text', key: 'T' },
  { tool: 'blur', key: 'B' },
];

export const COVER_TOOL = { tool: 'cover', key: 'C' } as const satisfies { tool: Tool; key: string };

/** Lista ordenada de herramientas de la barra; sin `enableCover` es exactamente la del widget. */
export function toolsFor(enableCover = false): readonly { tool: Tool; key: string }[] {
  return enableCover ? [...BASE_TOOLS, COVER_TOOL] : BASE_TOOLS;
}
