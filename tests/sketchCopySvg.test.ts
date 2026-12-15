import test from 'node:test';
import assert from 'node:assert/strict';
import { copySvgText } from '../src/components/about/sketch/copySvg';

test('copySvgText copia el texto exacto y devuelve true', async () => {
  let written = '';
  assert.equal(await copySvgText('<svg a="1"/>', { writeText: async (t: string) => { written = t; } }), true);
  assert.equal(written, '<svg a="1"/>');
});

test('copySvgText devuelve false si writeText rechaza', async () => {
  assert.equal(await copySvgText('x', { writeText: async () => { throw new Error('denied'); } }), false);
});

test('copySvgText devuelve false si no hay portapapeles', async () => {
  assert.equal(await copySvgText('x'), false);
});
