import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { qaPalette } from '../src/theme/palette';

const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');

function cssToken(name: string) {
  const match = css.match(new RegExp(`--color-qa-${name}:\\s*(#[0-9a-fA-F]{3,8})\\s*;`));
  assert.ok(match, `--color-qa-${name} must be declared in src/index.css`);
  return match[1].toLowerCase();
}

const expected: Array<[string, string]> = [
  ['primary', qaPalette.primary],
  ['primary-hover', qaPalette.primaryHover],
  ['primary-deep', qaPalette.primaryActive],
  ['accent', qaPalette.accent],
  ['accent-soft', qaPalette.accentSoft],
  ['secondary', qaPalette.secondary],
  ['text', qaPalette.text],
  ['muted', qaPalette.textMuted],
  ['bg', qaPalette.background],
  ['card', qaPalette.card],
  ['border', qaPalette.border],
  ['success', qaPalette.functionalityStatus.completed],
  ['warning', qaPalette.functionalityStatus.inProgress],
  ['danger', qaPalette.functionalityStatus.failed],
];

test('Tailwind brand tokens stay in sync with qaPalette', () => {
  for (const [token, value] of expected) {
    assert.equal(cssToken(token), value.toLowerCase(), `--color-qa-${token} differs from qaPalette`);
  }
});
