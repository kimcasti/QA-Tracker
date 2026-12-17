import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Project } from '../../../types';
import {
  archiveProject,
  getProjects,
  saveProject,
  unarchiveProject,
} from '../services/projectsService';

export function useProjects() {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ['projects'],
    queryFn: getProjects,
    refetchOnWindowFocus: true,
  });

  // Guardar, archivar y recuperar cambian la lista y el cupo del plan (viene en el workspace).
  const refreshWorkspace = () => {
    queryClient.invalidateQueries({ queryKey: ['projects'] });
    queryClient.invalidateQueries({ queryKey: ['workspace'] });
  };

  const saveMutation = useMutation({
    mutationFn: (project: Project) => saveProject(project),
    onSuccess: refreshWorkspace,
  });

  const archiveMutation = useMutation({
    mutationFn: (projectId: string) => archiveProject(projectId),
    onSettled: refreshWorkspace,
  });

  const unarchiveMutation = useMutation({
    mutationFn: (projectId: string) => unarchiveProject(projectId),
    onSettled: refreshWorkspace,
  });

  return {
    ...query,
    save: saveMutation.mutateAsync,
    archive: archiveMutation.mutateAsync,
    unarchive: unarchiveMutation.mutateAsync,
    isSaving: saveMutation.isPending,
    isArchiving: archiveMutation.isPending,
    isUnarchiving: unarchiveMutation.isPending,
  };
}
