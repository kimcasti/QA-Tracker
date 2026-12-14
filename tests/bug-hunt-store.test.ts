import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BACKDROPS,
  PRICING_BUGS,
  allBugSpecs,
  bugIdsForGame,
  isVisibleOnMobile,
} from '../src/modules/public/bugHunt/bugHuntConfig';
import {
  RESPAWN_MS,
  countSquashed,
  createBugHuntStore,
  type BugHuntTimers,
} from '../src/modules/public/bugHunt/bugHuntStore';
import { huntTooltipLines } from '../src/modules/public/bugHunt/bugHuntCopy';

function fakeTimers() {
  const scheduled = new Map<number, { callback: () => void; ms: number }>();
  let next = 1;
  const timers: BugHuntTimers = {
    set: (callback, ms) => {
      const handle = next++;
      scheduled.set(handle, { callback, ms });
      return handle;
    },
    clear: handle => {
      scheduled.delete(handle as number);
    },
  };
  return { timers, scheduled };
}

test('squashing a bug adds it once and does not duplicate', () => {
  const { timers, scheduled } = fakeTimers();
  const store = createBugHuntStore(timers);
  assert.equal(store.squash('hero-1'), true);
  assert.equal(store.squash('hero-1'), false);
  assert.equal(store.getSnapshot().size, 1);
  assert.equal(scheduled.size, 1);
});

test('each bug respawns on its own clock after RESPAWN_MS', () => {
  const { timers, scheduled } = fakeTimers();
  const store = createBugHuntStore(timers);
  store.squash('hero-1');
  store.squash('cierre-2');
  assert.deepEqual([...scheduled.values()].map(item => item.ms), [RESPAWN_MS, RESPAWN_MS]);
  const [first] = [...scheduled.values()];
  first.callback();
  assert.equal(store.getSnapshot().has('hero-1'), false);
  assert.equal(store.getSnapshot().has('cierre-2'), true);
  assert.equal(store.squash('hero-1'), true);
});

test('subscribers are notified on squash and respawn, and snapshot identity changes', () => {
  const { timers, scheduled } = fakeTimers();
  const store = createBugHuntStore(timers);
  let calls = 0;
  const unsubscribe = store.subscribe(() => calls++);
  const before = store.getSnapshot();
  store.squash('acceso-1');
  assert.notEqual(store.getSnapshot(), before);
  [...scheduled.values()][0].callback();
  assert.equal(calls, 2);
  unsubscribe();
  store.squash('acceso-2');
  assert.equal(calls, 2);
});

test('only the last squashed bug is reported as last', () => {
  const { timers } = fakeTimers();
  const store = createBugHuntStore(timers);
  assert.equal(store.getLastSquashedId(), null);
  store.squash('hero-1');
  store.squash('hero-2');
  assert.equal(store.getLastSquashedId(), 'hero-2');
  store.squash('hero-2');
  assert.equal(store.getLastSquashedId(), 'hero-2');
  store.reset();
  assert.equal(store.getLastSquashedId(), null);
});

test('reset clears pending timers', () => {
  const { timers, scheduled } = fakeTimers();
  const store = createBugHuntStore(timers);
  store.squash('hero-1');
  store.reset();
  assert.equal(scheduled.size, 0);
  assert.equal(store.getSnapshot().size, 0);
});

test('bug ids are unique across the whole site and the totals come from the config', () => {
  const specs = allBugSpecs();
  const ids = specs.map(bug => bug.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(bugIdsForGame('desktop').length, specs.length);
  assert.equal(bugIdsForGame('mobile').length, specs.filter(isVisibleOnMobile).length);
  const expectedDesktop =
    Object.values(BACKDROPS).reduce((sum, backdrop) => sum + backdrop.bugs.length, 0) +
    Object.values(PRICING_BUGS).reduce((sum, bugs) => sum + bugs.length, 0);
  assert.equal(bugIdsForGame('desktop').length, expectedDesktop);
  assert.ok(bugIdsForGame('mobile').length < bugIdsForGame('desktop').length);
});

test('countSquashed only counts ids of the given game', () => {
  const squashed = new Set(['hero-1', 'hero-2', 'no-existe']);
  assert.equal(countSquashed(squashed, bugIdsForGame('desktop')), 2);
});

test('tooltip copy covers partial, single remaining and complete states', () => {
  assert.equal(huntTooltipLines(1, 23).title, 'Corregiste 1 de 23 bugs');
  assert.match(huntTooltipLines(1, 23).detail, /^Quedan 22 escondidos .* vuelven a los 2 minutos\.$/);
  assert.match(huntTooltipLines(22, 23).detail, /^Queda 1 escondido .* vuelve a los 2 minutos\.$/);
  assert.equal(huntTooltipLines(23, 23).title, 'Corregiste los 23 bugs');
});
