export interface TestRunResultDto {
  documentId: string;
  orderIndex?: number;
  result?: string;
  notes?: string;
  evidenceImage?: string;
  bugTitle?: string;
  bugLink?: string;
  severity?: string;
  linkedBugId?: string;
  executedAt?: string | null;
  executedByName?: string | null;
  testRun?: {
    documentId: string;
  };
  functionality?: {
    documentId: string;
    code: string;
  };
  testCase?: {
    documentId: string;
    title: string;
  };
  bug?: {
    documentId: string;
    internalBugId: string;
    externalBugId?: string;
  };
}

export interface TestRunDto {
  exploratoryNotebook?: import('./exploratory').ExploratoryNotebookData | null;
  createdAt?: string;
  documentId: string;
  title: string;
  description?: string;
  executionDate?: string;
  status?: string;
  testType?: string;
  priority?: string;
  tester?: string;
  buildVersion?: string;
  environment?: string;
  browser?: string;
  deviceType?: string;
  operatingSystem?: string;
  browserVersion?: string;
  osVersion?: string;
  resolution?: string;
  identifiedRisks?: string[];
  exitCriteria?: string[];
  selectedModules?: string[];
  selectedFunctionalities?: string[];
  project?: {
    documentId: string;
    key: string;
  };
  sprint?: {
    documentId: string;
    name: string;
  };
  results?: TestRunResultDto[];
  totalResults?: number;
  executedResults?: number;
  publicUatSession?: {
    documentId: string;
    status: 'draft' | 'active' | 'completed' | 'expired' | 'revoked';
    expiresAt?: string | null;
    activatedAt?: string | null;
    completedAt?: string | null;
    revokedAt?: string | null;
    lastAccessedAt?: string | null;
    allowResultEditing?: boolean;
    allowEvidenceUpload?: boolean;
    allowCommentEditing?: boolean;
    completionLocked?: boolean;
    participantNameSnapshot?: string | null;
    participantEmailSnapshot?: string | null;
    publicUrl?: string | null;
    participant?: {
      documentId?: string | null;
      name: string;
      email?: string | null;
      role?: string;
    } | null;
    externalParticipant?: {
      documentId?: string | null;
      name: string;
      email?: string | null;
      role?: string;
    } | null;
  } | null;
}
