import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Project } from '../../../types';
import type { DesignSystem } from '../../../services/designSystem';
import {
  archiveProject,
  getProjects,
  saveProject,
  saveProjectContext,
  saveProjectDesignSystem,
  saveWireframeBrief,
  type ProjectContextFields,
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

  // Solo el brief y su hash, para quien no puede editar el proyecto entero (Designer).
  const saveBriefMutation = useMutation({
    mutationFn: (input: { documentId: string; brief: string; hash: string }) =>
      saveWireframeBrief(input.documentId, input.brief, input.hash),
    onSuccess: refreshWorkspace,
  });

  // Solo el sistema de diseño, para quien no puede editar el proyecto entero (Designer).
  const saveDesignSystemMutation = useMutation({
    mutationFn: (input: { documentId: string; designSystem: DesignSystem | null }) =>
      saveProjectDesignSystem(input.documentId, input.designSystem),
    onSuccess: refreshWorkspace,
  });

  // Solo el contexto del proyecto, para quien no puede editar el proyecto entero (Designer).
  const saveContextMutation = useMutation({
    mutationFn: (input: { documentId: string; fields: ProjectContextFields }) =>
      saveProjectContext(input.documentId, input.fields),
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
    saveBrief: saveBriefMutation.mutateAsync,
    saveDesignSystem: saveDesignSystemMutation.mutateAsync,
    saveContext: saveContextMutation.mutateAsync,
    archive: archiveMutation.mutateAsync,
    unarchive: unarchiveMutation.mutateAsync,
    isSaving: saveMutation.isPending,
    isSavingContext: saveContextMutation.isPending,
    isArchiving: archiveMutation.isPending,
    isUnarchiving: unarchiveMutation.isPending,
  };
}
