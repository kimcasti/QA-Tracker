import assert from 'node:assert/strict';
import './support/spanishI18n';
import { test } from 'node:test';
import {
  buildCandidateAnalysisConfirmation,
  decideCandidateAnalysisAction,
} from '../src/utils/qaStrategyAiAction';

const base = { hasProject: true, visibleCount: 4, canUseAi: true, hasResult: false, isLoading: false };

test('sin resultado previo pide confirmación antes de consultar', () => {
  assert.equal(decideCandidateAnalysisAction(base), 'confirm');
});

test('con resultado previo lo abre sin volver a consultar, aunque el plan esté agotado', () => {
  assert.equal(decideCandidateAnalysisAction({ ...base, hasResult: true }), 'open-result');
  assert.equal(decideCandidateAnalysisAction({ ...base, hasResult: true, canUseAi: false }), 'open-result');
});

test('bloquea por plan o consultas agotadas', () => {
  assert.equal(decideCandidateAnalysisAction({ ...base, canUseAi: false }), 'blocked-by-plan');
});

test('sin funcionalidades visibles o sin proyecto no consulta', () => {
  assert.equal(decideCandidateAnalysisAction({ ...base, visibleCount: 0 }), 'no-functionalities');
  assert.equal(decideCandidateAnalysisAction({ ...base, hasProject: false }), 'no-project');
});

test('ignora clics mientras hay una consulta en curso', () => {
  assert.equal(decideCandidateAnalysisAction({ ...base, isLoading: true }), 'busy');
});

test('el texto de confirmación indica una consulta y las funcionalidades visibles', () => {
  assert.equal(
    buildCandidateAnalysisConfirmation(12),
    'Se usará 1 consulta de IA de tu plan para analizar las 12 funcionalidades visibles.',
  );
  assert.match(buildCandidateAnalysisConfirmation(1), /la funcionalidad visible\.$/);
});
