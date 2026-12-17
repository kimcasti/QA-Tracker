import { effectivePublicUatSessionStatus } from '../utils/publicUatSessionLifecycle';
import { buildTestRunDetailParams, resolvePublicUatParticipant } from '../utils/testRunDetailParams';
import type { TestRun, TestRunResult } from '../../../types';
import type { PublicUatSessionSummary } from '../../../types';
import {
  browserFromApi,
  browserToApi,
  deviceTypeFromApi,
  deviceTypeToApi,
  environmentFromApi,
  environmentToApi,
  executionStatusFromApi,
  executionStatusToApi,
  operatingSystemFromApi,
  operatingSystemToApi,
  priorityFromApi,
  priorityToApi,
  severityFromApi,
  severityToApi,
  testResultFromApi,
  testResultToApi,
  testTypeFromApi,
  testTypeToApi,
} from '../../shared/services/enumMappers';
import {
  deleteDocument,
  getDocument,
  listDocuments,
  populateParams,
  relation,
  nullifyUndefined,
  upsertDocument,
} from '../../shared/services/strapi';
import { findProjectContext } from '../../workspace/services/workspaceService';
import type { TestRunDto, TestRunResultDto } from '../types/api';
import { Http } from '../../../config/http';
import { TestType } from '../../../types';

type SaveTestRunOptions = {
  resultsToSync?: TestRunResult[];
  removeMissingResults?: boolean;
};

const testRunBasePopulatePaths = ['project', 'sprint'] as const;

function compareTestRunResults(left: TestRunResult, right: TestRunResult) {
  const leftOrder = typeof left.orderIndex === 'number' ? left.orderIndex : Number.MAX_SAFE_INTEGER;
  const rightOrder =
    typeof right.orderIndex === 'number' ? right.orderIndex : Number.MAX_SAFE_INTEGER;

  if (leftOrder !== rightOrder) {
    return leftOrder - rightOrder;
  }

  if (left.functionalityId !== right.functionalityId) {
    return left.functionalityId.localeCompare(right.functionalityId);
  }

  return left.testCaseId.localeCompare(right.testCaseId);
}

function mapPublicUatSession(document?: TestRunDto['publicUatSession']): PublicUatSessionSummary | null {
  if (!document?.documentId) {
    return null;
  }

  const participant = resolvePublicUatParticipant(document);

  return {
    documentId: document.documentId,
    status: effectivePublicUatSessionStatus(document),
    expiresAt: document.expiresAt || null,
    activatedAt: document.activatedAt || null,
    completedAt: document.completedAt || null,
    revokedAt: document.revokedAt || null,
    lastAccessedAt: document.lastAccessedAt || null,
    allowResultEditing: document.allowResultEditing ?? true,
    allowEvidenceUpload: document.allowEvidenceUpload ?? true,
    allowCommentEditing: document.allowCommentEditing ?? true,
    completionLocked: document.completionLocked ?? false,
    publicUrl: document.publicUrl || null,
    participant,
  };
}

function mapTestRunResult(document: TestRunResultDto): TestRunResult {
  return {
    id: document.documentId,
    orderIndex: typeof document.orderIndex === 'number' ? document.orderIndex : undefined,
    functionalityId: document.functionality?.code || '',
    testCaseId: document.testCase?.documentId || '',
    result: testResultFromApi(document.result),
    notes: document.notes || '',
    evidenceImage: document.evidenceImage,
    bugId: document.bug?.externalBugId || document.bug?.internalBugId,
    bugTitle: document.bugTitle,
    bugLink: document.bugLink,
    severity: severityFromApi(document.severity),
    linkedBugId: document.linkedBugId,
    executedAt: document.executedAt || null,
    executedByName: document.executedByName || null,
  };
}

