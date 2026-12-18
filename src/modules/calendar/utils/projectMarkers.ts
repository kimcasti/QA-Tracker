export const MARKER_COLORS = ['primary', 'accent', 'success', 'warning', 'secondary', 'danger'] as const;
export type MarkerColor = (typeof MARKER_COLORS)[number];
export type MarkerVariant = 'solid' | 'ring';

export interface ProjectMarker {
  color: MarkerColor;
  /** Relleno o hueco (aro): duplica las combinaciones sin salir de los colores de marca. */
  variant: MarkerVariant;
}

export interface MarkableProject {
  documentId: string;
  createdAt?: string;
}

function compareProjects(a: MarkableProject, b: MarkableProject) {
  const left = a.createdAt ?? '';
  const right = b.createdAt ?? '';
  if (left !== right) return left < right ? -1 : 1;
  return a.documentId < b.documentId ? -1 : a.documentId > b.documentId ? 1 : 0;
}

/**
 * Marca de cada proyecto: 6 colores de marca × relleno/aro = 12 combinaciones, y después se repiten.
 * El orden es estable (createdAt, luego documentId) y se calcula sobre TODOS los proyectos de la
 * organización, archivados incluidos, para que filtrar o archivar no cambie el color de los demás.
 */
export function assignProjectMarkers(projects: readonly MarkableProject[]): Map<string, ProjectMarker> {
  const markers = new Map<string, ProjectMarker>();
  [...projects].sort(compareProjects).forEach(project => {
    if (markers.has(project.documentId)) return;
    const slot = markers.size % (MARKER_COLORS.length * 2);
    markers.set(project.documentId, {
      color: MARKER_COLORS[slot % MARKER_COLORS.length],
      variant: slot < MARKER_COLORS.length ? 'solid' : 'ring',
    });
  });
  return markers;
}
