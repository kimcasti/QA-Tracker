import assert from 'node:assert/strict';
import { test } from 'node:test';
import './support/useLocale';
import { aiEvidenceParagraph, appendEvidenceInterpretation } from '../src/utils/aiEvidence';

test('formats screen names and routes while keeping model HTML as literal text', () => {
  const paragraph = aiEvidenceParagraph('Permaneció en **Login** (`/login`). <img src=x onerror=alert(1)>');
  assert.equal(paragraph.type, 'paragraph');
  assert.deepEqual(paragraph.content?.[1], { type: 'text', text: 'Login', marks: [{ type: 'bold' }] });
  assert.deepEqual(paragraph.content?.[3], { type: 'text', text: '/login', marks: [{ type: 'code' }] });
  assert.ok(paragraph.content?.every(node => node.type === 'text'));
  assert.ok(paragraph.content?.at(-1)?.text?.includes('<img'));
});

test('appends the interpretation at the end and leaves existing notes and images untouched', () => {
  const first = { type: 'image', attrs: { src: 'data:image/png;base64,test', alt: 'captura' } };
  const second = { type: 'image', attrs: { src: 'https://example.test/evidence.png' } };
  const list = { type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Paso 1' }] }] }] };
  const original = { type: 'paragraph', content: [{ type: 'text', text: 'Error original' }, first] };
  const document = { type: 'doc', content: [original, list, second, { type: 'paragraph' }] };
  const snapshot = JSON.stringify(document);
  const result = appendEvidenceInterpretation(document, 'La prueba falló.\n\nSegundo párrafo.\nOtra línea.');
  assert.deepEqual(result.content?.slice(0, 3), [original, list, second]);
  assert.deepEqual(result.content?.[3], { type: 'paragraph', content: [{ type: 'text', text: 'Interpretación con IA', marks: [{ type: 'bold' }] }] });
  assert.deepEqual(result.content?.[4], aiEvidenceParagraph('La prueba falló.'));
  assert.deepEqual(result.content?.[5].content?.map(node => node.type), ['text', 'hardBreak', 'text']);
  assert.equal(result.content?.length, 6);
  assert.equal(JSON.stringify(document), snapshot, 'does not mutate the input');
});

test('empty notes leave no empty paragraphs before the interpretation', () => {
  const result = appendEvidenceInterpretation({ type: 'doc', content: [{ type: 'paragraph' }] }, 'Solo esto.');
  assert.equal(result.content?.length, 2);
  assert.equal(result.content?.[0].content?.[0].text, 'Interpretación con IA');
  assert.deepEqual(appendEvidenceInterpretation({ type: 'doc' }, 'Solo esto.').content?.length, 2);
});
