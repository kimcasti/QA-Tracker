import './support/spanishI18n';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  getDeliveryUnitProgressPercent,
  getDeliveryUnitStatusMismatch,
} from '../src/modules/delivery-units/utils/statusMismatch';
import { DeliveryUnitStatus } from '../src/types';

test('completed unit with partial progress warns with the percentage', () => {
  assert.equal(
    getDeliveryUnitStatusMismatch(DeliveryUnitStatus.COMPLETED, 60, 5),
    'La unidad está marcada como Completada, pero solo el 60 % de sus funcionalidades está completado.',
  );
  assert.equal(getDeliveryUnitStatusMismatch(DeliveryUnitStatus.COMPLETED, 100, 5), null);
});

test('planned unit with progress warns; planned at 0 does not', () => {
  assert.equal(
    getDeliveryUnitStatusMismatch(DeliveryUnitStatus.PLANNED, 40, 5),
    'La unidad sigue como Planeada, pero ya tiene un 40 % de funcionalidades completadas.',
  );
  assert.equal(getDeliveryUnitStatusMismatch(DeliveryUnitStatus.PLANNED, 0, 5), null);
});

test('fully completed functionalities suggest completing a planned or in-progress unit', () => {
  const message =
    'Todas sus funcionalidades están completadas; puedes marcar la unidad como Completada.';
  assert.equal(getDeliveryUnitStatusMismatch(DeliveryUnitStatus.IN_PROGRESS, 100, 3), message);
  assert.equal(getDeliveryUnitStatusMismatch(DeliveryUnitStatus.PLANNED, 100, 3), message);
  assert.equal(getDeliveryUnitStatusMismatch(DeliveryUnitStatus.COMPLETED, 100, 3), null);
});

test('in progress with partial progress, paused, cancelled and empty units give no warning', () => {
  assert.equal(getDeliveryUnitStatusMismatch(DeliveryUnitStatus.IN_PROGRESS, 50, 4), null);
  assert.equal(getDeliveryUnitStatusMismatch(DeliveryUnitStatus.PAUSED, 100, 4), null);
  assert.equal(getDeliveryUnitStatusMismatch(DeliveryUnitStatus.CANCELLED, 0, 4), null);
  assert.equal(getDeliveryUnitStatusMismatch(DeliveryUnitStatus.COMPLETED, 0, 0), null);
  assert.equal(getDeliveryUnitStatusMismatch(DeliveryUnitStatus.PLANNED, 100, 0), null);
});

test('progress percent rounds and handles empty units', () => {
  assert.equal(getDeliveryUnitProgressPercent(1, 3), 33);
  assert.equal(getDeliveryUnitProgressPercent(0, 0), 0);
});
