import assert from 'node:assert/strict';
import test from 'node:test';
import { isEmailTakenError } from '../src/modules/auth/utils/authErrorMessages';
import { resolveInvitationAuthMode } from '../src/modules/auth/utils/invitationAuthMode';

const resolve = (requestedMode: string | null, hasAccount?: boolean, isResetPasswordRoute = false) =>
  resolveInvitationAuthMode({ isResetPasswordRoute, requestedMode, hasAccount });

test('la ruta de restablecer contraseña manda sobre el modo y la cuenta', () => {
  assert.equal(resolve('signup', true, true), 'reset-password');
  assert.equal(resolve('login', false, true), 'reset-password');
  assert.equal(resolve(null, undefined, true), 'reset-password');
});

test('se respetan mode=login y mode=forgot-password', () => {
  for (const hasAccount of [true, false, undefined]) {
    assert.equal(resolve('login', hasAccount), 'login');
    assert.equal(resolve('forgot-password', hasAccount), 'forgot-password');
  }
});

test('con mode=signup o sin mode, una cuenta existente lleva al login', () => {
  for (const requestedMode of ['signup', null]) {
    assert.equal(resolve(requestedMode, true), 'login');
    assert.equal(resolve(requestedMode, false), 'signup');
    // Una API antigua no envía el campo.
    assert.equal(resolve(requestedMode), 'signup');
  }
});

test('reconoce los dos literales de correo ya registrado', () => {
  for (const message of [
    'email is already in use',
    'Email is already taken',
    '  EMAIL IS ALREADY IN USE.  ',
    'Email is already taken.',
  ]) {
    assert.equal(isEmailTakenError(message), true, message);
  }
});

test('no confunde otros mensajes con el de correo registrado', () => {
  for (const message of ['Username already taken', 'Email or Username are already taken', 'Ese correo ya está registrado', '']) {
    assert.equal(isEmailTakenError(message), false, message);
  }
});
