import test from 'node:test';
import assert from 'node:assert/strict';
import { countActiveMembers } from '../src/modules/organization-team/utils/teamCapacity';

test('countActiveMembers: sin datos del equipo devuelve null', () => {
  assert.equal(countActiveMembers(undefined), null);
});

test('countActiveMembers: solo cuenta los activos', () => {
  const members = [{ status: 'active' }, { status: 'invited' }, { status: 'disabled' }, { status: 'active' }];
  assert.equal(countActiveMembers(members), 2);
});

test('countActiveMembers: lista vacía devuelve 0', () => {
  assert.equal(countActiveMembers([]), 0);
});
