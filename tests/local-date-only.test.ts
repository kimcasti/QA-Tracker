// Zona fija para que el resultado no dependa de la máquina (Bogotá es UTC-5 todo el año).
process.env.TZ = 'America/Bogota';

import test from 'node:test';
import assert from 'node:assert/strict';
import { localDateOnly } from '../src/utils/dateOnly';

test('localDateOnly: un instante de madrugada en UTC es el día anterior en Bogotá', () => {
  assert.equal(new Date('2026-12-29T01:30:00.000Z').getTimezoneOffset(), 300);
  assert.equal(localDateOnly('2026-12-29T01:30:00.000Z'), '2026-12-28');
});

test('localDateOnly: un instante de mediodía conserva el día', () => {
  assert.equal(localDateOnly('2026-12-28T15:00:00.000Z'), '2026-12-28');
});

test('localDateOnly: una fecha sin hora no se desplaza', () => {
  assert.equal(localDateOnly('2026-12-28'), '2026-12-28');
});

test('localDateOnly: sin valor o sin fecha válida devuelve cadena vacía', () => {
  for (const value of ['', null, undefined, 'no-es-fecha']) {
    assert.equal(localDateOnly(value), '');
  }
});
