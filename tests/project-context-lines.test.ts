import './support/spanishI18n';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  MAX_REQUIREMENTS,
  REQUIREMENT_BLOCKS,
  groupRequirements,
  isBlockActive,
  mergeContextLines,
  normalizeContextLine,
  parseContextLines,
  pendingRuleSuggestions,
  splitRuleTitle,
  toggleBlock,
} from '../src/components/about/projectContextLines';

const block = (id: string) => REQUIREMENT_BLOCKS.find(item => item.id === id)!;

test('normalizeContextLine collapses whitespace and line breaks', () => {
  assert.equal(normalizeContextLine('  uno \n dos\t\ttres  '), 'uno dos tres');
});

test('parseContextLines strips bullets and numbering and handles CRLF', () => {
  const text = '- Uno\r\n* Dos\r\n• Tres\r\n1. Cuatro\r\n2) Cinco\r\n\r\n   \r\nSeis';
  assert.deepEqual(parseContextLines(text), ['Uno', 'Dos', 'Tres', 'Cuatro', 'Cinco', 'Seis']);
});

test('parseContextLines keeps legitimate prefixes and numbers', () => {
  assert.deepEqual(
    parseContextLines('Módulo A - Altas\n5 intentos fallidos bloquean\n1.5 segundos de espera\n-sin espacio'),
    ['Módulo A - Altas', '5 intentos fallidos bloquean', '1.5 segundos de espera', '-sin espacio'],
  );
});

test('mergeContextLines appends without duplicating (case and spacing insensitive)', () => {
  const result = mergeContextLines(['Login'], ['  login ', 'Registro', 'registro', 'Reportes']);
  assert.deepEqual(result.lines, ['Login', 'Registro', 'Reportes']);
  assert.equal(result.added, 2);
  assert.equal(result.duplicates, 2);
  assert.equal(result.overflow, 0);
});

test('mergeContextLines respects maxItems and reports overflow', () => {
  const result = mergeContextLines(['a', 'b'], ['c', 'd', 'e', 'a'], 3);
  assert.deepEqual(result.lines, ['a', 'b', 'c']);
  assert.equal(result.added, 1);
  assert.equal(result.duplicates, 1);
  assert.equal(result.overflow, 2);
});

test('catalog has the ten expected blocks', () => {
  assert.equal(REQUIREMENT_BLOCKS.length, 10);
  assert.equal(new Set(REQUIREMENT_BLOCKS.map(item => item.id)).size, 10);
});

test('toggleBlock adds and removes the requirement', () => {
  const auth = block('auth');
  const on = toggleBlock(auth, ['Otro']);
  assert.deepEqual(on, ['Otro', auth.requirement]);
  assert.equal(isBlockActive(auth, on), true);
  assert.deepEqual(toggleBlock(auth, on), ['Otro']);
  assert.equal(isBlockActive(auth, ['  ' + auth.requirement.toUpperCase() + ' ']), true);
});

test('toggleBlock does not exceed MAX_REQUIREMENTS', () => {
  const full = Array.from({ length: MAX_REQUIREMENTS }, (_, index) => `Req ${index}`);
  assert.deepEqual(toggleBlock(block('audit'), full), full);
});

test('pendingRuleSuggestions lists rules of active blocks not yet present', () => {
  const auth = block('auth');
  const reports = block('reports');
  assert.deepEqual(pendingRuleSuggestions([reports.requirement], []), []);
  const pending = pendingRuleSuggestions([auth.requirement, reports.requirement], [auth.rules[0].toUpperCase()]);
  assert.deepEqual(pending, [{ blockId: 'auth', blockLabel: 'Autenticación', rule: auth.rules[1] }]);
});

test('rules round-trip through join and split keeps the list', () => {
  const rules = ['Norma uno: algo', 'Norma dos - otra', '5 intentos máximos'];
  assert.deepEqual(rules.join('\n').split('\n'), rules);
});

test('groupRequirements separates common blocks from specific ones keeping order', () => {
  const auth = block('auth').requirement;
  const search = block('search').requirement;
  const grouped = groupRequirements(['Algo propio', search, 'Otro propio', auth]);
  assert.deepEqual(grouped.common, [
    { blockId: 'search', blockLabel: block('search').label, text: search },
    { blockId: 'auth', blockLabel: block('auth').label, text: auth },
  ]);
  assert.deepEqual(grouped.specific, ['Algo propio', 'Otro propio']);
});

test('groupRequirements matches ignoring case and extra spaces, keeping stored text', () => {
  const stored = `  ${block('reports').requirement.toUpperCase().replace(/ /g, '  ')} `;
  const grouped = groupRequirements([stored]);
  assert.equal(grouped.common.length, 1);
  assert.equal(grouped.common[0].blockId, 'reports');
  assert.equal(grouped.common[0].text, stored);
  assert.deepEqual(grouped.specific, []);
});

test('groupRequirements without common blocks or without input', () => {
  assert.deepEqual(groupRequirements(['A', 'B']), { common: [], specific: ['A', 'B'] });
  assert.deepEqual(groupRequirements([]), { common: [], specific: [] });
});

test('splitRuleTitle splits "Título: detalle"', () => {
  assert.deepEqual(splitRuleTitle('Permisos: cada usuario ve lo que su rol permite'), {
    title: 'Permisos',
    detail: 'cada usuario ve lo que su rol permite',
  });
});

test('splitRuleTitle leaves rules without title untouched', () => {
  assert.deepEqual(splitRuleTitle('Solo texto sin título'), { title: null, detail: 'Solo texto sin título' });
});

test('splitRuleTitle rejects titles that are too long or too short', () => {
  const long = `${'a'.repeat(61)}: detalle`;
  assert.deepEqual(splitRuleTitle(long), { title: null, detail: long });
  assert.deepEqual(splitRuleTitle('ab: detalle'), { title: null, detail: 'ab: detalle' });
});

test('splitRuleTitle rejects titles ending with a period or with line breaks', () => {
  assert.equal(splitRuleTitle('Es una frase. otra: detalle').title, 'Es una frase. otra');
  assert.equal(splitRuleTitle('Termina en punto.: detalle').title, null);
  assert.equal(splitRuleTitle('Linea uno\nlinea dos: detalle').title, null);
});

test('splitRuleTitle does not split URLs, times or colons without a space', () => {
  for (const text of ['https://ejemplo.com/ruta', 'Reunión a las 10:30 en la oficina', 'Regla:sin espacio detalle']) {
    assert.deepEqual(splitRuleTitle(text), { title: null, detail: text });
  }
});

test('splitRuleTitle needs a non-empty detail', () => {
  assert.deepEqual(splitRuleTitle('Título: '), { title: null, detail: 'Título: ' });
});
