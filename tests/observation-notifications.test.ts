import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatRelativeTime,
  getPendingCountForProject,
  mapObservationSummary,
} from '../src/modules/observations/utils/observationSummary';
import { canReadObservations } from '../src/modules/workspace/utils/accessPermissions';

const item = {
  documentId: 'o1', reporterName: 'Ana', result: 'observation' as const, category: null, excerpt: 'No guarda',
  hasScreenshot: true, hasRecording: false, createdAt: '2026-12-28T15:02:11.000Z',
};
const project = {
  projectDocumentId: 'doc1', projectKey: 'PRJ-1', projectName: 'Portal', pendingCount: 4,
  latestAt: '2026-12-28T15:02:11.000Z', latest: [item],
};

test('mapea el resumen de pendientes', () => {
  const summary = mapObservationSummary({ totalPending: 7, projects: [project] });
  assert.equal(summary.totalPending, 7);
  assert.deepEqual(summary.projects, [{ ...project, latest: [{ ...item, category: undefined }] }]);
});

test('respuesta vacía o ausente: cero pendientes y sin proyectos', () => {
  for (const value of [undefined, null, {}, 'error', { totalPending: 0, projects: [] }]) {
    assert.deepEqual(mapObservationSummary(value), { totalPending: 0, projects: [] });
  }
});

test('campos ausentes o corruptos no rompen el mapeo', () => {
  for (const bad of [-3, '4', NaN, Infinity, null, undefined]) {
    const summary = mapObservationSummary({ totalPending: bad, projects: [{ projectKey: 'A', pendingCount: bad }] });
    assert.equal(summary.totalPending, 0, String(bad));
    assert.equal(summary.projects[0].pendingCount, 0, String(bad));
    assert.deepEqual(summary.projects[0].latest, []);
    assert.equal(summary.projects[0].projectName, '');
  }
  assert.deepEqual(mapObservationSummary({ projects: 'x' }).projects, []);
  const [mapped] = mapObservationSummary({
    projects: [{ projectKey: 'A', latest: [null, { documentId: 'o2', excerpt: 5, hasScreenshot: 'sí' }, item, item, item] }],
  }).projects;
  assert.equal(mapped.latest.length, 3);
  assert.equal(mapped.latest[0].excerpt, '');
  assert.equal(mapped.latest[0].hasScreenshot, false);
});

test('result: solo «ok» es OK; cualquier otro valor es observación', () => {
  const resultOf = (extra: Record<string, unknown>) =>
    mapObservationSummary({ projects: [{ projectKey: 'A', latest: [{ documentId: 'o1', ...extra }] }] })
      .projects[0].latest[0].result;
  assert.equal(resultOf({ result: 'ok' }), 'ok');
  assert.equal(resultOf({ result: 'observation' }), 'observation');
  assert.equal(resultOf({}), 'observation');
  for (const result of ['OK', 'raro', 1, true, null]) {
    assert.equal(resultOf({ result }), 'observation', String(result));
  }
});

test('descarta los proyectos sin projectKey', () => {
  const summary = mapObservationSummary({
    totalPending: 4, projects: [null, { ...project, projectKey: '' }, { pendingCount: 2 }, project],
  });
  assert.deepEqual(summary.projects.map(entry => entry.projectKey), ['PRJ-1']);
});

test('pendientes de un proyecto por su clave', () => {
  const summary = mapObservationSummary({ totalPending: 4, projects: [project] });
  assert.equal(getPendingCountForProject(summary, 'PRJ-1'), 4);
  assert.equal(getPendingCountForProject(summary, 'doc1'), 0);
  assert.equal(getPendingCountForProject(summary, undefined), 0);
  assert.equal(getPendingCountForProject(undefined, 'PRJ-1'), 0);
});

test('solo los roles con lectura ven la campana y los contadores', () => {
  for (const role of ['owner', 'qa-lead', 'qa-engineer', 'manager', 'viewer']) {
    assert.equal(canReadObservations([role]), true, role);
  }
  for (const role of ['developer', 'designer', '', 'otro', null, undefined]) {
    assert.equal(canReadObservations([role]), false, String(role));
  }
  assert.equal(canReadObservations([]), false);
});

test('con varias membresías basta una con lectura', () => {
  assert.equal(canReadObservations(['developer', 'viewer']), true);
  assert.equal(canReadObservations(['developer', 'designer']), false);
});

test('tiempo relativo en el idioma activo', () => {
  const now = Date.parse('2026-12-28T16:00:00.000Z');
  const ago = (ms: number) => new Date(now - ms).toISOString();
  assert.equal(formatRelativeTime(ago(30_000), 'es-CO', now), null);
  assert.equal(formatRelativeTime(ago(-120_000), 'es-CO', now), null);
  assert.match(String(formatRelativeTime(ago(5 * 60_000), 'es-CO', now)), /^hace 5/);
  assert.match(String(formatRelativeTime(ago(3 * 3_600_000), 'en-US', now)), /^3 .*ago$/);
  assert.match(String(formatRelativeTime(ago(2 * 86_400_000), 'es-CO', now)), /^hace 2/);
  assert.equal(formatRelativeTime('no es fecha', 'es-CO', now), '');
});
