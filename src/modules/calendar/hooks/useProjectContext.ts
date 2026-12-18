import { useQuery } from '@tanstack/react-query';
import { findProjectContext } from '../../workspace/services/workspaceService';

/** Ids reales (documentId) del proyecto y de su organización, a partir de su clave. */
export function useProjectContext(projectId?: string) {
  return useQuery({
    queryKey: ['project-context', projectId],
    queryFn: () => findProjectContext(projectId as string),
    enabled: Boolean(projectId),
    staleTime: 1000 * 60 * 5,
  });
}
