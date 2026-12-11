/**
 * Seguimiento de pantallas visitadas (lógica pura, sin DOM).
 * Guarda en memoria las últimas pantallas con su hora de entrada; los segundos en
 * cada una se calculan al consultar. Nada se persiste.
 */
export const TRAIL_MAX = 5;

export interface TrailEntry {
  path: string;
  enteredAtMs: number;
}

export interface TrailSnapshotEntry {
  path: string;
  enteredAt: string;
  secondsOnPage: number;
}

export interface TrailTracker {
  /** Registra la pantalla actual; ignora repeticiones consecutivas de la misma ruta. */
  visit(path: string, nowMs: number): boolean;
  /** Últimas pantallas (la más reciente al final). */
  snapshot(nowMs: number, mapPath?: (path: string) => string): TrailSnapshotEntry[];
  /** Segundos en la pantalla actual. */
  secondsOnCurrent(nowMs: number): number | undefined;
  entries(): TrailEntry[];
}

export function createTrail(max: number = TRAIL_MAX): TrailTracker {
  let list: TrailEntry[] = [];
  const seconds = (fromMs: number, toMs: number) => Math.max(0, Math.round((toMs - fromMs) / 1000));
  return {
    visit(path, nowMs) {
      const last = list[list.length - 1];
      if (last && last.path === path) return false;
      list.push({ path, enteredAtMs: nowMs });
      if (list.length > max) list = list.slice(list.length - max);
      return true;
    },
    snapshot(nowMs, mapPath) {
      return list.map((entry, index) => {
        const next = list[index + 1];
        return {
          path: mapPath ? mapPath(entry.path) : entry.path,
          enteredAt: new Date(entry.enteredAtMs).toISOString(),
          secondsOnPage: seconds(entry.enteredAtMs, next ? next.enteredAtMs : nowMs),
        };
      });
    },
    secondsOnCurrent(nowMs) {
      const last = list[list.length - 1];
      return last ? seconds(last.enteredAtMs, nowMs) : undefined;
    },
    entries() {
      return list.slice();
    },
  };
}
