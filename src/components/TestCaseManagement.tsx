import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { BugitoEmpty } from './bugito/BugitoEmpty';
import {
  Table,
  Button,
  Modal,
  Form,
  Input,
  Select,
  Space,
  Switch,
  Tag,
  Card,
  Typography,
  message,
  Tooltip,
  Alert,
  List,
  Tabs,
  Dropdown,
  Descriptions,
} from 'antd';
import {
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
  FileTextOutlined,
  ThunderboltOutlined,
  CopyOutlined,
  CloseOutlined,
  ArrowUpOutlined,
  ArrowLeftOutlined,
  ArrowRightOutlined,
  ArrowDownOutlined,
  MenuOutlined,
  DownOutlined,
  RightOutlined,
  InfoCircleOutlined,
  SearchOutlined,
  MoreOutlined,
  HolderOutlined,
  CheckCircleFilled,
  DownloadOutlined,
} from '@ant-design/icons';
import {
  AutomationResultStatus,
  AutomationStatus,
  AutomationTool,
  AutomationType,
  ACTIVE_AUTOMATION_TOOLS,
  Priority,
  TestCase,
  TestType,
  deriveAutomationStatus,
  isAutomatedCoverageStatus,
} from '../types';
import { useTranslation } from 'react-i18next';
import { toApiError } from '../config/http';
import { formatDateTime, tr } from '../i18n/format';
import {
  labelAutomationResultStatus,
  labelAutomationStatus,
  labelAutomationTool,
  labelAutomationType,
  labelPriority,
  labelTestType,
} from '../i18n/labels';
import { useTestCases } from '../modules/test-cases/hooks/useTestCases';
import { caseTypeOptions, normalizeCaseType, caseToolOptions, normalizeCaseTool, validatedCaseTool } from '../modules/test-cases/utils/caseAuthoring';
import { downloadCasesText } from '../modules/test-cases/utils/exportCasesText';
import { ExportAutomationReferencesButton } from '../modules/test-cases/components/ExportAutomationReferencesButton';
import { BulkPasteCasesModal } from '../modules/test-cases/components/BulkPasteCasesModal';
import { useTestCaseTemplates } from '../modules/test-case-templates/hooks/useTestCaseTemplates';
import { PlanBillingBanner } from '../modules/plans/components/PlanBillingBanner';
import { startUpgradeRequestFlow } from '../modules/plans/services/billingService';
import { useWorkspaceAccess } from '../modules/workspace/hooks/useWorkspaceAccess';
import { canManageCanvas } from '../modules/canvas/hooks/canvasUiModel';
import { hasMeaningfulEvidenceContent, normalizeEvidenceHtml } from '../utils/evidenceRichText';
import { PlanUpgradeCard } from '../modules/plans/components/PlanUpgradeCard';
import { UpgradeModal } from '../modules/plans/components/UpgradeModal';
import {
  buildProjectUpgradeWhatsAppUrl,
  normalizeOrganizationPlan,
} from '../modules/projects/utils/projectUpgrade';
import { useGrowthPricing } from '../modules/plans/hooks/useGrowthPricing';

const { Text } = Typography;
const EvidenceRichEditor = lazy(() => import('./EvidenceRichEditor'));
const automationStatusOptions = Object.values(AutomationStatus);
const automationTypeOptions = Object.values(AutomationType);
const automationToolOptions = [...ACTIVE_AUTOMATION_TOOLS];
const automationResultStatusOptions = Object.values(AutomationResultStatus);
const automationStatusGuidanceKeys: Record<AutomationStatus, string> = {
  [AutomationStatus.NOT_AUTOMATED]: 'planning.cases.guidance.notAutomated',
  [AutomationStatus.CANDIDATE]: 'planning.cases.guidance.candidate',
  [AutomationStatus.AUTOMATED]: 'planning.cases.guidance.automated',
  [AutomationStatus.OBSOLETE]: 'planning.cases.guidance.obsolete',
};
const automationFilterOptions = [
  { labelKey: 'planning.cases.filter.all', value: 'all' },
  { labelKey: 'planning.cases.filter.automated', value: 'automated' },
  { labelKey: 'planning.cases.filter.candidate', value: 'candidate' },
  { labelKey: 'planning.cases.filter.obsolete', value: 'obsolete' },
  { labelKey: 'planning.cases.filter.manual', value: 'manual' },
] as const;

function getAutomationStatusColor(status?: AutomationStatus) {
  switch (status) {
    case AutomationStatus.AUTOMATED:
      return 'green';
    case AutomationStatus.CANDIDATE:
      return 'gold';
    case AutomationStatus.OBSOLETE:
      return 'red';
    case AutomationStatus.NOT_AUTOMATED:
    default:
      return 'default';
  }
}

function getAutomationResultColor(status?: AutomationResultStatus) {
  switch (status) {
    case AutomationResultStatus.PASSED:
      return 'green';
    case AutomationResultStatus.FAILED:
      return 'red';
    case AutomationResultStatus.SKIPPED:
      return 'gold';
    case AutomationResultStatus.UNKNOWN:
    default:
      return 'default';
  }
}

