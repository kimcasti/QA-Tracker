import { useQuery } from '@tanstack/react-query';
import { getParticipantDirectoryMembers, getProjectDirectoryMembers } from '../services/participantDirectoryService';

export function useParticipantDirectoryMembers(enabled = true, organizationDocumentId?: string) {
  return useQuery({
    // Con organización la clave es propia, pero empieza igual para que las invalidaciones por prefijo sigan valiendo.
    queryKey: organizationDocumentId
      ? ['participant-directory-members', organizationDocumentId]
      : ['participant-directory-members'],
    queryFn: () => getParticipantDirectoryMembers(organizationDocumentId),
    enabled,
    staleTime: 1000 * 60 * 5,
  });
}

/** Miembros con cuenta con acceso a un proyecto (pestaña «Acceso» de Developer y Designer). */
export function useProjectDirectoryMembers(projectDocumentId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: ['participant-directory-members', 'project', projectDocumentId],
    queryFn: () => getProjectDirectoryMembers(projectDocumentId as string),
    enabled: enabled && Boolean(projectDocumentId),
    staleTime: 1000 * 60 * 5,
  });
}
