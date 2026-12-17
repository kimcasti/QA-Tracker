import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GENERIC_FORBIDDEN_TEXT,
  PROJECT_NOT_ASSIGNED_TEXT,
  ROLE_NOT_ALLOWED_TEXT,
  SERVER_FAILURE_TEXT,
  classifyAccessRestriction,
  isBlockedAccountError,
  readApiErrorCode,
  readApiErrorMessage,
  translateApiErrorMessage,
} from '../src/config/http/apiErrorMessages';

test('ROLE_NOT_ALLOWED y PROJECT_NOT_ASSIGNED tienen texto propio', () => {
  assert.equal(
    translateApiErrorMessage({ status: 403, code: 'ROLE_NOT_ALLOWED', message: 'Forbidden' }),
    ROLE_NOT_ALLOWED_TEXT,
  );
  assert.equal(
    translateApiErrorMessage({ status: 403, code: 'PROJECT_NOT_ASSIGNED', message: 'Forbidden' }),
    PROJECT_NOT_ASSIGNED_TEXT,
  );
});

test('plan, exportación, IA y correo muestran el mensaje de la API tal cual', () => {
  const cases: Array<[number, string, string]> = [
    [403, 'PLAN_LIMIT_REACHED', 'Tu plan Starter permite hasta 5 usuarios.'],
    [403, 'PLAN_FEATURE_UNAVAILABLE', 'Esta función no está disponible en tu plan.'],
    [403, 'AI_LIMIT_REACHED', 'Llegaste al cupo mensual de IA.'],
    [403, 'EXPORT_LIMIT_REACHED', 'Llegaste al cupo mensual de exportaciones.'],
    [400, 'INVITATION_EMAIL_FAILED', 'No pudimos enviar el correo de invitación.'],
  ];
  for (const [status, code, message] of cases) {
    assert.equal(translateApiErrorMessage({ status, code, message }), message, code);
  }
});

test('un 403 genérico con «Forbidden» se traduce', () => {
  assert.equal(translateApiErrorMessage({ status: 403, message: 'Forbidden' }), GENERIC_FORBIDDEN_TEXT);
  assert.equal(
    translateApiErrorMessage({ status: 403, message: 'Request failed with status code 403' }),
    GENERIC_FORBIDDEN_TEXT,
  );
});

test('un 403 con otro mensaje no se toca', () => {
  assert.equal(
    translateApiErrorMessage({ status: 403, message: 'Solo el Owner puede hacerlo.' }),
    'Solo el Owner puede hacerlo.',
  );
});

test('un 5xx con «Internal Server Error» se traduce; otro mensaje no', () => {
  assert.equal(
    translateApiErrorMessage({ status: 500, message: 'Internal Server Error' }),
    SERVER_FAILURE_TEXT,
  );
  assert.equal(translateApiErrorMessage({ status: 502, message: 'Bad Gateway' }), 'Bad Gateway');
});

test('sin código todo sigue igual que antes', () => {
  assert.equal(translateApiErrorMessage({ status: 400, message: 'Invalid identifier or password' }), 'Invalid identifier or password');
  assert.equal(translateApiErrorMessage({ status: undefined, message: 'Network Error' }), 'Network Error');
  assert.equal(
    translateApiErrorMessage({ status: 403, message: 'Your organization is inactive.' }),
    'Your organization is inactive.',
  );
});

test('readApiErrorCode y readApiErrorMessage leen la forma de Strapi', () => {
  const data = { error: { status: 403, message: 'Msg', details: { code: 'ROLE_NOT_ALLOWED' } } };
  assert.equal(readApiErrorCode(data), 'ROLE_NOT_ALLOWED');
  assert.equal(readApiErrorMessage(data), 'Msg');
  assert.equal(readApiErrorMessage({ message: 'Plano' }), 'Plano');
  assert.equal(readApiErrorCode({ error: { details: {} } }), undefined);
  assert.equal(readApiErrorCode(undefined), undefined);
  assert.equal(readApiErrorCode({ error: { details: { code: 7 } } }), undefined);
});

test('classifyAccessRestriction reconoce el código y el mensaje antiguo', () => {
  assert.equal(classifyAccessRestriction({ status: 403, code: 'ORGANIZATION_INACTIVE' }), 'inactive_organization');
  assert.equal(classifyAccessRestriction({ status: 403, code: 'MEMBERSHIP_INACTIVE' }), 'inactive_membership');
  assert.equal(classifyAccessRestriction({ status: 403, code: 'MEMBERSHIP_REQUIRED' }), 'inactive_membership');
  assert.equal(
    classifyAccessRestriction({ status: 403, message: 'Your organization is inactive.' }),
    'inactive_organization',
  );
  assert.equal(
    classifyAccessRestriction({ status: 403, message: 'Your organization membership is inactive.' }),
    'inactive_membership',
  );
  assert.equal(
    classifyAccessRestriction({ status: 403, message: 'An active organization membership is required.' }),
    'inactive_membership',
  );
  assert.equal(classifyAccessRestriction({ status: 403, code: 'ROLE_NOT_ALLOWED' }), null);
  assert.equal(classifyAccessRestriction({ status: 401, code: 'ORGANIZATION_INACTIVE' }), null);
});

test('isBlockedAccountError reconoce el bloqueo sin distinguir mayúsculas ni punto final', () => {
  const text = 'Your account has been blocked by an administrator';
  assert.equal(isBlockedAccountError({ status: 400, message: text }), true);
  assert.equal(isBlockedAccountError({ status: 400, message: `${text}.` }), true);
  assert.equal(isBlockedAccountError({ status: 400, message: text.toUpperCase() }), true);
  assert.equal(isBlockedAccountError({ status: 403, message: text }), false);
  assert.equal(isBlockedAccountError({ status: 400, message: 'Invalid identifier or password' }), false);
  assert.equal(isBlockedAccountError({ status: 400 }), false);
});

test('PROJECT_ARCHIVED y PROJECT_HAS_RUNNING_JOB muestran el mensaje en español del servidor', () => {
  assert.equal(
    translateApiErrorMessage({ status: 409, code: 'PROJECT_ARCHIVED', message: 'El proyecto está archivado.' }),
    'El proyecto está archivado.',
  );
  assert.equal(
    translateApiErrorMessage({ status: 409, code: 'PROJECT_HAS_RUNNING_JOB', message: 'Hay una ejecución en curso.' }),
    'Hay una ejecución en curso.',
  );
});

test('PROJECT_ARCHIVED sin mensaje usa un texto propio en español', () => {
  assert.match(
    translateApiErrorMessage({ status: 409, code: 'PROJECT_ARCHIVED', message: 'Request failed with status code 409' }),
    /archivado/,
  );
  assert.match(translateApiErrorMessage({ status: 409, code: 'PROJECT_ARCHIVED', message: '' }), /archivado/);
});
