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

const forbidden = (code?: string, message?: string) => ({
  isAxiosError: true,
  response: { status: 403, data: { error: { message, details: code ? { code } : undefined } } },
});

test('403 con organización o membresía inactiva se clasifica por código', () => {
  assert.equal(classifySessionFailure(forbidden('ORGANIZATION_INACTIVE', 'Your organization is inactive.')), 'inactive_organization');
  assert.equal(classifySessionFailure(forbidden('MEMBERSHIP_INACTIVE')), 'inactive_membership');
  assert.equal(classifySessionFailure(forbidden('MEMBERSHIP_REQUIRED')), 'inactive_membership');
});

test('sin código se clasifica por el mensaje de siempre', () => {
  assert.equal(classifySessionFailure(forbidden(undefined, 'Your organization is inactive.')), 'inactive_organization');
  assert.equal(classifySessionFailure(forbidden(undefined, 'Your organization membership is inactive.')), 'inactive_membership');
});

test('un 403 por rol u otro motivo sigue siendo inválido', () => {
  assert.equal(classifySessionFailure(forbidden('ROLE_NOT_ALLOWED', 'Forbidden')), 'invalid');
  assert.equal(classifySessionFailure(forbidden(undefined, 'Forbidden')), 'invalid');
});
