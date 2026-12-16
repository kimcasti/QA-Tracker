// Campos de la sesión UAT pública que usa la pantalla interna. Nunca incluye tokenHash.
export const publicUatSessionDetailFields = [
  'status',
  'expiresAt',
  'activatedAt',
  'completedAt',
  'revokedAt',
  'lastAccessedAt',
  'allowResultEditing',
  'allowEvidenceUpload',
  'allowCommentEditing',
  'completionLocked',
  'participantNameSnapshot',
  'participantEmailSnapshot',
] as const;

/**
 * Parámetros de consulta para abrir una ejecución. Se usa la forma de objeto de `populate`
 * porque no se puede combinar con la forma de lista (`populate[0]=project`).
 */
export function buildTestRunDetailParams() {
  const params: Record<string, string> = {
    'populate[project]': 'true',
    'populate[sprint]': 'true',
  };

  publicUatSessionDetailFields.forEach((field, index) => {
    params[`populate[publicUatSession][fields][${index}]`] = field;
  });

  return params;
}

type ParticipantLike = { documentId?: string | null; name: string; email?: string | null; role?: string };

/** Participante de la sesión: relación si viene poblada y, si no, los campos `participant*Snapshot`. */
export function resolvePublicUatParticipant(session: {
  participant?: ParticipantLike | null;
  externalParticipant?: ParticipantLike | null;
  participantNameSnapshot?: string | null;
  participantEmailSnapshot?: string | null;
}): ParticipantLike | null {
  const snapshotName = session.participantNameSnapshot?.trim();
  return (
    session.participant ||
    session.externalParticipant ||
    (snapshotName ? { name: snapshotName, email: session.participantEmailSnapshot || null } : null)
  );
}
