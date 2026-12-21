import './support/spanishI18n';
import test from 'node:test';
import assert from 'node:assert/strict';
import { compactFlowSummary, formatWireframeScreenTitle } from '../src/components/about/wireframePresentation';

test('legacy ASCII flow is replaced by a short readable explanation, not shown as a diagram', () => {
  const summary = compactFlowSummary('```\n[Escena 1: Login]\n  │\n  ▼\n[Escena 2: Menú Principal]\n```');
  assert.ok(summary && summary.length <= 360);
  assert.doesNotMatch(summary, /```|Escena|[│▼]/);
  assert.match(summary, /inicia sesión/);
  assert.match(summary, /revisa/);
});

test('short domain explanation is preserved and whitespace normalized', () => {
  assert.equal(compactFlowSummary('  Consultar préstamos.\nRevisar la solicitud y confirmar.  '), 'Consultar préstamos. Revisar la solicitud y confirmar.');
});

test('long explanation is bounded without exposing a raw brief or markdown', () => {
  const summary = compactFlowSummary('**Consultar solicitudes.** ' + 'Revisar los datos del registro antes de continuar. '.repeat(30));
  assert.ok(summary && summary.length <= 360);
  assert.doesNotMatch(summary, /\*\*/);
  assert.match(summary, /^Consultar solicitudes\./);
});

test('absent summaries do not invent an explanation for historical results', () => {
  assert.equal(compactFlowSummary(undefined), undefined);
  assert.equal(compactFlowSummary('   '), undefined);
});

test('screen title gets its step number when it has no ordinal of its own', () => {
  assert.equal(formatWireframeScreenTitle(0, 'Login'), '1. Login');
  assert.equal(formatWireframeScreenTitle(0, '404 No encontrado'), '1. 404 No encontrado');
  assert.equal(formatWireframeScreenTitle(0, '2024 resumen'), '1. 2024 resumen');
  assert.equal(formatWireframeScreenTitle(2, '   Inicio'), '3. Inicio');
});

test('screen title that already has its own ordinal is kept as is, even out of order', () => {
  assert.equal(formatWireframeScreenTitle(0, '1. Inicio de Sesión - ER'), '1. Inicio de Sesión - ER');
  assert.equal(formatWireframeScreenTitle(0, '2. Solicitud de Cuenta'), '2. Solicitud de Cuenta');
  assert.equal(formatWireframeScreenTitle(0, '2) Menú'), '2) Menú');
  assert.equal(formatWireframeScreenTitle(0, '12. Algo'), '12. Algo');
  assert.equal(formatWireframeScreenTitle(0, '   1. Inicio  '), '1. Inicio');
});

test('empty or blank screen title does not fail', () => {
  assert.equal(formatWireframeScreenTitle(0, ''), '1.');
  assert.equal(formatWireframeScreenTitle(1, '   '), '2.');
});
