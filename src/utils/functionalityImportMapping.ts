import { TestType, type Functionality } from '../types';
import { tr } from '../i18n/format';
import { calculateRiskLevel } from '../modules/functionalities/utils/riskMatrix';
import {
  getImportedColumnValue,
  getImportedValueByHeaders,
  JIRA_EXPORT_HEADERS,
  type FunctionalityImportColumnId,
  type ImportedFunctionalityRow,
} from './functionalityImportColumns';
import {
  normalizeImportedImpactLevel,
  normalizeImportedPriority,
  normalizeImportedProbabilityLevel,
  normalizeImportedStatus,
  resolveImportedDate,
  resolveImportedDeliveryDate,
} from './functionalityImportValues';

type ImportedFunctionalityDraft = Functionality & {
  importReviewReasons: string[];
  isJiraRow: boolean;
};

type PreparedFunctionalityImport = {
  functionalities: Functionality[];
  reviewRows: Array<{
    id: string;
    name: string;
    reasons: string[];
  }>;
  jiraRowsDetected: number;
};

function parseBooleanLike(value: unknown) {
  const normalized = String(value ?? '')
    .trim()
    .toLowerCase();

  return (
    normalized === 'true' || normalized === 'sí' || normalized === 'si' || normalized === 'yes'
  );
}

function normalizeComparableText(value: string | undefined) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function resolveImportedSprint(
  value: unknown,
  availableSprints: string[],
): {
  sprint?: string;
  reviewReason?: string;
} {
  const candidate = String(value ?? '').trim();
  if (!candidate) {
    return {};
  }

  const normalizedCandidate = normalizeComparableText(candidate);
  const matchedSprint = availableSprints.find(
    sprintName => normalizeComparableText(sprintName) === normalizedCandidate,
  );

  if (matchedSprint) {
    return { sprint: matchedSprint };
  }

  return {
    reviewReason: tr('planning.fn.import.sprintMissing', { sprint: candidate }),
  };
}

function isJiraImportedRow(item: ImportedFunctionalityRow) {
  return Boolean(getImportedValueByHeaders(item, JIRA_EXPORT_HEADERS));
}

function readText(item: ImportedFunctionalityRow, column: FunctionalityImportColumnId) {
  return String(getImportedColumnValue(item, column) ?? '').trim();
}

export function mapImportedRowsToFunctionalities(
  importedData: ImportedFunctionalityRow[],
  projectId: string | undefined,
  availableSprints: string[],
): PreparedFunctionalityImport {
  const drafts = importedData.map((item, index) => {
    const rawRoles = getImportedColumnValue(item, 'roles');
    const roles = Array.isArray(rawRoles)
      ? rawRoles
      : String(rawRoles ?? '')
          .split(',')
          .map((role: string) => role.trim())
          .filter(Boolean);
    const isJiraRow = isJiraImportedRow(item);
    const importedSprint = resolveImportedSprint(
      getImportedColumnValue(item, 'sprint'),
      availableSprints,
    );
    const reviewReasons = importedSprint.reviewReason ? [importedSprint.reviewReason] : [];
    const impactLevel = normalizeImportedImpactLevel(getImportedColumnValue(item, 'impactLevel'));
    const probabilityLevel = normalizeImportedProbabilityLevel(
      getImportedColumnValue(item, 'probabilityLevel'),
    );

    return {
      id: readText(item, 'id') || `IMP-${Date.now()}-${index}`,
      projectId: projectId || '',
      module:
        readText(item, 'module') ||
        (isJiraRow ? tr('planning.fn.import.moduleFromJira') : tr('planning.fn.import.moduleDefault')),
      name: readText(item, 'name') || tr('planning.fn.import.noName'),
      jiraIssueKey: readText(item, 'jiraIssueKey'),
      jiraTaskUrl: readText(item, 'jiraTaskUrl'),
      jiraIssueType: readText(item, 'jiraIssueType'),
      roles: roles.length > 0 ? roles : ['Todos'],
      testTypes: [TestType.FUNCTIONAL],
      isCore: parseBooleanLike(getImportedColumnValue(item, 'isCore')),
      isRegression: parseBooleanLike(getImportedColumnValue(item, 'isRegression')),
      isSmoke: parseBooleanLike(getImportedColumnValue(item, 'isSmoke')),
      lastFunctionalChangeAt: resolveImportedDate(
        getImportedColumnValue(item, 'lastFunctionalChangeAt'),
      ).value,
      deliveryDate: resolveImportedDeliveryDate(getImportedColumnValue(item, 'deliveryDate')).value,
      status: normalizeImportedStatus(getImportedColumnValue(item, 'status')),
      priority: normalizeImportedPriority(getImportedColumnValue(item, 'priority')),
      impactLevel,
      probabilityLevel,
      riskLevel: calculateRiskLevel(impactLevel, probabilityLevel),
      sprint: importedSprint.sprint,
      importReviewReasons: reviewReasons,
      isJiraRow,
    } satisfies ImportedFunctionalityDraft;
  });

  return {
    functionalities: drafts.map(({ importReviewReasons, isJiraRow, ...functionality }) => functionality),
    reviewRows: drafts
      .filter(item => item.importReviewReasons.length > 0)
      .map(item => ({
        id: item.id,
        name: item.name,
        reasons: item.importReviewReasons,
      })),
    // «Jira Key» también la trae una exportación propia: eso no la convierte en una de Jira.
    jiraRowsDetected: drafts.filter(item => item.isJiraRow && item.jiraIssueKey).length,
  };
}
