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
import { COMPANION_COPY, counterLabel, finalText, huntTooltipLines } from '../src/modules/public/bugHunt/bugHuntCopy';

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

test('respawn counter rises only when a bug comes back and survives reset', () => {
  const { timers, scheduled } = fakeTimers();
  const store = createBugHuntStore(timers);
  assert.equal(store.getRespawnCount(), 0);
  store.squash('hero-1');
  store.squash('hero-2');
  assert.equal(store.getRespawnCount(), 0);
  [...scheduled.values()][0].callback();
  assert.equal(store.getRespawnCount(), 1);
  store.reset();
  assert.equal(store.getRespawnCount(), 1);
});

test('awakened turns on with the first capture and survives reset', () => {
  const { timers } = fakeTimers();
  const store = createBugHuntStore(timers);
  assert.equal(store.isAwakened(), false);
  store.squash('hero-1');
  assert.equal(store.isAwakened(), true);
  store.reset();
  assert.equal(store.isAwakened(), true);
  assert.equal(store.getSnapshot().size, 0);
});

test('minimized is unset until chosen, notifies, and survives reset', () => {
  const { timers } = fakeTimers();
  const store = createBugHuntStore(timers);
  assert.equal(store.getMinimized(), null);
  let calls = 0;
  store.subscribe(() => calls++);
  store.setMinimized(true);
  store.setMinimized(true);
  assert.equal(store.getMinimized(), true);
  assert.equal(calls, 1);
  store.reset();
  assert.equal(store.getMinimized(), true);
  store.setMinimized(false);
  assert.equal(store.getMinimized(), false);
});

test('every bug has a kind and the split is 13 traviesos, 6 maliciosos, 3 destructores and 1 critico', () => {
  const specs = allBugSpecs();
  const count = (kind: string) => specs.filter(bug => bug.kind === kind).length;
  assert.ok(specs.every(bug => ['travieso', 'malicioso', 'destructor', 'critico'].includes(bug.kind)));
  assert.equal(count('travieso'), 13);
  assert.equal(count('malicioso'), 6);
  assert.equal(count('critico'), 1);
  assert.deepEqual(specs.filter(bug => bug.kind === 'critico').map(bug => bug.id), ['cierre-5']);
  assert.ok(bugIdsForGame('mobile').includes('cierre-5'));
  assert.ok(bugIdsForGame('desktop').includes('cierre-5'));
  assert.equal(count('destructor'), 3);
  for (const [name, backdrop] of Object.entries(BACKDROPS)) {
    assert.ok(backdrop.bugs.some(bug => bug.kind === 'travieso'), `${name} sin travieso`);
  }
  for (const [plan, bugs] of Object.entries(PRICING_BUGS)) {
    assert.ok(bugs.some(bug => bug.kind === 'travieso'), `${plan} sin travieso`);
  }
  const destructorIds = specs.filter(bug => bug.kind === 'destructor').map(bug => bug.id);
  assert.ok(destructorIds.some(id => id.startsWith('hero-')));
  assert.ok(destructorIds.some(id => id.startsWith('cierre-')));
  assert.ok(destructorIds.some(id => id.startsWith('precios-growth-')));
});

test('companion copy keeps the literal texts', () => {
  assert.equal(COMPANION_COPY.regression, '¡Oh, no! Volvió un bug. ¡Tenemos una regresión!');
  assert.deepEqual([...COMPANION_COPY.touch], ['¡Ey, ey! ¡A mí no! Soy del equipo de QA.', '¡Soy el único bug que debes conservar!']);
  assert.equal(COMPANION_COPY.critical, '¡Atrapaste al bug crítico! Ese ya no llega a producción.');
  assert.equal(COMPANION_COPY.finalTitle, '¡Detective de calidad!');
  assert.equal(
    finalText(23),
    'Atrapaste los 23 bugs del sitio. ¿Te imaginas todo lo que podrías hacer con QA Tracker?',
  );
  assert.equal(COMPANION_COPY.finalSignup, 'Probar QA Tracker gratis');
  assert.equal(COMPANION_COPY.finalReplay, 'Volver a jugar');
  assert.equal(counterLabel(5, 23), '5 / 23 bugs');
});
