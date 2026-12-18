import { useQuery } from '@tanstack/react-query';
import { getParticipantDirectoryMembers } from '../services/participantDirectoryService';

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
