import test from 'node:test';
import assert from 'node:assert/strict';
import {
  APPLICATION_TYPE_OPTIONS,
  applicationTypeLabel,
  isAiOutputStale,
  isApplicationType,
  projectContextFingerprint,
} from '../src/components/about/projectAiContext';

const base = {
  name: 'Biblioteca',
  description: 'Préstamos internos',
  purpose: 'Registrar devoluciones',
  coreRequirements: ['Buscar libro', 'Registrar préstamo'],
  businessRules: 'Solo libros disponibles',
  applicationType: 'web' as const,
};

test('fingerprint has a valid format and is stable', () => {
  const hash = projectContextFingerprint(base);
  assert.match(hash, /^[a-f0-9]{8,64}$/);
  assert.equal(projectContextFingerprint({ ...base }), hash);
});

test('fingerprint ignores surrounding whitespace, empty requirements and key order', () => {
  const hash = projectContextFingerprint(base);
  const reordered = {
    applicationType: 'web' as const,
    businessRules: '  Solo libros disponibles ',
    coreRequirements: ['  Buscar libro', '', 'Registrar préstamo  ', '   '],
    purpose: ' Registrar devoluciones',
    description: 'Préstamos internos  ',
    name: ' Biblioteca ',
  };
  assert.equal(projectContextFingerprint(reordered), hash);
});

test('undefined is equivalent to an empty value', () => {
  const empty = { name: 'X', description: '', purpose: '', coreRequirements: [], businessRules: '', applicationType: '' as const };
  const missing = { name: 'X', description: undefined, purpose: undefined, coreRequirements: undefined, businessRules: undefined, applicationType: undefined };
  assert.equal(projectContextFingerprint(missing as never), projectContextFingerprint(empty));
});

test('fingerprint changes when any of the six fields changes', () => {
  const hash = projectContextFingerprint(base);
  const variants = [
    { ...base, name: 'Otra' },
    { ...base, description: 'Otra descripción' },
    { ...base, purpose: 'Otro objetivo' },
    { ...base, coreRequirements: ['Buscar libro', 'Registrar préstamo', 'Extra'] },
    { ...base, businessRules: 'Otra norma' },
    { ...base, applicationType: 'mobile' as const },
    { ...base, applicationType: undefined },
    { ...base, coreRequirements: ['Registrar préstamo', 'Buscar libro'] },
    { ...base, coreRequirements: ['Buscar libro'] },
  ];
  for (const variant of variants) {
    assert.notEqual(projectContextFingerprint(variant), hash, JSON.stringify(variant));
  }
});

test('isAiOutputStale only flags a saved, different fingerprint', () => {
  const hash = projectContextFingerprint(base);
  assert.equal(isAiOutputStale('', base), false);
  assert.equal(isAiOutputStale(undefined, base), false);
  assert.equal(isAiOutputStale(hash, base), false);
  assert.equal(isAiOutputStale(hash, { ...base, purpose: 'Cambió' }), true);
});

test('isApplicationType and labels', () => {
  for (const option of APPLICATION_TYPE_OPTIONS) {
    assert.equal(isApplicationType(option.value), true);
    assert.equal(applicationTypeLabel(option.value), option.label);
  }
  assert.equal(APPLICATION_TYPE_OPTIONS.length, 5);
  assert.equal(isApplicationType(''), false);
  assert.equal(isApplicationType('tablet'), false);
  assert.equal(isApplicationType(null), false);
  assert.equal(isApplicationType(undefined), false);
  assert.equal(applicationTypeLabel(undefined), '');
});

test('fingerprint of a project without a design system is the historical value', () => {
  // Hash calculado con el código anterior a incluir la librería: los proyectos sin librería no deben quedar «desactualizados».
  assert.equal(projectContextFingerprint(base), '77b68b9c');
  assert.equal(projectContextFingerprint({ ...base, designSystem: null }), '77b68b9c');
  assert.equal(projectContextFingerprint({ ...base, designSystem: undefined }), '77b68b9c');
});

test('fingerprint changes when a design system is defined or changed, and ignores irrelevant noise', () => {
  const hash = projectContextFingerprint(base);
  const antd = { library: 'antd' as const, version: '5.x', customLibrary: null };
  const withAntd = projectContextFingerprint({ ...base, designSystem: antd });
  assert.notEqual(withAntd, hash);
  assert.equal(projectContextFingerprint({ ...base, designSystem: { ...antd } }), withAntd);
  assert.notEqual(projectContextFingerprint({ ...base, designSystem: { ...antd, version: '6.x' } }), withAntd);
  assert.notEqual(projectContextFingerprint({ ...base, designSystem: { library: 'mui', version: '5.x', customLibrary: null } }), withAntd);
  assert.equal(isAiOutputStale(hash, { ...base, designSystem: antd }), true);
  assert.equal(isAiOutputStale(withAntd, { ...base, designSystem: antd }), false);
});
