import { useQuery } from '@tanstack/react-query';
import { getParticipantDirectoryMembers, getProjectDirectoryMembers } from '../services/participantDirectoryService';

export function useParticipantDirectoryMembers(enabled = true) {
  return useQuery({
    queryKey: ['participant-directory-members'],
    queryFn: getParticipantDirectoryMembers,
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
