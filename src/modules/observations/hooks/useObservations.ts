import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { findProjectContext } from '../../workspace/services/workspaceService';
import {
  deleteObservation,
  getObservation,
  getObservationSource,
  listObservations,
  rotateObservationSource,
  updateObservationSource,
  updateObservationStatus,
} from '../services/observationsService';
import type { ObservationSourceChange, ObservationStatus, ObservationStatusChange } from '../types/model';

/** Resuelve el documentId del proyecto a partir de su clave (`Project.id`). */
export function useObservationProjectDocumentId(projectKey?: string) {
  const query = useQuery({
    queryKey: ['observation-project-document', projectKey],
    queryFn: async () => (await findProjectContext(projectKey as string))?.documentId ?? null,
    enabled: Boolean(projectKey),
    staleTime: 5 * 60 * 1000,
  });
  return { projectDocumentId: query.data ?? undefined, isResolving: query.isLoading, resolveError: query.error };
}

export interface ObservationFilters {
  search: string;
  status?: ObservationStatus;
  page: number;
  pageSize: number;
}

export function useObservations(projectDocumentId: string | undefined, filters: ObservationFilters) {
  const { search, status, page, pageSize } = filters;
  return useQuery({
    queryKey: ['observations', projectDocumentId, { search, status, page, pageSize }],
    queryFn: () =>
      listObservations({ projectDocumentId: projectDocumentId as string, search, status, page, pageSize }),
    enabled: Boolean(projectDocumentId),
    placeholderData: keepPreviousData,
  });
}

export function useObservationDetail(documentId?: string | null) {
  return useQuery({
    queryKey: ['observation', documentId],
    queryFn: () => getObservation(documentId as string),
    enabled: Boolean(documentId),
  });
}

export function useUpdateObservationStatus(projectDocumentId?: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ documentId, ...change }: ObservationStatusChange & { documentId: string }) =>
      updateObservationStatus(documentId, change),
    onSuccess: async (_data, variables) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['observations', projectDocumentId] }),
        queryClient.invalidateQueries({ queryKey: ['observation', variables.documentId] }),
      ]);
    },
  });
}

export function useDeleteObservation(projectDocumentId?: string) {
  const queryClient = useQueryClient();
  const mutation = useMutation({ mutationFn: (documentId: string) => deleteObservation(documentId) });
  // Se llama DESPUÉS de que quien llama haya cerrado el detalle: si se descartara antes, el observador
  // del drawer recargaría una observación que ya no existe (404). El timeout deja que React suelte la consulta.
  const discard = async (documentId: string) => {
    await new Promise(resolve => setTimeout(resolve, 0));
    queryClient.removeQueries({ queryKey: ['observation', documentId] });
    await queryClient.invalidateQueries({ queryKey: ['observations', projectDocumentId] });
  };
  return { remove: mutation.mutateAsync, discard };
}

export function useObservationSource(projectDocumentId: string | undefined, enabled: boolean) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ['observation-source', projectDocumentId],
    queryFn: () => getObservationSource(projectDocumentId as string),
    enabled: enabled && Boolean(projectDocumentId),
  });
  const rotateMutation = useMutation({
    mutationFn: () => rotateObservationSource(projectDocumentId as string),
    onSuccess: async source => {
      queryClient.setQueryData(['observation-source', projectDocumentId], source);
      // La respuesta del POST puede no traer `recordingEnabled`: se relee del servidor para no mostrar un valor falso.
      await queryClient.invalidateQueries({ queryKey: ['observation-source', projectDocumentId] });
    },
  });
  const updateMutation = useMutation({
    mutationFn: (change: ObservationSourceChange) => updateObservationSource(projectDocumentId as string, change),
    onSuccess: source => queryClient.setQueryData(['observation-source', projectDocumentId], source),
  });
  return {
    ...query,
    rotate: rotateMutation.mutateAsync,
    isRotating: rotateMutation.isPending,
    update: updateMutation.mutateAsync,
    isUpdating: updateMutation.isPending,
  };
}
