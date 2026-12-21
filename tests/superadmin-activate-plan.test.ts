import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import dayjs from 'dayjs';
import {
  buildOrganizationFormValues,
  planSatisfiesRequest,
} from '../src/modules/superadmin/utils/organizationForm';
import type { SuperadminOrganizationSummary } from '../src/modules/superadmin/types/model';
import { localeFiles } from './support/i18nFiles';

const organization = {
  documentId: 'org-1',
  name: 'Organización de prueba',
  slug: 'organizacion-de-prueba',
  status: 'active',
  plan: 'starter',
  planStatus: 'past_due',
  planExpiresAt: '2026-01-15T10:00:00.000Z',
  gracePeriodEndsAt: '2026-01-22T10:00:00.000Z',
  aiLimit: 5,
  exportLimitMonthly: null,
  contactNumber: '+57 300 000 0000',
  billingNotes: 'nota',
} as SuperadminOrganizationSummary;

test('sin overrides devuelve los valores de la organización', () => {
  const values = buildOrganizationFormValues(organization);
  assert.equal(values.plan, 'starter');
  assert.equal(values.status, 'active');
  assert.equal(values.planStatus, 'past_due');
  assert.equal(values.planExpiresAt?.toISOString(), '2026-01-15T10:00:00.000Z');
  assert.equal(values.gracePeriodEndsAt?.toISOString(), '2026-01-22T10:00:00.000Z');
  assert.equal(values.aiLimit, 5);
  assert.equal(values.exportLimitMonthly, null);
  assert.equal(values.contactNumber, '+57 300 000 0000');
  assert.equal(values.paymentMethod, null);
  assert.equal(values.externalReference, '');
  assert.equal(buildOrganizationFormValues(organization, null).plan, 'starter');
});

test('con overrides gana el override', () => {
  const planExpiresAt = dayjs('2026-03-01T00:00:00.000Z');
  const gracePeriodEndsAt = planExpiresAt.add(7, 'day');
  const values = buildOrganizationFormValues(organization, {
    plan: 'growth',
    status: 'active',
    planStatus: 'active',
    planExpiresAt,
    gracePeriodEndsAt,
    paymentMethod: 'nequi',
    externalReference: 'recibo 001',
  });
  assert.equal(values.plan, 'growth');
  assert.equal(values.planStatus, 'active');
  assert.equal(values.planExpiresAt, planExpiresAt);
  assert.equal(values.gracePeriodEndsAt, gracePeriodEndsAt);
  assert.equal(values.paymentMethod, 'nequi');
  assert.equal(values.externalReference, 'recibo 001');
  assert.equal(values.aiLimit, 5, 'lo que no se sobrescribe sigue siendo de la organización');
});

test('un override explícito null vacía la fecha', () => {
  assert.equal(buildOrganizationFormValues(organization, { planExpiresAt: null }).planExpiresAt, null);
});

test('planSatisfiesRequest compara el orden starter < growth < enterprise', () => {
  assert.equal(planSatisfiesRequest('growth', 'growth'), true);
  assert.equal(planSatisfiesRequest('enterprise', 'growth'), true);
  assert.equal(planSatisfiesRequest('enterprise', 'enterprise'), true);
  assert.equal(planSatisfiesRequest('starter', 'growth'), false);
  assert.equal(planSatisfiesRequest('growth', 'enterprise'), false);
});

test('planSatisfiesRequest es falso con valores desconocidos', () => {
  assert.equal(planSatisfiesRequest('premium', 'growth'), false);
  assert.equal(planSatisfiesRequest('growth', 'premium'), false);
  assert.equal(planSatisfiesRequest(undefined, 'growth'), false);
  assert.equal(planSatisfiesRequest('growth', null), false);
  assert.equal(planSatisfiesRequest('toString', 'starter'), false);
});

test('SuperadminView solo completa la solicitud si el plan guardado la cubre', () => {
  const source = readFileSync(new URL('../src/components/SuperadminView.tsx', import.meta.url), 'utf8');
  assert.equal(source.split("status: 'fulfilled'").length - 1, 1, "un único envío de status: 'fulfilled'");
  const fulfilledAt = source.indexOf("status: 'fulfilled'");
  const guardAt = source.lastIndexOf('!planSatisfiesRequest(savedPlan', fulfilledAt);
  const elseAt = source.indexOf('} else if (billingRequestActivationContext) {', guardAt);
  assert.ok(guardAt > -1 && elseAt > guardAt && elseAt < fulfilledAt, 'el envío está en la rama que ya comprobó el plan');
  // El texto vive en el JSON de la zona `admin`; la vista solo usa su clave.
  const guidedTitle = localeFiles('es').admin['admin.superadmin.guidedTitle'];
  assert.ok(!guidedTitle.includes('Activacion guiada'));
  assert.equal(guidedTitle, 'Activación guiada desde una solicitud comercial');
  assert.ok(source.includes("t('admin.superadmin.guidedTitle')"));
  assert.ok(source.includes('BILLING_REQUEST_PLAN_NOT_APPLIED'));
});
