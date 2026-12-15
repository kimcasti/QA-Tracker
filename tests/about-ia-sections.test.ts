import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  DEFAULT_IA_SECTIONS,
  IA_SECTIONS_STORAGE_KEY,
  parseIaSections,
  serializeIaSections,
} from '../src/components/about/iaSections';

test('the storage key is the documented one', () => {
  assert.equal(IA_SECTIONS_STORAGE_KEY, 'qa-tracker:about-ia-sections');
});

test('default: insights open, sketches and wireframes collapsed', () => {
  assert.deepEqual(DEFAULT_IA_SECTIONS, { insights: true, sketches: false, wireframes: false });
});

test('parseIaSections returns the defaults without a value', () => {
  assert.deepEqual(parseIaSections(null), DEFAULT_IA_SECTIONS);
  assert.deepEqual(parseIaSections(undefined), DEFAULT_IA_SECTIONS);
  assert.deepEqual(parseIaSections(''), DEFAULT_IA_SECTIONS);
});

test('parseIaSections returns the defaults for invalid JSON or non-objects', () => {
  assert.deepEqual(parseIaSections('{no es json'), DEFAULT_IA_SECTIONS);
  assert.deepEqual(parseIaSections('null'), DEFAULT_IA_SECTIONS);
  assert.deepEqual(parseIaSections('[true,true,true]'), DEFAULT_IA_SECTIONS);
  assert.deepEqual(parseIaSections('"insights"'), DEFAULT_IA_SECTIONS);
  assert.deepEqual(parseIaSections('42'), DEFAULT_IA_SECTIONS);
});

test('parseIaSections keeps valid keys and falls back per key for invalid ones', () => {
  assert.deepEqual(
    parseIaSections('{"insights":false,"sketches":true,"wireframes":"si"}'),
    { insights: false, sketches: true, wireframes: false },
  );
  assert.deepEqual(parseIaSections('{"sketches":true}'), {
    insights: true,
    sketches: true,
    wireframes: false,
  });
});

test('parseIaSections ignores unknown keys and does not return the shared defaults object', () => {
  const parsed = parseIaSections('{"otra":true}');
  assert.deepEqual(parsed, DEFAULT_IA_SECTIONS);
  parsed.insights = false;
  assert.equal(DEFAULT_IA_SECTIONS.insights, true);
});

test('serializeIaSections round-trips through parseIaSections', () => {
  const state = { insights: false, sketches: true, wireframes: true };
  assert.deepEqual(parseIaSections(serializeIaSections(state)), state);
  assert.deepEqual(JSON.parse(serializeIaSections(state)), state);
});
