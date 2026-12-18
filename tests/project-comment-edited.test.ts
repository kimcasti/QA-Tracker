import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isCommentEdited } from '../src/modules/project-comments/utils/isCommentEdited';

test('fijar un comentario no lo marca como editado', () => {
  // updatedAt cambia al fijar, pero editedAt no.
  assert.equal(isCommentEdited({ editedAt: null }), false);
});

test('APIs antiguas sin editedAt no muestran «editado»', () => {
  assert.equal(isCommentEdited({}), false);
});

test('solo con editedAt informado se muestra «editado»', () => {
  assert.equal(isCommentEdited({ editedAt: '2026-12-17T10:00:00.000Z' }), true);
});
