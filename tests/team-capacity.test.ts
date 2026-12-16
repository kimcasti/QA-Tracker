import test from 'node:test';
import assert from 'node:assert/strict';
import { computeTeamCapacity } from '../src/modules/organization-team/utils/teamCapacity';

test('4 de 5 usuarios: todavía hay lugar', () => {
  const capacity = computeTeamCapacity({ activeMembers: 4, pendingInvitations: 0, limit: 5, plan: 'starter' });
  assert.deepEqual(capacity, { occupied: 4, limit: 5, isFull: false });
});

test('5 de 5 contando invitaciones pendientes: equipo completo', () => {
  const capacity = computeTeamCapacity({ activeMembers: 3, pendingInvitations: 2, limit: 5, plan: 'starter' });
  assert.deepEqual(capacity, { occupied: 5, limit: 5, isFull: true });
});

test('sin límite o con Enterprise nunca está completo', () => {
  assert.equal(computeTeamCapacity({ activeMembers: 50, pendingInvitations: 5, limit: null, plan: 'growth' }).isFull, false);
  assert.equal(computeTeamCapacity({ activeMembers: 50, pendingInvitations: 5, plan: 'growth' }).isFull, false);
  assert.equal(computeTeamCapacity({ activeMembers: 50, pendingInvitations: 5, limit: 5, plan: 'enterprise' }).isFull, false);
});

test('pasarse del límite también cuenta como completo', () => {
  assert.equal(computeTeamCapacity({ activeMembers: 6, pendingInvitations: 1, limit: 5, plan: 'starter' }).isFull, true);
});
