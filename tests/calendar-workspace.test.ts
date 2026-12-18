import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';
import { assignProjectMarkers, MARKER_COLORS } from '../src/modules/calendar/utils/projectMarkers';
import {
  EMPTY_FILTERS,
  buildCalendarProjects,
  buildPeopleFilterOptions,
  countEntriesByProject,
  distinctMarkEntries,
  dropArchivedFromProjectFilter,
  filterCalendarEntries,
  getEventPeople,
  getOrganizationProjects,
  hasActiveFilters,
  isMyEvent,
  parseCalendarTab,
  withCalendarTab,
  preselectProjectKey,
} from '../src/modules/calendar/utils/workspaceCalendar';
import { buildNameToIdMap } from '../src/modules/calendar/utils/eventPeople';
import { buildCalendarEntries } from '../src/modules/calendar/utils/calendarEntries';
import { getEventModalAccess } from '../src/modules/calendar/utils/eventForm';
import { buildWorkspacePlanQueries, workspacePlanDateRange } from '../src/modules/test-plans/utils/workspacePlanQuery';
import type { Project, TestPlan } from '../src/types';
import type { ParticipantDirectoryMember } from '../src/modules/participant-directory/types/model';

const project = (n: number, extra: Partial<Project> = {}): Project => ({
  documentId: `doc-${String(n).padStart(3, '0')}`, id: `P${n}`, name: `Proyecto ${n}`, description: '', version: '',
  status: 'Active' as any, createdAt: `2026-01-${String(n).padStart(2, '0')}`, organizationDocumentId: 'org-1', ...extra,
});
const markable = (list: Project[]) => list.map(p => ({ documentId: p.documentId as string, createdAt: p.createdAt }));
const member = (id: string, fullName: string, isExternal = false): ParticipantDirectoryMember => ({
  id, fullName, username: fullName.toLowerCase(), realName: fullName, displayName: fullName, isExternal,
});
const directory = [member('12', 'Ana Pérez'), member('13', 'Luis Gómez'), member('external:abc', 'Carlos Externo', true)];
const nameToId = buildNameToIdMap(directory);
const plan = (extra: Partial<TestPlan> = {}): TestPlan => ({
  id: 'e1', projectId: 'P1', eventType: 'Demo' as any, title: 'Demo', description: '', date: '2026-03-10', ...extra,
});

test('markers: 12 distinct combinations, then they repeat', () => {
  const projects = Array.from({ length: 14 }, (_, index) => project(index + 1));
  const markers = assignProjectMarkers(markable(projects));
  const combos = projects.map(p => `${markers.get(p.documentId!)!.color}/${markers.get(p.documentId!)!.variant}`);
  assert.equal(new Set(combos.slice(0, 12)).size, 12);
  assert.deepEqual(combos.slice(0, 6).map(c => c.split('/')[0]), [...MARKER_COLORS]);
  assert.ok(combos.slice(0, 6).every(c => c.endsWith('/solid')));
  assert.ok(combos.slice(6, 12).every(c => c.endsWith('/ring')));
  assert.equal(combos[12], combos[0]);
  assert.equal(combos[13], combos[1]);
});

test('markers: order is createdAt then documentId, independent of input order, and filtering does not change them', () => {
  const projects = [project(3), project(1), project(2, { createdAt: '2026-01-01' })];
  const a = assignProjectMarkers(markable(projects));
  const b = assignProjectMarkers(markable([...projects].reverse()));
  projects.forEach(p => assert.deepEqual(a.get(p.documentId!), b.get(p.documentId!)));
  // Mismo createdAt: desempata el documentId (doc-001 antes que doc-002).
  assert.equal(a.get('doc-001')!.color, 'primary');
  assert.equal(a.get('doc-002')!.color, 'accent');
  assert.equal(a.get('doc-003')!.color, 'success');
  // Archivar o filtrar un proyecto no mueve a los demás: la marca sale de la lista completa.
  test('an owner with id never adds its text as a manual person (renamed people would show twice)', () => {
  const people = getEventPeople(plan({ ownerId: '99', owner: 'Nombre Viejo' }), nameToId);
  assert.deepEqual([...people.ids], ['99']);
  assert.equal(people.manualNames.size, 0);
  const withoutId = getEventPeople(plan({ owner: 'Nombre Viejo' }), nameToId);
  assert.deepEqual([...withoutId.manualNames.keys()], ['nombre viejo']);
});

const calendarProjects = buildCalendarProjects([project(1), project(2, { archivedAt: '2026-02-01' }), project(3)]);
  assert.equal(calendarProjects.find(p => p.key === 'P3')!.marker.color, 'success');
  assert.equal(calendarProjects.find(p => p.key === 'P2')!.archived, true);
});

test('organization isolation: projects of other organizations or without the id are dropped', () => {
  const projects = [project(1), project(2, { organizationDocumentId: 'org-2' }), project(3, { organizationDocumentId: undefined })];
  assert.deepEqual(getOrganizationProjects(projects, 'org-1').map(p => p.id), ['P1']);
  assert.deepEqual(getOrganizationProjects(projects, undefined), []);
});

