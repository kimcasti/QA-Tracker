import './support/spanishI18n';
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildVersionSummary, clip, joinScreenNames, summaryText } from '../src/components/about/sketch/versionSummary';

const base = { createdAt: '2026-12-18T13:15:43.000Z', timeZone: 'UTC' };

test('joinScreenNames: 1, 2, 3 y 4 nombres', () => {
  assert.equal(joinScreenNames([]), '');
  assert.equal(joinScreenNames(['A']), 'A');
  assert.equal(joinScreenNames(['A', 'B']), 'A y B');
  assert.equal(joinScreenNames(['A', 'B', 'C']), 'A, B y C');
  assert.equal(joinScreenNames(['A', 'B', 'C', 'D']), 'A, B, C y D');
});

test('joinScreenNames: 20 pantallas, todas, sin «y N más»', () => {
  const titles = Array.from({ length: 20 }, (_, i) => `P${i + 1}`);
  const text = joinScreenNames(titles);
  assert.equal(text, `${titles.slice(0, 19).join(', ')} y P20`);
  assert.ok(!text.includes('más'));
});

test('singular y plural de pantallas', () => {
  assert.match(summaryText(buildVersionSummary({ ...base, screenTitles: ['Inicio'] })), /^Esta versión tiene 1 pantalla: Inicio\./);
  assert.match(summaryText(buildVersionSummary({ ...base, screenTitles: ['A', 'B'] })), /^Esta versión tiene 2 pantallas: A y B\./);
});

test('sin ampliación ni librería: «Se generó…» y nada más', () => {
  const text = summaryText(buildVersionSummary({ ...base, screenTitles: ['A'] }));
  assert.equal(text, 'Esta versión tiene 1 pantalla: A. Se generó el 18/12/2026 a las 13:15.');
});

test('con ampliación de una pantalla y librería', () => {
  const text = summaryText(buildVersionSummary({ ...base, screenTitles: ['A', 'B', 'C', 'D', 'E', 'F', 'G'], addedTitles: ['Portal Público Extendido'], libraryLabel: 'Ant Design 5.x' }));
  assert.equal(text, 'Esta versión tiene 7 pantallas: A, B, C, D, E, F y G. Se añadió 1 pantalla nueva: Portal Público Extendido. Se creó el 18/12/2026 a las 13:15. Usa la librería Ant Design 5.x.');
});

test('con ampliación de varias pantallas, plural y todos los nombres', () => {
  const two = summaryText(buildVersionSummary({ ...base, screenTitles: ['A', 'B', 'C'], addedTitles: ['B', 'C'] }));
  assert.equal(two, 'Esta versión tiene 3 pantallas: A, B y C. Se añadieron 2 pantallas nuevas: B y C. Se creó el 18/12/2026 a las 13:15.');
  const six = summaryText(buildVersionSummary({ ...base, screenTitles: ['A', 'B', 'C', 'D', 'E', 'F', 'G'], addedTitles: ['B', 'C', 'D', 'E', 'F', 'G'] }));
  assert.ok(six.includes('Se añadieron 6 pantallas nuevas: B, C, D, E, F y G.'));
});

test('addedTitles vacío equivale a sin ampliación', () => {
  assert.ok(summaryText(buildVersionSummary({ ...base, screenTitles: ['A'], addedTitles: [] })).includes('Se generó'));
});

test('clip recorta a 80 caracteres con puntos suspensivos', () => {
  assert.equal(clip('corto', 80), 'corto');
  assert.equal(clip('a'.repeat(80), 80).length, 80);
  assert.equal(clip('a'.repeat(200), 80), `${'a'.repeat(79)}…`);
  assert.equal(clip('  dos   espacios ', 80), 'dos espacios');
});

test('fecha no válida no rompe la frase', () => {
  assert.equal(summaryText(buildVersionSummary({ screenTitles: ['A'], createdAt: 'no-es-fecha' })), 'Esta versión tiene 1 pantalla: A.');
});

test('ayuda de bocetos: desplegada por defecto, recuerda el plegado y tolera fallos de almacenamiento', async () => {
  const { readSketchHelpOpen, writeSketchHelpOpen, SKETCH_HELP_STORAGE_KEY } = await import('../src/components/about/sketch/helpStorage');
  const store = new Map<string, string>();
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const define = (value: unknown) => Object.defineProperty(globalThis, 'localStorage', { configurable: true, value });
  try {
    define({ getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
    assert.equal(readSketchHelpOpen(), true);
    writeSketchHelpOpen(false);
    assert.equal(store.get(SKETCH_HELP_STORAGE_KEY), '0');
    assert.equal(readSketchHelpOpen(), false);
    writeSketchHelpOpen(true);
    assert.equal(readSketchHelpOpen(), true);
    define({ getItem: () => { throw new Error('bloqueado'); }, setItem: () => { throw new Error('bloqueado'); } });
    assert.equal(readSketchHelpOpen(), true);
    assert.doesNotThrow(() => writeSketchHelpOpen(false));
  } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original); else delete (globalThis as { localStorage?: unknown }).localStorage;
  }
});
