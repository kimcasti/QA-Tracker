import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BULK_CLEAR_DELIVERY_UNIT,
  buildBulkDeliveryUnitUpdate,
} from '../src/modules/functionalities/utils/bulkDeliveryUnit';

test('no selection leaves the delivery unit untouched (no key)', () => {
  assert.deepEqual(buildBulkDeliveryUnitUpdate(undefined), {});
  assert.deepEqual(buildBulkDeliveryUnitUpdate(null), {});
  assert.deepEqual(buildBulkDeliveryUnitUpdate(''), {});
  assert.equal('deliveryUnitId' in buildBulkDeliveryUnitUpdate(undefined), false);
});

test('a unit id assigns it', () => {
  assert.deepEqual(buildBulkDeliveryUnitUpdate('unit-1'), { deliveryUnitId: 'unit-1' });
});

test('clearing overrides the existing unit so the service sends deliveryUnit: null', () => {
  const update = buildBulkDeliveryUnitUpdate(BULK_CLEAR_DELIVERY_UNIT);
  assert.equal('deliveryUnitId' in update, true);
  const merged = { deliveryUnitId: 'unit-1', deliveryUnitName: 'Fase 1', ...update };
  assert.equal(merged.deliveryUnitId, undefined);
  assert.equal(merged.deliveryUnitName, undefined);
  // Mismo criterio que functionalitiesService: falsy -> null.
  assert.equal(merged.deliveryUnitId ? 'relation' : null, null);
});