test('my calendar: by id as owner or attendee, never for others', () => {
  assert.equal(isMyEvent(plan({ ownerId: '12' }), '12', nameToId), true);
  assert.equal(isMyEvent(plan({ ownerId: '13', attendeeIds: ['external:abc', '12'] }), '12', nameToId), true);
  assert.equal(isMyEvent(plan({ ownerId: '13', attendeeIds: ['external:abc'] }), '12', nameToId), false);
  assert.equal(isMyEvent(plan({}), '12', nameToId), false);
  assert.equal(isMyEvent(plan({ ownerId: '12' }), undefined, nameToId), false);
});

test('my calendar: old events without ids are resolved by name; ids win when present', () => {
  assert.equal(isMyEvent(plan({ owner: 'ana pérez' }), '12', nameToId), true);
  assert.equal(isMyEvent(plan({ owner: 'Luis Gómez', attendees: 'Carlos Externo, Ana Pérez' }), '12', nameToId), true);
  assert.equal(isMyEvent(plan({ owner: 'Luis Gómez', attendees: 'Carlos Externo' }), '12', nameToId), false);
  // Con ids, el texto que resuelve a otra persona no cuenta.
  assert.equal(isMyEvent(plan({ ownerId: '13', owner: 'Ana Pérez' }), '12', nameToId), false);
  // Responsable con id pero participantes antiguos (sin attendeeIds): se resuelve el texto.
  assert.equal(isMyEvent(plan({ ownerId: '13', owner: 'Luis Gómez', attendees: 'Ana Pérez' }), '12', nameToId), true);
});

test('names that do not resolve count as manual people, even when ids exist', () => {
  const people = getEventPeople(plan({ ownerId: '13', owner: 'Luis Gómez', attendeeIds: ['12'], attendees: 'Ana Pérez, Pedro Visita' }), nameToId);
  assert.deepEqual([...people.ids].sort(), ['12', '13']);
  assert.deepEqual([...people.manualNames], [['pedro visita', 'Pedro Visita']]);
});

const calendarProjects = buildCalendarProjects([project(1), project(2, { archivedAt: '2026-02-01' }), project(3)]);
const byKey = new Map(calendarProjects.map(p => [p.key, p]));
const entries = buildCalendarEntries([
  plan({ id: 'a', projectId: 'P1', ownerId: '12' }),
  plan({ id: 'b', projectId: 'P2', ownerId: '12' }),
  plan({ id: 'c', projectId: 'P3', owner: 'Pedro Visita' }),
  plan({ id: 'd', projectId: 'P3', ownerId: '13' }),
  plan({ id: 'x', projectId: 'OTRA' }),
], 'America/Bogota', byKey);
const ids = (list: typeof entries) => list.map(entry => entry.plan.id).sort();
const options = { applyPeople: true, nameToId };

test('entries only keep events whose project belongs to the organization', () => {
  assert.deepEqual(ids(entries), ['a', 'b', 'c', 'd']);
  assert.ok(entries.every(entry => entry.project));
});

test('filters: archived are hidden by default and combine with project and person filters', () => {
  assert.deepEqual(ids(filterCalendarEntries(entries, EMPTY_FILTERS, options)), ['a', 'c', 'd']);
  assert.deepEqual(ids(filterCalendarEntries(entries, { ...EMPTY_FILTERS, includeArchived: true }, options)), ['a', 'b', 'c', 'd']);
  assert.deepEqual(ids(filterCalendarEntries(entries, { ...EMPTY_FILTERS, projectKeys: ['P3'] }, options)), ['c', 'd']);
  assert.deepEqual(ids(filterCalendarEntries(entries, { ...EMPTY_FILTERS, projectKeys: ['P2'] }, options)), []);
  assert.deepEqual(ids(filterCalendarEntries(entries, { ...EMPTY_FILTERS, personValues: ['12'] }, options)), ['a']);
  // Basta con que coincida una persona; también las escritas a mano.
  assert.deepEqual(ids(filterCalendarEntries(entries, { ...EMPTY_FILTERS, personValues: ['13', 'manual:pedro visita'] }, options)), ['c', 'd']);
  assert.deepEqual(ids(filterCalendarEntries(entries, { ...EMPTY_FILTERS, projectKeys: ['P1'], personValues: ['13'] }, options)), []);
  // En «Mi calendario» el filtro de personas no se aplica.
  assert.deepEqual(ids(filterCalendarEntries(entries, { ...EMPTY_FILTERS, personValues: ['12'] }, { ...options, applyPeople: false })), ['a', 'c', 'd']);
});

test('turning archived off drops archived projects from the project filter', () => {
  assert.deepEqual(dropArchivedFromProjectFilter(['P1', 'P2'], calendarProjects), ['P1']);
});