function mapTestRun(document: TestRunDto, resultsOverride?: TestRunResult[]): TestRun {
  const resolvedResults = (resultsOverride || (document.results || []).map(mapTestRunResult)).sort(
    compareTestRunResults,
  );

  return {
    id: document.documentId,
    projectId: document.project?.key || '',
    title: document.title,
    description: document.description || '',
    executionDate: document.executionDate || '',
    createdAt: document.createdAt,
    status: executionStatusFromApi(document.status),
    testType: testTypeFromApi(document.testType),
    sprint: document.sprint?.name || '',
    priority: priorityFromApi(document.priority),
    tester: document.tester || '',
    buildVersion: document.buildVersion,
    environment: environmentFromApi(document.environment),
    browser: browserFromApi(document.browser),
    deviceType: deviceTypeFromApi(document.deviceType),
    operatingSystem: operatingSystemFromApi(document.operatingSystem),
    browserVersion: document.browserVersion,
    osVersion: document.osVersion,
    resolution: document.resolution,
    identifiedRisks: document.identifiedRisks || [],
    exitCriteria: document.exitCriteria || [],
    selectedModules: document.selectedModules || [],
    selectedFunctionalities: document.selectedFunctionalities || [],
    exploratoryNotebook: document.exploratoryNotebook == null ? null : parseExploratoryNotebook(document.exploratoryNotebook),
    results: resolvedResults,
    totalResults: document.totalResults ?? resolvedResults.length,
    executedResults:
      document.executedResults ??
      resolvedResults.filter(result => result.result !== 'No Ejecutado').length,
    publicUatSession: mapPublicUatSession(document.publicUatSession),
  };
}

async function getResultsByRun(projectId?: string, testRunDocumentId?: string) {
  const context = projectId ? await findProjectContext(projectId) : null;
  const documents = await listDocuments<TestRunResultDto>('/api/test-run-results', {
    ...populateParams(['testRun', 'functionality', 'testCase', 'bug']),
    'sort[0]': 'orderIndex:asc',
    'sort[1]': 'createdAt:asc',
    ...(context ? { 'filters[project][documentId][$eq]': context.documentId } : {}),
    ...(testRunDocumentId ? { 'filters[testRun][documentId][$eq]': testRunDocumentId } : {}),
  });

  return documents.reduce<Record<string, TestRunResult[]>>((acc, document) => {
    const runId = document.testRun?.documentId;
    if (!runId) {
      return acc;
    }

    if (!acc[runId]) {
      acc[runId] = [];
    }

    acc[runId].push(mapTestRunResult(document));
    return acc;
  }, {});
}

async function syncResults(
  testRunDocumentId: string,
  testRun: TestRun,
  organizationDocumentId?: string,
  projectDocumentId?: string,
  options?: SaveTestRunOptions,
) {
  const resultsToSync = options?.resultsToSync ?? testRun.results;
  const response = await Http.post<{ data: TestRunDto }>('/api/test-run-results/batch-sync', {
    data: {
      testRun: testRunDocumentId,
      project: projectDocumentId,
      organization: organizationDocumentId,
      removeMissingResults: options?.removeMissingResults ?? true,
      items: resultsToSync.map(result => ({
        documentId: result.id.startsWith('TR-') ? null : result.id,
        data: {
          ...nullifyUndefined({
            orderIndex:
              typeof result.orderIndex === 'number' && Number.isFinite(result.orderIndex)
                ? result.orderIndex
                : null,
            result: testResultToApi(result.result),
            notes: result.notes || null,
            evidenceImage: result.evidenceImage || null,
            bugTitle: result.bugTitle || null,
            bugLink: result.bugLink || null,
            severity: severityToApi(result.severity),
            linkedBugId: result.linkedBugId || null,
          }),
          organization: relation(organizationDocumentId),
          project: relation(projectDocumentId),
          testRun: relation(testRunDocumentId),
          functionality: relation(result.functionalityId),
          testCase: relation(result.testCaseId),
          bug: relation(result.linkedBugId || result.bugId),
        },
      })),
    },
  });

  return response.data.data;
}

export async function getTestRuns(projectId?: string) {
  const context = projectId ? await findProjectContext(projectId) : null;
  const [documents, resultsByRun] = await Promise.all([
    listDocuments<TestRunDto>('/api/test-runs', {
      ...populateParams([...testRunBasePopulatePaths]),
      'sort[0]': 'executionDate:desc',
      'sort[1]': 'createdAt:desc',
      ...(context ? { 'filters[project][documentId][$eq]': context.documentId } : {}),
    }),
    getResultsByRun(projectId),
  ]);

  return documents.map(document => mapTestRun(document, resultsByRun[document.documentId] || []));
}

