import test from 'node:test';
import assert from 'node:assert/strict';
import { setTestLanguage } from './support/useLocale';
import {
  genericForbiddenText,
  projectNotAssignedText,
  roleNotAllowedText,
  serverFailureText,
  unexpectedApiErrorText,
  classifyAccessRestriction,
  isBlockedAccountError,
  readApiErrorCode,
  readApiErrorDetails,
  readApiErrorMessage,
  translateApiErrorMessage,
} from '../src/config/http/apiErrorMessages';

test('ROLE_NOT_ALLOWED y PROJECT_NOT_ASSIGNED tienen texto propio', () => {
  assert.equal(
    translateApiErrorMessage({ status: 403, code: 'ROLE_NOT_ALLOWED', message: 'Forbidden' }),
    roleNotAllowedText(),
  );
  assert.equal(
    translateApiErrorMessage({ status: 403, code: 'PROJECT_NOT_ASSIGNED', message: 'Forbidden' }),
    projectNotAssignedText(),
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
  assert.equal(translateApiErrorMessage({ status: 403, message: 'Forbidden' }), genericForbiddenText());
  assert.equal(
    translateApiErrorMessage({ status: 403, message: 'Request failed with status code 403' }),
    genericForbiddenText(),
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
    serverFailureText(),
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

test('en español los textos propios no cambian', () => {
  assert.equal(roleNotAllowedText(), 'Tu rol no tiene permiso para realizar esta acción.');
  assert.equal(projectNotAssignedText(), 'Este proyecto no está asignado a tu usuario.');
  assert.equal(genericForbiddenText(), 'No tienes permiso para realizar esta acción.');
  assert.equal(serverFailureText(), 'Algo falló en el servidor. Inténtalo de nuevo en unos minutos.');
});

test('en español, con interfaz en español, los códigos con datos muestran el mensaje de la API tal cual', () => {
  const message = 'Tu organización alcanzó el límite de 3 proyectos del plan Starter. Actualiza a Growth para continuar.';
  assert.equal(
    translateApiErrorMessage({
      status: 403,
      code: 'PLAN_LIMIT_REACHED',
      message,
      details: { limitKey: 'projects', limit: 3, plan: 'starter' },
    }),
    message,
  );
  assert.equal(
    translateApiErrorMessage({ status: 409, code: 'SPRINT_IN_USE', message: 'No se puede eliminar el sprint: lo usa 1 bug.', details: { bugCount: 1 } }),
    'No se puede eliminar el sprint: lo usa 1 bug.',
  );
});

const OWN_TEXT_CASES: Array<[string, string, string, string]> = [
  ['MEMBER_ALREADY_ACTIVE', 'This email already has active access in the organization.', 'Este correo ya tiene acceso activo en la organización.', 'This email already has active access in the organization.'],
  ['INVITATION_ALREADY_PENDING', 'There is already a pending invitation for this email.', 'Ya hay una invitación pendiente para este correo.', 'There is already a pending invitation for this email.'],
  ['LAST_ACTIVE_OWNER', 'The organization must keep at least one active owner.', 'La organización debe conservar al menos un Owner activo.', 'The organization must keep at least one active Owner.'],
];

test('MEMBER_ALREADY_ACTIVE, INVITATION_ALREADY_PENDING y LAST_ACTIVE_OWNER se muestran en el idioma de la interfaz', (t) => {
  t.after(() => setTestLanguage('es'));
  for (const [code, , es, en] of OWN_TEXT_CASES) {
    setTestLanguage('es');
    assert.equal(translateApiErrorMessage({ status: 400, code, message: es }), es, `es ${code}`);
    setTestLanguage('en');
    assert.equal(translateApiErrorMessage({ status: 400, code, message: es }), en, `en ${code}`);
  }
});

test('los mensajes antiguos en inglés sin código se tratan como su código', (t) => {
  t.after(() => setTestLanguage('es'));
  for (const [, legacy, es, en] of OWN_TEXT_CASES) {
    setTestLanguage('es');
    assert.equal(translateApiErrorMessage({ status: 400, message: legacy }), es, `es ${legacy}`);
    setTestLanguage('en');
    assert.equal(translateApiErrorMessage({ status: 400, message: legacy }), en, `en ${legacy}`);
  }
});

test('PUBLIC_UAT_SESSION_ACTIVE y BILLING_REQUEST_PLAN_NOT_APPLIED se muestran en el idioma de la interfaz', (t) => {
  t.after(() => setTestLanguage('es'));
  const cases: Array<[number, string, string, string, string]> = [
    [
      403,
      'PUBLIC_UAT_SESSION_ACTIVE',
      'This test run has an active public UAT session. Internal editing is locked until the session ends.',
      'Esta ejecución tiene una sesión UAT pública activa. La edición interna queda bloqueada hasta que la sesión termine.',
      'This test run has an active public UAT session. Internal editing is locked until the session ends.',
    ],
    [
      400,
      'BILLING_REQUEST_PLAN_NOT_APPLIED',
      'The organization plan does not match the requested plan. Apply the requested plan before fulfilling the request.',
      'El plan de la organización no coincide con el plan solicitado. Aplica el plan solicitado antes de completar la solicitud.',
      "The organization plan doesn't match the requested plan. Apply the requested plan before fulfilling the request.",
    ],
  ];
  for (const [status, code, message, es, en] of cases) {
    setTestLanguage('es');
    assert.equal(translateApiErrorMessage({ status, code, message }), es, `es ${code}`);
    setTestLanguage('en');
    assert.equal(translateApiErrorMessage({ status, code, message }), en, `en ${code}`);
  }
});

test('unexpected está en español con la interfaz en español y en inglés con la inglesa', (t) => {
  t.after(() => setTestLanguage('es'));
  assert.equal(unexpectedApiErrorText(), 'Ocurrió un error inesperado. Inténtalo de nuevo.');
  setTestLanguage('en');
  assert.equal(unexpectedApiErrorText(), 'Something went wrong. Please try again.');
});

test('readApiErrorDetails lee los datos que acompañan al código', () => {
  assert.deepEqual(readApiErrorDetails({ error: { details: { code: 'X', limit: 3 } } }), { code: 'X', limit: 3 });
  assert.equal(readApiErrorDetails({ error: {} }), undefined);
  assert.equal(readApiErrorDetails(null), undefined);
});

test('con la interfaz en inglés cada código conocido se muestra en inglés', (t) => {
  setTestLanguage('en');
  t.after(() => setTestLanguage('es'));
  const es = 'Mensaje en español de la API';
  const translate = (status: number, code: string, details?: Record<string, unknown>) =>
    translateApiErrorMessage({ status, code, message: es, details });

  assert.equal(translate(403, 'ROLE_NOT_ALLOWED'), "Your role doesn't have permission to perform this action.");
  assert.equal(translate(403, 'PROJECT_NOT_ASSIGNED'), "This project isn't assigned to your user.");
  assert.equal(
    translate(403, 'PLAN_LIMIT_REACHED', { limitKey: 'projects', limit: 3, plan: 'starter' }),
    'Your organization reached the limit of 3 projects on the Starter plan. Upgrade to Growth to continue.',
  );
  assert.equal(
    translate(403, 'PLAN_LIMIT_REACHED', { limitKey: 'users', limit: 1, plan: 'enterprise' }),
    'Your organization reached the limit of 1 user on the Enterprise plan.',
  );
  assert.equal(
    translate(403, 'PLAN_LIMIT_REACHED', { limitKey: 'features', limit: 1200, plan: 'growth' }),
    'Your organization reached the limit of 1,200 functionalities on the Growth plan. Upgrade to Enterprise to continue.',
  );
  assert.equal(
    translate(403, 'PLAN_FEATURE_UNAVAILABLE', { plan: 'starter' }),
    "Your Starter plan doesn't include this feature. Upgrade to Growth to continue.",
  );
  assert.equal(
    translate(403, 'AI_LIMIT_REACHED', { plan: 'growth', limit: 50 }),
    "You've reached your monthly limit of 50 AI requests. Upgrade your plan to continue.",
  );
  assert.equal(
    translate(403, 'AI_LIMIT_REACHED'),
    "You've reached your monthly AI request limit. Upgrade your plan to continue.",
  );
  assert.equal(
    translate(403, 'EXPORT_LIMIT_REACHED', { limit: 10 }),
    "You've reached your monthly limit of 10 exports. Upgrade your plan to continue.",
  );
  assert.equal(translate(400, 'INVITATION_EMAIL_FAILED'), "We couldn't send the invitation email. Try again in a few minutes.");
  assert.equal(translate(409, 'PROJECT_ARCHIVED'), 'This project is archived. Restore it to make changes.');
  assert.match(translate(409, 'PROJECT_HAS_RUNNING_JOB'), /automation job is queued or running/);
  assert.equal(
    translate(409, 'FUNCTIONALITY_HAS_TEST_CASES', { caseCount: 3 }),
    "This functionality can't be deleted because it has 3 associated test cases.",
  );
  assert.equal(
    translate(409, 'FUNCTIONALITY_HAS_TEST_CASES', { caseCount: 1 }),
    "This functionality can't be deleted because it has 1 associated test case.",
  );
  assert.equal(
    translate(409, 'FUNCTIONALITY_HAS_TEST_CASES'),
    "This functionality can't be deleted because it has associated test cases.",
  );
  assert.equal(
    translate(409, 'SPRINT_IN_USE', { functionalityCount: 2, executionCount: 1, bugCount: 4, cycleCount: 0 }),
    "This sprint can't be deleted because it's used by 2 functionalities, 1 test run, and 4 bugs.",
  );
  assert.match(translate(403, 'PUBLIC_UAT_SESSION_ACTIVE'), /active public UAT session/);
  assert.equal(translate(409, 'OBSERVATIONS_CLOSED'), 'This form no longer accepts observations.');
  assert.equal(translate(400, 'JIRA_SEND_IN_PROGRESS'), 'This send is already in progress.');
  assert.match(translate(400, 'JIRA_SEND_UNCERTAIN'), /couldn't confirm this send to Jira/);
});

test('con la interfaz en inglés, sin datos suficientes o con código desconocido, se usa el texto de la API', (t) => {
  setTestLanguage('en');
  t.after(() => setTestLanguage('es'));
  const es = 'Mensaje en español de la API';
  // Faltan los datos: no se inventa el texto.
  assert.equal(translateApiErrorMessage({ status: 403, code: 'PLAN_LIMIT_REACHED', message: es }), es);
  assert.equal(
    translateApiErrorMessage({ status: 403, code: 'PLAN_LIMIT_REACHED', message: es, details: { limitKey: 'other', limit: 3, plan: 'starter' } }),
    es,
  );
  assert.equal(translateApiErrorMessage({ status: 409, code: 'SPRINT_IN_USE', message: es, details: {} }), es);
  // Código desconocido, sin código y JIRA_SEND_REJECTED (el motivo de Jira va en el texto).
  assert.equal(translateApiErrorMessage({ status: 400, code: 'NUEVO_CODIGO', message: es }), es);
  assert.equal(translateApiErrorMessage({ status: 400, message: es }), es);
  assert.equal(translateApiErrorMessage({ status: 400, code: 'JIRA_SEND_REJECTED', message: es }), es);
});

test('con la interfaz en inglés los textos fijos de la capa http se traducen', (t) => {
  setTestLanguage('en');
  t.after(() => setTestLanguage('es'));
  assert.equal(translateApiErrorMessage({ status: 403, message: 'Forbidden' }), "You don't have permission to perform this action.");
  assert.equal(
    translateApiErrorMessage({ status: 500, message: 'Internal Server Error' }),
    'Something went wrong on the server. Try again in a few minutes.',
  );
  assert.equal(
    translateApiErrorMessage({ status: 403, code: 'ROLE_NOT_ALLOWED', message: 'Forbidden' }),
    "Your role doesn't have permission to perform this action.",
  );
  // Un 403 con un mensaje propio de la API no se toca.
  assert.equal(translateApiErrorMessage({ status: 403, message: 'Solo el Owner puede hacerlo.' }), 'Solo el Owner puede hacerlo.');
});
