import { isAxiosError } from 'axios';
import { TestType, type Functionality } from '../../../types';
import { Http } from '../../../config/http';
import {
  impactFromApi,
  impactToApi,
  priorityFromApi,
  priorityToApi,
  probabilityFromApi,
  probabilityToApi,
  testStatusFromApi,
  testStatusToApi,
  testTypeFromApi,
  testTypeToApi,
} from '../../shared/services/enumMappers';
import {
  deleteDocument,
  listDocuments,
  relation,
  upsertDocument,
} from '../../shared/services/strapi';
import { getModules, getRoles, getSprints } from '../../settings/services/settingsService';
import { findProjectContext } from '../../workspace/services/workspaceService';
import type { FunctionalityDto } from '../types/api';
import { calculateRiskLevel } from '../utils/riskMatrix';

export function normalizeDateOnly(value?: string | null) {
  if (!value) return '';

  const trimmedValue = value.trim();
  if (!trimmedValue) return '';

  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmedValue)) {
    return trimmedValue;
  }

  const slashMatch = trimmedValue.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (slashMatch) {
    const first = Number.parseInt(slashMatch[1], 10);
    const second = Number.parseInt(slashMatch[2], 10);
    const year = slashMatch[3];

    if (first > 12) {
      return `${year}-${slashMatch[2].padStart(2, '0')}-${slashMatch[1].padStart(2, '0')}`;
    }

    if (second > 12) {
      return `${year}-${slashMatch[1].padStart(2, '0')}-${slashMatch[2].padStart(2, '0')}`;
    }

    return `${year}-${slashMatch[2].padStart(2, '0')}-${slashMatch[1].padStart(2, '0')}`;
  }

  const parsedDate = new Date(trimmedValue);
  if (Number.isNaN(parsedDate.getTime())) {
    return trimmedValue;
  }

  return parsedDate.toISOString().split('T')[0];
}

export function buildNextFunctionalityCode(
  moduleName: string,
  functionalities: Array<Pick<Functionality, 'id' | 'module'>>,
) {
  if (!moduleName) return '';

  const prefix = moduleName.trim().substring(0, 4).toUpperCase().replace(/[^A-Z0-9]/g, '');

  const nextSequence =
    functionalities
      .filter(item => item.id.startsWith(`${prefix}-`))
      .map(item => {
        const match = item.id.match(new RegExp(`^${prefix}-(\\d+)$`));
        return match ? Number.parseInt(match[1], 10) : 0;
      })
      .reduce((max, current) => Math.max(max, current), 0) + 1;

  return `${prefix}-${nextSequence.toString().padStart(2, '0')}`;
}

function mapFunctionality(document: FunctionalityDto): Functionality {
  const impactLevel = impactFromApi(document.impactLevel);
  const probabilityLevel = probabilityFromApi(document.probabilityLevel);

  return {
    documentId: document.documentId,
    id: document.code,
    projectId: document.project?.key || '',
    module: document.module?.name || '',
    name: document.name,
    jiraIssueKey: document.jiraIssueKey || '',
    jiraTaskUrl: document.jiraTaskUrl || '',
    jiraIssueType: document.jiraIssueType || '',
    roles: (document.personaRoles || []).map(role => role.name),
    testTypes: (document.testTypes || []).map(type => testTypeFromApi(type)),
    isCore: Boolean(document.isCore),
    isRegression: Boolean(document.isRegression),
    isSmoke: Boolean(document.isSmoke),
    lastFunctionalChangeAt: normalizeDateOnly(document.lastFunctionalChangeAt),
    deliveryDate: normalizeDateOnly(document.deliveryDate),
    status: testStatusFromApi(document.status),
    priority: priorityFromApi(document.priority),
    impactLevel,
    probabilityLevel,
    riskLevel: calculateRiskLevel(impactLevel, probabilityLevel),
    sprint: document.sprint?.name,
    storyId: document.storyLegacyId,
    deliveryUnitId: document.deliveryUnit?.documentId,
    deliveryUnitName: document.deliveryUnit?.periodLabel
      ? `${document.deliveryUnit.name} - ${document.deliveryUnit.periodLabel}`
      : document.deliveryUnit?.name,
    sortOrder: typeof document.sortOrder === 'number' ? document.sortOrder : undefined,
  };
}

export async function getFunctionalities(projectId?: string) {
  const documents = await listDocuments<FunctionalityDto>('/api/functionalities', {
    'populate[project][fields][0]': 'key',
    'populate[module][fields][0]': 'name',
    'populate[personaRoles][fields][0]': 'name',
    'populate[sprint][fields][0]': 'name',
    'populate[deliveryUnit][fields][0]': 'name',
    'populate[deliveryUnit][fields][1]': 'periodLabel',
    'populate[deliveryUnit][fields][2]': 'type',
    ...(projectId ? { 'filters[project][key][$eq]': projectId } : {}),
    'sort[0]': 'sortOrder:asc',
    'sort[1]': 'createdAt:asc',
  });

  const mappedDocuments = documents.map((document, index) => {
    const mapped = mapFunctionality(document);
    return {
      ...mapped,
      sortOrder:
        typeof mapped.sortOrder === 'number' && Number.isFinite(mapped.sortOrder)
          ? mapped.sortOrder
          : index,
    };
  });

  if (!projectId) {
    return mappedDocuments;
  }

  return mappedDocuments.filter(item => item.projectId === projectId);
}

export async function getNextFunctionalityCode(projectId: string, moduleName: string) {
  const functionalities = await getFunctionalities(projectId);
  return buildNextFunctionalityCode(moduleName, functionalities);
}

