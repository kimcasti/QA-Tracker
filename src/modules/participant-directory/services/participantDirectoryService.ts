import { Http } from '../../../config/http';
import { createDocument, deleteDocument, listDocuments, relation } from '../../shared/services/strapi';
import type { ParticipantDirectoryMembersResponse } from '../types/api';
import type { ExternalParticipantRecord, ParticipantDirectoryMember } from '../types/model';

export async function getParticipantDirectoryMembers(
  organizationDocumentId?: string,
): Promise<ParticipantDirectoryMember[]> {
  const response = await Http.get<ParticipantDirectoryMembersResponse>(
    '/api/participant-directory/members',
    typeof organizationDocumentId === 'string' && organizationDocumentId
      ? { params: { organization: organizationDocumentId } }
      : undefined,
  );
  return response.data?.data || [];
}

/** Solo los miembros con cuenta que tienen acceso al proyecto (sin contactos externos). */
export async function getProjectDirectoryMembers(projectId: string): Promise<ParticipantDirectoryMember[]> {
  const response = await Http.get<ParticipantDirectoryMembersResponse>(
    '/api/participant-directory/members',
    { params: { projectId } },
  );
  return response.data?.data || [];
}

export async function createExternalParticipant(input: {
  name: string;
  role?: string;
  email?: string;
  organizationDocumentId?: string;
  sourceProjectDocumentId?: string;
}) {
  return createDocument('/api/external-participants', {
    name: input.name.trim(),
    role: input.role?.trim() || '',
    email: input.email?.trim() || null,
    organization: relation(input.organizationDocumentId),
    sourceProject: relation(input.sourceProjectDocumentId),
  });
}

export async function getExternalParticipants(sourceProjectDocumentId?: string) {
  const documents = await listDocuments<ExternalParticipantRecord>('/api/external-participants', undefined, { paginateAll: false });

  return sourceProjectDocumentId
    ? documents.filter(
        participant => participant.sourceProject?.documentId === sourceProjectDocumentId,
      )
    : documents;
}

export async function removeExternalParticipant(documentId: string) {
  await deleteDocument('/api/external-participants', documentId);
}