export async function getTestRunSummaries(projectId?: string) {
  const context = projectId ? await findProjectContext(projectId) : null;
  const documents = await listDocuments<TestRunDto>('/api/test-runs/list-summary', {
    'sort[0]': 'executionDate:desc',
    'sort[1]': 'createdAt:desc',
    ...(context ? { 'filters[project][documentId][$eq]': context.documentId } : {}),
  });

  return documents.map(document => mapTestRun(document));
}

export async function getTestRunById(documentId: string) {
  const [document, resultsByRun] = await Promise.all([
    getDocument<TestRunDto>('/api/test-runs', documentId, buildTestRunDetailParams()),
    getResultsByRun(undefined, documentId),
  ]);

  return mapTestRun(document, resultsByRun[documentId] || []);
}

export async function saveTestRun(testRun: TestRun, options?: SaveTestRunOptions) {
  const context = await findProjectContext(testRun.projectId);
  if (!context) {
    throw new Error(`Project ${testRun.projectId} is not available in the workspace.`);
  }

  const documentId = testRun.id.startsWith('TR-') ? null : testRun.id;

  const saved = await upsertDocument<TestRunDto>('/api/test-runs', documentId, {
    ...nullifyUndefined({
      title: testRun.title,
      description: testRun.description,
      executionDate: testRun.executionDate,
      status: executionStatusToApi(testRun.status),
      testType: testTypeToApi(testRun.testType),
      priority: priorityToApi(testRun.priority),
      tester: testRun.tester,
      buildVersion: testRun.buildVersion || null,
      environment: environmentToApi(testRun.environment),
      browser: browserToApi(testRun.browser),
      deviceType: deviceTypeToApi(testRun.deviceType),
      operatingSystem: operatingSystemToApi(testRun.operatingSystem),
      browserVersion: testRun.browserVersion || null,
      osVersion: testRun.osVersion || null,
      resolution: testRun.resolution || null,
      identifiedRisks: testRun.identifiedRisks || [],
      exitCriteria: testRun.exitCriteria || [],
      selectedModules: testRun.selectedModules || [],
      selectedFunctionalities: testRun.selectedFunctionalities || [],
    }),
    organization: relation(context.organizationDocumentId),
    project: relation(context.documentId),
    sprint: testRun.sprint || null,
  });

  if (testRun.testType === TestType.EXPLORATORY) {
    try {
      const verified = await getTestRunById(saved.documentId);
      if (verified.id !== saved.documentId || verified.projectId !== testRun.projectId) {
        throw new Error('The saved exploratory execution could not be verified.');
      }
      return verified;
    } catch {
      throw new ExploratoryWriteUncertainError(saved.documentId);
    }
  }

  const syncedRun = await syncResults(
    saved.documentId,
    testRun,
    context.organizationDocumentId,
    context.documentId,
    options,
  );

  return mapTestRun(syncedRun);
}

export async function removeTestRun(id: string) {
  const existingResults = await listDocuments<TestRunResultDto>('/api/test-run-results', {
    'filters[testRun][documentId][$eq]': id,
  });

  await Promise.all(
    existingResults.map(result => deleteDocument('/api/test-run-results', result.documentId)),
  );
  await deleteDocument('/api/test-runs', id);
}

export async function removeTestRunResult(id: string) {
  await deleteDocument('/api/test-run-results', id);
}

/** A failed readback is not a confirmed save. Callers must refresh before retrying. */
export class ExploratoryWriteUncertainError extends Error {
  readonly uncertain = true;
  constructor(readonly documentId?: string) { super('El cambio pudo guardarse, pero no se pudo verificar. Recarga la bitácora antes de reintentar.'); }
}

