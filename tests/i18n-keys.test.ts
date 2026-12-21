import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { createInstance } from 'i18next';
import { localeFiles, mergedLocale } from './support/i18nFiles';
import { mergeLocaleModules } from '../src/i18n/resources';
import {
  ENUM_LABEL_KEYS,
  labelEnvironment,
  labelExecutionStatus,
  labelPriority,
  labelRisk,
  labelTestResult,
  labelTestStatus,
} from '../src/i18n/labels';
import { Environment, ExecutionStatus, Priority, RiskLevel, TestResult, TestStatus } from '../src/types';

const LANGS = ['es', 'en'] as const;
const PLURAL_SUFFIX = /_(zero|one|two|few|many|other)$/;
const baseKey = (key: string) => key.replace(PLURAL_SUFFIX, '');
const variables = (text: string) => new Set([...text.matchAll(/\{\{\s*([\w.]+)\s*\}\}/g)].map(m => m[1]));

const es = localeFiles('es');
const en = localeFiles('en');

function baseKeys(messages: Record<string, string>) {
  return new Set(Object.keys(messages).map(baseKey));
}

test('cada zona existe en es y en con las mismas claves (sin contar sufijos de plural)', () => {
  assert.deepEqual(Object.keys(es), Object.keys(en), 'Los archivos de es y en deben coincidir');
  for (const file of Object.keys(es)) {
    assert.deepEqual([...baseKeys(es[file])].sort(), [...baseKeys(en[file])].sort(), `${file}.json: claves distintas entre es y en`);
  }
});

test('los plurales traen al menos _other en cada idioma', () => {
  for (const lang of LANGS) {
    for (const [file, messages] of Object.entries(localeFiles(lang))) {
      for (const key of Object.keys(messages)) {
        if (!PLURAL_SUFFIX.test(key)) continue;
        assert.ok(`${baseKey(key)}_other` in messages, `${lang}/${file}.json: "${key}" sin _other`);
      }
    }
  }
});

test('ninguna clave se repite entre archivos de una misma lengua', () => {
  for (const lang of LANGS) {
    const modules = Object.fromEntries(
      Object.entries(localeFiles(lang)).map(([file, content]) => [`./locales/${lang}/${file}.json`, content]),
    );
    const { duplicates } = mergeLocaleModules(modules);
    assert.deepEqual(duplicates, [], `Claves repetidas en ${lang}`);
  }
});

test('ningún valor está vacío', () => {
  for (const lang of LANGS) {
    for (const [file, messages] of Object.entries(localeFiles(lang))) {
      for (const [key, value] of Object.entries(messages)) {
        assert.equal(typeof value, 'string', `${lang}/${file}.json: ${key}`);
        assert.ok(value.trim().length > 0, `${lang}/${file}.json: "${key}" vacío`);
      }
    }
  }
});

test('las variables {{x}} coinciden entre es y en', () => {
  const merge = (messages: Record<string, string>) => {
    const out: Record<string, Set<string>> = {};
    for (const [key, value] of Object.entries(messages)) {
      const set = (out[baseKey(key)] ??= new Set());
      variables(value).forEach(v => set.add(v));
    }
    return out;
  };
  const a = merge(mergedLocale('es'));
  const b = merge(mergedLocale('en'));
  for (const key of Object.keys(a)) {
    assert.deepEqual([...(a[key] ?? [])].sort(), [...(b[key] ?? [])].sort(), `Variables distintas en "${key}"`);
  }
});

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return walk(path);
    return /\.(ts|tsx)$/.test(entry.name) && !/\.d\.ts$/.test(entry.name) ? [path] : [];
  });
}

test('las claves literales usadas en el código existen en es', () => {
  const messages = mergedLocale('es');
  const known = new Set(Object.keys(messages).flatMap(key => [key, baseKey(key)]));
  const root = fileURLToPath(new URL('../src', import.meta.url));
  const pattern = /(?<![\w$])(?:i18n\.)?(?:t|tr)\(\s*(['"])([A-Za-z][\w-]*(?:\.[\w-]+)+)\1/g;
  const missing: string[] = [];
  for (const file of walk(root)) {
    const source = readFileSync(file, 'utf8');
    for (const match of source.matchAll(pattern)) {
      if (!known.has(match[2])) missing.push(`${relative(root, file)}: ${match[2]}`);
    }
  }
  assert.deepEqual(missing, [], 'Claves que no existen en es');
});

test('cada valor de las enumeraciones con etiqueta tiene texto en es y en', async () => {
  const resources = Object.fromEntries(LANGS.map(lang => [lang, { translation: mergedLocale(lang) }]));
  const i18n = createInstance();
  await i18n.init({ resources, lng: 'es', fallbackLng: false, interpolation: { escapeValue: false } });
  assert.ok(ENUM_LABEL_KEYS.length > 0);
  for (const { name, enumObject, keys } of ENUM_LABEL_KEYS) {
    for (const value of Object.values(enumObject)) {
      const key = keys[value];
      assert.ok(key, `${name}: "${value}" sin clave de etiqueta`);
      for (const lng of LANGS) {
        assert.ok(i18n.exists(key, { lng }), `${name}: falta ${key} en ${lng}`);
      }
    }
  }
});

test('los enums con etiqueta antigua también tienen texto en es y en', async () => {
  const resources = Object.fromEntries(LANGS.map(lang => [lang, { translation: mergedLocale(lang) }]));
  const i18n = createInstance();
  await i18n.init({ resources, lng: 'es', fallbackLng: false, interpolation: { escapeValue: false } });
  const cases: Array<[string, string[], (value: string, t: typeof i18n.t) => string]> = [
    ['TestStatus', Object.values(TestStatus), labelTestStatus],
    ['Priority', Object.values(Priority), labelPriority],
    ['RiskLevel', Object.values(RiskLevel), labelRisk],
    ['TestResult', Object.values(TestResult), labelTestResult],
    ['ExecutionStatus', Object.values(ExecutionStatus), labelExecutionStatus],
    ['Environment', Object.values(Environment), labelEnvironment],
  ];
  for (const [name, values, label] of cases) {
    for (const value of values) {
      for (const lng of LANGS) {
        const text = label(value, i18n.getFixedT(lng));
        assert.ok(text && !/^[a-z_]+\.[a-z_]+$/.test(text), `${name}: "${value}" sin texto en ${lng}`);
      }
    }
  }
});
