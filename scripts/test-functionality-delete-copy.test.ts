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