test('clear-filters visibility and tab parsing', () => {
  assert.equal(hasActiveFilters(EMPTY_FILTERS, { people: true }), false);
  assert.equal(hasActiveFilters({ ...EMPTY_FILTERS, includeArchived: true }, { people: true }), true);
  assert.equal(hasActiveFilters({ ...EMPTY_FILTERS, personValues: ['12'] }, { people: false }), false);
  assert.equal(parseCalendarTab('equipo'), 'equipo');
  assert.equal(parseCalendarTab('mio'), 'mio');
  assert.equal(parseCalendarTab(null), 'equipo');
  assert.equal(parseCalendarTab(undefined), 'equipo');
  assert.equal(parseCalendarTab(''), 'equipo');
  assert.equal(parseCalendarTab('otra'), 'equipo');
});

test('tab change: equipo removes the param, mio sets it, other params are kept', () => {
  assert.equal(withCalendarTab(new URLSearchParams('vista=mio&modo=semana'), 'equipo').toString(), 'modo=semana');
  assert.equal(withCalendarTab(new URLSearchParams('vista=equipo'), 'equipo').toString(), '');
  assert.equal(withCalendarTab(new URLSearchParams('modo=semana'), 'mio').toString(), 'modo=semana&vista=mio');
  assert.equal(withCalendarTab(new URLSearchParams(''), 'mio').toString(), 'vista=mio');
});

test('people filter options: directory plus manual names not in the directory', () => {
  const result = buildPeopleFilterOptions(directory, entries);
  assert.deepEqual(result.map(option => option.label), ['Ana Pérez', 'Carlos Externo', 'Luis Gómez', 'Pedro Visita']);
  assert.equal(result[3].value, 'manual:pedro visita');
});

test('legend counts and mark entries: one per project in workspace, one per type in project scope', () => {
  const counts = countEntriesByProject(entries);
  assert.deepEqual(counts.map(item => [item.project.key, item.count]), [['P1', 1], ['P2', 1], ['P3', 2]]);
  assert.deepEqual(distinctMarkEntries(entries, 'workspace').map(entry => entry.project!.key), ['P1', 'P2', 'P3']);
  assert.equal(distinctMarkEntries(entries, 'project').length, 1);
});

test('project preselection: the only active project of the filter or, without filter, the only one', () => {
  assert.equal(preselectProjectKey(calendarProjects, []), undefined);
  assert.equal(preselectProjectKey(calendarProjects, ['P3']), 'P3');
  assert.equal(preselectProjectKey(calendarProjects, ['P2']), undefined);
  assert.equal(preselectProjectKey(calendarProjects, ['P2', 'P3']), 'P3');
  assert.equal(preselectProjectKey(calendarProjects, ['P1', 'P3']), undefined);
  assert.equal(preselectProjectKey([calendarProjects[0]], []), 'P1');
});

test('event permissions: an archived project opens read-only whatever the general permissions', () => {
  assert.deepEqual(getEventModalAccess({ canCreate: true, canEdit: true, isEditing: true, projectArchived: true }),
    { readOnly: true, canSubmit: false, canDelete: false });
  assert.deepEqual(getEventModalAccess({ canCreate: true, canEdit: true, isEditing: true, projectArchived: false }),
    { readOnly: false, canSubmit: true, canDelete: true });
});

test('query: batches of 30 projects, date range with 14 days of margin, never without project filter', () => {
  const idsList = Array.from({ length: 65 }, (_, index) => `doc-${index}`);
  const queries = buildWorkspacePlanQueries(idsList, 2026);
  assert.equal(queries.length, 3);
  const projectKeys = (query: Record<string, string>) => Object.keys(query).filter(key => key.startsWith('filters[project]'));
  assert.deepEqual(queries.map(query => projectKeys(query).length), [30, 30, 5]);
  assert.equal(queries[0]['filters[project][documentId][$in][0]'], 'doc-0');
  assert.equal(queries[2]['filters[project][documentId][$in][4]'], 'doc-64');
  assert.deepEqual(workspacePlanDateRange(2026), { from: '2025-12-18', to: '2027-01-14' });
  for (const query of queries) {
    assert.equal(query['filters[date][$gte]'], '2025-12-18');
    assert.equal(query['filters[date][$lte]'], '2027-01-14');
    assert.ok(!Object.keys(query).some(key => key.includes('organization')));
  }
  assert.deepEqual(buildWorkspacePlanQueries([], 2026), []);
  assert.deepEqual(buildWorkspacePlanQueries(['', ''], 2026), []);
});

test('route /calendar is parsed before the single-segment legacy route', () => {
  const source = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');
  const ast = ts.createSourceFile('App.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let code = '';
  const visit = (node: ts.Node) => {
    if (ts.isFunctionDeclaration(node) && ['parseRoute', 'decodePathSegment'].includes(node.name?.text ?? '')) code += `${node.getText(ast)}\n`;
    ts.forEachChild(node, visit);
  };
  visit(ast);
  const javascript = ts.transpileModule(`${code}\n({ a: parseRoute('/calendar'), b: parseRoute('/calendar/'), c: parseRoute('/notes'), d: parseRoute('/dashboard') })`, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText;
  const result = vm.runInNewContext(javascript);
  assert.equal(result.a.type, 'calendar');
  assert.equal(result.b.type, 'calendar');
  assert.equal(result.c.type, 'notes');
  assert.equal(result.d.type, 'legacy_workspace');
});
