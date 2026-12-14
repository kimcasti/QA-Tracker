import test from 'node:test';
import assert from 'node:assert/strict';
import { compactFlowSummary } from '../src/components/about/wireframePresentation';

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
