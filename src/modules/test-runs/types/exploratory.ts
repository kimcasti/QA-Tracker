export type ExploratoryNoteType = 'Observación' | 'Bug' | 'Correcto' | 'Mejora' | 'Pregunta';
export type ExploratoryFunctionalityState = 'pending' | 'in_progress' | 'explored';

export interface ExploratoryNote {
  id: string;
  functionalityId: string;
  type: ExploratoryNoteType;
  title: string;
  contentHtml: string;
  createdAt: string;
  updatedAt: string;
  jiraIssueKey?: string;
  jiraIssueUrl?: string;
}

export interface ExploratoryNotebookData {
  schemaVersion: 1;
  revision: number;
  state: 'active' | 'paused' | 'completed';
  conclusionsHtml: string;
  functionalityStates: Record<string, ExploratoryFunctionalityState>;
  notes: ExploratoryNote[];
}
