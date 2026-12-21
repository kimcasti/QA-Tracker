import { tr } from '../../../i18n/format';
import { Http } from '../../../config/http';

export interface RunnerCase { resultId: string; caseId: string; reference: string; title: string; module?: string }
export type AutomationEnvironment = 'local' | 'test';
export interface AutomationRunner { id: number; label: string; online: boolean; busy: boolean; catalog: string[]; environments?: AutomationEnvironment[] }
export interface AutomationRunConnection {
  id: number; label: string; isOwnConnection: boolean; runnerId: number | null; online: boolean; busy: boolean;
}
export interface AutomationJob {
  id: number; runId: string; runnerId: number;
  environment?: AutomationEnvironment;
  state: 'pending' | 'running' | 'completed' | 'interrupted';
  cases: RunnerCase[]; completedCount: number; message?: string;
  startedAt?: string | null; finishedAt?: string | null;
  outcomes?: { automationReference: string; status: string; notes?: string; evidenceImage?: string }[];
}
export interface RunnerInspection {
  runners: AutomationRunner[]; cases: RunnerCase[]; duplicateReferences: string[];
  connections?: AutomationRunConnection[];
  jobs: AutomationJob[]; totalJobs?: number; canRun: boolean;
}
export const runnerService = {
  details: async (runId: string, jobId: number) =>
    (await Http.get<{ data: AutomationJob }>(`/api/automation-runs/${encodeURIComponent(runId)}/jobs/${jobId}`)).data.data,
  inspect: async (runId: string) =>
    (await Http.get<{ data: RunnerInspection }>(`/api/automation-runs/${encodeURIComponent(runId)}/runner`)).data.data,
  enqueue: async (runId: string, data: { runnerId: number; caseIds: string[]; requestId: string; environment: AutomationEnvironment }) =>
    (await Http.post<{ data: AutomationJob }>(`/api/automation-runs/${encodeURIComponent(runId)}/jobs`, { data })).data.data,
};
export function runnerReferenceProblem(reference: string, runner?: AutomationRunner, duplicates: string[] = []) {
  if (!reference) return tr('apiErrors.service.runnerMissingReference');
  if (!runner) return tr('apiErrors.service.runnerSelectRunner');
  const matches = runner.catalog.filter(item => item === reference).length;
  if (!matches) return tr('apiErrors.service.runnerUnknownReference');
  if (matches > 1 || duplicates.includes(reference)) return tr('apiErrors.service.runnerAmbiguousReference');
  return null;
}
