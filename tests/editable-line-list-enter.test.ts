import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

// No hay DOM en las pruebas unitarias: se protege por texto que Enter en el campo
// de requisitos añade la línea sin dejar que el formulario se envíe (H-14).
const source = readFileSync(
  new URL('../src/components/about/EditableLineList.tsx', import.meta.url),
  'utf8',
);

test('Enter in the add field is handled and stops the default form submit before adding the line', () => {
  const handler = source.match(/const handleAddKeyDown = [\s\S]*?\n  };/)?.[0] ?? '';
  assert.match(handler, /event\.key !== 'Enter'/);
  assert.match(handler, /isComposing/);
  const preventAt = handler.indexOf('event.preventDefault()');
  const addAt = handler.indexOf('handleAdd()');
  assert.ok(preventAt >= 0 && addAt > preventAt, 'preventDefault must run before handleAdd');
});

test('the add field is wired to the Enter handler', () => {
  assert.match(source, /onKeyDown=\{handleAddKeyDown\}/);
});

test('Enter in an existing line does not submit the form either', () => {
  const block = source.match(/onKeyDown=\{event => \{[\s\S]*?\}\}/)?.[0] ?? '';
  assert.match(block, /event\.preventDefault\(\)/);
});