export async function saveFunctionality(functionality: Functionality) {
  const context = await findProjectContext(functionality.projectId);
  if (!context) {
    throw new Error(`Project ${functionality.projectId} is not available in the workspace.`);
  }

  const selectedRoles = functionality.roles || [];

  const [modules, roles, sprints] = await Promise.all([
    getModules(functionality.projectId),
    getRoles(functionality.projectId),
    getSprints(functionality.projectId),
  ]);

  const module = modules.find(item => item.name === functionality.module);
  const sprint = sprints.find(item => item.name === functionality.sprint);
  const personaRoles = roles
    .filter(item => selectedRoles.includes(item.name))
    .map(item => ({ documentId: item.id }));

  const saved = await upsertDocument<FunctionalityDto>(
    '/api/functionalities',
    functionality.documentId || null,
    {
      code: functionality.id,
      name: functionality.name,
      jiraIssueKey: functionality.jiraIssueKey?.trim() || null,
      jiraTaskUrl: functionality.jiraTaskUrl?.trim() || null,
      jiraIssueType: functionality.jiraIssueType?.trim() || null,
      testTypes: (functionality.testTypes?.length
        ? functionality.testTypes
        : [TestType.FUNCTIONAL]
      ).map(testTypeToApi),
      isCore: Boolean(functionality.isCore),
      isRegression: functionality.isRegression,
      isSmoke: functionality.isSmoke,
      lastFunctionalChangeAt: normalizeDateOnly(functionality.lastFunctionalChangeAt) || null,
      deliveryDate: normalizeDateOnly(functionality.deliveryDate) || null,
      status: testStatusToApi(functionality.status),
      priority: priorityToApi(functionality.priority),
      impactLevel: impactToApi(functionality.impactLevel),
      probabilityLevel: probabilityToApi(functionality.probabilityLevel),
      storyLegacyId: functionality.storyId || null,
      sortOrder:
        typeof functionality.sortOrder === 'number' && Number.isFinite(functionality.sortOrder)
          ? functionality.sortOrder
          : 0,
      organization: relation(context.organizationDocumentId),
      project: relation(context.documentId),
      module: relation(module?.id),
      sprint: relation(sprint?.id),
      deliveryUnit: functionality.deliveryUnitId ? relation(functionality.deliveryUnitId) : null,
      personaRoles: personaRoles.length ? { connect: personaRoles } : { set: [] },
    },
  );

  return mapFunctionality(saved);
}

export class FunctionalityHasTestCasesError extends Error {
  constructor(public functionalityDocumentId: string, public caseCount?: number) {
    super('FUNCTIONALITY_HAS_TEST_CASES');
  }
}

export function functionalityDeletionConflict(error: unknown) {
  if (error instanceof FunctionalityHasTestCasesError) return error;
  // toApiError exposes the original Axios error, not the server's details.
  if (!isAxiosError(error) || error.response?.status !== 409) return undefined;
  const details = error.response.data?.error?.details;
  if (details?.code !== 'FUNCTIONALITY_HAS_TEST_CASES' ||
      typeof details.functionalityDocumentId !== 'string' || !details.functionalityDocumentId) return undefined;
  return new FunctionalityHasTestCasesError(details.functionalityDocumentId,
    Number.isSafeInteger(details.caseCount) && details.caseCount >= 0 ? details.caseCount : undefined);
}

export async function getFunctionalityCaseCount(projectId: string, functionalityDocumentId: string) {
  if (!projectId || !functionalityDocumentId) throw new Error('Missing deletion scope.');
  const response = await Http.get('/api/test-cases', { params: {
    'filters[project][key][$eq]': projectId,
    'filters[functionality][documentId][$eq]': functionalityDocumentId,
    'pagination[pageSize]': 1,
    'pagination[withCount]': true,
    'fields[0]': 'documentId',
  } });
  const count = response.data?.meta?.pagination?.total;
  if (!Array.isArray(response.data?.data) || !Number.isSafeInteger(count) || count < 0) {
    throw new Error('Invalid associated case count.');
  }
  return count as number;
}

export async function removeFunctionality(projectId: string, functionalityId: string) {
  const documents = await listDocuments<FunctionalityDto>('/api/functionalities', {
    'filters[project][key][$eq]': projectId,
    'filters[code][$eq]': functionalityId,
    'pagination[pageSize]': 1,
  }, {
    paginateAll: false,
  });

  const documentId = documents[0]?.documentId;
  if (!documentId) return;

  const count = await getFunctionalityCaseCount(projectId, documentId);
  if (count > 0) throw new FunctionalityHasTestCasesError(documentId, count);
  await deleteDocument('/api/functionalities', documentId);
}

export async function bulkUpdateFunctionalities(
  functionalities: Functionality[],
  updates: Partial<Functionality>,
) {
  // Use the exact rows selected in the UI. Re-fetching and matching by the business
  // code can silently omit rows when a bulk edit spans several modules.
  await Promise.all(functionalities.map(target => saveFunctionality({ ...target, ...updates })));
}

export async function reorderFunctionalities(
  items: Array<{ documentId: string; sortOrder: number }>,
) {
  if (items.length === 0) {
    return [];
  }

  const response = await Http.post<{ data: FunctionalityDto[] }>('/api/functionalities/reorder', {
    data: {
      items,
    },
  });

  return (response.data.data || []).map(mapFunctionality);
}

export async function bulkAddFunctionalities(functionalities: Functionality[]) {
  if (functionalities.length === 0) return 0;

  const existing = await getFunctionalities(functionalities[0].projectId);
  const existingIds = new Set(existing.map(item => item.id));
  const uniqueItems = functionalities.filter(item => !existingIds.has(item.id));

  await Promise.all(uniqueItems.map(item => saveFunctionality(item)));
  return uniqueItems.length;
}
