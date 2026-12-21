import './support/spanishI18n';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { formatPhaseCount } from '../src/modules/project-proposals/utils/billingPhases';

const read = (path: string) => readFileSync(path, 'utf8');

test('«Acerca de» y el modal del proyecto ya no muestran ni envían fases de facturación', () => {
  const about = read('src/components/AboutView.tsx');
  const modal = read('src/components/about/ProjectEditModal.tsx');
  assert.doesNotMatch(about, /Servicios y Facturacion/);
  assert.doesNotMatch(about, /serviceBillingPhases/);
  assert.doesNotMatch(modal, /serviceBillingPhases/);
});

test('el modal de propuesta guarda las fases del formulario con la moneda de la propuesta', () => {
  const manager = read('src/modules/project-proposals/components/ProjectProposalManager.tsx');
  assert.match(manager, /serviceBillingPhases: normalizeProjectServiceBillingPhases\(values\.serviceBillingPhases\)/);
  assert.match(manager, /<BillingPhasesEditor currency=\{watchedCurrency\}/);
  assert.match(manager, /Form\.useWatch\('currency', form\)/);
});

test('la columna «Fases» usa singular, plural y «Sin fases»', () => {
  assert.equal(formatPhaseCount(0), 'Sin fases');
  assert.equal(formatPhaseCount(1), '1 fase');
  assert.equal(formatPhaseCount(2), '2 fases');
});
