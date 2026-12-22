import { Http, isApiConfigured, toApiError } from '../config/http';
import { queryClient } from '../config/query';
import { invalidateWorkspaceCache } from '../modules/workspace/services/workspaceService';
import type { ExploratoryConclusion } from '../modules/test-runs/components/exploratoryNotebookModel';

export type { ExploratoryConclusion };

export type ExecutionRecommendationCandidate = {
  id: string;
  name: string;
  module: string;
  priority: string;
  riskLevel: string;
  isCore: boolean;
  isRegression: boolean;
  isSmoke: boolean;
  lastFunctionalChangeAt?: string;
  roles: string[];
  testCaseCount: number;
};

export type ExecutionRecommendation = {
  functionalityId: string;
  reason: string;
};

export type QaStrategyCandidateCategory =
  | 'ui_automation'
  | 'api_postman'
  | 'performance_k6'
  | 'already_covered'
  | 'not_recommended';

export type QaStrategyCandidatePriority = 'high' | 'medium' | 'low';

export type QaStrategyCandidateTool = 'playwright' | 'postman' | 'k6' | 'none';

export type QaStrategyCandidateAutomationType =
  | 'ui'
  | 'api'
  | 'integration'
  | 'performance'
  | 'none';

export type QaStrategyCandidateInput = {
  id: string;
  name: string;
  module: string;
  priority: string;
  riskLevel: string;
  status: string;
  isCore: boolean;
  isRegression: boolean;
  isSmoke: boolean;
  lastFunctionalChangeAt?: string;
  coverage: {
    totalCases: number;
    automatedCases: number;
    candidateCases: number;
    manualCases: number;
  };
  testCases: Array<{
    id: string;
    title: string;
    testType: string;
    priority: string;
    automationStatus: string;
    automationType?: string | null;
    automationTool?: string | null;
    summary?: string;
  }>;
};

export type QaStrategyCandidateRecommendation = {
  functionalityId: string;
  functionalityName: string;
  module: string;
  recommendedCategory: QaStrategyCandidateCategory;
  suggestedAutomationType: QaStrategyCandidateAutomationType;
  recommendedTool: QaStrategyCandidateTool;
  score: number;
  priority: QaStrategyCandidatePriority;
  reasons: string[];
  currentCoverage: {
    totalCases: number;
    automatedCases: number;
    candidateCases: number;
    manualCases: number;
  };
  relatedTestCases: Array<{
    id: string;
    title: string;
    automationStatus?: string | null;
  }>;
};

export type QaStrategyCandidateAnalysisResult = {
  summary: {
    uiAutomation: number;
    apiPostman: number;
    performanceK6: number;
    alreadyCovered: number;
    notRecommended: number;
  };
  recommendations: QaStrategyCandidateRecommendation[];
  generatedAt: string;
};

type ProjectInsightInput = {
  name: string;
  description?: string;
  purpose?: string;
  coreRequirements?: string[];
  businessRules?: string;
  applicationType?: 'web' | 'mobile' | 'web_mobile' | 'api' | 'desktop';
};

export type DeliveryUnitAiSummaryContext = {
  deliveryUnit: {
    name: string;
    type?: string;
    status?: string;
    periodLabel?: string;
    startDate?: string;
    estimatedEndDate?: string;
    baseDescription?: string;
  };
  activities: Array<{
    name: string;
    description?: string;
  }>;
  functionalities: Array<{
    name: string;
    status?: string;
    priority?: string;
    module?: string;
  }>;
  metrics: {
    totalFunctionalities: number;
    completed: number;
    inProgress: number;
    pending: number;
    activeBugs: number;
    testCasesCount: number;
    progressPercent: number;
  };
};

export type DeliveryUnitAiSummary = {
  introduction: string;
  objectives: string;
  conclusion: string;
};

export type TechnicalReportAnalysisInput = {
  reportType: string;
  reportTitle: string;
  reportPurpose: string;
  scope?: Record<string, unknown>;
  metrics?: Record<string, unknown>;
  highlights?: unknown[];
  risks?: unknown[];
  details?: Record<string, unknown>;
};

function toServiceError(error: unknown) {
  const apiError = toApiError(error);
  // El estado permite que la pantalla distinga un rechazo de permisos de un fallo del proveedor.
  throw Object.assign(new Error(apiError.message), { status: apiError.status, code: apiError.code });
}

type AiProviderStatus = {
  configured: boolean;
  providers?: {
    gemini?: boolean;
    groq?: boolean;
  };
};

