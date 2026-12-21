import { tr } from '../../i18n/format';
import type { ExternalParticipantRecord } from '../../modules/participant-directory/types/model';

export type ExternalContact = Omit<ExternalParticipantRecord, 'sourceProject'> & {
  sourceProject?: ExternalParticipantRecord['sourceProject'] | null;
};

/** sourceProject is provenance, not a many-to-many project assignment. */
export function selectProjectExternalContacts(
  contacts: ExternalContact[], organizationDocumentId: string, projectDocumentId: string,
): ExternalContact[] {
  if (!organizationDocumentId || !projectDocumentId) return [];
  return contacts.filter(contact => contact.organization?.documentId === organizationDocumentId &&
    (!contact.sourceProject || contact.sourceProject.documentId === projectDocumentId));
}

export type ExternalContactTransport = {
  getProject: (documentId: string) => Promise<{ organization?: { documentId?: string } }>;
  listContacts: (params: Record<string, string | boolean>) => Promise<ExternalContact[]>;
};

export async function loadProjectExternalContacts(
  organizationDocumentId: string, projectDocumentId: string, transport: ExternalContactTransport,
): Promise<ExternalContactSnapshot> {
  if (!organizationDocumentId || !projectDocumentId) throw new Error(tr('project.about.contacts.errors.missing_context'));
  const project = await transport.getProject(projectDocumentId);
  if (project.organization?.documentId !== organizationDocumentId) {
    throw new Error(tr('project.about.contacts.errors.org_mismatch'));
  }
  const contacts = await transport.listContacts({
    'filters[organization][documentId][$eq]': organizationDocumentId,
    'filters[$or][0][sourceProject][documentId][$eq]': projectDocumentId,
    'filters[$or][1][sourceProject][documentId][$null]': true,
  });
  return { organizationDocumentId,
    contacts: selectProjectExternalContacts(contacts, organizationDocumentId, projectDocumentId) };
}

export type ExternalContactScope = {
  organizationDocumentId: string;
  projectDocumentId: string;
  roleCode: string;
  membershipStatus: string;
};
export type ExternalContactFields = { name: string; email?: string; role?: string };
export type ExternalContactInput = ExternalContactFields & { documentId?: string };
export type ExternalContactSnapshot = { organizationDocumentId: string; contacts: ExternalContact[] };
export type ExternalContactBoundary = {
  load: () => Promise<ExternalContactSnapshot>;
  create: (input: ExternalContactFields & { organizationDocumentId: string; sourceProjectDocumentId: string }) => Promise<unknown>;
  update: (documentId: string, input: ExternalContactFields) => Promise<unknown>;
};

export function canManageProjectExternalContacts(scope: ExternalContactScope) {
  return Boolean(scope.organizationDocumentId && scope.projectDocumentId &&
    scope.membershipStatus === 'active' &&
    ['owner', 'qa-lead', 'qa-engineer', 'manager'].includes(scope.roleCode));
}

export class ExternalContactDeletionUnverifiedError extends Error {
  constructor() {
    super(tr('project.about.contacts.errors.deletion_unverified'));
    this.name = 'ExternalContactDeletionUnverifiedError';
  }
}

/** Delete only project-owned contacts; verify absence before reporting success. */
export async function deleteProjectExternalContact(
  scope: ExternalContactScope, documentId: string,
  boundary: { load: () => Promise<ExternalContactSnapshot>; remove: (documentId: string) => Promise<unknown> },
) {
  if (!canManageProjectExternalContacts(scope)) throw new Error(tr('project.about.contacts.errors.no_permission'));
  const snapshot = await boundary.load();
  if (snapshot.organizationDocumentId !== scope.organizationDocumentId) {
    throw new Error(tr('project.about.contacts.errors.org_mismatch'));
  }
  if (!snapshot.contacts.some(contact => contact.documentId === documentId &&
    contact.organization?.documentId === scope.organizationDocumentId &&
    contact.sourceProject?.documentId === scope.projectDocumentId)) {
    throw new Error(tr('project.about.contacts.errors.delete_own_only'));
  }
  let removalFailed = false;
  let removalError: unknown;
  try {
    await boundary.remove(documentId);
  } catch (error) {
    // A lost response does not prove the server rejected the DELETE.
    removalFailed = true;
    removalError = error;
  }
  let verified: ExternalContactSnapshot;
  try {
    verified = await boundary.load();
    if (verified.organizationDocumentId !== scope.organizationDocumentId) throw new Error('Unverified deletion');
  } catch {
    throw new ExternalContactDeletionUnverifiedError();
  }
  if (verified.contacts.some(contact => contact.documentId === documentId)) {
    if (removalFailed) throw removalError;
    throw new ExternalContactDeletionUnverifiedError();
  }
  return verified;
}

const identity = (value?: string) => String(value || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase();

/** Only contact writes: never users, invitations, membership roles or provenance updates. */
export async function saveProjectExternalContact(
  scope: ExternalContactScope, input: ExternalContactInput, boundary: ExternalContactBoundary,
) {
  if (!canManageProjectExternalContacts(scope)) throw new Error(tr('project.about.contacts.errors.no_permission'));
  const fields = { name: input.name.trim(), email: input.email?.trim() || '', role: input.role?.trim() || '' };
  if (!fields.name) throw new Error(tr('project.about.contacts.errors.name_required'));
  // Reread before duplicate checks and edits; never trust stale cached provenance.
  const snapshot = await boundary.load();
  if (snapshot.organizationDocumentId !== scope.organizationDocumentId) {
    throw new Error(tr('project.about.contacts.errors.org_mismatch'));
  }
  const contacts = selectProjectExternalContacts(snapshot.contacts, scope.organizationDocumentId, scope.projectDocumentId);
  if (input.documentId && !contacts.some(contact => contact.documentId === input.documentId &&
    contact.sourceProject?.documentId === scope.projectDocumentId)) {
    throw new Error(tr('project.about.contacts.errors.edit_own_only'));
  }
  const duplicate = contacts.find(contact => contact.documentId !== input.documentId &&
    (contact.email && fields.email ? identity(contact.email) === identity(fields.email)
      : identity(contact.name) === identity(fields.name)));
  if (duplicate) throw new Error(tr('project.about.contacts.errors.duplicate'));
  if (input.documentId) return boundary.update(input.documentId, fields);
  return boundary.create({ ...fields, organizationDocumentId: scope.organizationDocumentId,
    sourceProjectDocumentId: scope.projectDocumentId });
}
