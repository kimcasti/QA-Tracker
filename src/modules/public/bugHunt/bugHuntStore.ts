/** Tiempo que tarda un bug aplastado en reaparecer. Única fuente de la política. */
export const RESPAWN_MS = 120_000;

/** Política de reaparición: cuánto tarda en volver el bug `id`. */
export function respawnDelayMs(_id: string): number {
  return RESPAWN_MS;
}

export type BugHuntTimers = {
  set: (callback: () => void, ms: number) => unknown;
  clear: (handle: unknown) => void;
};

const defaultTimers: BugHuntTimers = {
  set: (callback, ms) => setTimeout(callback, ms),
  clear: handle => clearTimeout(handle as ReturnType<typeof setTimeout>),
};

export function createBugHuntStore(timers: BugHuntTimers = defaultTimers) {
  let squashed: ReadonlySet<string> = new Set();
  let lastSquashedId: string | null = null;
  let respawnCount = 0;
  // El acompañante sobrevive al cambio de vista: `awakened` nunca vuelve a `false`.
  let awakened = false;
  // `null` = sin elección del usuario: manda el tamaño de pantalla.
  let minimized: boolean | null = null;
  const pending = new Map<string, unknown>();
  const listeners = new Set<() => void>();

  const emit = () => listeners.forEach(listener => listener());

  return {
    /** Aplasta el bug. Devuelve `false` si ya estaba aplastado. */
    squash(id: string): boolean {
      if (squashed.has(id)) return false;
      squashed = new Set(squashed).add(id);
      lastSquashedId = id;
      awakened = true;
      pending.set(
        id,
        timers.set(() => {
          pending.delete(id);
          const next = new Set(squashed);
          next.delete(id);
          squashed = next;
          respawnCount += 1;
          emit();
        }, respawnDelayMs(id)),
      );
      emit();
      return true;
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot(): ReadonlySet<string> {
      return squashed;
    },
    /** Id del último bug aplastado (solo ese abre su tooltip automáticamente). */
    getLastSquashedId(): string | null {
      return lastSquashedId;
    },
    /** Cuántas reapariciones han ocurrido desde que se cargó la página (no se reinicia con `reset()`). */
    getRespawnCount(): number {
      return respawnCount;
    },
    /** `true` desde la primera captura; ni `reset()` lo devuelve a `false`. */
    isAwakened(): boolean {
      return awakened;
    },
    /** Elección del usuario sobre el acompañante, o `null` si aún no eligió. */
    getMinimized(): boolean | null {
      return minimized;
    },
    setMinimized(value: boolean) {
      if (minimized === value) return;
      minimized = value;
      emit();
    },
    /** Cancela los temporizadores y vacía las capturas («Volver a jugar» y pruebas). */
    reset() {
      pending.forEach(handle => timers.clear(handle));
      pending.clear();
      squashed = new Set();
      lastSquashedId = null;
      emit();
    },
  };
}

export type BugHuntStore = ReturnType<typeof createBugHuntStore>;

/** Instancia única del sitio: vive mientras la SPA no se recargue. */
export const bugHuntStore = createBugHuntStore();

/** Cuántos de los bugs del juego dado están aplastados. */
export function countSquashed(squashed: ReadonlySet<string>, ids: readonly string[]): number {
  return ids.reduce((count, id) => (squashed.has(id) ? count + 1 : count), 0);
}
