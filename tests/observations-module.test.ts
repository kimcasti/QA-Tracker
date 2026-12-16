import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildObservationListParams,
  mapObservation,
  mapObservationDetail,
} from '../src/modules/observations/utils/observationMapping';
import { conclusionBlock, requiresConclusion } from '../src/modules/observations/utils/observationRules';

test('buildObservationListParams siempre filtra por proyecto y pagina/ordena en servidor', () => {
  const params = buildObservationListParams({ projectDocumentId: 'proj1' });
  assert.equal(params['filters[project][documentId][$eq]'], 'proj1');
  assert.equal(params['pagination[page]'], 1);
  assert.equal(params['pagination[pageSize]'], 10);
  assert.equal(params.sort, 'createdAt:desc');
  assert.ok(!('filters[status][$eq]' in params));
  assert.ok(!Object.keys(params).some(key => key.includes('$or')));
});

test('buildObservationListParams añade estado y búsqueda solo con valor, con trim', () => {
  const params = buildObservationListParams({
    projectDocumentId: 'p', status: 'pending', search: '  ana  ', page: 3, pageSize: 25,
  });
  assert.equal(params['filters[status][$eq]'], 'pending');
  assert.equal(params['filters[$or][0][reporterName][$containsi]'], 'ana');
  assert.equal(params['filters[$or][1][reporterEmail][$containsi]'], 'ana');
  assert.equal(params['pagination[page]'], 3);
  assert.equal(params['pagination[pageSize]'], 25);
  const blank = buildObservationListParams({ projectDocumentId: 'p', search: '   ' });
  assert.ok(!Object.keys(blank).some(key => key.includes('$or')));
});

test('requiresConclusion solo exige conclusión al atender', () => {
  assert.equal(requiresConclusion('resolved'), true);
  assert.equal(requiresConclusion('pending'), false);
  assert.equal(requiresConclusion('in_progress'), false);
});

test('mapea el DTO de listado y de detalle al modelo', () => {
  const dto = {
    documentId: 'o1', reporterName: 'Ana', reporterEmail: 'a@x.com', result: 'ok' as const,
    category: null, noteText: null, hasScreenshot: true, route: '/a', module: null,
    sourceApp: 'App', status: 'pending' as const, createdAt: '2026-01-01T00:00:00.000Z',
  };
  const item = mapObservation(dto);
  assert.equal(item.noteText, '');
  assert.equal(item.category, undefined);
  assert.equal(item.hasScreenshot, true);
  assert.equal(item.route, '/a');
  const detail = mapObservationDetail({
    ...dto, status: 'resolved', noteHtml: '<p>x</p>', screenshot: null, context: null,
    sourceOrigin: 'https://app.test', conclusion: 'Listo', resolvedBy: { username: 'lead' },
  });
  assert.equal(detail.noteHtml, '<p>x</p>');
  assert.equal(detail.screenshot, null);
  assert.equal(detail.resolvedByName, 'lead');
  assert.equal(detail.conclusion, 'Listo');
});

test('el detalle muestra la conclusión vigente al atender y la anterior al reabrir', () => {
  assert.equal(conclusionBlock('resolved', 'Listo'), 'current');
  assert.equal(conclusionBlock('pending', 'Listo'), 'previous');
  assert.equal(conclusionBlock('in_progress', ' Listo '), 'previous');
  assert.equal(conclusionBlock('pending', undefined), null);
  assert.equal(conclusionBlock('pending', '   '), null);
});
