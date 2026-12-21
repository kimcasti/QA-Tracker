// Zona horaria explícita (Colombia, UTC-5): las fechas de las pruebas se construyen en hora local.
process.env.TZ = 'America/Bogota';

import './support/useLocale';
import assert from 'node:assert/strict';
import test from 'node:test';
import dayjs from 'dayjs';
import {
  datePattern,
  formatDate,
  formatDateTime,
  formatNumber,
  localeFor,
  type DatePreset,
} from '../src/i18n/format';
import { setTestLanguage } from './support/useLocale';

const AFTERNOON = new Date(2026, 2, 5, 14, 30, 45); // 5 de marzo de 2026, 14:30:45 hora local
const MORNING = new Date(2026, 11, 9, 9, 5, 0); // 9 de diciembre de 2026, 09:05 hora local

const EXPECTED: Record<DatePreset, { es: [string, string]; en: [string, string] }> = {
  short: { es: ['05/03/2026', '09/12/2026'], en: ['03/05/2026', '12/09/2026'] },
  shortTime: { es: ['05/03/2026 14:30', '09/12/2026 09:05'], en: ['03/05/2026 2:30 PM', '12/09/2026 9:05 AM'] },
  medium: { es: ['05 mar 2026', '09 dic 2026'], en: ['Mar 5, 2026', 'Dec 9, 2026'] },
  commentTime: { es: ['05/03/2026, 2:30 PM', '09/12/2026, 9:05 AM'], en: ['03/05/2026, 2:30 PM', '12/09/2026, 9:05 AM'] },
  dayMonth: { es: ['05 mar,', '09 dic,'], en: ['Mar 05,', 'Dec 09,'] },
  dayMonthShort: { es: ['05 mar', '09 dic'], en: ['Mar 05', 'Dec 09'] },
  mediumComma: { es: ['05 mar, 2026', '09 dic, 2026'], en: ['Mar 05, 2026', 'Dec 09, 2026'] },
  year: { es: ['2026', '2026'], en: ['2026', '2026'] },
  time: { es: ['14:30', '09:05'], en: ['2:30 PM', '9:05 AM'] },
};

for (const language of ['es', 'en'] as const) {
  test(`presets de fecha en ${language}`, () => {
    setTestLanguage(language);
    dayjs.locale(language); // lo que hace LanguageProvider en la aplicación
    for (const [preset, expected] of Object.entries(EXPECTED) as [DatePreset, (typeof EXPECTED)[DatePreset]][]) {
      assert.equal(formatDate(AFTERNOON, preset), expected[language][0], `${preset} (tarde)`);
      assert.equal(formatDateTime(MORNING, preset), expected[language][1], `${preset} (mañana)`);
      assert.equal(dayjs(AFTERNOON).format(datePattern(preset)), expected[language][0], `datePattern ${preset}`);
    }
  });
}

test('en español los presets reproducen los formatos dayjs de antes de traducir', () => {
  setTestLanguage('es');
  dayjs.locale('es');
  assert.equal(formatDate(AFTERNOON, 'short'), dayjs(AFTERNOON).format('DD/MM/YYYY'));
  assert.equal(formatDateTime(AFTERNOON, 'shortTime'), dayjs(AFTERNOON).format('DD/MM/YYYY HH:mm'));
  assert.equal(formatDate(AFTERNOON, 'medium'), dayjs(AFTERNOON).format('DD MMM YYYY'));
  assert.equal(formatDateTime(AFTERNOON, 'commentTime'), dayjs(AFTERNOON).format('DD/MM/YYYY, h:mm A'));
  assert.equal(formatDate(AFTERNOON, 'dayMonth'), dayjs(AFTERNOON).format('DD MMM,'));
  assert.equal(formatDate(AFTERNOON, 'year'), dayjs(AFTERNOON).format('YYYY'));
  assert.equal(formatDate(AFTERNOON, 'dayMonthShort'), dayjs(AFTERNOON).format('DD MMM'));
  assert.equal(formatDate(AFTERNOON, 'mediumComma'), dayjs(AFTERNOON).format('DD MMM, YYYY'));
  assert.equal(formatDate(AFTERNOON, 'time'), dayjs(AFTERNOON).format('HH:mm'));
});

test('una fecha sin hora («2026-03-05») es un día de calendario local, no medianoche UTC', () => {
  setTestLanguage('es');
  assert.equal(formatDate('2026-03-05', 'short'), '05/03/2026');
  setTestLanguage('en');
  assert.equal(formatDate('2026-03-05', 'short'), '03/05/2026');
});

test('un valor inválido da cadena vacía', () => {
  setTestLanguage('es');
  assert.equal(formatDate('no-es-fecha', 'short'), '');
  assert.equal(formatDateTime('no-es-fecha', 'shortTime'), '');
  assert.equal(formatDate('no-es-fecha'), '');
});

test('localeFor conserva el locale exacto de cada sitio en español y usa en-US en inglés', () => {
  setTestLanguage('es');
  assert.equal(localeFor('es'), 'es');
  assert.equal(localeFor('es-CO'), 'es-CO');
  assert.equal(localeFor('es-ES'), 'es-ES');
  assert.equal(localeFor(), undefined);
  // 'es' y 'es-CO' difieren en la hora (24 h frente a 12 h), por eso no se pueden intercambiar.
  assert.equal(AFTERNOON.toLocaleTimeString(localeFor('es'), { hour: '2-digit', minute: '2-digit' }), '14:30');
  assert.equal(AFTERNOON.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' }).includes('p. m.'), true);
  setTestLanguage('en');
  assert.equal(localeFor('es'), 'en-US');
  assert.equal(localeFor(), 'en-US');
  assert.equal(AFTERNOON.toLocaleTimeString(localeFor('es'), { hour: '2-digit', minute: '2-digit' }), '02:30 PM');
});

test('Intl en español sigue siendo es-CO (los sitios que usaban es-CO no cambian)', () => {
  setTestLanguage('es');
  assert.equal(formatDateTime(AFTERNOON, { year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }), AFTERNOON.toLocaleString('es-CO'));
  assert.equal(formatDateTime(AFTERNOON, { dateStyle: 'long', timeStyle: 'short' }), new Intl.DateTimeFormat('es-CO', { dateStyle: 'long', timeStyle: 'short' }).format(AFTERNOON));
  assert.equal(formatDate(AFTERNOON, { day: '2-digit', month: 'short', year: 'numeric' }), new Intl.DateTimeFormat('es-CO', { day: '2-digit', month: 'short', year: 'numeric' }).format(AFTERNOON));
});

test('números: es-CO en español (separadores) y en-US en inglés', () => {
  setTestLanguage('es');
  assert.equal(formatNumber(1234567.891), '1.234.567,891');
  assert.equal(formatNumber(1234), '1.234');
  assert.equal(formatNumber(1234.5, { maximumFractionDigits: 1 }), '1.234,5');
  assert.equal(formatNumber(2.456, { minimumFractionDigits: 1, maximumFractionDigits: 1 }), '2,5');
  assert.equal(formatNumber(12.34 * 1000 / 1000, { maximumFractionDigits: 1 }), (12.34).toLocaleString('es-CO', { maximumFractionDigits: 1 }));
  setTestLanguage('en');
  assert.equal(formatNumber(1234567.891), '1,234,567.891');
  assert.equal(formatNumber(2.456, { minimumFractionDigits: 1, maximumFractionDigits: 1 }), '2.5');
  setTestLanguage('es');
});
