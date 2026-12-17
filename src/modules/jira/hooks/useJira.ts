import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { jiraCommentService, jiraService, type JiraCommentInput, type JiraIssueDraft } from '../services/jiraService';

export function useJiraStatus(projectKey?: string) {
  return useQuery({ queryKey: ['jira', projectKey], queryFn: () => jiraService.status(projectKey!), enabled: Boolean(projectKey), retry: false, refetchOnWindowFocus: query => (query.state.data?.configured ? true : 'always') });
}
export function useJiraProjects(projectKey: string, enabled: boolean) {
  return useQuery({ queryKey: ['jira-projects', projectKey], queryFn: () => jiraService.projects(projectKey), enabled, retry: false });
}
export function useJiraTypes(projectKey: string, projectId?: string) {
  return useQuery({ queryKey: ['jira-types', projectKey, projectId], queryFn: () => jiraService.types(projectKey, projectId!), enabled: Boolean(projectId), retry: false });
}
export function useJiraConfigure(projectKey: string) {
  const cache = useQueryClient();
  return useMutation({ mutationFn: (data: { projectId: string; issueTypeId: string }) => jiraService.configure(projectKey, data), onSuccess: () => cache.invalidateQueries({ queryKey: ['jira', projectKey] }) });
}
export function useJiraCreate(projectKey: string) {
  return useMutation({ mutationFn: (data: JiraIssueDraft) => jiraService.createIssue(projectKey, data), retry: false });
}
export function useJiraIssueLookup(projectKey: string) {
  return useMutation({ mutationFn: (input: { issueKey: string; testRunId: string }) => jiraCommentService.getIssue(projectKey, input.issueKey, input.testRunId), retry: false });
}
export function useJiraSendComment(projectKey: string) {
  return useMutation({ mutationFn: (input: { issueKey: string } & JiraCommentInput) => { const { issueKey, ...data } = input; return jiraCommentService.sendComment(projectKey, issueKey, data); }, retry: false });
}
