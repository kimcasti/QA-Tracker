export type OrganizationTeamRoleCode =
  | 'owner'
  | 'qa-lead'
  | 'qa-engineer'
  | 'viewer'
  | 'manager'
  | 'developer'
  | 'designer';

export type InvitationStatus = 'pending' | 'accepted' | 'expired' | 'cancelled';
export type MemberStatus = 'active' | 'inactive';

export interface OrganizationTeamRole {
  documentId: string;
  code: OrganizationTeamRoleCode;
  name: string;
}

export interface OrganizationTeamMember {
  documentId: string;
  name: string;
  email: string;
  role: OrganizationTeamRole | null;
  status: MemberStatus;
  isCurrentUser: boolean;
  workspaceProjectDocumentIds?: string[];
  assignedProjects?: Array<{
    documentId: string;
    name: string;
  }>;
  workspaceName?: string | null;
}

export interface OrganizationTeamInvitation {
  documentId: string;
  email: string;
  acceptUrl?: string;
  organizationId: string;
  workspaceProjectDocumentIds?: string[];
  workspaceName?: string | null;
  role: OrganizationTeamRole | null;
  invitedBy?: {
    id: number;
    username?: string;
    email?: string;
  } | null;
  invitedAt: string;
  status: InvitationStatus;
}

export interface OrganizationTeamData {
  organization: {
    documentId: string;
    name: string;
  };
  currentMembership: {
    documentId: string;
    roleCode: OrganizationTeamRoleCode | string;
  };
  invitationEmailHealth?: {
    manualShareRecommended: boolean;
    summary?: string;
  };
  canManage: boolean;
  availableRoles: OrganizationTeamRole[];
  members: OrganizationTeamMember[];
  invitations: OrganizationTeamInvitation[];
}
