import test from 'node:test';
import assert from 'node:assert/strict';
import './support/spanishI18n';
import { buildCalendarEntries } from '../src/modules/calendar/utils/calendarEntries';
import {
  computeEventConflicts,
  countEntriesWithConflicts,
  formatConflictSummary,
  type EventConflict,
} from '../src/modules/calendar/utils/conflicts';
import type { CalendarProject } from '../src/modules/calendar/types';
import type { TestPlan } from '../src/types';
import type { ParticipantDirectoryMember } from '../src/modules/participant-directory/types/model';

const BOGOTA = 'America/Bogota';
const member = (id: string, fullName: string, isExternal = false): ParticipantDirectoryMember => ({
  id, fullName, username: fullName.toLowerCase(), realName: fullName, displayName: fullName, isExternal,
});
const directory = [member('12', 'Ana Pérez'), member('13', 'Luis Rojas'), member('external:abc', 'Carlos Externo', true)];
const project = (key: string, name: string, archived = false): CalendarProject => ({
  key, documentId: `doc-${key}`, name, archived, marker: { color: 'primary', variant: 'solid' } as any,
});
const projects = new Map([
  ['P1', project('P1', 'App Repartos')],
  ['P2', project('P2', 'Portal Clientes')],
  ['PA', project('PA', 'Viejo', true)],
]);
const plan = (id: string, time: string | undefined, endTime: string | undefined, extra: Partial<TestPlan> = {}): TestPlan => ({
  id, projectId: 'P1', eventType: 'Demo' as any, title: `Evento ${id}`, description: '', date: '2026-12-22',
  time, endTime, timezone: BOGOTA, ownerId: '12', ...extra,
});
const run = (plans: TestPlan[], zone = BOGOTA) => computeEventConflicts(buildCalendarEntries(plans, zone, projects), directory);

test('two events of the same person that overlap conflict in both directions', () => {
  const result = run([plan('a', '09:00', '10:00', { title: 'Demo de rutas' }), plan('b', '09:30', '10:30', { projectId: 'P2', title: 'Revisión' })]);
  assert.deepEqual(result.get('a'), [
    { personId: '12', personName: 'Ana Pérez', otherPlanId: 'b', otherTitle: 'Revisión', otherProjectName: 'Portal Clientes' },
  ]);
  assert.deepEqual(result.get('b'), [
    { personId: '12', personName: 'Ana Pérez', otherPlanId: 'a', otherTitle: 'Demo de rutas', otherProjectName: 'App Repartos' },
  ]);
});

test('touching at the end is not a conflict; one minute of overlap is', () => {
  assert.equal(run([plan('a', '09:00', '10:00'), plan('b', '10:00', '11:00')]).size, 0);
  assert.equal(run([plan('a', '09:00', '10:01'), plan('b', '10:00', '11:00')]).size, 2);
});

test('without end time the event lasts one hour', () => {
  assert.equal(run([plan('a', '09:00', undefined), plan('b', '09:59', '10:30')]).size, 2);
  assert.equal(run([plan('a', '09:00', undefined), plan('b', '10:00', '10:30')]).size, 0);
  // Un fin inválido (anterior al inicio) también supone una hora.
  assert.equal(run([plan('a', '09:00', '08:00'), plan('b', '09:30', '10:30')]).size, 2);
});

test('reminders, events without time, without confirmed zone and archived projects do not count', () => {
  const base = plan('a', '09:00', '10:00');
  assert.equal(run([base, plan('r', '09:00', '10:00', { eventType: 'Recordatorio' as any })]).size, 0);
  assert.equal(run([base, plan('n', undefined, undefined)]).size, 0);
  assert.equal(run([base, plan('z', '09:00', '10:00', { timezone: undefined })]).size, 0);
  assert.equal(run([base, plan('x', '09:00', '10:00', { projectId: 'PA' })]).size, 0);
});

test('different people do not conflict; shared attendee does', () => {
  assert.equal(run([plan('a', '09:00', '10:00'), plan('b', '09:00', '10:00', { ownerId: '13' })]).size, 0);
  const result = run([
    plan('a', '09:00', '10:00', { attendeeIds: ['13'] }),
    plan('b', '09:30', '10:30', { ownerId: '13' }),
  ]);
  assert.deepEqual(result.get('a')?.map(item => item.personName), ['Luis Rojas']);
});

test('owner who is also attendee yields a single notice per person and event', () => {
  const result = run([
    plan('a', '09:00', '10:00', { ownerId: '12', attendeeIds: ['12', '13'] }),
    plan('b', '09:30', '10:30', { ownerId: '12', attendeeIds: ['12'] }),
  ]);
  assert.equal(result.get('a')?.length, 1);
  assert.equal(result.get('b')?.length, 1);
});

