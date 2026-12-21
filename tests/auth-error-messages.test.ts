import assert from 'node:assert/strict';
import test from 'node:test';
import { setTestLanguage } from './support/useLocale';
import { translateAuthError } from '../src/modules/auth/utils/authErrorMessages';

test('traduce un mensaje conocido de Strapi', () => {
  assert.equal(translateAuthError('Invalid identifier or password'), 'Correo, usuario o contraseña incorrectos.');
  assert.equal(
    translateAuthError('Your account email is not confirmed'),
    'Tu correo aún no está confirmado. Revisa tu bandeja de entrada.',
  );
});

test('ignora mayúsculas, espacios y punto final', () => {
  assert.equal(translateAuthError('  INVALID IDENTIFIER OR PASSWORD.  '), 'Correo, usuario o contraseña incorrectos.');
  assert.equal(translateAuthError('passwords do not match.'), 'Las contraseñas no coinciden.');
});

test('traduce por prefijo Too many requests y errores de red', () => {
  const tooMany = 'Demasiados intentos. Espera un momento e inténtalo de nuevo.';
  assert.equal(translateAuthError('Too many requests, please try again later.'), tooMany);
  assert.equal(translateAuthError('Too many requests'), tooMany);
  const network = 'No se pudo conectar con el servidor. Inténtalo de nuevo.';
  assert.equal(translateAuthError('Failed to fetch'), network);
  assert.equal(translateAuthError('Network Error'), network);
  assert.equal(translateAuthError('NetworkError when attempting to fetch resource.'), network);
});

test('devuelve sin cambios un mensaje desconocido o ya en español', () => {
  assert.equal(translateAuthError('La invitación ya fue usada.'), 'La invitación ya fue usada.');
  assert.equal(translateAuthError('Something unexpected'), 'Something unexpected');
  assert.equal(translateAuthError(''), '');
});

test('con la interfaz en inglés se muestra el texto en inglés', (t) => {
  setTestLanguage('en');
  t.after(() => setTestLanguage('es'));
  assert.equal(translateAuthError('Invalid identifier or password'), 'Incorrect email, username or password.');
  assert.equal(translateAuthError('Too many requests'), 'Too many attempts. Wait a moment and try again.');
  assert.equal(translateAuthError('Failed to fetch'), "Couldn't connect to the server. Try again.");
  assert.equal(translateAuthError('Something unexpected'), 'Something unexpected');
});
