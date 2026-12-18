import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ProjectProposal } from '../../../types';
import {
  getProjectProposals,
  removeProjectProposal,
  saveProjectProposal,
} from '../services/projectProposalsService';

export function useProjectProposals(projectId?: string) {
  const queryClient = useQueryClient();
  const queryKey = ['project-proposals', projectId];
  // Las propuestas alimentan las unidades de entrega: ambas listas se refrescan juntas.
  const refreshProposalData = () => {
    queryClient.invalidateQueries({ queryKey });
    queryClient.invalidateQueries({ queryKey: ['delivery-units', projectId] });
  };

  const query = useQuery({
    queryKey,
    queryFn: () => getProjectProposals(projectId),
    enabled: Boolean(projectId),
  });

  const saveMutation = useMutation({
    mutationFn: (proposal: ProjectProposal) => saveProjectProposal(proposal),
    onSuccess: refreshProposalData,
  });

  const deleteMutation = useMutation({
    mutationFn: (documentId: string) => removeProjectProposal(documentId),
    onSuccess: refreshProposalData,
  });

  return {
    ...query,
    save: saveMutation.mutateAsync,
    delete: deleteMutation.mutateAsync,
    isSaving: saveMutation.isPending,
    isDeleting: deleteMutation.isPending,
  };
}
