import test from 'node:test';
import assert from 'node:assert/strict';
import './support/spanishI18n';
import {
  MAX_PEOPLE_PER_CHECK,
  buildAvailabilityParams,
  buildBusyNotes,
  buildConflictLines,
  checkAvailabilityForSave,
  choosePeopleToCheck,
  chunkPeople,
  describeBusyNote,
  describeConflict,
  describeUnchecked,
  type AvailabilityConflict,
  type AvailabilityResult,
} from '../src/modules/calendar/utils/availability';

const TZ = 'America/Puerto_Rico'; // UTC-4: 14:30Z = 10:30
const normal: AvailabilityConflict = {
  start: '2026-03-10T14:30:00.000Z', end: '2026-03-10T15:30:00.000Z', assumedEnd: false, restricted: false,
  event: { documentId: 'e1', title: 'Demo con cliente', eventType: 'demo', project: { documentId: 'p1', key: 'CAF', name: 'Cafeterra' } },
};

test('normal conflict text uses the viewer zone, event title and project', () => {
  assert.equal(describeConflict('Ana', normal, TZ), 'Ana no está disponible de 10:30\u00a0AM a 11:30\u00a0AM · Demo con cliente · Cafeterra');
});

test('restricted conflict hides the event and says it belongs to another project', () => {
  const restricted = { ...normal, restricted: true, event: null };
  assert.equal(describeConflict('Ana', restricted, TZ), 'Ana no está disponible de 10:30\u00a0AM a 11:30\u00a0AM · evento de otro proyecto');
});

test('assumed end is flagged as an estimated duration', () => {
  const text = describeConflict('Ana', { ...normal, assumedEnd: true }, TZ);
  assert.match(text, /duración estimada/);
  assert.match(text, /^Ana no está disponible de 10:30\u00a0AM a 11:30\u00a0AM · Demo con cliente · Cafeterra · /);
});

test('busy note for the lists and conflict lines only for chosen people', () => {
  const availability: AvailabilityResult = {
    people: [{ id: '12', conflicts: [normal] }, { id: '13', conflicts: [normal] }, { id: '14', conflicts: [] }],
    unknownPeople: [],
  };
  assert.equal(describeBusyNote([normal], TZ), 'No disponible 10:30–11:30');
  assert.deepEqual([...buildBusyNotes(availability, TZ)], [['12', 'No disponible 10:30–11:30'], ['13', 'No disponible 10:30–11:30']]);
  const lines = buildConflictLines([{ name: 'Ana', id: '12' }, { name: 'Luis', id: '14' }, { name: 'Carlos', id: null }], availability, TZ);
  assert.deepEqual(lines, ['Ana no está disponible de 10:30\u00a0AM a 11:30\u00a0AM · Demo con cliente · Cafeterra']);
});

test('unchecked people text', () => {
  assert.equal(describeUnchecked(['Carlos']), 'Sin comprobar: Carlos. No está guardado como contacto.');
});

test('people are chunked by 50 and capped at 200; above the cap only the chosen ones are checked', () => {
  const ids = Array.from({ length: 120 }, (_, index) => String(index + 1));
  assert.deepEqual(chunkPeople(ids).map(chunk => chunk.length), [50, 50, 20]);
  assert.deepEqual(chunkPeople(['1', '1', '2']), [['1', '2']]);
  assert.equal(choosePeopleToCheck(ids, ['500']).length, 121);
  assert.equal(choosePeopleToCheck(ids, ['500'])[0], '500');
  const many = Array.from({ length: 450 }, (_, index) => String(index + 1));
  assert.deepEqual(choosePeopleToCheck(many, ['7', 'external:abc']), ['7', 'external:abc']);
  assert.equal(choosePeopleToCheck(Array.from({ length: 200 }, (_, i) => String(i + 1)), ['201']).length <= MAX_PEOPLE_PER_CHECK, true);
});

test('request params only use keys the API accepts', () => {
  const slot = { projectDocumentId: 'proj1', date: '2026-03-10', time: '10:30', timezone: TZ };
  assert.deepEqual(buildAvailabilityParams(slot, ['12', 'external:abc']),
    { project: 'proj1', date: '2026-03-10', time: '10:30', timezone: TZ, people: '12,external:abc' });
  const full = buildAvailabilityParams({ ...slot, endTime: '11:30', excludeEvent: 'ev1' }, ['12']);
  assert.deepEqual(Object.keys(full).sort(), ['date', 'endTime', 'excludeEvent', 'people', 'project', 'time', 'timezone']);
  assert.ok(Object.values(full).every(value => typeof value === 'string'));
});

test('a failed availability check does not block saving', async () => {
  const slot = { projectDocumentId: 'proj1', date: '2026-03-10', time: '10:30', timezone: TZ };
  const selected = [{ name: 'Ana', id: '12' }];
  const failed = await checkAvailabilityForSave({ slot, selected, timeZone: TZ, fetcher: async () => { throw { response: { status: 404 } }; } });
  assert.deepEqual(failed, { status: 'failed' });
  const ok = await checkAvailabilityForSave({
    slot, selected, timeZone: TZ,
    fetcher: async (_slot, people) => { assert.deepEqual(people, ['12']); return { people: [{ id: '12', conflicts: [normal] }], unknownPeople: [] }; },
  });
  assert.equal(ok.status === 'ok' && ok.lines.length, 1);
  const none = await checkAvailabilityForSave({ slot, selected: [{ name: 'Carlos', id: null }], fetcher: async () => { throw new Error('no debería llamarse'); } });
  assert.deepEqual(none, { status: 'ok', lines: [] });
});
