import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  getSelectableProposals,
  isPrimarySwitchLocked,
} from '../src/modules/project-proposals/utils/proposalSelection';
import { ProjectProposalStatus, type ProjectProposal } from '../src/types';

const make = (id: string, status: ProjectProposalStatus, isPrimary = false): ProjectProposal => ({
  id,
  documentId: `doc-${id}`,
  projectId: 'p1',
  name: id,
  status,
  isPrimary,
});

const proposals = [
  make('draft', ProjectProposalStatus.DRAFT),
  make('sent', ProjectProposalStatus.SENT),
  make('approved', ProjectProposalStatus.APPROVED, true),
  make('rejected', ProjectProposalStatus.REJECTED),
  make('archived', ProjectProposalStatus.ARCHIVED),
];

test('archived and rejected proposals are not offered', () => {
  assert.deepEqual(
    getSelectableProposals(proposals).map(item => item.id),
    ['draft', 'sent', 'approved'],
  );
});

test('the proposal already assigned to the unit stays selectable even if archived or rejected', () => {
  assert.deepEqual(
    getSelectableProposals(proposals, 'doc-archived').map(item => item.id),
    ['draft', 'sent', 'approved', 'archived'],
  );
  assert.deepEqual(
    getSelectableProposals(proposals, 'doc-rejected').map(item => item.id),
    ['draft', 'sent', 'approved', 'rejected'],
  );
});

test('the primary switch is locked only when editing the current primary proposal', () => {
  assert.equal(isPrimarySwitchLocked(null), false);
  assert.equal(isPrimarySwitchLocked(proposals[0]), false);
  assert.equal(isPrimarySwitchLocked(proposals[2]), true);
});
