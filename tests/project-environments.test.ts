import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PROJECT_ENVIRONMENT_ID_PATTERN,
  environmentHost,
  normalizeEnvironmentName,
  parseProjectEnvironments,
} from '../src/modules/projects/utils/projectEnvironments';

test('parseProjectEnvironments: null, undefined y no-arrays dan lista vacia', () => {
  for (const value of [null, undefined, 'x', 3, {}, { name: 'Test', url: 'https://a.com' }]) {
    assert.deepEqual(parseProjectEnvironments(value), []);
  }
});

test('parseProjectEnvironments: descarta elementos basura sin lanzar', () => {
  const result = parseProjectEnvironments([
    null,
    7,
    'texto',
    [],
    {},
    { name: '', url: 'https://a.com' },
    { name: '   ', url: 'https://a.com' },
    { name: 42, url: 'https://a.com' },
    { name: 'Sin url' },
    { name: 'Url vacia', url: '  ' },
    { name: 'Url numero', url: 5 },
    { id: 'envbueno01', name: 'Bueno', url: 'https://ok.midominio.com' },
  ]);
  assert.deepEqual(result, [{ id: 'envbueno01', name: 'Bueno', url: 'https://ok.midominio.com' }]);
});

test('parseProjectEnvironments: descarta URL invalidas o peligrosas', () => {
  const result = parseProjectEnvironments([
    { name: 'a', url: 'javascript:alert(1)' },
    { name: 'b', url: 'ftp://x.com' },
    { name: 'c', url: 'https://user:pass@x.com' },
    { name: 'd', url: 'pendiente' },
  ]);
  assert.deepEqual(result, []);
});

test('parseProjectEnvironments: normaliza la URL y recorta el nombre', () => {
  const result = parseProjectEnvironments([
    { name: '  Test  ', url: 'test.midominio.com/' },
    { name: 'Local', url: 'localhost:3000' },
  ]);
  assert.deepEqual(
    result.map(({ name, url }) => ({ name, url })),
    [
      { name: 'Test', url: 'https://test.midominio.com' },
      { name: 'Local', url: 'https://localhost:3000' },
    ],
  );
});

test('normalizeEnvironmentName: recorta y colapsa espacios; lo que no es texto da vacio', () => {
  assert.equal(normalizeEnvironmentName('  Pre   producción  '), 'Pre producción');
  assert.equal(normalizeEnvironmentName('Test\t QA'), 'Test QA');
  for (const value of [undefined, null, 5, {}, []]) {
    assert.equal(normalizeEnvironmentName(value), '');
  }
});

test('environmentHost: devuelve el host con puerto y vacio si no se puede interpretar', () => {
  assert.equal(environmentHost('https://test.midominio.com/ruta?x=1'), 'test.midominio.com');
  assert.equal(environmentHost('http://localhost:3000'), 'localhost:3000');
  assert.equal(environmentHost('https://www.midominio.com:8443/'), 'www.midominio.com:8443');
  assert.equal(environmentHost('pendiente'), '');
  assert.equal(environmentHost(''), '');
});

test('parseProjectEnvironments: conserva un id valido', () => {
  const [environment] = parseProjectEnvironments([
    { id: 'env_Test-0001', name: 'Test', url: 'https://test.midominio.com' },
  ]);
  assert.equal(environment.id, 'env_Test-0001');
});

test('parseProjectEnvironments: genera un id valido si falta o no cumple el patron', () => {
  const invalidIds = [undefined, null, 5, '', 'corto', 'con espacios 123', 'a'.repeat(41), 'ñandú-12345'];
  const result = parseProjectEnvironments(
    invalidIds.map(id => ({ id, name: 'Test', url: 'https://test.midominio.com' })),
  );
  assert.equal(result.length, invalidIds.length);
  for (const environment of result) {
    assert.match(environment.id, PROJECT_ENVIRONMENT_ID_PATTERN);
  }
  assert.equal(new Set(result.map(environment => environment.id)).size, invalidIds.length);
});
