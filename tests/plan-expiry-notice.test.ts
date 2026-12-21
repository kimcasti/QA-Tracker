import './support/spanishI18n';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  describePlanExpiryWhen,
  formatPlanExpiryDate,
  formatPlanExpiryTag,
  getPlanExpiryDaysLeft,
  resolvePlanExpiryNotice,
} from '../src/modules/plans/utils/planExpiry';

// 16/12/2026 a media tarde, hora local.
const now = new Date(2026, 11, 16, 15, 30);
const active = { plan: 'growth', planStatus: 'active', now } as const;

test('faltan de 0 a 7 días de calendario: por vencer', () => {
  assert.equal(resolvePlanExpiryNotice({ ...active, planExpiresAt: '2026-12-23' }), 'expiring'); // 7
  assert.equal(resolvePlanExpiryNotice({ ...active, planExpiresAt: '2026-12-16' }), 'expiring'); // 0
  assert.equal(resolvePlanExpiryNotice({ ...active, planExpiresAt: '2026-12-17' }), 'expiring'); // 1
});

test('8 días o más: sin aviso', () => {
  assert.equal(resolvePlanExpiryNotice({ ...active, planExpiresAt: '2026-12-24' }), 'none');
});

test('ayer o antes: vencido', () => {
  assert.equal(resolvePlanExpiryNotice({ ...active, planExpiresAt: '2026-12-15' }), 'expired'); // -1
  assert.equal(resolvePlanExpiryNotice({ ...active, planExpiresAt: '2026-01-01' }), 'expired');
});

test('cuentan los días de calendario, no las horas', () => {
  // Vence hoy a primera hora aunque ya pasó: sigue siendo «hoy».
  const earlyToday = new Date(2026, 11, 16, 0, 5).toISOString();
  assert.equal(resolvePlanExpiryNotice({ ...active, planExpiresAt: earlyToday }), 'expiring');
  // Mañana a las 00:05 sigue faltando un día aunque falten menos de 24 horas.
  const lateNow = new Date(2026, 11, 16, 23, 59);
  assert.equal(getPlanExpiryDaysLeft(new Date(2026, 11, 17, 0, 5).toISOString(), lateNow), 1);
});

test('solo planes de pago con estado activo', () => {
  const planExpiresAt = '2026-12-20';
  assert.equal(resolvePlanExpiryNotice({ ...active, plan: 'enterprise', planExpiresAt }), 'expiring');
  assert.equal(resolvePlanExpiryNotice({ ...active, plan: 'starter', planExpiresAt }), 'none');
  assert.equal(resolvePlanExpiryNotice({ ...active, plan: undefined, planExpiresAt }), 'none');
  assert.equal(resolvePlanExpiryNotice({ ...active, planStatus: 'past_due', planExpiresAt }), 'none');
  assert.equal(resolvePlanExpiryNotice({ ...active, planStatus: 'canceled', planExpiresAt }), 'none');
  assert.equal(
    resolvePlanExpiryNotice({ ...active, plan: 'starter', planExpiresAt: '2026-01-01' }),
    'none',
  );
});

test('sin fecha o con fecha inválida: sin aviso', () => {
  assert.equal(resolvePlanExpiryNotice({ ...active, planExpiresAt: null }), 'none');
  assert.equal(resolvePlanExpiryNotice({ ...active, planExpiresAt: undefined }), 'none');
  assert.equal(resolvePlanExpiryNotice({ ...active, planExpiresAt: '' }), 'none');
  assert.equal(resolvePlanExpiryNotice({ ...active, planExpiresAt: 'no es fecha' }), 'none');
});

test('días restantes y textos', () => {
  assert.equal(getPlanExpiryDaysLeft('2026-12-19', now), 3);
  assert.equal(getPlanExpiryDaysLeft('2026-12-10', now), -6);
  assert.equal(getPlanExpiryDaysLeft(null, now), null);
  assert.equal(formatPlanExpiryDate('2026-12-23'), '23/12/2026');
  assert.equal(formatPlanExpiryDate('x'), null);

  assert.equal(describePlanExpiryWhen(0, '16/12/2026'), 'vence hoy');
  assert.equal(describePlanExpiryWhen(1, '17/12/2026'), 'vence mañana');
  assert.equal(describePlanExpiryWhen(7, '23/12/2026'), 'vence el 23/12/2026');

  assert.equal(formatPlanExpiryTag(3, '19/12/2026'), 'Vence en 3 días');
  assert.equal(formatPlanExpiryTag(0, '16/12/2026'), 'Vence hoy');
  assert.equal(formatPlanExpiryTag(-1, '15/12/2026'), 'Vencido el 15/12/2026');
});
