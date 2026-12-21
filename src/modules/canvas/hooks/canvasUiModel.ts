import type { CanvasCatalog, CanvasState, CanvasNodeVisual } from '../types';
import { canvasKey } from '../utils/canvasState';
import { tr } from '../../../i18n/format';

/** One explicit mutation at a time: never queue a stale UI intent. */
export class CanvasWriteGate {
  pending = false;
  blocked = false;
  active = true;
  reset() { if (!this.pending) this.blocked = false; }
  dispose() { this.active = false; }
  assertActive() { if (!this.active) throw new Error(tr('workspace.canvas.gate.project_changed')); }
  async run<T>(operation: () => Promise<T>): Promise<T> {
    this.assertActive();
    if (this.blocked) throw new Error(tr('workspace.canvas.gate.reload_first'));
    if (this.pending) throw new Error(tr('workspace.canvas.gate.saving'));
    this.pending = true;
    try { return await operation(); }
    catch (error) {
      const status = (error as { response?: { status?: number }; status?: number })?.response?.status
        ?? (error as { status?: number })?.status;
      if (!status || status === 409 || status === 408 || status >= 500) this.blocked = true;
      throw error;
    }
    finally { this.pending = false; }
  }
}

export function canManageCanvas(organizationDocumentId: string | undefined, memberships: Array<{ organization?: { documentId: string }; role?: { code: string } }> = []) {
  return !!organizationDocumentId && memberships.some(item => item.organization?.documentId === organizationDocumentId && ['owner', 'qa-lead', 'qa-engineer', 'manager'].includes(item.role?.code || ''));
}

/** `label` es un getter: se resuelve al leerse, con el idioma activo en ese momento. */
export const canvasColors = {
  default: { get label() { return tr('workspace.canvas.colors.default'); }, value: '#ffffff' },
  blue: { get label() { return tr('workspace.canvas.colors.blue'); }, value: '#e9f2ff' },
  green: { get label() { return tr('workspace.canvas.colors.green'); }, value: '#e9f6ed' },
  yellow: { get label() { return tr('workspace.canvas.colors.yellow'); }, value: '#fff7d9' },
  orange: { get label() { return tr('workspace.canvas.colors.orange'); }, value: '#fff0e3' },
  violet: { get label() { return tr('workspace.canvas.colors.violet'); }, value: '#f2ecfc' },
  pink: { get label() { return tr('workspace.canvas.colors.pink'); }, value: '#fcecf3' },
};

export function arrangeCanvas(catalog: CanvasCatalog, state: CanvasState, heights: Record<string, number> = {}): Record<string, CanvasNodeVisual> {
  const nodes = { ...state.nodes };
  let y = 50;
  const place = (key: string, x: number, top: number) => { nodes[key] = { ...nodes[key], x, y: top }; };
  for (const module of catalog.modules) {
    const start = y;
    place(canvasKey('module', module.documentId), 40, start);
    const children = catalog.functionalities.filter(item => item.moduleDocumentId === module.documentId);
    for (const child of children) {
      const key = canvasKey('functionality', child.documentId);
      place(key, 410, y);
      y += Math.max(190, heights[key] || 190) + 28;
    }
    y = Math.max(y, start + Math.max(170, heights[canvasKey('module', module.documentId)] || 170) + 28) + 32;
  }
  for (const item of catalog.functionalities.filter(item => !catalog.modules.some(module => module.documentId === item.moduleDocumentId))) {
    const key = canvasKey('functionality', item.documentId);
    place(key, 410, y); y += Math.max(190, heights[key] || 190) + 28;
  }
  let noteY = 50;
  for (const note of state.notes.filter(note => !note.anchorId)) {
    const key = canvasKey('note', note.id);
    place(key, 780, noteY); noteY += Math.max(200, heights[key] || 200) + 28;
  }
  return nodes;
}

export interface CanvasArrangePlan {
  /** Nodos tal como quedarían tras ordenar (solo cambian x/y; los colores se mantienen). */
  nodes: Record<string, CanvasNodeVisual>;
  /** Posición anterior de las tarjetas con posición guardada que ordenar movería. */
  previous: Record<string, { x: number; y: number }>;
  /** Cuántas tarjetas con posición guardada se moverían. 0 = ya está ordenado. */
  changed: number;
}

/** Calcula qué movería «Ordenar Canvas» sin guardar nada. */
export function planCanvasArrange(catalog: CanvasCatalog, state: CanvasState, heights: Record<string, number> = {}): CanvasArrangePlan {
  const nodes = arrangeCanvas(catalog, state, heights);
  const previous: CanvasArrangePlan['previous'] = {};
  for (const [key, before] of Object.entries(state.nodes)) {
    const after = nodes[key];
    // Sin posición guardada la tarjeta ya se dibuja en la posición estándar: ordenar no la mueve.
    if (after && (after.x !== before.x || after.y !== before.y)) previous[key] = { x: before.x, y: before.y };
  }
  return { nodes, previous, changed: Object.keys(previous).length };
}

/**
 * Deshace «Ordenar Canvas» sobre el estado ACTUAL: devuelve solo x/y a las tarjetas que siguen
 * existiendo y que nadie ha movido desde entonces. No revive nodos eliminados ni toca colores,
 * notas ni tarjetas nuevas.
 */
export function undoCanvasArrange(current: CanvasState, plan: CanvasArrangePlan): CanvasState {
  const nodes = { ...current.nodes };
  for (const [key, before] of Object.entries(plan.previous)) {
    const now = nodes[key];
    const arranged = plan.nodes[key];
    if (!now || !arranged || now.x !== arranged.x || now.y !== arranged.y) continue;
    nodes[key] = { ...now, x: before.x, y: before.y };
  }
  return { ...current, nodes };
}