type Notebook = import('../types/exploratory').ExploratoryNotebookData;
export function parseExploratoryNotebook(raw: unknown): Notebook {
  const fail = (): never => { throw new Error('La bitácora recibida no tiene un formato válido.'); };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return fail();
  const value = raw as Record<string, any>;
  if (value.schemaVersion !== 1 || !Number.isSafeInteger(value.revision) || value.revision < 0 ||
      !['active', 'paused', 'completed'].includes(value.state) || typeof value.conclusionsHtml !== 'string' ||
      !value.functionalityStates || typeof value.functionalityStates !== 'object' || Array.isArray(value.functionalityStates) ||
      !Array.isArray(value.notes) || value.notes.length > 1000) return fail();
  const functionalityStates: Notebook['functionalityStates'] = {};
  for (const key of Object.keys(value.functionalityStates).sort()) {
    const state = value.functionalityStates[key];
    if (!key || !['pending', 'in_progress', 'explored'].includes(state) || ['__proto__', 'constructor', 'prototype'].includes(key)) return fail();
    functionalityStates[key] = state;
  }
  const ids = new Set<string>();
  const notes: Notebook['notes'] = value.notes.map((note: any) => {
    if (!note || typeof note !== 'object' || Array.isArray(note) ||
        ['id', 'functionalityId', 'title', 'contentHtml', 'createdAt', 'updatedAt'].some(k => typeof note[k] !== 'string') ||
        !note.id || ids.has(note.id) || !note.functionalityId ||
        !['Observación', 'Bug', 'Correcto', 'Mejora', 'Pregunta'].includes(note.type) ||
        !Number.isFinite(Date.parse(note.createdAt)) || !Number.isFinite(Date.parse(note.updatedAt))) return fail();
    ids.add(note.id);
    if (note.jiraIssueKey !== undefined && typeof note.jiraIssueKey !== 'string') return fail();
    if (note.jiraIssueUrl !== undefined) {
      if (typeof note.jiraIssueUrl !== 'string') return fail();
      try { const url = new URL(note.jiraIssueUrl); if (url.protocol !== 'https:' || url.username || url.password) return fail(); } catch { return fail(); }
    }
    return { id: note.id, functionalityId: note.functionalityId, type: note.type, title: note.title,
      contentHtml: note.contentHtml, createdAt: note.createdAt, updatedAt: note.updatedAt,
      ...(note.jiraIssueKey !== undefined ? { jiraIssueKey: note.jiraIssueKey } : {}),
      ...(note.jiraIssueUrl !== undefined ? { jiraIssueUrl: note.jiraIssueUrl } : {}) };
  });
  return { schemaVersion: 1, revision: value.revision, state: value.state,
    conclusionsHtml: value.conclusionsHtml, functionalityStates, notes };
}

export async function saveExploratoryNotebook(documentId: string, notebook: Notebook, expectedRevision: number): Promise<Notebook> {
  if (!documentId || documentId.startsWith('TR-') || !Number.isSafeInteger(expectedRevision) || expectedRevision < 0 || notebook.revision !== expectedRevision) {
    throw new Error('Guarda la ejecución y recarga su revisión antes de guardar la bitácora.');
  }
  const payload = parseExploratoryNotebook(notebook);
  let response: { data: { data: unknown } };
  try {
    response = await Http.put(`/api/test-runs/${encodeURIComponent(documentId)}/exploration`, { data: { notebook: payload, expectedRevision } });
  } catch (error) {
    const status = (error as { response?: { status?: number } })?.response?.status;
    if (status && status >= 400 && status < 500) throw error;
    throw new ExploratoryWriteUncertainError();
  }
  try {
    const acknowledged = parseExploratoryNotebook(response.data.data);
    if (acknowledged.revision !== expectedRevision + 1) throw new Error('Invalid acknowledgement revision');
    const verifiedResponse = await Http.get<{ data: { documentId: string; exploratoryNotebook: unknown } }>(`/api/test-runs/${encodeURIComponent(documentId)}`, { params: { 'fields[0]': 'exploratoryNotebook' } });
    const record = verifiedResponse.data.data;
    if (record.documentId !== documentId) throw new Error('Wrong run readback');
    const verified = parseExploratoryNotebook(record.exploratoryNotebook);
    if (JSON.stringify(verified) !== JSON.stringify(acknowledged)) throw new Error('Readback changed');
    return verified;
  } catch { throw new ExploratoryWriteUncertainError(); }
}
