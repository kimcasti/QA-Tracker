import { ProjectProposalStatus, type ProjectProposal } from '../../../types';

const proposalKey = (proposal: Pick<ProjectProposal, 'documentId' | 'id'>) =>
  proposal.documentId || proposal.id;

/**
 * Propuestas que se ofrecen al asignar una unidad de entrega: se excluyen las archivadas
 * y rechazadas, salvo la ya asignada a la unidad para no ocultar su valor actual.
 */
export function getSelectableProposals(
  proposals: ProjectProposal[],
  currentProposalId?: string | null,
): ProjectProposal[] {
  return proposals.filter(
    proposal =>
      (proposal.status !== ProjectProposalStatus.ARCHIVED &&
        proposal.status !== ProjectProposalStatus.REJECTED) ||
      (Boolean(currentProposalId) && proposalKey(proposal) === currentProposalId),
  );
}

/** La propuesta principal no se desmarca: se cambia marcando otra como principal. */
export function isPrimarySwitchLocked(editingProposal: Pick<ProjectProposal, 'isPrimary'> | null | undefined): boolean {
  return Boolean(editingProposal?.isPrimary);
}
