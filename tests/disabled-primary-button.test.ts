import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { qaPalette } from '../src/theme/palette';

const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');

const rgb = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const mix = (a: string, pa: number, b: string) => rgb(a).map((v, i) => (v * pa + rgb(b)[i] * (100 - pa)) / 100);
const channel = (v: number) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const luminance = ([r, g, b]: number[]) => 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
const contrast = (x: number[], y: number[]) => {
  const [hi, lo] = [luminance(x), luminance(y)].sort((m, n) => n - m);
  return (hi + 0.05) / (lo + 0.05);
};

test('el botón primario desactivado tiene regla propia, antes de la de qa-public', () => {
  const disabledRule = css.indexOf('.ant-btn-primary:disabled,');
  assert.ok(disabledRule > 0);
  assert.ok(css.indexOf('.ant-btn-primary.ant-btn-disabled') > 0);
  assert.ok(disabledRule < css.indexOf('.qa-public .ant-btn-primary {'));
  assert.ok(/\.ant-btn-primary\.ant-btn-disabled:hover/.test(css), 'el hover no debe devolver el degradado');
});

test('el texto del botón desactivado llega a 4,5:1 sobre su fondo (mezclas de la regla)', () => {
  assert.ok(css.includes('color-mix(in srgb, var(--color-qa-border) 55%, white)'));
  assert.ok(css.includes('color-mix(in srgb, var(--color-qa-secondary) 70%, var(--color-qa-text))'));
  const background = mix(qaPalette.border, 55, '#FFFFFF');
  const text = mix(qaPalette.secondary, 70, qaPalette.text);
  assert.ok(contrast(text, background) >= 4.5, `contraste ${contrast(text, background)}`);
});