test('older events resolve people by name; manual people do not count', () => {
  const byName = run([
    plan('a', '09:00', '10:00', { ownerId: undefined, owner: 'Ana Pérez' }),
    plan('b', '09:30', '10:30', { ownerId: undefined, owner: 'ana pérez' }),
  ]);
  assert.equal(byName.size, 2);
  const manual = run([
    plan('a', '09:00', '10:00', { ownerId: undefined, owner: 'Alguien Suelto' }),
    plan('b', '09:30', '10:30', { ownerId: undefined, owner: 'Alguien Suelto' }),
  ]);
  assert.equal(manual.size, 0);
  const manualAttendees = run([
    plan('a', '09:00', '10:00', { ownerId: undefined, attendees: 'Pepe' }),
    plan('b', '09:30', '10:30', { ownerId: undefined, attendees: 'Pepe' }),
  ]);
  assert.equal(manualAttendees.size, 0);
});

test('two events of the same project conflict too', () => {
  assert.equal(run([plan('a', '09:00', '10:00'), plan('b', '09:30', '10:30')]).size, 2);
});

test('the conflict is real time: same instant in different zones', () => {
  // 09:00-10:00 Bogotá (UTC-5) = 10:00-11:00 Puerto Rico (UTC-4).
  const a = plan('a', '09:00', '10:00');
  const noOverlap = plan('b', '11:00', '12:00', { timezone: 'America/Puerto_Rico' });
  const overlap = plan('c', '10:30', '11:30', { timezone: 'America/Puerto_Rico' });
  assert.equal(run([a, noOverlap]).size, 0);
  assert.equal(run([a, overlap], 'Asia/Tokyo').size, 2);
  assert.equal(run([a, plan('e', '10:00', '11:00', { timezone: 'America/Puerto_Rico' })]).size, 2);
  assert.equal(run([a, plan('d', '09:30', '10:30', { timezone: 'America/Lima' })], 'Asia/Tokyo').size, 2);
});

test('external contacts of the directory count by id', () => {
  const result = run([
    plan('a', '09:00', '10:00', { ownerId: undefined, attendeeIds: ['external:abc'] }),
    plan('b', '09:30', '10:30', { ownerId: undefined, attendeeIds: ['external:abc'] }),
  ]);
  assert.equal(result.get('a')?.[0].personName, 'Carlos Externo');
});

test('a long chain is resolved with the sorted sweep and a distant event stays clean', () => {
  const plans = Array.from({ length: 200 }, (_, index) =>
    plan(`e${index}`, `09:${String((index % 10) * 5).padStart(2, '0')}`, undefined, { date: `2026-12-${String(1 + Math.floor(index / 10)).padStart(2, '0')}` }),
  );
  const result = run([...plans, plan('lonely', '03:00', '03:30', { date: '2027-03-01' })]);
  assert.equal(result.has('lonely'), false);
  assert.ok(result.size > 0);
});

test('summary: one conflict, two, and «y N más»', () => {
  const c = (n: number): EventConflict => ({
    personId: String(n), personName: `Persona ${n}`, otherPlanId: `e${n}`, otherTitle: `Evento ${n}`, otherProjectName: `Proyecto ${n}`,
  });
  assert.equal(formatConflictSummary([]), '');
  assert.equal(formatConflictSummary([{ ...c(1), personName: 'Luis Rojas', otherTitle: 'Demo de rutas', otherProjectName: 'App Repartos' }]), 'Cruce: Luis Rojas · Demo de rutas (App Repartos)');
  assert.equal(formatConflictSummary([c(1), c(2)]), 'Cruce: Persona 1 · Evento 1 (Proyecto 1); Persona 2 · Evento 2 (Proyecto 2)');
  assert.equal(formatConflictSummary([c(1), c(2), c(3), c(4)]), 'Cruce: Persona 1 · Evento 1 (Proyecto 1); Persona 2 · Evento 2 (Proyecto 2) y 2 más');
  assert.equal(formatConflictSummary([{ ...c(1), otherProjectName: undefined }]), 'Cruce: Persona 1 · Evento 1');
});

test('conflict count is limited to the visible period and the given entries', () => {
  const entries = buildCalendarEntries(
    [
      plan('a', '09:00', '10:00'), plan('b', '09:30', '10:30'),
      plan('c', '09:00', '10:00', { date: '2026-12-29' }), plan('d', '09:30', '10:30', { date: '2026-12-29' }),
      plan('e', '12:00', '13:00'),
    ],
    BOGOTA,
    projects,
  );
  const conflicts = computeEventConflicts(entries, directory);
  assert.equal(countEntriesWithConflicts(entries, conflicts, { from: '2026-12-21', to: '2026-12-27' }), 2);
  assert.equal(countEntriesWithConflicts(entries, conflicts, { from: '2026-12-01', to: '2026-12-31' }), 4);
  // Filtrados fuera de la lista (p. ej. otro proyecto) no se cuentan aunque tengan cruce.
  assert.equal(countEntriesWithConflicts(entries.filter(entry => entry.plan.id !== 'a'), conflicts, { from: '2026-12-21', to: '2026-12-27' }), 1);
  assert.equal(countEntriesWithConflicts(entries, conflicts, { from: '2027-01-01', to: '2027-01-31' }), 0);
});
