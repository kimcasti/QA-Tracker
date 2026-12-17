import { Http } from '../../../config/http';

export interface JiraDestination { site: string; projectId: string; projectKey: string; projectName: string; issueTypeId: string; issueTypeName: string }
export interface JiraStatus { configured: boolean; sendingEnabled: boolean; site: string | null; destination: JiraDestination | null }
export interface JiraIssueDraft { testRunId: string; testCaseId?: string; exploratoryNoteId?: string; title: string; description?: string; evidenceImage?: string }
export interface JiraIssueResult { key: string; url: string; warning?: string | null }
const endpoint = (key: string) => `/api/jira-integration/${encodeURIComponent(key)}`;

export const jiraService = {
  status: async (key: string) => (await Http.get<{ data: JiraStatus }>(endpoint(key))).data.data,
  projects: async (key: string) => (await Http.get<{ data: { accountName: string; projects: { id: string; key: string; name: string }[] } }>(`${endpoint(key)}/projects`)).data.data,
  types: async (key: string, projectId: string) => (await Http.get<{ data: { id: string; name: string }[] }>(`${endpoint(key)}/types/${encodeURIComponent(projectId)}`)).data.data,
  configure: async (key: string, data: { projectId: string; issueTypeId: string }) => (await Http.put<{ data: JiraDestination }>(endpoint(key), { data })).data.data,
  createIssue: async (key: string, data: JiraIssueDraft) => (await Http.post<{ data: JiraIssueResult }>(`${endpoint(key)}/issues`, { data }, { timeout: 65000 })).data.data,
};

export interface JiraIssueLookup {
  key: string; summary: string; status: string; projectKey: string; projectName: string; url: string;
  previousSends: { sentAt: string; attachment: boolean }[];
}
export interface JiraCommentInput { testRunId: string; sendId: string; comment: string; file?: Blob; fileName?: string }
export interface JiraCommentResult { key: string; url: string; commentId: string; attachment: boolean; warning: string | null }

/** The server may take up to 90 s to upload the attachment, so the client waits longer. */
export const JIRA_COMMENT_TIMEOUT_MS = 200000;

export const jiraCommentService = {
  getIssue: async (key: string, issueKey: string, testRunId: string) =>
    (await Http.get<{ data: JiraIssueLookup }>(`${endpoint(key)}/issues/${encodeURIComponent(issueKey)}`, { params: { testRunId } })).data.data,
  sendComment: async (key: string, issueKey: string, input: JiraCommentInput) => {
    const body = new FormData();
    body.append('testRunId', input.testRunId);
    body.append('sendId', input.sendId);
    body.append('comment', input.comment);
    if (input.file) body.append('files', input.file, input.fileName || 'exploracion.pdf');
    return (await Http.post<{ data: JiraCommentResult }>(`${endpoint(key)}/issues/${encodeURIComponent(issueKey)}/comments`, body, { timeout: JIRA_COMMENT_TIMEOUT_MS })).data.data;
  },
};
