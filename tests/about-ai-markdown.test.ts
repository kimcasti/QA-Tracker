import test from 'node:test';
import assert from 'node:assert/strict';
import { parseAiDetailBlocks, stripAiInlineMarkdown, tokenizeAiInline } from '../src/components/about/aiMarkdown';

test('una línea de solo ---, *** o ___ separa bloques y no se pinta como texto', () => {
  for (const separator of ['---', '***', '___', '- - -', '-----']) {
    const blocks = parseAiDetailBlocks(`Primero\n${separator}\nSegundo`);
    assert.deepEqual(blocks, [
      { type: 'paragraph', content: 'Primero' },
      { type: 'paragraph', content: 'Segundo' },
    ]);
  }
});

test('el separador corta una lista y no entra como elemento', () => {
  const blocks = parseAiDetailBlocks('- uno\n- dos\n---\n- tres');
  assert.deepEqual(blocks, [
    { type: 'list', items: ['uno', 'dos'] },
    { type: 'list', items: ['tres'] },
  ]);
});

test('guiones y asteriscos con texto siguen siendo listas', () => {
  assert.deepEqual(parseAiDetailBlocks('* uno\n- dos'), [{ type: 'list', items: ['uno', 'dos'] }]);
});

test('*x* y _x_ son cursiva y **x** sigue siendo negrita', () => {
  assert.deepEqual(tokenizeAiInline('Un *riesgo* y _otro_ con **fuerza**'), [
    { type: 'text', content: 'Un ' },
    { type: 'italic', content: 'riesgo' },
    { type: 'text', content: ' y ' },
    { type: 'italic', content: 'otro' },
    { type: 'text', content: ' con ' },
    { type: 'bold', content: 'fuerza' },
  ]);
});

test('no toca multiplicaciones, nombres con guion bajo ni marcadores sueltos', () => {
  for (const text of ['2 * 3 * 4', 'usa nombre_de_variable aquí', 'a*b*c', 'snake_case_name y otro_valor', 'un * suelto', 'dos ** sueltos']) {
    assert.deepEqual(tokenizeAiInline(text), [{ type: 'text', content: text }], text);
  }
});

test('stripAiInlineMarkdown quita negrita, cursiva y código y deja el resto igual', () => {
  assert.equal(stripAiInlineMarkdown('**A** y *b* y _c_ y `d`'), 'A y b y c y d');
  assert.equal(stripAiInlineMarkdown('2 * 3 con nombre_de_variable'), '2 * 3 con nombre_de_variable');
});

test('el título de una sección con cursiva queda sin marcadores', () => {
  const [heading] = parseAiDetailBlocks('## Resumen *ejecutivo*');
  assert.equal(heading.type, 'heading');
  assert.equal(stripAiInlineMarkdown((heading as { content: string }).content), 'Resumen ejecutivo');
});
