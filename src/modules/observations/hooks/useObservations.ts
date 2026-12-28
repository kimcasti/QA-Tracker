import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useWorkspace } from '../../workspace/hooks/useWorkspace';
import { findProjectContext } from '../../workspace/services/workspaceService';
import { canReadObservations } from '../../workspace/utils/accessPermissions';
import {
  deleteObservation,
  getObservation,
  getObservationSource,
  getObservationSummary,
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

const OBSERVATION_SUMMARY_KEY = ['observation-summary'];

/**
 * Pendientes por proyecto, en segundo plano. Sin ninguna respuesta correcta (403, red o una API sin el
 * endpoint) devuelve `undefined` y la interfaz no muestra nada; si falla un refresco, conserva el último dato.
 */
export function useObservationSummary({ enabled }: { enabled: boolean }) {
  const query = useQuery({
    queryKey: OBSERVATION_SUMMARY_KEY,
    queryFn: getObservationSummary,
    enabled,
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    retry: false,
  });
  return enabled ? query.data : undefined;
}

/** Resumen para la campana y los contadores: solo con alguna membresía que pueda leer observaciones. */
export function useObservationNotifications() {
  const { data: workspace } = useWorkspace();
  const roleCodes = (workspace?.memberships ?? []).map(membership => membership.role?.code);
  return useObservationSummary({ enabled: canReadObservations(roleCodes) });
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
        queryClient.invalidateQueries({ queryKey: OBSERVATION_SUMMARY_KEY }),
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
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['observations', projectDocumentId] }),
      queryClient.invalidateQueries({ queryKey: OBSERVATION_SUMMARY_KEY }),
    ]);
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
