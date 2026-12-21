import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  formatAmountWithCurrencyCode,
  normalizeCurrencyCode,
  resolveDeliveryUnitCurrency,
} from '../src/modules/project-proposals/utils/currency';
import { formatCurrency } from '../src/modules/project-proposals/utils/billingPhases';
import { setTestLanguage } from './support/useLocale';

const proposals = [
  { documentId: 'p-main', id: '1', isPrimary: true, currency: 'cop' },
  { documentId: 'p-usd', id: '2', isPrimary: false, currency: ' usd ' },
  { documentId: 'p-bad', id: '3', isPrimary: false, currency: 'pesos!!' },
];

test('a unit takes the currency of its associated proposal, normalized', () => {
  assert.equal(resolveDeliveryUnitCurrency('p-usd', proposals), 'USD');
  assert.equal(resolveDeliveryUnitCurrency('p-main', proposals), 'COP');
});

test('a unit without proposal uses the primary proposal currency', () => {
  assert.equal(resolveDeliveryUnitCurrency(undefined, proposals), 'COP');
  assert.equal(resolveDeliveryUnitCurrency('does-not-exist', proposals), 'COP');
});

test('an invalid proposal currency falls back to the primary one, then to USD', () => {
  assert.equal(resolveDeliveryUnitCurrency('p-bad', proposals), 'COP');
  assert.equal(resolveDeliveryUnitCurrency('p-bad', [proposals[2]]), 'USD');
  assert.equal(resolveDeliveryUnitCurrency(undefined, []), 'USD');
  assert.equal(resolveDeliveryUnitCurrency(undefined, undefined), 'USD');
});

test('normalizeCurrencyCode accepts only three letters', () => {
  assert.equal(normalizeCurrencyCode(' eur '), 'EUR');
  for (const bad of ['', 'US', 'DOLLAR', 'U$D', '123', null, undefined, 5]) {
    assert.equal(normalizeCurrencyCode(bad), undefined);
  }
});

test('amounts show the currency code with es-CO formatting and never throw', () => {
  setTestLanguage('es');
  assert.equal(formatAmountWithCurrencyCode(1200000, 'COP'), 'COP 1.200.000');
  assert.match(formatAmountWithCurrencyCode(1500.5, 'usd'), /^USD 1\.500,5/);
  assert.match(formatAmountWithCurrencyCode(10, 'zz!'), /^USD /);
  assert.match(formatAmountWithCurrencyCode(10, undefined), /^USD /);
});

test('formatCurrency tolerates malformed currency codes', () => {
  setTestLanguage('es');
  assert.doesNotThrow(() => formatCurrency(1000, 'not a currency'));
  assert.doesNotThrow(() => formatCurrency(1000, ''));
  assert.match(formatCurrency(1000, 'not a currency'), /1\.000/);
  assert.equal(formatCurrency(undefined), '$0');
});