function formatAutomationRunAt(value?: string) {
  if (!value) return tr('planning.cases.noRunRecorded');

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;

  return formatDateTime(parsed, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function TestCaseRichTextEditorField(props: React.ComponentProps<typeof EvidenceRichEditor>) {
  const { t } = useTranslation();
  return (
    <Suspense fallback={<div className="py-3 text-sm text-slate-400">{t('planning.cases.loadingEditor')}</div>}>
      <EvidenceRichEditor {...props} showMarkers={false} showImageUpload={false} />
    </Suspense>
  );
}

function InformativeLabel({ label, tooltip }: { label: string; tooltip: string }) {
  const { t } = useTranslation();
  return (
    <span className="inline-flex items-center gap-1.5">
      <span>{label}</span>
      <Tooltip title={tooltip}>
        <InfoCircleOutlined
          aria-label={t('planning.cases.infoAbout', { label })}
          className="cursor-help text-slate-400 hover:text-blue-600"
          tabIndex={0}
        />
      </Tooltip>
    </span>
  );
}

function renderRichTextContent(value?: string) {
  const normalizedHtml = normalizeEvidenceHtml(value);

  if (!hasMeaningfulEvidenceContent(normalizedHtml)) {
    return <p className="mt-1 text-slate-500">-</p>;
  }

  return (
    <div
      className="qa-rich-text-content mt-1 text-sm text-slate-700"
      dangerouslySetInnerHTML={{ __html: normalizedHtml }}
    />
  );
}

function buildDuplicatedTestCaseTitle(title: string, existingTitles: string[]) {
  const normalizedExistingTitles = new Set(existingTitles.map(item => item.trim().toLowerCase()));
  const copyWord = tr('planning.cases.copySuffix');
  const baseCopyTitle = `${title} (${copyWord})`;

  if (!normalizedExistingTitles.has(baseCopyTitle.trim().toLowerCase())) {
    return baseCopyTitle;
  }

  let copyIndex = 2;
  while (normalizedExistingTitles.has(`${title} (${copyWord} ${copyIndex})`.trim().toLowerCase())) {
    copyIndex += 1;
  }

  return `${title} (${copyWord} ${copyIndex})`;
}

function getStableSortOrder(testCase: Pick<TestCase, 'sortOrder'>, fallback = 0) {
  return typeof testCase.sortOrder === 'number' && Number.isFinite(testCase.sortOrder)
    ? testCase.sortOrder
    : fallback;
}

function normalizeTestCaseOrder(testCases: TestCase[]) {
  return testCases.map((testCase, index) => ({
    ...testCase,
    sortOrder: index,
  }));
}

function moveTestCase(testCases: TestCase[], fromIndex: number, toIndex: number) {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= testCases.length ||
    toIndex >= testCases.length ||
    fromIndex === toIndex
  ) {
    return testCases;
  }

  const reordered = [...testCases];
  const [movedTestCase] = reordered.splice(fromIndex, 1);

  if (!movedTestCase) {
    return testCases;
  }

  reordered.splice(toIndex, 0, movedTestCase);
  return normalizeTestCaseOrder(reordered);
}

interface TestCaseManagementProps {
  projectId: string;
  functionalityId: string;
  functionalityDocumentId?: string;
  assertWriteActive?: () => void;
  organizationDocumentId?: string;
  functionalityName: string;
  moduleName: string;
  onClose?: () => void;
  initialCaseId?: string;
  readOnly?: boolean;
  functionalityNavigation?: {
    position: number;
    total: number;
    previousName?: string;
    nextName?: string;
    onPrevious?: () => void;
    onNext?: () => void;
  };
}

const TestCaseManagement: React.FC<TestCaseManagementProps> = ({
  projectId,
  functionalityId,
  functionalityDocumentId,
  assertWriteActive,
  organizationDocumentId,
  functionalityName,
  moduleName,
  onClose,
  initialCaseId,
  readOnly,
  functionalityNavigation,
}) => {
  const { t } = useTranslation();
  const {
    data: testCases,
    isLoading,
    isFetching,
    isError,
    error,
    refetch,
    save,
    writePending,
    writeBlocked,
    reconcileWrites,
    reorder,
    saveManyWithSingleRefresh,
    savePastedCases,
    delete: deleteTestCase,
  } = useTestCases(projectId, functionalityId, functionalityDocumentId, assertWriteActive);
  const { isViewer: workspaceIsViewer, isCollaborator, activeMembership, projectQuota, data: workspaceData, isError: workspaceIsError, canUseAi, canUseAiByRole } = useWorkspaceAccess();
  // Developer y Designer (solo lectura, desde el Canvas) no consultan plantillas: su API responde 403.
  const { data: templates = [] } = useTestCaseTemplates(isCollaborator ? undefined : projectId, moduleName);
  const isViewer = readOnly === true || (organizationDocumentId !== undefined
    ? workspaceIsError || !canManageCanvas(organizationDocumentId, workspaceData?.memberships)
    : workspaceIsViewer);
  const submittingCase = useRef(false);
  const scopedWriteLocked = Boolean(functionalityDocumentId && (writePending || writeBlocked));
  const initialCaseOpened = useRef(false);
  const [isCaseFormVisible, setIsCaseFormVisible] = useState(false);
  const [isBulkPasteOpen, setIsBulkPasteOpen] = useState(false);
  const [isUpgradeModalOpen, setIsUpgradeModalOpen] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [aiGenerationError, setAiGenerationError] = useState<string | null>(null);
  const [isReordering, setIsReordering] = useState(false);
  const [isReorderModalOpen, setIsReorderModalOpen] = useState(false);
  const [reorderDraft, setReorderDraft] = useState<TestCase[]>([]);
  const [draggedReorderTestCaseId, setDraggedReorderTestCaseId] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(5);
  const [generatedForFunctionalityId, setGeneratedForFunctionalityId] = useState<string | null>(
    null,
  );
  const [editingTestCase, setEditingTestCase] = useState<TestCase | null>(null);
  const [automationFilter, setAutomationFilter] =
    useState<(typeof automationFilterOptions)[number]['value']>('all');
  const [testCaseSearch, setTestCaseSearch] = useState('');
  const [isAutomationSectionExpanded, setIsAutomationSectionExpanded] = useState(true);
  const [form] = Form.useForm();
  const selectedAutomationStatus = Form.useWatch<AutomationStatus>('automationStatus', form);
  const effectiveAutomationStatus =
    selectedAutomationStatus || AutomationStatus.NOT_AUTOMATED;
  const isAutomationCandidate = effectiveAutomationStatus === AutomationStatus.CANDIDATE;
  const isAutomationConfigured = effectiveAutomationStatus === AutomationStatus.AUTOMATED;
  const isAutomationObsolete = effectiveAutomationStatus === AutomationStatus.OBSOLETE;
  const showAutomationPlanningFields =
    isAutomationCandidate || isAutomationConfigured || isAutomationObsolete;
  const showAutomationImplementationFields = isAutomationConfigured || isAutomationObsolete;
  const hasGeneratedCasesForCurrentFunctionality =
    generatedForFunctionalityId === functionalityId && (testCases?.length ?? 0) > 0;
  const isGenerateAiDisabled = isGenerating || hasGeneratedCasesForCurrentFunctionality;
  const visibleTestCases = Array.isArray(testCases)
    ? [...testCases].sort((left, right) => getStableSortOrder(left) - getStableSortOrder(right))
    : [];
  const exportCasesText = () => {
    if (isLoading || isError || !visibleTestCases.length) return;
    downloadCasesText(functionalityName, visibleTestCases);
  };
  const automationSummary = useMemo(() => {
    const total = visibleTestCases.length;
    const byStatus = {
      automated: 0,
      candidate: 0,
      obsolete: 0,
      manual: 0,
    };
    const toolCounts = new Map<string, number>();
    const resultCounts = new Map<string, number>();

    for (const testCase of visibleTestCases) {
      const status = deriveAutomationStatus(testCase);
      if (status === AutomationStatus.AUTOMATED) byStatus.automated += 1;
      else if (status === AutomationStatus.CANDIDATE) byStatus.candidate += 1;
      else if (status === AutomationStatus.OBSOLETE) byStatus.obsolete += 1;
      else byStatus.manual += 1;

      if (testCase.automationTool) {
        toolCounts.set(testCase.automationTool, (toolCounts.get(testCase.automationTool) || 0) + 1);
      }

      if (testCase.lastAutomationStatus) {
        resultCounts.set(
          testCase.lastAutomationStatus,
          (resultCounts.get(testCase.lastAutomationStatus) || 0) + 1,
        );
      }
    }

    const automatedCoverage = total > 0 ? Math.round((byStatus.automated / total) * 100) : 0;
    const candidateCoverage = total > 0 ? Math.round((byStatus.candidate / total) * 100) : 0;
    const leadingTool =
      [...toolCounts.entries()].sort((left, right) => right[1] - left[1])[0]?.[0] || null;
    const leadingResult =
      [...resultCounts.entries()].sort((left, right) => right[1] - left[1])[0]?.[0] || null;
    const trackedAutomationCases = visibleTestCases.filter(testCase => {
      const status = deriveAutomationStatus(testCase);
      return (
        status === AutomationStatus.AUTOMATED ||
        Boolean(testCase.automationTool) ||
        Boolean(testCase.lastAutomationStatus) ||
        Boolean(testCase.lastAutomationRunAt)
      );
    });
    const latestRunByTool = automationToolOptions
      .map(tool => {
        const casesForTool = trackedAutomationCases.filter(testCase => testCase.automationTool === tool);
        const latestCase = [...casesForTool]
          .filter(testCase => testCase.lastAutomationRunAt)
          .sort(
            (left, right) =>
              new Date(right.lastAutomationRunAt || 0).getTime() -
              new Date(left.lastAutomationRunAt || 0).getTime(),
          )[0];

        return {
          tool,
          totalCases: casesForTool.length,
          latestCase: latestCase || null,
        };
      })
      .filter(item => item.totalCases > 0);
    const historicalAutomationCases = [...trackedAutomationCases].sort((left, right) => {
      const rightDate = new Date(right.lastAutomationRunAt || 0).getTime();
      const leftDate = new Date(left.lastAutomationRunAt || 0).getTime();
      return rightDate - leftDate || left.title.localeCompare(right.title);
    });

    return {
      total,
      automatedCoverage,
      candidateCoverage,
      byStatus,
      leadingTool,
      leadingResult,
      resultCounts,
      latestRunByTool,
      historicalAutomationCases,
      automatedCases: visibleTestCases.filter(testCase =>
        isAutomatedCoverageStatus(deriveAutomationStatus(testCase)),
      ),
    };
  }, [visibleTestCases]);
  const filteredTestCases = useMemo(() => {
    const normalizedSearch = testCaseSearch.trim().toLocaleLowerCase();

    return visibleTestCases.filter(testCase => {
      const status = deriveAutomationStatus(testCase);

      const matchesStatus =
        automationFilter === 'all'
          ? true
          : automationFilter === 'automated'
            ? status === AutomationStatus.AUTOMATED
            : automationFilter === 'candidate'
              ? status === AutomationStatus.CANDIDATE
              : automationFilter === 'obsolete'
                ? status === AutomationStatus.OBSOLETE
                : status === AutomationStatus.NOT_AUTOMATED;

      const matchesSearch =
        normalizedSearch.length === 0 ||
        [testCase.title, testCase.id, testCase.automationReference]
          .filter(Boolean)
          .some(value => String(value).toLocaleLowerCase().includes(normalizedSearch));

      return matchesStatus && matchesSearch;
    });
  }, [
    automationFilter,
    testCaseSearch,
    visibleTestCases,
  ]);
  const loadErrorMessage = isError ? toApiError(error).message : '';
  const generateAiButtonLabel = isGenerating
    ? t('planning.cases.ai.generating')
    : hasGeneratedCasesForCurrentFunctionality
      ? t('planning.cases.ai.generated')
      : t('planning.cases.ai.generate');
  const activeOrganizationPlan = normalizeOrganizationPlan(
    projectQuota?.plan || activeMembership?.organization?.plan,
  );
  const effectiveOrganizationPlan = normalizeOrganizationPlan(
    projectQuota?.effectivePlan || projectQuota?.plan || activeMembership?.organization?.plan,
  );
  const activeBillingState = {
    planStatus:
      projectQuota?.billing?.planStatus || activeMembership?.organization?.planStatus || 'active',
    planExpiresAt:
      projectQuota?.billing?.planExpiresAt || activeMembership?.organization?.planExpiresAt || null,
    gracePeriodEndsAt:
      projectQuota?.billing?.gracePeriodEndsAt ||
      activeMembership?.organization?.gracePeriodEndsAt ||
      null,
    inGracePeriod: projectQuota?.billing?.inGracePeriod ?? false,
    downgradedToStarter: projectQuota?.billing?.downgradedToStarter ?? false,
  };
  const projectUsageCount = projectQuota?.usage?.projects ?? projectQuota?.currentCount ?? 0;
  const projectLimit = projectQuota?.limits?.projects ?? projectQuota?.limit ?? 3;
  const { usd: upgradePriceMonthlyUsd } = useGrowthPricing();
  const aiUpgradeUrl = buildProjectUpgradeWhatsAppUrl({
    organizationName: activeMembership?.organization?.name,
    currentCount: projectUsageCount,
    limit: projectLimit,
    upgradePriceMonthlyUsd,
    messageVariant: 'ai-access',
  });
  const handleUpgradeClick = async (source: string) => {
    try {
      await startUpgradeRequestFlow({
        requestedPlan: 'growth',
        source,
        currentCount: projectUsageCount,
        limitValue: projectLimit,
        contactUrl: aiUpgradeUrl,
      });
    } catch (error) {
      message.error(
        error instanceof Error ? error.message : t('planning.cases.upgradeFailed'),
      );
    }
  };
  const handleEnterpriseClick = async () => {
    try {
      await startUpgradeRequestFlow({
        requestedPlan: 'enterprise',
        source: 'test-case-upgrade-modal-enterprise',
        currentCount: projectUsageCount,
        limitValue: projectLimit,
        contactUrl: aiUpgradeUrl,
      });
    } catch (error) {
      message.error(
        error instanceof Error ? error.message : t('planning.cases.upgradeFailed'),
      );
    }
  };
  const generateAiTooltipTitle = isGenerating
    ? t('planning.cases.ai.tooltipGenerating')
    : !canUseAi
      ? t('planning.cases.ai.tooltipLocked')
      : hasGeneratedCasesForCurrentFunctionality
        ? t('planning.cases.ai.tooltipDone')
        : t('planning.cases.ai.tooltipIdle');

  const runGenerateAI = async () => {
    setIsGenerating(true);
    setAiGenerationError(null);
    try {
      const { generateTestCasesWithAI } = await import('../services/geminiService');
      const generated = await generateTestCasesWithAI(functionalityName, moduleName, projectId);
      if (!Array.isArray(generated) || generated.length === 0) {
        throw new Error(t('planning.cases.ai.noCases'));
      }
      const nextSortOrder = visibleTestCases.length;
      const generatedTestCases: TestCase[] = generated.map((tc, index) => ({
        ...tc,
        testType: normalizeCaseType(tc.testType),
        automationTool: normalizeCaseTool(tc.automationTool),
        id: `TC-AI-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        projectId,
        functionalityId,
        isAutomated: false,
        automationStatus: AutomationStatus.NOT_AUTOMATED,
        sortOrder: nextSortOrder + index,
      }));

      await saveManyWithSingleRefresh(generatedTestCases);
      setGeneratedForFunctionalityId(functionalityId);

      message.success(t('planning.cases.ai.generatedCount', { count: generated.length }));
    } catch (error) {
      console.error('AI Generation error:', error);
      const msg = (error instanceof Error ? error.message : (error as any)?.message) || '';
      const anyErr: any = error as any;
      const nestedMessage = (anyErr?.error?.message || anyErr?.message || '').toString();
      const reason = anyErr?.error?.details?.[0]?.reason || anyErr?.details?.[0]?.reason;
      const isLeakedKey =
        msg === 'GEMINI_API_KEY_LEAKED' || /reported as leaked/i.test(nestedMessage);
      const isInvalidKey =
        msg === 'GEMINI_API_KEY_INVALID' ||
        isLeakedKey ||
        reason === 'API_KEY_INVALID' ||
        /api key not valid/i.test(nestedMessage);

      if (msg === 'AI_PROVIDER_MISSING' || msg === 'GEMINI_API_KEY_MISSING') {
        setAiGenerationError(t('planning.cases.ai.notConfigured'));
      } else if (isInvalidKey) {
        setAiGenerationError(
          isLeakedKey
            ? t('planning.cases.ai.keyLeaked')
            : t('planning.cases.ai.keyInvalid'),
        );
      } else {
        setAiGenerationError(msg || t('planning.cases.ai.failed'));
      }
    } finally {
      setIsGenerating(false);
    }
  };

  const handleGenerateAI = async () => {
    if (isGenerateAiDisabled) return;
    if (!canUseAi) {
      message.warning(t('planning.cases.ai.growthOnly'));
      return;
    }

    await runGenerateAI();
  };

  const openCaseForm = (testCase?: TestCase) => {
    setIsAutomationSectionExpanded(true);
    if (testCase) {
      setEditingTestCase(testCase);
      form.setFieldsValue({
        ...testCase,
        automationStatus: deriveAutomationStatus(testCase),
      });
    } else {
      setEditingTestCase(null);
      form.resetFields();
    }
    setIsCaseFormVisible(true);
  };

  // The Canvas link resolves a persistence ID, never a title or a business-code alias.
  // This component is keyed by project/functionality/case by the Canvas wrapper.
  useEffect(() => {
    if (!initialCaseId || initialCaseOpened.current || isViewer || isLoading || isError) return;
    const target = testCases?.find(item =>
      item.documentId === initialCaseId && item.projectId === projectId &&
      item.functionalityId === functionalityId,
    );
    if (!target) return;
    initialCaseOpened.current = true;
    openCaseForm(target);
  }, [initialCaseId, isViewer, isLoading, isError, testCases, projectId, functionalityId]);

  const handleCancel = () => {
    setIsCaseFormVisible(false);
    form.resetFields();
  };

  const handleTemplateSelect = (templateId?: string) => {
    const template = templates.find(item => item.id === templateId);

    if (!template) return;

    form.setFieldsValue({
      description: template.description,
      preconditions: template.preconditions,
      testSteps: template.testSteps,
      expectedResult: template.expectedResult,
      testType: normalizeCaseType(template.testType, editingTestCase?.testType),
      priority: template.priority,
      isAutomated: template.isAutomated,
      automationStatus: deriveAutomationStatus(template),
      automationType: template.automationType,
      automationTool: normalizeCaseTool(template.automationTool, editingTestCase?.automationTool),
      automationReference: template.automationReference,
      automationOwner: template.automationOwner,
    });
  };

  const onFinish = (values: any) => {
    if (functionalityDocumentId && (submittingCase.current || scopedWriteLocked)) return;
    const formValues = form.getFieldsValue(true);
    const mergedValues = {
      ...formValues,
      ...values,
    };
    const nextSortOrder =
      visibleTestCases.length > 0
        ? Math.max(...visibleTestCases.map(testCase => getStableSortOrder(testCase))) + 1
        : 0;
    const automationStatus = mergedValues.automationStatus || AutomationStatus.NOT_AUTOMATED;
    let automationTool: AutomationTool | undefined;
    try {
      automationTool = validatedCaseTool(mergedValues.automationTool, automationStatus, editingTestCase?.automationTool,
        editingTestCase ? { originalAutomationStatus: deriveAutomationStatus(editingTestCase) } : undefined);
    } catch (error) {
      form.setFields([{ name: 'automationTool', errors: [(error as Error).message] }]);
      return;
    }
    const newTestCase: TestCase = {
      ...mergedValues,
      testType: normalizeCaseType(mergedValues.testType, editingTestCase?.testType),
      id: editingTestCase?.id || `TC-${Date.now()}`,
      projectId,
      functionalityId,
      automationStatus,
      automationType: mergedValues.automationType,
      automationTool,
      automationReference: mergedValues.automationReference || '',
      automationOwner: mergedValues.automationOwner || '',
      lastAutomationStatus:
        automationStatus === AutomationStatus.AUTOMATED
          ? mergedValues.lastAutomationStatus || AutomationResultStatus.UNKNOWN
          : undefined,
      lastAutomationRunAt:
        automationStatus === AutomationStatus.AUTOMATED
          ? mergedValues.lastAutomationRunAt || ''
          : undefined,
      isAutomated: isAutomatedCoverageStatus(automationStatus),
      sortOrder: editingTestCase?.sortOrder ?? nextSortOrder,
    };

    if (functionalityDocumentId) submittingCase.current = true;
    save(newTestCase, {
      onSuccess: () => {
        submittingCase.current = false;
        message.success(editingTestCase ? t('planning.cases.msg.updated') : t('planning.cases.msg.created'));
        setIsCaseFormVisible(false);
        form.resetFields();
        void refetch();
      },
      onError: () => {
        submittingCase.current = false;
        message.error(t('planning.cases.msg.saveError'));
      },
    });
  };

  const handleDelete = (id: string) => {
    deleteTestCase(id, {
      onSuccess: () => {
        message.success(t('planning.cases.msg.deleted'));
      },
      onError: () => {
        message.error(t('planning.cases.msg.deleteError'));
      },
    });
  };

  const handleDuplicate = (testCase: TestCase) => {
    const nextSortOrder =
      visibleTestCases.length > 0
        ? Math.max(...visibleTestCases.map(item => getStableSortOrder(item))) + 1
        : 0;
    const duplicatedTestCase: TestCase = {
      ...testCase,
      documentId: undefined,
      testType: normalizeCaseType(testCase.testType),
      automationTool: normalizeCaseTool(testCase.automationTool),
      id: `TC-${Date.now()}`,
      title: buildDuplicatedTestCaseTitle(
        testCase.title,
        visibleTestCases.map(item => item.title),
      ),
      sortOrder: nextSortOrder,
    };

    if (deriveAutomationStatus(duplicatedTestCase) === AutomationStatus.AUTOMATED && !duplicatedTestCase.automationTool) {
      openCaseForm();
      form.setFieldsValue(duplicatedTestCase);
      return;
    }

    save(duplicatedTestCase, {
      onSuccess: () => {
        message.success(t('planning.cases.msg.duplicated'));
      },
      onError: () => {
        message.error(t('planning.cases.msg.duplicateError'));
      },
    });
  };

  const handlePersistReorder = async (changedTestCases: TestCase[]) => {
    setIsReordering(true);
    try {
      const items = changedTestCases
        .filter(
          (testCase): testCase is TestCase & { documentId: string; sortOrder: number } =>
            Boolean(testCase.documentId) &&
            typeof testCase.sortOrder === 'number' &&
            Number.isFinite(testCase.sortOrder),
        )
        .map(testCase => ({
          documentId: testCase.documentId,
          sortOrder: testCase.sortOrder,
        }));

      if (items.length > 0) {
        await reorder(items);
      }
      message.success(t('planning.cases.msg.orderUpdated'));
      return true;
    } catch (error) {
      message.error(
        error instanceof Error
          ? toApiError(error).message
          : t('planning.cases.msg.orderError'),
      );
      return false;
    } finally {
      setIsReordering(false);
    }
  };

  const handleMoveTestCase = async (testCaseId: string, direction: 'up' | 'down') => {
    const currentIndex = visibleTestCases.findIndex(testCase => testCase.id === testCaseId);

    if (currentIndex === -1) {
      return;
    }

    const targetIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1;
    if (targetIndex < 0 || targetIndex >= visibleTestCases.length) {
      return;
    }

    const reorderedTestCases = moveTestCase(visibleTestCases, currentIndex, targetIndex);
    const originalById = new Map(visibleTestCases.map(testCase => [testCase.id, testCase]));
    const changedTestCases = reorderedTestCases.filter(
      testCase => originalById.get(testCase.id)?.sortOrder !== testCase.sortOrder,
    );
    await handlePersistReorder(changedTestCases);
  };

  const openReorderModal = () => {
    setReorderDraft(visibleTestCases);
    setDraggedReorderTestCaseId(null);
    setIsReorderModalOpen(true);
  };

  const moveReorderDraftItem = (sourceId: string, targetId: string) => {
    if (sourceId === targetId) return;

    setReorderDraft(current => {
      const sourceIndex = current.findIndex(testCase => testCase.id === sourceId);
      const targetIndex = current.findIndex(testCase => testCase.id === targetId);

      if (sourceIndex < 0 || targetIndex < 0) return current;

      const next = [...current];
      const [movedTestCase] = next.splice(sourceIndex, 1);
      next.splice(targetIndex, 0, movedTestCase);
      return next;
    });
  };

  const handleSaveTestCaseOrder = async () => {
    const reorderedTestCases = normalizeTestCaseOrder(reorderDraft);
    const originalById = new Map(visibleTestCases.map(testCase => [testCase.id, testCase]));
    const changedTestCases = reorderedTestCases.filter(
      testCase => originalById.get(testCase.id)?.sortOrder !== testCase.sortOrder,
    );

    if (await handlePersistReorder(changedTestCases)) {
      setIsReorderModalOpen(false);
      setDraggedReorderTestCaseId(null);
    }
  };

  const handleTableRowDrop = async (targetTestCaseId: string) => {
    const sourceTestCaseId = draggedReorderTestCaseId;
    setDraggedReorderTestCaseId(null);

    if (!sourceTestCaseId || sourceTestCaseId === targetTestCaseId) return;

    const sourceIndex = visibleTestCases.findIndex(testCase => testCase.id === sourceTestCaseId);
    const targetIndex = visibleTestCases.findIndex(testCase => testCase.id === targetTestCaseId);
    if (sourceIndex < 0 || targetIndex < 0) return;

    const reorderedTestCases = moveTestCase(visibleTestCases, sourceIndex, targetIndex);
    const originalById = new Map(visibleTestCases.map(testCase => [testCase.id, testCase]));
    const changedTestCases = reorderedTestCases.filter(
      testCase => originalById.get(testCase.id)?.sortOrder !== testCase.sortOrder,
    );
    await handlePersistReorder(changedTestCases);
  };

  const columns = [
    {
      title: '',
      key: 'drag-handle',
      width: 36,
      align: 'center' as const,
      render: (_: unknown, record: TestCase) => (
        <Tooltip title={isViewer ? undefined : t('planning.cases.col.dragToSort')}>
          <span
            draggable={!isViewer && !functionalityDocumentId && !isReordering}
            aria-label={t('planning.cases.col.dragCase')}
            className={`inline-flex h-7 w-7 items-center justify-center text-slate-400 ${
              isViewer || isReordering
                ? 'cursor-default opacity-50'
                : 'cursor-grab hover:text-slate-600 active:cursor-grabbing'
            }`}
            onDragStart={event => {
              setDraggedReorderTestCaseId(record.id);
              event.dataTransfer.effectAllowed = 'move';
              event.dataTransfer.setData('text/plain', record.id);
            }}
            onDragEnd={() => setDraggedReorderTestCaseId(null)}
          >
            <HolderOutlined />
          </span>
        </Tooltip>
      ),
    },
    Table.EXPAND_COLUMN,
    {
      title: t('planning.cases.col.title'),
      dataIndex: 'title',
      key: 'title',
      ellipsis: true,
    },
    {
      title: t('planning.cases.col.type'),
      dataIndex: 'testType',
      key: 'testType',
      width: 120,
      render: (type: TestType) => <Tag color="blue">{labelTestType(type, t)}</Tag>,
    },
    {
      title: t('planning.cases.col.automation'),
      dataIndex: 'isAutomated',
      key: 'isAutomated',
      width: 160,
      render: (_: boolean | undefined, record: TestCase) => {
        const automationStatus = deriveAutomationStatus(record);
        return <Tag color={getAutomationStatusColor(automationStatus)}>{labelAutomationStatus(automationStatus, t)}</Tag>;
      },
    },
    {
      title: t('planning.cases.col.priority'),
      dataIndex: 'priority',
      key: 'priority',
      width: 120,
      render: (priority: Priority) => {
        const colors = {
          [Priority.CRITICAL]: 'magenta',
          [Priority.HIGH]: 'red',
          [Priority.MEDIUM]: 'orange',
          [Priority.LOW]: 'green',
        };
        return <Tag color={colors[priority]}>{labelPriority(priority, t)}</Tag>;
      },
    },
    {
      title: t('planning.cases.col.actions'),
      key: 'actions',
      width: 120,
      align: 'center' as const,
      render: (_: any, record: TestCase) => (
        <div className="flex flex-nowrap items-center justify-center gap-1">
          {!isViewer ? (
            <>
              <Tooltip title={t('planning.cases.col.editCase')}>
                <Button
                  size="small"
                  type="text"
                  icon={<EditOutlined />}
                  onClick={() => openCaseForm(record)}
                />
              </Tooltip>
              <Dropdown
                trigger={['click']}
                placement="bottomRight"
                menu={{
                  items: [
                    { key: 'duplicate', icon: <CopyOutlined />, label: t('planning.cases.col.duplicate') },
                    {
                      key: 'move-up',
                      icon: <ArrowUpOutlined />,
                      label: t('planning.cases.col.moveUp'),
                      disabled:
                        Boolean(functionalityDocumentId) || isReordering ||
                        visibleTestCases.findIndex(item => item.id === record.id) === 0,
                    },
                    {
                      key: 'move-down',
                      icon: <ArrowDownOutlined />,
                      label: t('planning.cases.col.moveDown'),
                      disabled:
                        Boolean(functionalityDocumentId) || isReordering ||
                        visibleTestCases.findIndex(item => item.id === record.id) ===
                          visibleTestCases.length - 1,
                    },
                    { type: 'divider' },
                    { key: 'delete', icon: <DeleteOutlined />, label: t('planning.cases.col.delete'), disabled: Boolean(functionalityDocumentId), danger: true },
                  ],
                  onClick: ({ key }) => {
                    if (key === 'duplicate') handleDuplicate(record);
                    if (key === 'move-up') void handleMoveTestCase(record.id, 'up');
                    if (key === 'move-down') void handleMoveTestCase(record.id, 'down');
                    if (key === 'delete') {
                      Modal.confirm({
                        title: t('planning.cases.deleteConfirm.title'),
                        content: t('planning.cases.deleteConfirm.content'),
                        okText: t('planning.cases.col.delete'),
                        okButtonProps: { danger: true },
                        cancelText: t('planning.cases.cancel'),
                        onOk: () => handleDelete(record.id),
                      });
                    }
                  },
                }}
              >
                <Button
                  size="small"
                  aria-label={t('planning.cases.col.moreActions')}
                  icon={<MoreOutlined />}
                />
              </Dropdown>
            </>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <>
      {functionalityDocumentId && writeBlocked ? (
        <Alert type="warning" showIcon title={t('planning.cases.uncertain.title')}
          description={t('planning.cases.uncertain.description')}
          action={<Button loading={writePending} disabled={writePending} onClick={() => {
            void reconcileWrites().then(() => {
              submittingCase.current = false;
              setIsCaseFormVisible(false);
              setIsBulkPasteOpen(false);
              setEditingTestCase(null);
              form.resetFields();
            }).catch(() => message.error(t('planning.cases.uncertain.reloadFailed')));
          }}>{t('planning.cases.uncertain.reload')}</Button>} />
      ) : null}
      <fieldset disabled={scopedWriteLocked} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
    <Card
      title={
        <div className="qa-test-case-management-header">
          <div className="qa-test-case-management-header__title">
            <FileTextOutlined className="shrink-0" />
            <div className="min-w-0">
              <Tooltip title={t('planning.cases.title', { name: functionalityName })}>
                <span className="qa-test-case-management-header__title-text">
                  {isCaseFormVisible
                    ? t(editingTestCase ? 'planning.cases.titleEdit' : 'planning.cases.titleNew', { name: functionalityName })
                    : t('planning.cases.title', { name: functionalityName })}
                </span>
              </Tooltip>
              {!isCaseFormVisible ? (
                <span className="mt-0.5 block text-xs font-normal text-slate-400">
                  {t('planning.cases.count', { count: visibleTestCases.length })}
                </span>
              ) : null}
            </div>
          </div>
          <div className="qa-test-case-management-header__actions">
            {isCaseFormVisible ? (
              <Button icon={<ArrowLeftOutlined />} onClick={handleCancel}>
                {t('planning.cases.backToCases')}
              </Button>
            ) : !isViewer && visibleTestCases.length > 5 ? (
              <Dropdown
                trigger={['click']}
                placement="bottomRight"
                menu={{
                  items: [
                    {
                      key: 'create-group',
                      type: 'group',
                      label: t('planning.cases.menu.create'),
                      children: [
                        { key: 'new', label: t('planning.cases.newCase'), icon: <PlusOutlined />, onClick: () => openCaseForm() },
                        { key: 'paste', label: t('planning.cases.pasteBulk'), icon: <CopyOutlined />, disabled: isLoading || isError, onClick: () => setIsBulkPasteOpen(true) },
                        { key: 'ai', label: <Tooltip title={generateAiTooltipTitle}><span>{generateAiButtonLabel}</span></Tooltip>, icon: <ThunderboltOutlined />, disabled: isGenerateAiDisabled || !canUseAi || isGenerating, onClick: () => void handleGenerateAI() },
                      ],
                    },
                    { type: 'divider' },
                    {
                      key: 'organize-group',
                      type: 'group',
                      label: t('planning.cases.menu.organize'),
                      children: [
                        { key: 'reorder', disabled: Boolean(functionalityDocumentId), label: t('planning.cases.menu.reorder'), icon: <MenuOutlined />, onClick: openReorderModal },
                        { key: 'export-text', label: t('planning.cases.exportText'), icon: <DownloadOutlined />,
                          disabled: isLoading || isError || !visibleTestCases.length, onClick: exportCasesText },
                      ],
                    },
                  ],
                }}
              >
                <Button icon={<MenuOutlined />} loading={isGenerating}>
                  {t('planning.cases.menu.manage')} <DownOutlined />
                </Button>
              </Dropdown>
            ) : !isViewer ? (
              <>
                <Tooltip title={generateAiTooltipTitle}>
                  <Button
                    icon={<ThunderboltOutlined />}
                    onClick={handleGenerateAI}
                    loading={isGenerating}
                    disabled={isGenerateAiDisabled || !canUseAi}
                    className="rounded-lg border-blue-200 text-blue-600 hover:bg-blue-50"
                  >
                    {generateAiButtonLabel}
                  </Button>
                </Tooltip>
                <Button icon={<CopyOutlined />} disabled={isLoading || isError} onClick={() => setIsBulkPasteOpen(true)}>
                  {t('planning.cases.pasteBulk')}
                </Button>
                <Button type="primary" icon={<PlusOutlined />} onClick={() => openCaseForm()}>
                  {t('planning.cases.newCase')}
                </Button>
              </>
            ) : null}
            {/* Developer y Designer no exportan: la API lo niega. */}
            {!isCaseFormVisible && !isCollaborator && (isViewer || visibleTestCases.length <= 5) && (
              <Tooltip title={t('planning.cases.exportText')}>
                <Button icon={<DownloadOutlined />} aria-label={t('planning.cases.exportText')}
                  disabled={isLoading || isError || !visibleTestCases.length} onClick={exportCasesText} />
              </Tooltip>
            )}
            {!isCaseFormVisible && !isCollaborator && (
              <ExportAutomationReferencesButton
                projectId={projectId}
                cases={visibleTestCases}
                functionalities={[{ id: functionalityId, name: functionalityName, module: moduleName }]}
                scopeName={functionalityName}
                disabled={isLoading || isError}
              />
            )}
            {onClose ? (
              <Tooltip title={t('planning.cases.close')}>
                <Button
                  type="text"
                  aria-label={t('planning.cases.close')}
                  icon={<CloseOutlined />}
                  onClick={onClose}
                />
              </Tooltip>
            ) : null}
          </div>
        </div>
      }
      className="qa-test-case-management-card shadow-none"
    >
      <div hidden={isCaseFormVisible}>
      {functionalityNavigation && functionalityNavigation.total > 0 ? (
        <nav
          aria-label={t('planning.cases.nav.label')}
          className="mb-4 flex flex-wrap items-center justify-between gap-3"
        >
          <Text type="secondary" className="min-w-0 break-words">
            {t('planning.cases.nav.position', {
              module: moduleName || t('planning.common.noModule'),
              position: functionalityNavigation.position,
              total: functionalityNavigation.total,
            })}
          </Text>
          <Space wrap>
            <Tooltip title={functionalityNavigation.previousName}>
              <Button
                icon={<ArrowLeftOutlined />}
                onClick={functionalityNavigation.onPrevious}
                disabled={!functionalityNavigation.onPrevious || isGenerating || isReordering}
                aria-label={t('planning.cases.nav.previousAria')}
              >
                {t('planning.cases.nav.previous')}
              </Button>
            </Tooltip>
            <Tooltip title={functionalityNavigation.nextName}>
              <Button
                onClick={functionalityNavigation.onNext}
                disabled={!functionalityNavigation.onNext || isGenerating || isReordering}
                aria-label={t('planning.cases.nav.nextAria')}
              >
                {t('planning.cases.nav.next')} <ArrowRightOutlined />
              </Button>
            </Tooltip>
          </Space>
        </nav>
      ) : null}
      {aiGenerationError ? (
        <Alert
          className="mb-4"
          type="error"
          showIcon
          closable
          onClose={() => setAiGenerationError(null)}
          title={t('planning.cases.ai.errorTitle')}
          description={aiGenerationError}
          action={
            <Button
              size="small"
              onClick={handleGenerateAI}
              loading={isGenerating}
              disabled={isGenerateAiDisabled || !canUseAi}
            >
              {t('planning.cases.retry')}
            </Button>
          }
        />
      ) : null}
      <PlanBillingBanner
        className="mb-4"
        organizationName={activeMembership?.organization?.name}
        contractedPlan={activeOrganizationPlan}
        effectivePlan={effectiveOrganizationPlan}
        billing={activeBillingState}
        onRenewClick={() => handleUpgradeClick('test-case-billing-banner')}
      />

      {canUseAiByRole && !canUseAi ? (
        <PlanUpgradeCard
          className="mb-4"
          variant="inline-banner"
          eyebrow={t('planning.cases.aiLock.eyebrow')}
          title={t('planning.cases.aiLock.title')}
          description={t('planning.cases.aiLock.description')}
          ctaHref={aiUpgradeUrl}
          ctaText={t('planning.cases.aiLock.cta')}
          onCtaClick={() => handleUpgradeClick('test-case-ai-lock')}
        />
      ) : null}

      {!isCollaborator && (
        <div className="mb-4">
          <Alert
            className="rounded-2xl border-sky-100 bg-sky-50/70 shadow-none"
            type="info"
            showIcon
            closable
            title={t('planning.cases.templatesTip.title')}
            description={t('planning.cases.templatesTip.description')}
          />
        </div>
      )}

      <Tabs
        className="mt-1"
        defaultActiveKey="test-cases"
        items={[
          {
            key: 'test-cases',
            label: t('planning.cases.tab.cases'),
            children: (
              <>
                <div className="mb-5 rounded-xl border border-slate-100 bg-slate-50/80 p-3">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-[minmax(200px,1fr)_minmax(150px,0.55fr)_auto]">
                    <Input
                      size="small"
                      allowClear
                      prefix={<SearchOutlined className="text-slate-400" />}
                      placeholder={t('planning.cases.search')}
                      value={testCaseSearch}
                      onChange={event => {
                        setTestCaseSearch(event.target.value);
                        setCurrentPage(1);
                      }}
                    />
                    <Select
                      size="small"
                      className="w-full"
                      value={automationFilter}
                      options={automationFilterOptions.map(option => ({
                        label: t('planning.cases.filter.statusPrefix', { label: t(option.labelKey) }),
                        value: option.value,
                      }))}
                      onChange={value => {
                        setAutomationFilter(value);
                        setCurrentPage(1);
                      }}
                    />

                    <Button
                      size="small"
                      className="w-full xl:w-auto"
                      disabled={
                        testCaseSearch.length === 0 &&
                        automationFilter === 'all'
                      }
                      onClick={() => {
                        setTestCaseSearch('');
                        setAutomationFilter('all');
                        setCurrentPage(1);
                      }}
                    >
                      {t('planning.cases.clearFilters')}
                    </Button>
                  </div>

                  <div className="mt-2 flex flex-wrap gap-2">
                    {[
                      {
                        key: 'all' as const,
                        label: t('planning.cases.chip.all'),
                        count: automationSummary.total,
                        activeClassName: 'border-blue-200 bg-blue-50 text-blue-700',
                        dotClassName: 'border-blue-500',
                      },
                      {
                        key: 'automated' as const,
                        label: t('planning.cases.chip.automated'),
                        count: automationSummary.byStatus.automated,
                        activeClassName: 'border-emerald-200 bg-emerald-50 text-emerald-700',
                        dotClassName: 'border-emerald-500',
                      },
                      {
                        key: 'candidate' as const,
                        label: t('planning.cases.chip.candidate'),
                        count: automationSummary.byStatus.candidate,
                        activeClassName: 'border-amber-200 bg-amber-50 text-amber-700',
                        dotClassName: 'border-amber-500',
                      },
                      {
                        key: 'obsolete' as const,
                        label: t('planning.cases.chip.obsolete'),
                        count: automationSummary.byStatus.obsolete,
                        activeClassName: 'border-rose-200 bg-rose-50 text-rose-700',
                        dotClassName: 'border-rose-500',
                      },
                    ].map(option => {
                      const isActive = automationFilter === option.key;
                      return (
                        <button
                          key={option.key}
                          type="button"
                          aria-pressed={isActive}
                          onClick={() => {
                            setAutomationFilter(option.key);
                            setCurrentPage(1);
                          }}
                          className={`inline-flex h-7 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                            isActive
                              ? option.activeClassName
                              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          {isActive ? (
                            <CheckCircleFilled />
                          ) : (
                            <span className={`h-3 w-3 rounded-full border ${option.dotClassName}`} />
                          )}
                          <span>{option.label}</span>
                          <span>{option.count}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {isError ? (
                  <Alert
                    type="error"
                    showIcon
                    className="mb-4"
                    title={t('planning.cases.loadError.title')}
                    description={
                      loadErrorMessage
                        ? t('planning.cases.loadError.withMessage', { message: loadErrorMessage })
                        : t('planning.cases.loadError.plain')
                    }
                    action={
                      <Button size="small" onClick={() => void refetch()} loading={isFetching}>
                        {t('planning.cases.retry')}
                      </Button>
                    }
                  />
                ) : null}

                <Table
                  key={`${testCaseSearch}-${automationFilter}-${filteredTestCases.length}`}
                  className="qa-test-case-table"
                  scroll={{ x: 'max-content' }}
                  columns={columns}
                  dataSource={filteredTestCases}
                  rowKey="id"
                  rowClassName={record =>
                    draggedReorderTestCaseId === record.id ? 'qa-test-case-table__dragging-row' : ''
                  }
                  onRow={record => ({
                    onDragOver: event => {
                      if (!isViewer && draggedReorderTestCaseId) event.preventDefault();
                    },
                    onDrop: event => {
                      event.preventDefault();
                      if (!isViewer) void handleTableRowDrop(record.id);
                    },
                  })}
                  loading={
                    isLoading || isReordering || (isFetching && visibleTestCases.length === 0)
                  }
                  pagination={{
                    current: currentPage,
                    pageSize,
                    total: filteredTestCases.length,
                    showTotal: total => t('planning.cases.count', { count: total }),
                    onChange: (page, nextPageSize) => {
                      setCurrentPage(page);
                      if (typeof nextPageSize === 'number' && nextPageSize !== pageSize) {
                        setPageSize(nextPageSize);
                      }
                    },
                  }}
                  locale={{
                    emptyText: isError
                      ? t('planning.cases.loadError.empty')
                      : (
                        <BugitoEmpty
                          pose="casos-de-prueba"
                          size={104}
                          description={t('planning.cases.emptyDescription')}
                        />
                      ),
                  }}
                  expandable={{
                    // w-0 + min-w-full: el texto expandido no cuenta para el ancho de la tabla.
                    expandedRowRender: record => (
                      <div className="w-0 min-w-full break-words rounded-lg bg-gray-50 p-4 [overflow-wrap:anywhere]">
                        {deriveAutomationStatus(record) === AutomationStatus.AUTOMATED && (
                          <section className="mb-4 rounded-lg border border-gray-200 bg-white p-4" aria-label={t('planning.cases.auto.infoTitle')}>
                            <Descriptions
                              title={t('planning.cases.auto.infoTitle')}
                              size="small"
                              column={{ xs: 1, sm: 2, md: 3 }}
                              items={[
                                { key: 'type', label: t('planning.cases.auto.type'), children: record.automationType ? labelAutomationType(record.automationType, t) : t('planning.cases.auto.unregistered') },
                                { key: 'tool', label: t('planning.cases.auto.tool'), children: record.automationTool ? labelAutomationTool(record.automationTool, t) : t('planning.cases.auto.unregistered') },
                                { key: 'owner', label: t('planning.cases.auto.owner'), children: record.automationOwner || t('planning.cases.auto.unregistered') },
                                { key: 'reference', label: t('planning.cases.auto.reference'), span: 3, children: <span className="break-all">{record.automationReference || t('planning.cases.auto.unregistered')}</span> },
                                { key: 'result', label: t('planning.cases.auto.lastResult'), children: record.lastAutomationStatus ? labelAutomationResultStatus(record.lastAutomationStatus, t) : t('planning.cases.auto.noRuns') },
                                { key: 'run', label: t('planning.cases.auto.lastRun'), children: record.lastAutomationRunAt ? formatAutomationRunAt(record.lastAutomationRunAt) : t('planning.cases.auto.noRuns') },
                              ]}
                            />
                          </section>
                        )}
                        <div className="mb-4">
                          <Text strong>{t('planning.cases.expanded.description')}</Text>
                          {renderRichTextContent(record.description)}
                        </div>
                        <div className="mb-4">
                          <Text strong>{t('planning.cases.expanded.preconditions')}</Text>
                          {renderRichTextContent(record.preconditions)}
                        </div>
                        <div className="mb-4">
                          <Text strong>{t('planning.cases.expanded.steps')}</Text>
                          {renderRichTextContent(record.testSteps)}
                        </div>
                        <div>
                          <Text strong>{t('planning.cases.expanded.expected')}</Text>
                          {renderRichTextContent(record.expectedResult)}
                        </div>
                      </div>
                    ),
                  }}
                />
              </>
            ),
          },
          {
            key: 'automation-traceability',
            label: t('planning.cases.tab.traceability'),
            children:
              automationSummary.latestRunByTool.length > 0 ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                    {automationSummary.latestRunByTool.map(item => (
                      <div
                        key={item.tool}
                        className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <span className="text-sm font-semibold text-slate-700">{labelAutomationTool(item.tool, t)}</span>
                          <Tag color="blue">
                            {t('planning.cases.count', { count: item.totalCases })}
                          </Tag>
                        </div>
                        <div className="mt-2 text-xs text-slate-500">
                          {item.latestCase ? (
                            <>
                              <div>
                                {t('planning.cases.trace.lastRun', { date: formatAutomationRunAt(item.latestCase.lastAutomationRunAt) })}
                              </div>
                              <div className="mt-1">{t('planning.cases.trace.case', { title: item.latestCase.title })}</div>
                            </>
                          ) : (
                            <div>{t('planning.cases.trace.noImported')}</div>
                          )}
                        </div>
                        {item.latestCase?.lastAutomationStatus ? (
                          <div className="mt-2">
                            <Tag
                              color={getAutomationResultColor(item.latestCase.lastAutomationStatus)}
                            >
                              {labelAutomationResultStatus(item.latestCase.lastAutomationStatus, t)}
                            </Tag>
                          </div>
                        ) : null}
                      </div>
                    ))}
                  </div>

                  <div className="rounded-2xl border border-slate-100 bg-white px-4 py-3">
                    <div className="mb-3 text-sm font-semibold text-slate-700">
                      {t('planning.cases.trace.history')}
                    </div>
                    <div className="space-y-2">
                      {automationSummary.historicalAutomationCases.slice(0, 5).map(testCase => (
                        <div
                          key={testCase.id}
                          className="flex flex-col gap-2 rounded-xl border border-slate-100 px-3 py-3 md:flex-row md:items-center md:justify-between"
                        >
                          <div>
                            <div className="text-sm font-medium text-slate-700">
                              {testCase.title}
                            </div>
                            <div className="mt-1 flex flex-wrap gap-2 text-xs text-slate-500">
                              <span>{testCase.automationTool ? labelAutomationTool(testCase.automationTool, t) : t('planning.cases.trace.noTool')}</span>
                              <span>{testCase.automationReference || t('planning.cases.trace.noReference')}</span>
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            {testCase.lastAutomationStatus ? (
                              <Tag color={getAutomationResultColor(testCase.lastAutomationStatus)}>
                                {labelAutomationResultStatus(testCase.lastAutomationStatus, t)}
                              </Tag>
                            ) : (
                              <Tag>{t('planning.cases.trace.noResult')}</Tag>
                            )}
                            <Tag color="default">
                              {formatAutomationRunAt(testCase.lastAutomationRunAt)}
                            </Tag>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl border border-slate-100 bg-slate-50 px-4 py-6 text-sm text-slate-500">
                  {t('planning.cases.trace.empty')}
                </div>
              ),
          },
        ]}
      />

      {isBulkPasteOpen && !isViewer && (
        <BulkPasteCasesModal
          key={`${projectId}-${functionalityId}`}
          projectId={projectId}
          functionalityId={functionalityId}
          functionalityName={functionalityName}
          existingCases={testCases || []}
          onSave={savePastedCases}
          onClose={() => setIsBulkPasteOpen(false)}
        />
      )}
      <UpgradeModal
        open={isUpgradeModalOpen}
        onClose={() => setIsUpgradeModalOpen(false)}
        organizationName={activeMembership?.organization?.name}
        currentPlan={effectiveOrganizationPlan}
        title={t('planning.cases.upgradeModal.title')}
        description={t('planning.cases.upgradeModal.description')}
        onUpgradeGrowth={() => handleUpgradeClick('test-case-upgrade-modal-growth')}
        onContactEnterprise={() => handleEnterpriseClick()}
      />

      <Modal
        title={t('planning.cases.reorder.title')}
        open={isReorderModalOpen}
        onCancel={() => {
          if (!isReordering) {
            setIsReorderModalOpen(false);
            setDraggedReorderTestCaseId(null);
          }
        }}
        closable={!isReordering}
        mask={{ closable: !isReordering }}
        keyboard={!isReordering}
        width={720}
        footer={[
          <Button
            key="cancel"
            disabled={isReordering}
            onClick={() => setIsReorderModalOpen(false)}
          >
            {t('planning.cases.cancel')}
          </Button>,
          <Button
            key="save"
            type="primary"
            loading={isReordering}
            onClick={() => void handleSaveTestCaseOrder()}
          >
            {t('planning.cases.reorder.save')}
          </Button>,
        ]}
      >
        <Text type="secondary" className="mb-4 block text-sm">
          {t('planning.cases.reorder.help')}
        </Text>
        <List
          className="max-h-[55vh] overflow-y-auto rounded-xl border border-slate-200"
          dataSource={reorderDraft}
          locale={{ emptyText: t('planning.cases.reorder.empty') }}
          renderItem={(testCase, index) => {
            const isDragging = draggedReorderTestCaseId === testCase.id;

            return (
              <List.Item
                key={testCase.id}
                draggable={!isReordering}
                className={`cursor-grab px-4 py-3 transition ${
                  isDragging ? 'bg-sky-50 opacity-60' : 'bg-white hover:bg-slate-50'
                } ${isReordering ? 'cursor-not-allowed' : 'active:cursor-grabbing'}`}
                onDragStart={event => {
                  setDraggedReorderTestCaseId(testCase.id);
                  event.dataTransfer.effectAllowed = 'move';
                }}
                onDragOver={event => event.preventDefault()}
                onDrop={event => {
                  event.preventDefault();
                  if (draggedReorderTestCaseId) {
                    moveReorderDraftItem(draggedReorderTestCaseId, testCase.id);
                  }
                  setDraggedReorderTestCaseId(null);
                }}
                onDragEnd={() => setDraggedReorderTestCaseId(null)}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-sky-100 text-xs font-bold text-sky-700">
                    {index + 1}
                  </span>
                  <MenuOutlined className="shrink-0 text-slate-400" />
                  <div className="min-w-0">
                    <Text strong className="block truncate text-slate-800">
                      {testCase.title || t('planning.cases.reorder.fallbackTitle')}
                    </Text>
                    <Text type="secondary" className="block truncate text-xs">
                      {labelTestType(testCase.testType, t)} - {labelPriority(testCase.priority, t)}
                    </Text>
                  </div>
                </div>
              </List.Item>
            );
          }}
        />
      </Modal>

      </div>

      {isCaseFormVisible ? (
        <Suspense fallback={<div className="py-3 text-sm text-slate-400">{t('planning.cases.loadingEditor')}</div>}>
          <Form
            form={form}
            layout="vertical"
            onFinish={onFinish}
            initialValues={{
              priority: Priority.MEDIUM,
              testType: TestType.FUNCTIONAL,
              automationStatus: AutomationStatus.NOT_AUTOMATED,
              isAutomated: false,
              lastAutomationStatus: AutomationResultStatus.UNKNOWN,
            }}
          >
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="rounded-xl border border-blue-200 bg-blue-50/50 lg:col-span-2">
                <button
                  type="button"
                  className="flex w-full items-center justify-between gap-3 rounded-xl p-4 text-left transition-colors hover:bg-blue-100/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-inset"
                  aria-expanded={isAutomationSectionExpanded}
                  aria-controls="test-case-automation-fields"
                  onClick={() => setIsAutomationSectionExpanded(current => !current)}
                >
                  <span className="flex items-center gap-2">
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-100 text-blue-600">
                      <ThunderboltOutlined />
                    </span>
                    <Text strong className="text-blue-950">
                      <InformativeLabel
                        label={t('planning.cases.form.automation')}
                        tooltip={t('planning.cases.form.automationTip')}
                      />
                    </Text>
                  </span>
                  {isAutomationSectionExpanded ? (
                    <DownOutlined className="text-blue-600" />
                  ) : (
                    <RightOutlined className="text-blue-600" />
                  )}
                </button>
                <div
                  id="test-case-automation-fields"
                  className={`${isAutomationSectionExpanded ? 'grid' : 'hidden'} grid-cols-1 gap-4 px-4 pb-4 sm:grid-cols-2`}
                >
                  <Form.Item
                    name="automationStatus"
                    label={t('planning.cases.form.status')}
                    className="sm:col-span-1"
                    rules={[{ required: true, message: t('planning.cases.form.statusRequired') }]}
                  >
                    <Select
                      options={automationStatusOptions.map(option => ({
                        label: labelAutomationStatus(option, t),
                        value: option,
                      }))}
                    />
                  </Form.Item>

                  {showAutomationPlanningFields ? (
                    <Form.Item name="automationType" label={t('planning.cases.auto.type')}>
                      <Select
                        allowClear
                        disabled={isAutomationObsolete}
                        placeholder={t('planning.cases.form.typePlaceholder')}
                        options={automationTypeOptions.map(option => ({
                          label: labelAutomationType(option, t),
                          value: option,
                        }))}
                      />
                    </Form.Item>
                  ) : null}

                  <Alert
                    className="sm:col-span-2"
                    showIcon
                    type={isAutomationObsolete ? 'warning' : 'info'}
                    title={t(automationStatusGuidanceKeys[effectiveAutomationStatus])}
                  />

                  {showAutomationImplementationFields ? (
                    <Form.Item
                      name="automationTool"
                      label={t('planning.cases.auto.tool')}
                      rules={[
                        { validator: async (_, value) => {
                          validatedCaseTool(value, effectiveAutomationStatus, editingTestCase?.automationTool,
                            editingTestCase ? { originalAutomationStatus: deriveAutomationStatus(editingTestCase) } : undefined);
                        } },
                      ]}
                    >
                      <Select
                        allowClear
                        disabled={isAutomationObsolete}
                        placeholder={t('planning.cases.form.toolPlaceholder')}
                        options={caseToolOptions(editingTestCase?.automationTool)}
                      />
                    </Form.Item>
                  ) : null}

                  {showAutomationPlanningFields ? (
                    <Form.Item
                      name="automationOwner"
                      label={t('planning.cases.auto.owner')}
                      className={isAutomationCandidate ? 'sm:col-span-2' : undefined}
                    >
                      <Input
                        disabled={isAutomationObsolete}
                        placeholder={t('planning.cases.form.ownerPlaceholder')}
                      />
                    </Form.Item>
                  ) : null}

                  {showAutomationImplementationFields ? (
                    <Form.Item
                      name="automationReference"
                      label={t('planning.cases.auto.reference')}
                      className="sm:col-span-2"
                      rules={
                        isAutomationConfigured
                          ? [
                              {
                                required: true,
                                whitespace: true,
                                message: t('planning.cases.form.referenceRequired'),
                              },
                            ]
                          : undefined
                      }
                    >
                      <Input
                        disabled={isAutomationObsolete}
                        placeholder={t('planning.cases.form.referencePlaceholder')}
                      />
                    </Form.Item>
                  ) : null}

                  {isAutomationConfigured ? (
                    <>
                      <Form.Item name="lastAutomationStatus" label={t('planning.cases.auto.lastResult')}>
                        <Select
                          allowClear
                          disabled
                          options={automationResultStatusOptions.map(option => ({
                            label: labelAutomationResultStatus(option, t),
                            value: option,
                          }))}
                        />
                      </Form.Item>

                      <Form.Item name="lastAutomationRunAt" label={t('planning.cases.auto.lastRun')}>
                        <Input
                          readOnly
                          disabled
                          placeholder={t('planning.cases.form.lastRunPlaceholder')}
                        />
                      </Form.Item>
                    </>
                  ) : null}
                </div>
              </div>

              <Form.Item
                name="title"
                label={t('planning.cases.col.title')}
                rules={[{ required: true, message: t('planning.cases.form.titleRequired') }]}
              >
                <Input placeholder={t('planning.cases.form.titlePlaceholder')} />
              </Form.Item>

              <Form.Item name="templateId" label={t('planning.cases.form.template')}>
                <Select
                  allowClear
                  placeholder={
                    templates.length > 0
                      ? t('planning.cases.form.templatePick')
                      : t('planning.cases.form.templateNone')
                  }
                  options={templates.map(template => ({
                    label: template.name,
                    value: template.id,
                  }))}
                  onChange={handleTemplateSelect}
                />
              </Form.Item>

              <Form.Item name="testType" label={t('planning.cases.form.testType')} rules={[{ required: true, message: t('planning.cases.form.testTypeRequired') }]}>
                <Select options={caseTypeOptions(editingTestCase?.testType, t)} />
              </Form.Item>

              <Form.Item name="priority" label={t('planning.cases.col.priority')} rules={[{ required: true, message: t('planning.cases.form.priorityRequired') }]}>
                <Select>
                  {Object.values(Priority).map(priority => (
                    <Select.Option key={priority} value={priority}>
                      {labelPriority(priority, t)}
                    </Select.Option>
                  ))}
                </Select>
              </Form.Item>

              <Form.Item
                name="description"
                label={
                  <InformativeLabel
                    label={t('planning.cases.expanded.descriptionLabel')}
                    tooltip={t('planning.cases.form.descriptionTip')}
                  />
                }
              >
                <TestCaseRichTextEditorField
                  voiceSessionKey={editingTestCase?.id || "new-case"}
                  placeholder={t('planning.cases.form.descriptionPlaceholder')}
                  minHeightClassName="min-h-[160px]"
                />
              </Form.Item>

              <Form.Item name="isAutomated" valuePropName="checked" hidden>
                <Switch checkedChildren={t('planning.common.yes')} unCheckedChildren={t('planning.common.no')} disabled={isViewer} />
              </Form.Item>

              <Form.Item
                name="preconditions"
                label={
                  <InformativeLabel
                    label={t('planning.cases.expanded.preconditionsLabel')}
                    tooltip={t('planning.cases.form.preconditionsTip')}
                  />
                }
              >
                <TestCaseRichTextEditorField
                  voiceSessionKey={editingTestCase?.id || "new-case"}
                  placeholder={t('planning.cases.form.preconditionsPlaceholder')}
                  minHeightClassName="min-h-[160px]"
                />
              </Form.Item>

              <Form.Item
                name="testSteps"
                label={
                  <InformativeLabel
                    label={t('planning.cases.expanded.stepsLabel')}
                    tooltip={t('planning.cases.form.stepsTip')}
                  />
                }
                rules={[{ required: true, message: t('planning.cases.form.stepsRequired') }]}
              >
                <TestCaseRichTextEditorField
                  showTables
                  voiceSessionKey={editingTestCase?.id || "new-case"}
                  placeholder={t('planning.cases.form.stepsPlaceholder')}
                  minHeightClassName="min-h-[160px]"
                />
              </Form.Item>

              <Form.Item
                name="expectedResult"
                label={
                  <InformativeLabel
                    label={t('planning.cases.expanded.expectedLabel')}
                    tooltip={t('planning.cases.form.expectedTip')}
                  />
                }
                rules={[{ required: true, message: t('planning.cases.form.expectedRequired') }]}
              >
                <TestCaseRichTextEditorField
                  voiceSessionKey={editingTestCase?.id || "new-case"}
                  placeholder={t('planning.cases.form.expectedPlaceholder')}
                  minHeightClassName="min-h-[160px]"
                />
              </Form.Item>
            </div>

            <Form.Item className="mb-0 mt-4 flex justify-end">
              <Space wrap>
                <Button onClick={handleCancel}>{t('planning.cases.cancel')}</Button>
                {!isViewer ? (
                  <Button type="primary" htmlType="submit" disabled={scopedWriteLocked} loading={Boolean(functionalityDocumentId && writePending)}>
                    {editingTestCase ? t('planning.cases.update') : t('planning.cases.create')}
                  </Button>
                ) : null}
              </Space>
            </Form.Item>
          </Form>
        </Suspense>
      ) : null}
    </Card>
      </fieldset>
    </>
  );
};

export default TestCaseManagement;
