import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createInstance } from 'i18next';

const es = JSON.parse(readFileSync(new URL('../src/i18n/locales/es.json', import.meta.url), 'utf8'));
const en = JSON.parse(readFileSync(new URL('../src/i18n/locales/en.json', import.meta.url), 'utf8'));
const i18n = createInstance();
await i18n.init({ resources: { es: { translation: es }, en: { translation: en } }, lng: 'es', fallbackLng: 'es', interpolation: { escapeValue: false } });

test('protected deletion invites consulting cases without suggesting unavailable reassignment', () => {
  assert.equal(i18n.t('functionalities.deleteGuard.reassign', { lng: 'es' }), 'Tiene casos de prueba asociados. Consúltalos para más detalles.');
  assert.equal(i18n.t('functionalities.deleteGuard.reassign', { lng: 'en' }), 'It has associated test cases. View them for more details.');
});

test('associated case count uses singular and plural in Spanish and English', () => {
  for (const [lng, count, expected] of [
    ['es', 1, '1 caso de prueba asociado'],
    ['es', 2, '2 casos de prueba asociados'],
    ['es', 0, '0 casos de prueba asociados'],
    ['en', 1, '1 associated test case'],
    ['en', 2, '2 associated test cases'],
    ['en', 0, '0 associated test cases'],
  ] as const) {
    assert.equal(i18n.t('functionalities.deleteGuard.count', { lng, count }), expected);
  }
});

test('bulk delete title is pluralized and single delete has its own consequence copy', () => {
  for (const [lng, count, expected] of [
    ['es', 1, '¿Eliminar 1 funcionalidad seleccionada?'],
    ['es', 3, '¿Eliminar 3 funcionalidades seleccionadas?'],
    ['en', 1, 'Delete 1 selected functionality?'],
    ['en', 3, 'Delete 3 functionalities selected?'],
  ] as const) {
    assert.equal(i18n.t('functionalities.bulkDelete.title', { lng, count }), expected);
  }
  assert.equal(es['functionalities.deleteGuard.consequence'], 'Se eliminará esta funcionalidad. Esta acción no se puede deshacer.');
  assert.equal(en['functionalities.deleteGuard.consequence'], 'This functionality will be deleted. This action cannot be undone.');
});

test('FunctionalityList uses the singular consequence copy only for single delete', () => {
  const source = readFileSync(new URL('../src/components/FunctionalityList.tsx', import.meta.url), 'utf8');
  assert.match(source, /singleDelete \? t\('functionalities\.deleteGuard\.consequence'\) : t\('functionalities\.bulkDelete\.consequence'\)/);
});
