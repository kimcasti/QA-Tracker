import test from 'node:test';
import assert from 'node:assert/strict';
import { classifySessionFailure } from '../src/modules/auth/utils/sessionFailure';

const withStatus = (status: number) => ({ isAxiosError: true, response: { status } });

test('401 se clasifica como sesión caducada', () => {
  assert.equal(classifySessionFailure(withStatus(401)), 'expired');
});

test('403 y 400 son inválidos', () => {
  assert.equal(classifySessionFailure(withStatus(403)), 'invalid');
  assert.equal(classifySessionFailure(withStatus(400)), 'invalid');
});

test('500 y 503 son servicio no disponible', () => {
  assert.equal(classifySessionFailure(withStatus(500)), 'unavailable');
  assert.equal(classifySessionFailure(withStatus(503)), 'unavailable');
});

test('error de red sin respuesta es servicio no disponible', () => {
  assert.equal(classifySessionFailure({ isAxiosError: true, code: 'ERR_NETWORK', request: {} }), 'unavailable');
  assert.equal(classifySessionFailure({ isAxiosError: true }), 'unavailable');
});

test('timeout es servicio no disponible', () => {
  assert.equal(classifySessionFailure({ isAxiosError: true, code: 'ECONNABORTED' }), 'unavailable');
});

test('un Error normal y null son inválidos', () => {
  assert.equal(classifySessionFailure(new Error('boom')), 'invalid');
  assert.equal(classifySessionFailure(null), 'invalid');
  assert.equal(classifySessionFailure(undefined), 'invalid');
});
