import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  ABOUT_TAB_KEYS,
  countEnvironmentAccounts,
  DEFAULT_ABOUT_TAB,
  resolveAboutTab,
  type AboutTabKey,
} from '../src/components/about/aboutTabs';

const withoutAccounts: AboutTabKey[] = ['contexto', 'ia', 'acceso'];

test('the default tab is contexto and is the first key', () => {
  assert.equal(DEFAULT_ABOUT_TAB, 'contexto');
  assert.equal(ABOUT_TAB_KEYS[0], 'contexto');
});

test('resolveAboutTab returns every available key', () => {
  for (const key of ABOUT_TAB_KEYS) {
    assert.equal(resolveAboutTab(key, ABOUT_TAB_KEYS), key);
  }
});

test('resolveAboutTab falls back to contexto without a value', () => {
  assert.equal(resolveAboutTab(null, ABOUT_TAB_KEYS), 'contexto');
  assert.equal(resolveAboutTab(undefined, ABOUT_TAB_KEYS), 'contexto');
  assert.equal(resolveAboutTab('', ABOUT_TAB_KEYS), 'contexto');
});

test('resolveAboutTab falls back to contexto for unknown values', () => {
  assert.equal(resolveAboutTab('nada', ABOUT_TAB_KEYS), 'contexto');
  assert.equal(resolveAboutTab('IA', ABOUT_TAB_KEYS), 'contexto');
  assert.equal(resolveAboutTab('__proto__', ABOUT_TAB_KEYS), 'contexto');
});

test('resolveAboutTab falls back to contexto for a tab that is not available', () => {
  assert.equal(resolveAboutTab('cuentas', withoutAccounts), 'contexto');
  assert.equal(resolveAboutTab('acceso', withoutAccounts), 'acceso');
});

test('countEnvironmentAccounts counts only accounts of project environments', () => {
  const environments = [{ id: 'env-a' }, { id: 'env-b' }];
  const accounts = [
    { environmentId: 'env-a' },
    { environmentId: 'env-a' },
    { environmentId: 'env-b' },
    { environmentId: 'env-ajeno' },
  ];
  assert.equal(countEnvironmentAccounts(accounts, environments), 3);
});

test('countEnvironmentAccounts returns 0 without data', () => {
  assert.equal(countEnvironmentAccounts(undefined, [{ id: 'env-a' }]), 0);
  assert.equal(countEnvironmentAccounts([], [{ id: 'env-a' }]), 0);
  assert.equal(countEnvironmentAccounts([{ environmentId: 'env-a' }], []), 0);
  assert.equal(countEnvironmentAccounts([{ environmentId: 'env-a' }], undefined), 0);
});
