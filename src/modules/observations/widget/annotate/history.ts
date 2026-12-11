/** Historial deshacer/rehacer puro (sin DOM). */
import type { Shape } from './types';

export const HISTORY_LIMIT = 50;

export interface History {
  past: Shape[][];
  present: Shape[];
  future: Shape[][];
}

export function createHistory(initial: Shape[] = []): History {
  return { past: [], present: initial, future: [] };
}

function commit(h: History, next: Shape[]): History {
  return { past: [...h.past, h.present].slice(-HISTORY_LIMIT), present: next, future: [] };
}

export function add(h: History, shape: Shape): History {
  return commit(h, [...h.present, shape]);
}

/** Sustituye la forma con el mismo id (un único paso de historial). */
export function update(h: History, shape: Shape): History {
  if (!h.present.some(s => s.id === shape.id)) return h;
  return commit(h, h.present.map(s => (s.id === shape.id ? shape : s)));
}

export function remove(h: History, id: string): History {
  if (!h.present.some(s => s.id === id)) return h;
  return commit(h, h.present.filter(s => s.id !== id));
}

export function clear(h: History): History {
  return h.present.length === 0 ? h : commit(h, []);
}

export function undo(h: History): History {
  if (h.past.length === 0) return h;
  return { past: h.past.slice(0, -1), present: h.past[h.past.length - 1], future: [h.present, ...h.future] };
}

export function redo(h: History): History {
  if (h.future.length === 0) return h;
  return { past: [...h.past, h.present].slice(-HISTORY_LIMIT), present: h.future[0], future: h.future.slice(1) };
}
