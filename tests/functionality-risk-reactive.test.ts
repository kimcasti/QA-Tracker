import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { ImpactLevel, ProbabilityLevel, RiskLevel } from '../src/types';
import { calculateRiskLevel } from '../src/modules/functionalities/utils/riskMatrix';

test('the calculated risk changes when impact or probability change', () => {
  assert.equal(calculateRiskLevel(ImpactLevel.LOW, ProbabilityLevel.LOW), RiskLevel.LOW);
  assert.equal(calculateRiskLevel(ImpactLevel.HIGH, ProbabilityLevel.HIGH), RiskLevel.HIGH);
});

test('the functionality form subscribes to impact and probability', () => {
  const source = readFileSync('src/components/FunctionalityList.tsx', 'utf8');
  const start = source.indexOf('planning.fn.form.calculatedRisk');
  const block = source.slice(start - 200, start + 900);
  assert.match(block, /dependencies=\{\['impactLevel', 'probabilityLevel'\]\}/);
  assert.equal(/form\.getFieldValue\('(impactLevel|probabilityLevel)'\)/.test(block), false);
});