let aiProviderStatusCache: AiProviderStatus | null = null;
let aiProviderStatusFetchedAt = 0;
const AI_PROVIDER_STATUS_TTL_MS = 30_000;

/** Refresca el contador de uso de IA tras una llamada que consume cuota (misma invalidación que `postAi`). */
export async function refreshAiUsage() {
  invalidateWorkspaceCache();
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: ['workspace'] }),
    queryClient.invalidateQueries({ queryKey: ['workspace', 'organization-usage'] }),
  ]);
}

async function postAi<T>(path: string, data: Record<string, unknown>) {
  try {
    const response = await Http.post(path, { data });
    invalidateWorkspaceCache();
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['workspace'] }),
      queryClient.invalidateQueries({ queryKey: ['workspace', 'organization-usage'] }),
    ]);
    return response.data?.data as T;
  } catch (error) {
    toServiceError(error);
  }
}

export async function hasAiProviderConfigured(forceRefresh = false) {
  if (!isApiConfigured()) {
    return false;
  }

  const now = Date.now();
  if (
    !forceRefresh &&
    aiProviderStatusCache &&
    now - aiProviderStatusFetchedAt < AI_PROVIDER_STATUS_TTL_MS
  ) {
    return aiProviderStatusCache.configured;
  }

  try {
    const response = await Http.get('/api/ai/provider-status');
    aiProviderStatusCache = (response.data?.data || { configured: false }) as AiProviderStatus;
    aiProviderStatusFetchedAt = now;
    return aiProviderStatusCache.configured;
  } catch {
    aiProviderStatusCache = null;
    aiProviderStatusFetchedAt = 0;
    return false;
  }
}

export async function generateTestCasesWithAI(
  functionalityName: string,
  moduleName: string,
  projectId?: string,
) {
  return postAi<any[]>('/api/ai/test-cases/generate', {
    functionalityName,
    moduleName,
    projectId,
  });
}

export async function improveMeetingNotesWithAI(notes: string, projectId?: string) {
  return postAi<{
    summary: string;
    decisions: string;
    actions: string;
    nextSteps: string;
  }>('/api/ai/meeting-notes/improve', {
    notes,
    projectId,
  });
}

/** El servidor redacta el borrador con las notas guardadas: aquí solo se envían los identificadores. */
export async function generateExploratoryConclusionWithAI(input: {
  projectId: string;
  testRunId: string;
  language: 'es' | 'en';
}) {
  return postAi<ExploratoryConclusion>('/api/ai/exploratory-conclusion/generate', input);
}

export async function interpretExecutionEvidenceWithAI(input: {
  projectId: string;
  notes: string;
  context?: string;
  hasEvidence: boolean;
}) {
  return postAi<{ paragraph: string }>('/api/ai/execution-evidence/interpret', input);
}

export async function recommendExecutionFunctionalitiesWithAI(input: {
  projectId?: string;
  testType: string;
  selectedModules: string[];
  selectedFunctionalities: ExecutionRecommendationCandidate[];
  candidateFunctionalities: ExecutionRecommendationCandidate[];
  maxSuggestions?: number;
}) {
  return postAi<ExecutionRecommendation[]>('/api/ai/execution-functionalities/recommend', input);
}

export async function analyzeQaStrategyCandidatesWithAI(input: {
  projectId?: string;
  functionalities: QaStrategyCandidateInput[];
}) {
  return postAi<QaStrategyCandidateAnalysisResult>('/api/ai/qa-strategy/candidates/analyze', input);
}

export async function analyzeProjectWithAI(input: ProjectInsightInput, projectId?: string) {
  return postAi<string>('/api/ai/project/analyze', {
    ...input,
    projectId,
  });
}

export async function generateProjectWireframeBrief(
  input: ProjectInsightInput,
  projectId?: string,
) {
  return postAi<string>('/api/ai/project/wireframe-brief', {
    ...input,
    projectId,
  });
}

export async function generateDeliveryUnitSummaryWithAI(
  input: DeliveryUnitAiSummaryContext,
  projectId?: string,
) {
  return postAi<DeliveryUnitAiSummary>('/api/ai/delivery-units/summary', {
    ...input,
    projectId,
  });
}

export async function analyzeTechnicalReportWithAI(
  input: TechnicalReportAnalysisInput,
  projectId?: string,
) {
  return postAi<string>('/api/ai/reports/technical-analysis', {
    ...input,
    projectId,
  });
}
