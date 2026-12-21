import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mergedLocale } from './support/i18nFiles';
import { isPublicUatLockError } from '../src/modules/test-runs/utils/publicUatLockError';
import {
  buildTestRunDetailParams,
  resolvePublicUatParticipant,
} from '../src/modules/test-runs/utils/testRunDetailParams';

const apiError = (code?: string) => ({ response: { data: { error: { details: { code } } } } });

test('isPublicUatLockError reconoce solo el código de sesión pública activa', () => {
  assert.equal(isPublicUatLockError(apiError('PUBLIC_UAT_SESSION_ACTIVE')), true);
  assert.equal(isPublicUatLockError(apiError('OTRO_CODIGO')), false);
  assert.equal(isPublicUatLockError(apiError(undefined)), false);
});

test('isPublicUatLockError tolera errores sin response', () => {
  assert.equal(isPublicUatLockError(new Error('fallo de red')), false);
  assert.equal(isPublicUatLockError({}), false);
  assert.equal(isPublicUatLockError({ response: {} }), false);
  assert.equal(isPublicUatLockError(undefined), false);
  assert.equal(isPublicUatLockError(null), false);
});

test('abrir una ejecución pide la sesión pública con campos y nunca tokenHash', () => {
  const params = buildTestRunDetailParams();
  assert.equal(params['populate[project]'], 'true');
  assert.equal(params['populate[sprint]'], 'true');
  const fields = Object.entries(params)
    .filter(([key]) => key.startsWith('populate[publicUatSession][fields]['))
    .map(([, value]) => value);
  assert.deepEqual(fields, [
    'status', 'expiresAt', 'activatedAt', 'completedAt', 'revokedAt', 'lastAccessedAt',
    'allowResultEditing', 'allowEvidenceUpload', 'allowCommentEditing', 'completionLocked',
    'participantNameSnapshot', 'participantEmailSnapshot',
  ]);
  const serialized = JSON.stringify(params);
  assert.ok(!serialized.includes('tokenHash'));
  assert.ok(!serialized.includes('externalParticipant'));
  assert.ok(!Object.keys(params).some(key => key.startsWith('populate[0]')), 'no mezcla la forma de lista');
});

test('getTestRunById usa los parámetros con sesión pública', () => {
  const source = readFileSync(new URL('../src/modules/test-runs/services/testRunsService.ts', import.meta.url), 'utf8');
  const body = source.slice(source.indexOf('export async function getTestRunById'), source.indexOf('export async function saveTestRun'));
  assert.ok(body.includes('buildTestRunDetailParams()'));
});

test('el participante cae a los campos snapshot cuando no hay relación poblada', () => {
  assert.deepEqual(
    resolvePublicUatParticipant({ participantNameSnapshot: ' Persona de prueba ', participantEmailSnapshot: 'prueba@example.test' }),
    { name: 'Persona de prueba', email: 'prueba@example.test' },
  );
  assert.deepEqual(
    resolvePublicUatParticipant({ participantNameSnapshot: 'Persona de prueba' }),
    { name: 'Persona de prueba', email: null },
  );
  assert.equal(resolvePublicUatParticipant({ participantNameSnapshot: '  ' }), null);
  assert.equal(resolvePublicUatParticipant({}), null);
  const relation = { name: 'Participante relacionado', email: 'relacion@example.test' };
  assert.equal(resolvePublicUatParticipant({ participant: relation, participantNameSnapshot: 'Otro' }), relation);
  const external = { name: 'Participante externo' };
  assert.equal(resolvePublicUatParticipant({ externalParticipant: external, participantNameSnapshot: 'Otro' }), external);
});

test('TestExecutionView conserva la sesión pública al guardar y avisa del bloqueo', () => {
  const source = readFileSync(new URL('../src/components/TestExecutionView.tsx', import.meta.url), 'utf8');
  assert.ok(source.includes('publicUatSession: args[0].testRun.publicUatSession'));
  assert.ok(source.includes('isPublicUatLockError(error)'));
  assert.ok(source.includes("t('execution.lockedByPublicUat')"));
  assert.match(mergedLocale('es')['execution.lockedByPublicUat'], /La edición interna está bloqueada hasta que la sesión termine\./);
  assert.ok(source.includes('await handlePublicUatLockError(error)'));
});
