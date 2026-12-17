/** Un comentario está editado solo si la API informa `editedAt`; fijarlo no cuenta. */
export function isCommentEdited(comment: { editedAt?: string | null }): boolean {
  return Boolean(comment.editedAt);
}
