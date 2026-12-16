import { useSyncExternalStore } from 'react';
import { bugIdsForGame, type BugHuntGame } from './bugHuntConfig';
import { bugHuntStore, countSquashed } from './bugHuntStore';

// Mismo corte que el breakpoint `sm` de Tailwind.
const DESKTOP_QUERY = '(min-width: 40rem)';

function subscribeDesktop(onChange: () => void) {
  const query = window.matchMedia(DESKTOP_QUERY);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

const getDesktop = () => window.matchMedia(DESKTOP_QUERY).matches;
const getDesktopServer = () => true;

export function useIsDesktop(): boolean {
  return useSyncExternalStore(subscribeDesktop, getDesktop, getDesktopServer);
}

/** Estado del acompañante que sobrevive al cambio de vista. */
export function useCompanionState() {
  const awakened = useSyncExternalStore(bugHuntStore.subscribe, bugHuntStore.isAwakened, bugHuntStore.isAwakened);
  const choice = useSyncExternalStore(bugHuntStore.subscribe, bugHuntStore.getMinimized, bugHuntStore.getMinimized);
  const isDesktop = useIsDesktop();
  return { awakened, minimized: choice ?? !isDesktop };
}

export function useRespawnCount(): number {
  return useSyncExternalStore(bugHuntStore.subscribe, bugHuntStore.getRespawnCount, bugHuntStore.getRespawnCount);
}

export function useBugHunt() {
  const squashedIds = useSyncExternalStore(bugHuntStore.subscribe, bugHuntStore.getSnapshot, bugHuntStore.getSnapshot);
  const isDesktop = useSyncExternalStore(subscribeDesktop, getDesktop, getDesktopServer);
  const game: BugHuntGame = isDesktop ? 'desktop' : 'mobile';
  const ids = bugIdsForGame(game);
  return { squashedIds, fixedCount: countSquashed(squashedIds, ids), total: ids.length };
}

export function useLastSquashedId(): string | null {
  return useSyncExternalStore(
    bugHuntStore.subscribe,
    bugHuntStore.getLastSquashedId,
    bugHuntStore.getLastSquashedId,
  );
}

export function useIsSquashed(id: string): boolean {
  const read = () => bugHuntStore.getSnapshot().has(id);
  return useSyncExternalStore(bugHuntStore.subscribe, read, read);
}
