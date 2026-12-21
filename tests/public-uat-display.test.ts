import './support/useLocale';
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatPublicDate,
  labelPublicUatSessionStatus,
} from '../src/modules/test-runs/utils/publicUatDisplay';

test('una fecha sin hora se muestra como el mismo día de calendario', () => {
  assert.equal(formatPublicDate('2026-12-16'), '16/12/2026');
  assert.equal(formatPublicDate('2026-01-05'), '05/01/2026');
});

test('una fecha sin hora no cambia de día según la zona horaria del equipo', () => {
  const original = process.env.TZ;
  try {
    for (const zone of ['America/Bogota', 'UTC', 'Pacific/Auckland']) {
      process.env.TZ = zone;
      assert.equal(formatPublicDate('2026-12-16'), '16/12/2026', zone);
    }
  } finally {
    if (original === undefined) delete process.env.TZ;
    else process.env.TZ = original;
  }
});

test('una fecha con hora se formatea en la zona indicada (America/Bogota)', () => {
  // 03:00 UTC es las 22:00 del día anterior en Colombia.
  const formatted = formatPublicDate('2026-12-17T03:00:00.000Z', 'No disponible', 'America/Bogota');
  assert.match(formatted, /16\/12\/(20)?26/);
});

test('valores vacíos o inválidos devuelven el texto de reserva', () => {
  assert.equal(formatPublicDate(undefined), 'No disponible');
  assert.equal(formatPublicDate(''), 'No disponible');
  assert.equal(formatPublicDate('2026-02-31'), 'No disponible');
  assert.equal(formatPublicDate('no es fecha', 'Sin fecha'), 'Sin fecha');
});

test('el estado de la sesión se traduce', () => {
  assert.equal(labelPublicUatSessionStatus('active'), 'Activa');
  assert.equal(labelPublicUatSessionStatus('completed'), 'Completada');
  assert.equal(labelPublicUatSessionStatus('expired'), 'Expirada');
  assert.equal(labelPublicUatSessionStatus('revoked'), 'Revocada');
  assert.equal(labelPublicUatSessionStatus('draft'), 'Borrador');
  assert.equal(labelPublicUatSessionStatus(undefined), 'Sin estado');
});
