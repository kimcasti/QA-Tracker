import test from 'node:test';
import assert from 'node:assert/strict';
import { buildProjectUpgradeWhatsAppMessage } from '../src/modules/projects/utils/projectUpgrade';

const base = {
  organizationName: 'Org',
  currentCount: 5,
  limit: 5,
  upgradePriceMonthlyUsd: 5,
  messageVariant: 'user-capacity' as const,
};

test('starter a growth nombra ambos planes y el precio', () => {
  const text = buildProjectUpgradeWhatsAppMessage({ ...base, currentPlan: 'starter', requestedPlan: 'growth' });
  assert.match(text, /del plan Starter al plan Growth de \$5\/mes/);
  assert.match(text, /límite de 5 usuarios del plan Starter/);
});

test('starter a enterprise no lleva precio', () => {
  const text = buildProjectUpgradeWhatsAppMessage({ ...base, currentPlan: 'starter', requestedPlan: 'enterprise' });
  assert.match(text, /del plan Starter al plan Enterprise\./);
  assert.equal(text.includes('/mes'), false);
});

test('growth a enterprise no menciona Starter', () => {
  const text = buildProjectUpgradeWhatsAppMessage({
    ...base,
    limit: 25,
    currentPlan: 'growth',
    requestedPlan: 'enterprise',
  });
  assert.match(text, /del plan Growth al plan Enterprise\./);
  assert.match(text, /límite de 25 usuarios del plan Growth/);
  assert.equal(text.includes('Starter'), false);
});

test('las otras variantes no cambian', () => {
  assert.match(
    buildProjectUpgradeWhatsAppMessage({ ...base, messageVariant: 'project-capacity' }),
    /límite de 5 proyectos del plan Starter/,
  );
});
