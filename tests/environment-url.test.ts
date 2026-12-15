import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeEnvironmentUrl } from '../src/modules/projects/utils/environmentUrl';

test('vacio, nulo o solo espacios es valido y devuelve cadena vacia', () => {
  for (const value of [undefined, null, '', '   ', '\t ']) {
    assert.deepEqual(normalizeEnvironmentUrl(value), { ok: true, value: '' });
  }
});

test('un dominio suelto recibe https:// y pierde la barra final', () => {
  assert.deepEqual(normalizeEnvironmentUrl('test.midominio.com'), {
    ok: true,
    value: 'https://test.midominio.com',
  });
  assert.deepEqual(normalizeEnvironmentUrl('  https://www.midominio.com/  '), {
    ok: true,
    value: 'https://www.midominio.com',
  });
  assert.deepEqual(normalizeEnvironmentUrl('HTTPS://Www.MiDominio.com'), {
    ok: true,
    value: 'https://www.midominio.com',
  });
});

test('localhost, con o sin esquema, es valido', () => {
  assert.deepEqual(normalizeEnvironmentUrl('http://localhost:3000'), {
    ok: true,
    value: 'http://localhost:3000',
  });
  assert.deepEqual(normalizeEnvironmentUrl('localhost:3000'), {
    ok: true,
    value: 'https://localhost:3000',
  });
});

test('una direccion IPv6 literal es valida', () => {
  assert.deepEqual(normalizeEnvironmentUrl('http://[::1]:8080'), {
    ok: true,
    value: 'http://[::1]:8080',
  });
});

test('la ruta y la query se conservan; la barra solo se quita si no hay nada mas', () => {
  assert.deepEqual(normalizeEnvironmentUrl('https://midominio.com/app/login?env=qa'), {
    ok: true,
    value: 'https://midominio.com/app/login?env=qa',
  });
  assert.deepEqual(normalizeEnvironmentUrl('https://midominio.com/app/'), {
    ok: true,
    value: 'https://midominio.com/app/',
  });
  assert.deepEqual(normalizeEnvironmentUrl('https://midominio.com/?x=1'), {
    ok: true,
    value: 'https://midominio.com/?x=1',
  });
});

test('rechaza esquemas que no son http/https', () => {
  for (const value of ['javascript:alert(1)', 'ftp://x.com', 'mailto:a@b.com', 'data:text/html,x']) {
    assert.deepEqual(normalizeEnvironmentUrl(value), { ok: false }, value);
  }
});

test('rechaza credenciales dentro de la URL', () => {
  assert.deepEqual(normalizeEnvironmentUrl('https://user:pass@x.com'), { ok: false });
  assert.deepEqual(normalizeEnvironmentUrl('https://user@x.com'), { ok: false });
});

test('rechaza una palabra suelta sin punto', () => {
  assert.deepEqual(normalizeEnvironmentUrl('pendiente'), { ok: false });
  assert.deepEqual(normalizeEnvironmentUrl('https://intranet'), { ok: false });
});

test('rechaza espacios internos y caracteres de control', () => {
  assert.deepEqual(normalizeEnvironmentUrl('test midominio.com'), { ok: false });
  assert.deepEqual(normalizeEnvironmentUrl('https://midominio.com/a b'), { ok: false });
  assert.deepEqual(normalizeEnvironmentUrl('https://midominio.com/\u0007'), { ok: false });
});

test('rechaza valores que no son texto', () => {
  for (const value of [123, true, {}, ['https://x.com'], () => 'https://x.com']) {
    assert.deepEqual(normalizeEnvironmentUrl(value), { ok: false });
  }
});

test('rechaza mas de 255 caracteres y acepta exactamente 255', () => {
  const suffix = '.midominio.com';
  const exact = `https://${'a'.repeat(255 - 'https://'.length - suffix.length)}${suffix}`;
  assert.equal(exact.length, 255);
  assert.deepEqual(normalizeEnvironmentUrl(exact), { ok: true, value: exact });
  assert.deepEqual(normalizeEnvironmentUrl(`${exact}x`), { ok: false });
  assert.deepEqual(normalizeEnvironmentUrl(`https://midominio.com/${'a'.repeat(300)}`), { ok: false });
});
