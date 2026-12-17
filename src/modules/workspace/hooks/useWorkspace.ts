import { useQuery } from '@tanstack/react-query';
import { getWorkspace, WORKSPACE_CACHE_TTL_MS } from '../services/workspaceService';

export function useWorkspace() {
  return useQuery({
    queryKey: ['workspace'],
    queryFn: getWorkspace,
    staleTime: WORKSPACE_CACHE_TTL_MS,
    // Así se ve un cambio de plan hecho en otra sesión al volver a la pestaña.
    refetchOnWindowFocus: true,
  });
}
