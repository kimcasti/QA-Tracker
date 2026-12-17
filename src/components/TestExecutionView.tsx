import VoiceTextArea from './VoiceTextArea';
import { JiraIssueButton } from '../modules/jira/components/JiraIssueButton';
import { ExploratoryJiraSendModal } from '../modules/jira/components/ExploratoryJiraSendModal';
import {
  Button,
  Card,
  Dropdown,
  Form,
  Input,
  Modal,
  Select,
  Space,
  Table,
  Tag,
  Typography,
  DatePicker,
  Row,
  Col,
  Spin,
  Steps,
  Descriptions,
  message,
  Tooltip,
  Divider,
  Checkbox,
  Popconfirm,
  List,
  Tabs,
  Upload,
} from 'antd';
import {
  PlusOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  CloseOutlined,
  ClockCircleOutlined,
  CalendarOutlined,
  ReloadOutlined,
  DeleteOutlined,
  EyeOutlined,
  EditOutlined,
  BugOutlined,
  ArrowLeftOutlined,
  SaveOutlined,
  ExportOutlined,
  SendOutlined,
  SearchOutlined,
  BarChartOutlined,
  ArrowDownOutlined,
  ThunderboltOutlined,
  MoreOutlined,
  ControlOutlined,
  DownOutlined,
  MinusOutlined,
  LinkOutlined,
  StopOutlined,
  CopyOutlined,
  InfoCircleOutlined,
  UploadOutlined,
  MenuOutlined,
} from '@ant-design/icons';
import { toApiError } from '../config/http';
import { runTrackedExport } from '../modules/plans/services/planAccessService';
import { startUpgradeRequestFlow } from '../modules/plans/services/billingService';
import { PlanBillingBanner } from '../modules/plans/components/PlanBillingBanner';
import { UpgradeModal } from '../modules/plans/components/UpgradeModal';
import React, { Suspense, lazy, useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useFunctionalities } from '../modules/functionalities/hooks/useFunctionalities';
import { useParticipantDirectoryMembers } from '../modules/participant-directory/hooks/useParticipantDirectoryMembers';
import { ParticipantSelect } from '../modules/participant-directory/components/ParticipantSelect';
import { useModules } from '../modules/settings/hooks/useModules';
import { useSprints } from '../modules/settings/hooks/useSprints';
import { useTestCases } from '../modules/test-cases/hooks/useTestCases';
import { useTestRunSummaries } from '../modules/test-runs/hooks/useTestRunSummaries';
import { useTestRuns } from '../modules/test-runs/hooks/useTestRuns';
import { saveExploratoryNotebook } from '../modules/test-runs/services/testRunsService';
import type { ExploratoryNotebookData } from '../modules/test-runs/types/exploratory';
import { useExploratoryNavigationGuard } from '../modules/test-runs/components/ExploratoryNavigationGuard';
import { getTestRunById, removeTestRunResult } from '../modules/test-runs/services/testRunsService';
import { RunAutomationButton } from '../modules/automation/components/RunAutomationButton';
import { useAutomationImportHistories } from '../modules/automation-import-history/hooks/useAutomationImportHistories';
import { useBugs } from '../modules/bugs/hooks/useBugs';
import { usePublicUatManagementAccess, usePublicUatSessionActions } from '../modules/test-runs/hooks/usePublicUatSession';
import { canReopenPublicUatSession, describePublicUatSession, isPublicUatSessionExpired } from '../modules/test-runs/utils/publicUatSessionLifecycle';
import { PublicUatLifecycleDialog, type PublicUatLifecycleTarget } from "../modules/test-runs/components/PublicUatLifecycleDialog";
import { getPublicUatSessionStatus } from '../modules/test-runs/services/publicUatSessionsService';
import { buildTestRunDeletionDetail } from '../modules/test-runs/utils/testRunDeletion';
import { resolveImportedExecutionResult } from '../modules/test-runs/utils/automationImportResult';
import { findRepeatedReportReferences } from '../modules/test-runs/utils/repeatedReportReferences';
import { resolveExecutionRecordedCell } from '../modules/test-runs/utils/executionRecordedCell';
import { computeEditExcludedTestCaseIds } from '../modules/test-runs/utils/testRunEditScope';
import {
  filterIncludableCandidates,
  groupListedFunctionalities,
  outsideModuleIds,
  reconcileSelection,
} from '../modules/test-runs/utils/suggestedFunctionalities';
import { isPublicUatLockError } from '../modules/test-runs/utils/publicUatLockError';
import { useWorkspaceAccess } from '../modules/workspace/hooks/useWorkspaceAccess';
import {
  AutomationStatus,
  AutomationResultStatus,
  AutomationTool,
  ACTIVE_AUTOMATION_TOOLS,
  Browser,
  DeviceType,
  TestExecution,
  TestStatus,
  TestResult,
  TestType,
  ExecutionStatus,
  Priority,
  RiskLevel,
  FunctionalityScope,
  Severity,
  TestRun,
  TestRunResult,
  Environment,
  BugOrigin,
  Functionality,
  OperatingSystem,
  PublicUatSessionSummary,
  QABug,
  TestCase,
  deriveAutomationStatus,
} from '../types';
import {
  labelEnvironment,
  labelExecutionStatus,
  labelPriority,
  labelTestResult,
} from '../i18n/labels';
import { qaPalette } from '../theme/palette';
import { softTagStyle } from '../theme/statusStyles';
import { previewNextInternalBugId, syncBugReport } from '../services/bugTrackerService';
import BugHistoryView from './BugHistoryView';
import { BugitoCompletionModal } from './bugito/BugitoCompletionModal';
import { BugitoEmpty } from './bugito/BugitoEmpty';
import {
  getExecutionReadOnlyBadge,
  getExecutionsEmptyDescription,
} from '../modules/test-runs/utils/executionAccess';
import type { CompletionInput } from './bugito/completionSummary';
import { useMediaQuery } from '../hooks/useMediaQuery';
import dayjs from 'dayjs';
import type { MenuProps } from 'antd';
import type { FilterValue } from 'antd/es/table/interface';
import { isPayloadTooLargeError, showPayloadTooLargeMessage } from '../utils/uploadValidation';
import {
  extractFirstImageSrc,
  hasMeaningfulEvidenceContent,
  mergeEvidenceContentWithImage,
  normalizeEvidenceHtml,
  stripHtmlToText,
} from '../utils/evidenceRichText';
import { exportTestRunToPdf } from '../utils/reportUtils';
import { exportExploratoryRunToPdf, shouldUseExploratoryReport } from '../utils/exploratoryRunPdf';
import type { ExecutionRecommendationCandidate } from '../services/geminiService';
import { PlanUpgradeCard } from '../modules/plans/components/PlanUpgradeCard';
import {
  buildProjectUpgradeWhatsAppUrl,
  normalizeOrganizationPlan,
} from '../modules/projects/utils/projectUpgrade';
import { useGrowthPricing } from '../modules/plans/hooks/useGrowthPricing';

const { Text, Title } = Typography;
const EvidenceRichEditor = lazy(() => import('./EvidenceRichEditor'));
const ExploratoryNotebook = lazy(() => import('../modules/test-runs/components/ExploratoryNotebook'));
const browserOptions = Object.values(Browser).map(value => ({ label: value, value }));
const deviceTypeOptions = Object.values(DeviceType).map(value => ({ label: value, value }));
const operatingSystemOptions = Object.values(OperatingSystem).map(value => ({
  label: value,
  value,
}));
const EXECUTION_RISK_OPTIONS = [
  { label: 'Cambios en base de datos', value: 'database-changes' },
  { label: 'Cambios de autenticación', value: 'auth-changes' },
  { label: 'Integraciones externas', value: 'external-integrations' },
  { label: 'Cambios UI/UX', value: 'ui-ux-changes' },
  { label: 'APIs modificadas', value: 'api-changes' },
  { label: 'Riesgo alto de regresión', value: 'high-regression-risk' },
  { label: 'Otro', value: 'other' },
];
const EXECUTION_EXIT_CRITERIA_OPTIONS = [
  { label: '100% de casos ejecutados', value: 'all-executed' },
  { label: 'Sin bugs críticos', value: 'no-critical-bugs' },
  { label: 'Sin bloqueos activos', value: 'no-active-blockers' },
  { label: 'Pass Rate >= 90%', value: 'pass-rate-90' },
  { label: 'Todos los bugs corregidos', value: 'all-bugs-fixed' },
  { label: 'Aprobación del Product Owner', value: 'po-approval' },
];

const EXPLORATORY_EXIT_CRITERIA_OPTIONS = [
  { label: 'Exploración documentada en la bitácora', value: 'exploration-documented' },
  { label: 'Conclusiones registradas', value: 'conclusions-recorded' },
  { label: 'Pendientes y siguientes pasos identificados', value: 'exploration-pending-reviewed' },
];

const executionRiskLabelByValue = new Map(
  EXECUTION_RISK_OPTIONS.map(option => [option.value, option.label] as const),
);
const executionExitCriteriaLabelByValue = new Map(
  [...EXECUTION_EXIT_CRITERIA_OPTIONS, ...EXPLORATORY_EXIT_CRITERIA_OPTIONS].map(option => [option.value, option.label] as const),
);

function buildExpectedResultEvidenceTemplate(expectedResult?: string | null) {
  const normalizedExpectedResult = normalizeEvidenceHtml(expectedResult);
  if (!normalizedExpectedResult || !stripHtmlToText(normalizedExpectedResult)) {
    return '';
  }

  return [
    '<p><strong>Resultado esperado:</strong></p>',
    normalizedExpectedResult,
    '<p><strong>Resultado obtenido:</strong></p>',
  ].join('');
}

type ScopeAutomationFilter = 'all' | 'automated' | 'candidate' | 'obsolete' | 'manual';
type AutomationImportTool = 'playwright' | 'cypress' | 'postman' | 'k6';

type AutomationImportResult = {
  title: string;
  referenceCandidates: string[];
  status: AutomationResultStatus;
};

type AutomationImportSummary = {
  matchedExecutionCases: Array<{
    testCaseId: string;
    testCaseTitle: string;
    reference: string;
    status: AutomationResultStatus;
    bugId?: string;
  }>;
  unmatchedExecutionCases: Array<{
    testCaseId: string;
    testCaseTitle: string;
    reference: string;
  }>;
  unmatchedReportReferences: string[];
  duplicateReportReferences: string[];
  missingReferenceCases: Array<{
    testCaseId: string;
    testCaseTitle: string;
  }>;
};

type AutomationHistoryRow = {
  key: string;
  runId: string;
  runTitle: string;
  runStatus: ExecutionStatus;
  runType: TestType;
  importedAt: string;
  tool: AutomationTool;
  matchedCount: number;
  missingReferenceCount: number;
  unmatchedExecutionCount: number;
  unmatchedReportReferenceCount: number;
  duplicateReferenceCount: number;
  matchedCases: AutomationImportSummary['matchedExecutionCases'];
};

const scopeAutomationFilterOptions: Array<{ label: string; value: ScopeAutomationFilter }> = [
  { label: 'Todos los casos', value: 'all' },
  { label: 'Solo automatizados', value: 'automated' },
];
const executionAutomationToolFilterOptions = [
  { label: 'Todas las herramientas', value: 'all' },
  ...ACTIVE_AUTOMATION_TOOLS.map(tool => ({
    label: tool,
    value: tool,
  })),
];
const automationImportToolOptions: Array<{ label: string; value: AutomationImportTool }> = [
  { label: 'Playwright', value: 'playwright' },
  { label: 'Cypress', value: 'cypress' },
  { label: 'Postman', value: 'postman' },
  { label: 'k6', value: 'k6' },
];

const AUTOMATION_IMPORT_GUIDES: Record<
  AutomationImportTool,
  {
    matchRule: string;
    supportedStatuses: string;
    placeholder: string;
    example: string;
  }
> = {
  playwright: {
    matchRule:
      'QA Tracker hace match por automationReference. Recomendado: guardar la ruta del spec o el identificador exacto del caso.',
    supportedStatuses: 'passed, failed, skipped',
    placeholder: 'Pega aquí el JSON del reporter de Playwright',
    example: `{
  "suites": [
    {
      "title": "Smoke automatizado",
      "specs": [
        {
          "title": "caso 1",
          "file": "tests/modulo-1/caso-1.spec.ts",
          "tests": [
            {
              "results": [
                { "status": "passed" }
              ]
            }
          ]
        }
      ]
    }
  ]
}`,
  },
  cypress: {
    matchRule:
      'QA Tracker hace match por automationReference. Recomendado: usar el título del test o la ruta/nombre estable del spec.',
    supportedStatuses: 'passed, failed, skipped',
    placeholder: 'Pega aquí el JSON exportado de Cypress',
    example: `{
  "results": [
    {
      "file": "cypress/e2e/modulo-1/caso-1.cy.ts",
      "tests": [
        {
          "title": ["Smoke login", "caso 1"],
          "state": "passed"
        },
        {
          "title": ["Smoke login", "caso 2"],
          "state": "failed"
        }
      ]
    }
  ]
}`,
  },
  postman: {
    matchRule:
      'QA Tracker hace match por automationReference. Recomendado: usar item.id, item.name o cursor.ref según tu colección.',
    supportedStatuses: 'response code 2xx = aprobada, error/assertion = fallida',
    placeholder: 'Pega aquí el JSON exportado de Postman/Newman',
    example: `{
  "run": {
    "executions": [
      {
        "item": {
          "name": "caso 1",
          "id": "POSTMAN-CASO-1"
        },
        "cursor": {
          "ref": "caso 1"
        },
        "response": {
          "code": 200
        },
        "assertions": [
          {
            "assertion": "status code is 200"
          }
        ]
      }
    ]
  }
}`,
  },
  k6: {
    matchRule:
      'QA Tracker hace match por automationReference. Recomendado: usar tags.name, automationReference o group en el script de k6 para identificar cada caso.',
    supportedStatuses:
      'http_req_failed > 0 = fallida, checks = 0 = fallida, status 2xx/3xx = aprobada',
    placeholder: 'Pega aquÃ­ el JSON o JSON Lines exportado de k6',
    example: `[
  {
    "type": "Point",
    "metric": "http_req_failed",
    "data": {
      "value": 0,
      "tags": {
        "name": "caso 1",
        "url": "https://api.miapp.com/login",
        "scenario": "smoke-api"
      }
    }
  },
  {
    "type": "Point",
    "metric": "checks",
    "data": {
      "value": 0,
      "tags": {
        "name": "caso 2",
        "check": "status is 200"
      }
    }
  }
]`,
  },
};

function labelAutomationImportTool(tool: AutomationImportTool) {
  switch (tool) {
    case 'cypress':
      return 'Cypress';
    case 'k6':
      return 'k6';
    case 'postman':
      return 'Postman';
    case 'playwright':
    default:
      return 'Playwright';
  }
}

function labelAutomationImportToolPlural(tool: AutomationImportTool) {
  switch (tool) {
    case 'cypress':
      return 'Cypress';
    case 'k6':
      return 'k6';
    case 'postman':
      return 'Postman';
    case 'playwright':
    default:
      return 'Playwright';
  }
}

function getAutomationImportGuide(tool: AutomationImportTool) {
  return AUTOMATION_IMPORT_GUIDES[tool];
}

function mapAutomationImportToolToAutomationTool(tool: AutomationImportTool): AutomationTool {
  switch (tool) {
    case 'cypress':
      return AutomationTool.CYPRESS;
    case 'k6':
      return AutomationTool.K6;
    case 'postman':
      return AutomationTool.POSTMAN;
    case 'playwright':
    default:
      return AutomationTool.PLAYWRIGHT;
  }
}

function inferAutomationHistoryTool(
  savedTool: AutomationTool,
  matchedCases: AutomationImportSummary['matchedExecutionCases'],
  testCaseById: Map<string, TestCase>,
) {
  if (savedTool !== AutomationTool.PLAYWRIGHT || matchedCases.length === 0) {
    return savedTool;
  }

  const matchedTools = Array.from(
    new Set(
      matchedCases
        .map(match => testCaseById.get(match.testCaseId)?.automationTool)
        .filter((tool): tool is AutomationTool => Boolean(tool)),
    ),
  );

  return matchedTools.length === 1 ? matchedTools[0] : savedTool;
}

function getAutomationStatusTagColor(status: AutomationStatus) {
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

const TEST_TYPE_DEFAULTS: Partial<
  Record<
    TestType,
    {
      environment?: Environment;
      identifiedRisks: string[];
      exitCriteria: string[];
      helperText: string;
    }
  >
> = {
  [TestType.FUNCTIONAL]: {
    environment: Environment.TEST,
    identifiedRisks: ['ui-ux-changes'],
    exitCriteria: ['all-executed', 'no-critical-bugs'],
    helperText: 'Pensada para validar flujos funcionales y comportamiento esperado por módulo.',
  },
  [TestType.INTEGRATION]: {
    environment: Environment.TEST,
    identifiedRisks: ['api-changes', 'external-integrations', 'database-changes'],
    exitCriteria: ['all-executed', 'no-critical-bugs', 'no-active-blockers'],
    helperText: 'Prioriza dependencias entre componentes, servicios y flujos de integración.',
  },
  [TestType.SANITY]: {
    environment: Environment.TEST,
    identifiedRisks: ['high-regression-risk'],
    exitCriteria: ['all-executed', 'no-critical-bugs'],
    helperText: 'Ideal para una validación rápida después de cambios sensibles o despliegues.',
  },
  [TestType.REGRESSION]: {
    environment: Environment.TEST,
    identifiedRisks: ['high-regression-risk', 'api-changes', 'database-changes'],
    exitCriteria: ['all-executed', 'no-critical-bugs', 'no-active-blockers', 'pass-rate-90'],
    helperText:
      'Pensada para validar funcionalidades marcadas para regresion y proteger flujos sensibles del producto.',
  },
  [TestType.SMOKE]: {
    environment: Environment.TEST,
    identifiedRisks: ['high-regression-risk', 'external-integrations'],
    exitCriteria: ['all-executed', 'no-critical-bugs'],
    helperText:
      'Enfocada en una validación rápida de funcionalidades clave antes de avanzar con más detalle.',
  },
  [TestType.EXPLORATORY]: {
    environment: Environment.TEST,
    identifiedRisks: ['ui-ux-changes', 'other'],
    exitCriteria: ['exploration-documented', 'conclusions-recorded'],
    helperText: 'Útil para descubrir comportamientos no previstos y explorar riesgo residual.',
  },
  [TestType.UAT]: {
    environment: Environment.PRODUCTION,
    identifiedRisks: ['external-integrations', 'ui-ux-changes'],
    exitCriteria: ['no-critical-bugs', 'po-approval'],
    helperText: 'Enfocada en validación de negocio y aprobación final con participantes externos.',
  },
};

const TEST_TYPE_COLORS: Record<TestType, string> = {
  [TestType.INTEGRATION]: '#5B6CFA',
  [TestType.FUNCTIONAL]: '#12B3A6',
  [TestType.SANITY]: '#E56B8A',
  [TestType.REGRESSION]: '#7C4DFF',
  [TestType.SMOKE]: '#F59E0B',
  [TestType.EXPLORATORY]: '#FB7185',
  [TestType.UAT]: '#2563EB',
};

function getTestTypeTagStyle(type?: string | null) {
  const color = type ? TEST_TYPE_COLORS[type as TestType] : undefined;

  if (!color) {
    return {
      color: '#475569',
      backgroundColor: '#F1F5F9',
      borderColor: '#CBD5E1',
    };
  }

  return softTagStyle(color);
}

function renderTestTypeTag(
  type?: string | null,
  automationMeta?: { automatedCount: number; tools: string[] },
  subtle = false,
) {
  return (
    <div className="inline-flex items-center gap-1.5">
      {subtle ? (
        <span className="text-xs font-normal text-qa-secondary">{type || 'Sin tipo'}</span>
      ) : (
        <Tag className="m-0 text-[11px] font-semibold uppercase" style={getTestTypeTagStyle(type)}>
          {type || 'Sin tipo'}
        </Tag>
      )}
      {automationMeta && automationMeta.automatedCount > 0 ? (
        <Tooltip
          title={
            automationMeta.tools.length > 0
              ? `${automationMeta.automatedCount} caso(s) automatizado(s) - ${automationMeta.tools.join(', ')}`
              : `${automationMeta.automatedCount} caso(s) automatizado(s)`
          }
        >
          <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-qa-accent-soft text-qa-primary">
            <ThunderboltOutlined className="text-[11px]" />
          </span>
        </Tooltip>
      ) : null}
    </div>
  );
}

function compactMenuLabel(label: string) {
  return <span className="text-sm">{label}</span>;
}

function EvidenceRichEditorField(props: React.ComponentProps<typeof EvidenceRichEditor>) {
  return (
    <Suspense fallback={<div className="py-3 text-sm text-qa-secondary">Cargando editor...</div>}>
      <EvidenceRichEditor {...props} />
    </Suspense>
  );
}

function formatPublicSessionDate(value?: string | null, fallback = 'No disponible') {
  if (!value) return fallback;

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return fallback;
  }

  return new Intl.DateTimeFormat('es-CO', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

function renderRichTextContent(value?: string | null) {
  const normalizedHtml = normalizeEvidenceHtml(value);
  const plainText = stripHtmlToText(value);

  if (!normalizedHtml || !plainText) {
    return <p className="mt-1 text-sm text-qa-secondary">-</p>;
  }

  return (
    <div
      className="qa-rich-text-content mt-1 text-sm text-qa-text"
      ref={element => {
        element?.querySelectorAll<HTMLInputElement>('input[type="checkbox"]').forEach(checkbox => {
          checkbox.disabled = true;
        });
      }}
      dangerouslySetInnerHTML={{ __html: normalizedHtml }}
    />
  );
}

function PlanningSectionCard({
  step,
  title,
  subtitle,
  children,
}: {
  step: string;
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-qa-border bg-white p-5 shadow-sm">
      <div className="mb-4 flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-qa-accent-soft text-sm font-bold text-qa-primary">
          {step}
        </div>
        <div>
          <div className="text-sm font-semibold text-qa-text">{title}</div>
          <div className="text-xs text-qa-secondary">{subtitle}</div>
        </div>
      </div>
      {children}
    </div>
  );
}

type NativeExecutionTableFilterState = {
  status: React.Key[] | null;
  testType: React.Key[] | null;
  environment: React.Key[] | null;
};

type AiExecutionSuggestion = {
  functionalityId: string;
  reason: string;
  source: 'ai' | 'rules';
};

function formatCompactId(value?: string | null, startLength = 6, endLength = 5) {
  if (!value) return '—';

  const normalizedValue = value.trim();
  if (normalizedValue.length <= startLength + endLength + 3) {
    return normalizedValue;
  }

  return `${normalizedValue.slice(0, startLength)}...${normalizedValue.slice(-endLength)}`;
}

function matchesFunctionalityToExecutionType(
  functionality: Functionality,
  selectedTestType?: TestType,
) {
  if (!selectedTestType) return true;

  switch (selectedTestType) {
    case TestType.REGRESSION:
      return Boolean(functionality.isRegression);
    case TestType.SMOKE:
      return Boolean(functionality.isSmoke);
    case TestType.SANITY:
    case TestType.UAT:
    case TestType.EXPLORATORY:
    case TestType.INTEGRATION:
    case TestType.FUNCTIONAL:
    default:
      return true;
  }
}

function matchesTestCaseToExecutionType(testCase: TestCase, selectedTestType?: TestType) {
  if (!selectedTestType) return true;

  if (selectedTestType === TestType.UAT) {
    return testCase.testType === TestType.UAT;
  }

  return true;
}

function matchesAutomationScopeFilter(status: AutomationStatus, filter: ScopeAutomationFilter) {
  switch (filter) {
    case 'automated':
      return status === AutomationStatus.AUTOMATED;
    case 'candidate':
      return status === AutomationStatus.CANDIDATE;
    case 'obsolete':
      return status === AutomationStatus.OBSOLETE;
    case 'manual':
      return status === AutomationStatus.NOT_AUTOMATED;
    case 'all':
    default:
      return true;
  }
}

function matchesAutomationToolFilter(
  tool: AutomationTool | undefined,
  filter: AutomationTool | 'all',
) {
  if (filter === 'all') return true;
  return tool === filter;
}

function normalizeAutomationMatchValue(value?: string | null) {
  return (value || '').trim().toLowerCase();
}

type IndexedAutomationImportResults = {
  reportResultByReference: Map<string, AutomationImportResult>;
  reportResultByTitle: Map<string, AutomationImportResult>;
};

function indexAutomationImportResults(
  reportResults: AutomationImportResult[],
): IndexedAutomationImportResults {
  const reportResultByReference = new Map<string, AutomationImportResult>();
  const reportResultByTitle = new Map<string, AutomationImportResult>();

  reportResults.forEach(reportResult => {
    const uniqueCandidates = Array.from(
      new Set(
        reportResult.referenceCandidates
          .map(candidate => normalizeAutomationMatchValue(candidate))
          .filter(Boolean),
      ),
    );

    uniqueCandidates.forEach(candidate => {
      if (!reportResultByReference.has(candidate)) {
        reportResultByReference.set(candidate, reportResult);
      }
    });

    const normalizedTitle = normalizeAutomationMatchValue(reportResult.title);
    if (normalizedTitle && !reportResultByTitle.has(normalizedTitle)) {
      reportResultByTitle.set(normalizedTitle, reportResult);
    }
  });

  return {
    reportResultByReference,
    reportResultByTitle,
  };
}

function mapPlaywrightStatusToAutomationResult(status?: string): AutomationResultStatus {
  switch ((status || '').toLowerCase()) {
    case 'passed':
      return AutomationResultStatus.PASSED;
    case 'failed':
    case 'timedout':
    case 'interrupted':
      return AutomationResultStatus.FAILED;
    case 'skipped':
      return AutomationResultStatus.SKIPPED;
    default:
      return AutomationResultStatus.UNKNOWN;
  }
}

function buildExecutionResultSyncKey(result: TestRunResult) {
  return `${result.functionalityId || '__functionality__'}::${result.testCaseId || '__test_case__'}`;
}

function areExecutionResultsEquivalent(left?: TestRunResult, right?: TestRunResult) {
  if (!left || !right) return false;

  return (
    left.orderIndex === right.orderIndex &&
    left.result === right.result &&
    (left.notes || '') === (right.notes || '') &&
    (left.evidenceImage || '') === (right.evidenceImage || '') &&
    (left.bugId || '') === (right.bugId || '') &&
    (left.bugTitle || '') === (right.bugTitle || '') &&
    (left.bugLink || '') === (right.bugLink || '') &&
    (left.severity || null) === (right.severity || null) &&
    (left.linkedBugId || '') === (right.linkedBugId || '')
  );
}

function getDirtyExecutionResults(currentResults: TestRunResult[], syncedResults: TestRunResult[]) {
  const syncedByKey = new Map(
    syncedResults.map(result => [buildExecutionResultSyncKey(result), result]),
  );

  return currentResults.filter(result => {
    const syncedResult = syncedByKey.get(buildExecutionResultSyncKey(result));
    if (!syncedResult) {
      return true;
    }

    return !areExecutionResultsEquivalent(result, syncedResult);
  });
}

function buildAutomationImportStatusTotals(
  matchedCases: AutomationImportSummary['matchedExecutionCases'],
) {
  return matchedCases.reduce(
    (acc, item) => {
      switch (item.status) {
        case AutomationResultStatus.PASSED:
          acc.passed += 1;
          break;
        case AutomationResultStatus.FAILED:
          acc.failed += 1;
          break;
        case AutomationResultStatus.SKIPPED:
          acc.skipped += 1;
          break;
        case AutomationResultStatus.UNKNOWN:
        default:
          acc.unknown += 1;
          break;
      }

      return acc;
    },
    { passed: 0, failed: 0, skipped: 0, unknown: 0 },
  );
}

function pluralizeAutomationSummaryLabel(count: number, singular: string, plural = `${singular}s`) {
  return `${count} ${count === 1 ? singular : plural}`;
}

type AutomationSummaryMetric = {
  toneClassName: string;
  text: string;
};

function renderAutomationSummaryMetrics(metrics: AutomationSummaryMetric[]) {
  if (metrics.length === 0) {
    return <span className="text-sm text-qa-secondary">Sin novedades</span>;
  }

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-1 gap-y-1 text-sm leading-5">
      {metrics.map((metric, index) => (
        <React.Fragment key={`${metric.text}-${metric.toneClassName}`}>
          {index > 0 ? <span className="text-qa-border">·</span> : null}
          <span className={`inline-flex items-center gap-1 ${metric.toneClassName}`}>
            <span className="h-2 w-2 rounded-full bg-current" aria-hidden="true" />
            <span>{metric.text}</span>
          </span>
        </React.Fragment>
      ))}
    </div>
  );
}

function buildAutomationImportSummaryMetrics(
  record: AutomationHistoryRow,
): AutomationSummaryMetric[] {
  return [
    record.matchedCount > 0
      ? {
          toneClassName: 'text-emerald-600',
          text: pluralizeAutomationSummaryLabel(record.matchedCount, 'vinculado'),
        }
      : null,
    record.unmatchedReportReferenceCount > 0
      ? {
          toneClassName: 'text-qa-primary',
          text: pluralizeAutomationSummaryLabel(record.unmatchedReportReferenceCount, 'extra'),
        }
      : null,
    record.duplicateReferenceCount > 0
      ? {
          toneClassName: 'text-violet-600',
          text: pluralizeAutomationSummaryLabel(
            record.duplicateReferenceCount,
            'repetida',
            'repetidas',
          ),
        }
      : null,
  ].filter((metric): metric is AutomationSummaryMetric => metric !== null);
}

function buildAutomationResultSummaryMetrics(
  matchedCases: AutomationImportSummary['matchedExecutionCases'],
) {
  const totals = buildAutomationImportStatusTotals(matchedCases);

  return [
    totals.passed > 0
      ? {
          toneClassName: 'text-emerald-600',
          text: pluralizeAutomationSummaryLabel(totals.passed, 'aprobada'),
        }
      : null,
    totals.failed > 0
      ? {
          toneClassName: 'text-rose-600',
          text: pluralizeAutomationSummaryLabel(totals.failed, 'fallida'),
        }
      : null,
    totals.skipped > 0
      ? {
          toneClassName: 'text-amber-600',
          text: `${pluralizeAutomationSummaryLabel(totals.skipped, 'omitida')} (sin resultado nuevo)`,
        }
      : null,
  ].filter((metric): metric is AutomationSummaryMetric => metric !== null);
}

function renderAutomationHistorySummary(record: AutomationHistoryRow) {
  const importMetrics = buildAutomationImportSummaryMetrics(record);
  const resultMetrics = buildAutomationResultSummaryMetrics(record.matchedCases);

  return (
    <div className="flex min-w-0 flex-col gap-1.5 py-1">
      <div className="space-y-0.5">
        <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-qa-secondary">
          Tests ejecutados
        </div>
        {renderAutomationSummaryMetrics(importMetrics)}
      </div>
      <div className="space-y-0.5">
        <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-qa-secondary">
          Resultados
        </div>
        {renderAutomationSummaryMetrics(resultMetrics)}
      </div>
    </div>
  );
}

function mergeAutomationHistoryBugIds(
  matchedCases: AutomationImportSummary['matchedExecutionCases'],
  latestResults: TestRunResult[],
) {
  if (latestResults.length === 0) {
    return matchedCases;
  }

  const latestBugIdByTestCaseId = new Map(
    latestResults.map(result => [
      result.testCaseId,
      (result.bugId || result.linkedBugId || '').trim(),
    ]),
  );

  return matchedCases.map(item => {
    const latestBugId = latestBugIdByTestCaseId.get(item.testCaseId);

    return latestBugId
      ? {
          ...item,
          bugId: latestBugId,
        }
      : item;
  });
}

function attachAutomationHistoryBugIdsFromCatalog(
  runId: string,
  matchedCases: AutomationImportSummary['matchedExecutionCases'],
  bugs: QABug[],
) {
  if (matchedCases.length === 0 || bugs.length === 0) {
    return matchedCases;
  }

  const bugIdByRunAndCase = new Map(
    bugs
      .filter(
        bug =>
          bug.origin === BugOrigin.GENERAL_EXECUTION &&
          bug.testRunId?.trim() &&
          bug.testCaseId?.trim() &&
          bug.internalBugId?.trim(),
      )
      .map(bug => [`${bug.testRunId}::${bug.testCaseId}`, bug.internalBugId]),
  );

  return matchedCases.map(item => {
    const catalogBugId = bugIdByRunAndCase.get(`${runId}::${item.testCaseId}`);

    return catalogBugId
      ? {
          ...item,
          bugId: catalogBugId,
        }
      : item;
  });
}

function extractPlaywrightStatusFromSpec(spec: any): string | undefined {
  const testResults = Array.isArray(spec?.tests)
    ? spec.tests.flatMap((test: any) => (Array.isArray(test?.results) ? test.results : []))
    : [];

  const latestNestedStatus = testResults.at(-1)?.status;
  if (typeof latestNestedStatus === 'string') {
    return latestNestedStatus;
  }

  if (typeof spec?.status === 'string') {
    return spec.status;
  }

  return undefined;
}

function extractPlaywrightResults(payload: unknown): AutomationImportResult[] {
  const collected: AutomationImportResult[] = [];

  const visitSuite = (suite: any, parentTitles: string[] = []) => {
    const suiteTitle = typeof suite?.title === 'string' ? suite.title.trim() : '';
    const nextParents = suiteTitle ? [...parentTitles, suiteTitle] : parentTitles;

    if (Array.isArray(suite?.specs)) {
      suite.specs.forEach((spec: any) => {
        const specTitle = typeof spec?.title === 'string' ? spec.title.trim() : '';
        const file = typeof spec?.file === 'string' ? spec.file.trim() : '';
        const latestStatus = extractPlaywrightStatusFromSpec(spec);

        if (!specTitle || !latestStatus) return;

        const fullTitle = [...nextParents, specTitle].filter(Boolean).join(' > ');
        const references = [
          specTitle,
          fullTitle,
          file,
          file && specTitle ? `${file}::${specTitle}` : '',
        ].filter(Boolean);

        collected.push({
          title: specTitle,
          referenceCandidates: references,
          status: mapPlaywrightStatusToAutomationResult(latestStatus),
        });
      });
    }

    if (Array.isArray(suite?.suites)) {
      suite.suites.forEach((child: any) => visitSuite(child, nextParents));
    }
  };

  const suites = Array.isArray((payload as any)?.suites)
    ? (payload as any).suites
    : Array.isArray((payload as any)?.results?.suites)
      ? (payload as any).results.suites
      : Array.isArray(payload)
        ? payload
        : [];
  suites.forEach((suite: any) => visitSuite(suite, []));

  return collected;
}

function extractCypressResults(payload: unknown): AutomationImportResult[] {
  const collected: AutomationImportResult[] = [];

  const visitSuite = (suite: any, file?: string) => {
    if (Array.isArray(suite?.tests)) {
      suite.tests.forEach((test: any) => {
        const titleParts = Array.isArray(test?.title)
          ? test.title.filter(Boolean)
          : typeof test?.title === 'string'
            ? [test.title]
            : [];
        const fullTitle = titleParts.join(' > ').trim();
        const leafTitle = (titleParts.at(-1) || '').trim();
        const state =
          typeof test?.state === 'string'
            ? test.state
            : typeof test?.displayError === 'string' && test.displayError
              ? 'failed'
              : undefined;

        if (!leafTitle || !state) return;

        collected.push({
          title: leafTitle,
          referenceCandidates: [
            leafTitle,
            fullTitle,
            file || '',
            file && leafTitle ? `${file}::${leafTitle}` : '',
          ].filter(Boolean),
          status: mapPlaywrightStatusToAutomationResult(state),
        });
      });
    }

    if (Array.isArray(suite?.suites)) {
      suite.suites.forEach((child: any) => visitSuite(child, file));
    }
  };

  if (Array.isArray((payload as any)?.results)) {
    (payload as any).results.forEach((result: any) => {
      const file = typeof result?.file === 'string' ? result.file.trim() : '';

      if (Array.isArray(result?.suites)) {
        result.suites.forEach((suite: any) => visitSuite(suite, file));
      }

      if (Array.isArray(result?.tests)) {
        visitSuite({ tests: result.tests }, file);
      }
    });
  }

  if (Array.isArray((payload as any)?.tests)) {
    visitSuite({ tests: (payload as any).tests }, '');
  }

  return collected;
}

function extractPostmanResults(payload: unknown): AutomationImportResult[] {
  const collected: AutomationImportResult[] = [];

  const executions = Array.isArray((payload as any)?.run?.executions)
    ? (payload as any).run.executions
    : Array.isArray((payload as any)?.executions)
      ? (payload as any).executions
      : [];

  executions.forEach((execution: any) => {
    const itemName =
      typeof execution?.item?.name === 'string'
        ? execution.item.name.trim()
        : typeof execution?.name === 'string'
          ? execution.name.trim()
          : '';
    const itemId =
      typeof execution?.item?.id === 'string'
        ? execution.item.id.trim()
        : typeof execution?.id === 'string'
          ? execution.id.trim()
          : '';
    const requestRaw =
      typeof execution?.request?.url?.raw === 'string'
        ? execution.request.url.raw.trim()
        : typeof execution?.request?.url === 'string'
          ? execution.request.url.trim()
          : '';
    const cursorRef = typeof execution?.cursor?.ref === 'string' ? execution.cursor.ref.trim() : '';
    const assertions = Array.isArray(execution?.assertions) ? execution.assertions : [];

    const hasFailedAssertion = assertions.some(
      (assertion: any) =>
        assertion?.error ||
        assertion?.skipped === false ||
        String(assertion?.status || '').toLowerCase() === 'failed',
    );
    const hasAssertions = assertions.length > 0;
    const explicitStatus =
      typeof execution?.response?.code === 'number' || typeof execution?.response === 'object'
        ? hasFailedAssertion
          ? 'failed'
          : 'passed'
        : undefined;
    const status =
      explicitStatus || (hasAssertions ? (hasFailedAssertion ? 'failed' : 'passed') : undefined);

    if (!itemName || !status) return;

    collected.push({
      title: itemName,
      referenceCandidates: [itemName, itemId, cursorRef, requestRaw].filter(Boolean),
      status: mapPlaywrightStatusToAutomationResult(status),
    });
  });

  return collected;
}

function getHigherPriorityAutomationResultStatus(
  current: AutomationResultStatus,
  incoming: AutomationResultStatus,
) {
  const priorities: Record<AutomationResultStatus, number> = {
    [AutomationResultStatus.FAILED]: 4,
    [AutomationResultStatus.PASSED]: 3,
    [AutomationResultStatus.SKIPPED]: 2,
    [AutomationResultStatus.UNKNOWN]: 1,
  };

  return priorities[incoming] > priorities[current] ? incoming : current;
}

function parseK6Payload(rawInput: string) {
  try {
    return JSON.parse(rawInput);
  } catch {
    const lines = rawInput
      .split(/\r?\n/)
      .map(line => line.trim())
      .filter(Boolean);

    const records = lines.map(line => JSON.parse(line));
    return records;
  }
}

function extractK6StatusFromPoint(point: any): AutomationResultStatus | null {
  const metric = typeof point?.metric === 'string' ? point.metric.trim() : '';
  const numericValue =
    typeof point?.data?.value === 'number'
      ? point.data.value
      : Number.isFinite(Number(point?.data?.value))
        ? Number(point.data.value)
        : null;
  const tags = point?.data?.tags || {};
  const expectedResponse = String(tags?.expected_response || '').toLowerCase();
  const statusCode = Number(tags?.status);

  switch (metric) {
    case 'http_req_failed':
      return numericValue && numericValue > 0
        ? AutomationResultStatus.FAILED
        : AutomationResultStatus.PASSED;
    case 'checks':
      return numericValue === 0 ? AutomationResultStatus.FAILED : AutomationResultStatus.PASSED;
    case 'http_req_duration':
    case 'http_req_waiting':
    case 'http_req_blocked':
      if (expectedResponse === 'false') {
        return AutomationResultStatus.FAILED;
      }
      if (expectedResponse === 'true') {
        return AutomationResultStatus.PASSED;
      }
      if (Number.isFinite(statusCode)) {
        return statusCode >= 400 ? AutomationResultStatus.FAILED : AutomationResultStatus.PASSED;
      }
      return null;
    default:
      return null;
  }
}

function extractK6Results(rawInput: string): AutomationImportResult[] {
  const payload = parseK6Payload(rawInput);
  const records = Array.isArray(payload)
    ? payload
    : Array.isArray((payload as any)?.results)
      ? (payload as any).results
      : [payload];

  const collected = new Map<
    string,
    {
      title: string;
      status: AutomationResultStatus;
      referenceCandidates: Set<string>;
    }
  >();

  records.forEach((record: any) => {
    if (record?.type !== 'Point') {
      return;
    }

    const status = extractK6StatusFromPoint(record);
    if (!status) {
      return;
    }

    const tags = record?.data?.tags || {};
    const groupPath = typeof tags?.group === 'string' ? tags.group.trim() : '';
    const normalizedGroupPath = groupPath
      .split('::')
      .map((segment: string) => segment.trim())
      .filter(Boolean)
      .join(' > ');
    const groupLeaf = normalizedGroupPath.split(' > ').at(-1) || '';
    const scenario = typeof tags?.scenario === 'string' ? tags.scenario.trim() : '';
    const automationReference =
      typeof tags?.automationReference === 'string' ? tags.automationReference.trim() : '';
    const nameCandidates = [
      automationReference,
      tags?.name,
      tags?.test_case,
      tags?.testCase,
      tags?.case,
      tags?.transaction,
      groupLeaf,
      tags?.check,
      tags?.url,
      scenario,
    ]
      .map(value => (typeof value === 'string' ? value.trim() : ''))
      .filter(Boolean);
    const title = automationReference || nameCandidates[0] || '';

    if (!title) {
      return;
    }

    const referenceCandidates = [
      ...nameCandidates,
      normalizedGroupPath,
      typeof tags?.url === 'string' ? tags.url.trim() : '',
      typeof tags?.check === 'string' ? tags.check.trim() : '',
      scenario,
    ].filter(Boolean);
    const stableKey = automationReference || title;
    const key = normalizeAutomationMatchValue(stableKey);
    const current = collected.get(key);

    if (!current) {
      collected.set(key, {
        title,
        status,
        referenceCandidates: new Set(referenceCandidates),
      });
      return;
    }

    referenceCandidates.forEach(candidate => current.referenceCandidates.add(candidate));
    current.status = getHigherPriorityAutomationResultStatus(current.status, status);
  });

  return Array.from(collected.values()).map(item => ({
    title: item.title,
    status: item.status,
    referenceCandidates: Array.from(item.referenceCandidates),
  }));
}

function extractAutomationImportResults(
  tool: AutomationImportTool,
  rawInput: string,
): AutomationImportResult[] {
  if (tool === 'k6') {
    return extractK6Results(rawInput);
  }

  const payload = JSON.parse(rawInput);

  switch (tool) {
    case 'cypress':
      return extractCypressResults(payload);
    case 'postman':
      return extractPostmanResults(payload);
    case 'playwright':
    default:
      return extractPlaywrightResults(payload);
  }
}

export default function TestExecutionView({ projectId }: { projectId?: string }) {
  const { t } = useTranslation();
  const isSmUp = useMediaQuery('(min-width: 640px)');
  const queryClient = useQueryClient();
  const canManagePublicUat = usePublicUatManagementAccess(projectId);
  const {
    data: workspace,
    activeMembership,
    projectQuota,
    activeRoleCode,
    canRunTests,
    canManageAutomation,
    canDeleteTestRuns,
    canExport,
    canUseAi,
    canUseAiByRole,
  } = useWorkspaceAccess();
  const { data: functionalitiesData } = useFunctionalities(projectId);
  const { data: testRunSummariesData } = useTestRunSummaries(projectId);
  const { save: saveTestRunRaw, delete: deleteTestRun } = useTestRuns(projectId, {
    enabled: false,
  });
  // La respuesta de guardado no trae la sesión UAT pública: se conserva la que ya tenía la ejecución abierta.
  const saveTestRun = async (...args: Parameters<typeof saveTestRunRaw>) => {
    const saved = await saveTestRunRaw(...args);
    if (saved.publicUatSession) return saved;
    return { ...saved, publicUatSession: args[0].testRun.publicUatSession ?? null };
  };
  // Si la API rechaza la edición por una sesión UAT pública activa, avisa y recarga la sesión para mostrar el bloqueo.
  const handlePublicUatLockError = async (error: unknown) => {
    if (!isPublicUatLockError(error)) return false;
    message.warning(
      'Esta ejecución tiene una sesión UAT pública activa. La edición interna está bloqueada hasta que la sesión termine.',
    );
    const runId = activeTestRun?.id;
    if (runId) {
      try {
        const fresh = await getTestRunById(runId);
        setActiveTestRun(previous =>
          previous?.id === runId ? { ...previous, publicUatSession: fresh.publicUatSession } : previous,
        );
      } catch (reloadError) {
        console.error('Failed to reload test run after public UAT lock:', reloadError);
      }
    }
    return true;
  };
  const { data: automationImportHistoryData, save: saveAutomationImportHistory } =
    useAutomationImportHistories(projectId);
  const { data: bugsData = [] } = useBugs(projectId);
  const {
    activate: activatePublicUatSession,
    revoke: revokePublicUatSession,
    isActivating: isActivatingPublicUatSession,
    isRevoking: isRevokingPublicUatSession,
  } = usePublicUatSessionActions(projectId);
  const { data: allTestCases, saveManyWithSingleRefresh } = useTestCases(projectId);
  const { data: modulesData = [] } = useModules(projectId);
  const { data: sprintsData = [] } = useSprints(projectId);

  const functionalities = Array.isArray(functionalitiesData) ? functionalitiesData : [];
  const testRuns = Array.isArray(testRunSummariesData) ? testRunSummariesData : [];
  const automationImportHistory = Array.isArray(automationImportHistoryData)
    ? automationImportHistoryData
    : [];
  const bugs = Array.isArray(bugsData) ? bugsData : [];
  const testCases = Array.isArray(allTestCases) ? allTestCases : [];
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
        error instanceof Error ? toApiError(error).message : 'No pudimos iniciar la solicitud de upgrade.',
      );
    }
  };
  const handleEnterpriseClick = async () => {
    try {
      await startUpgradeRequestFlow({
        requestedPlan: 'enterprise',
        source: 'test-execution-upgrade-modal-enterprise',
        currentCount: projectUsageCount,
        limitValue: projectLimit,
        contactUrl: aiUpgradeUrl,
      });
    } catch (error) {
      message.error(
        error instanceof Error ? toApiError(error).message : 'No pudimos iniciar la solicitud de upgrade.',
      );
    }
  };

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isPlanningNoticeVisible, setIsPlanningNoticeVisible] = useState(true);
  const [planningStep, setPlanningStep] = useState(0);
  const planningScrollRef = React.useRef<HTMLDivElement>(null);
  const planningHeadingRef = React.useRef<HTMLDivElement>(null);
  const goToPlanningStep = (step: number) => {
    setPlanningStep(step);
    requestAnimationFrame(() => {
      planningScrollRef.current?.scrollTo({ top: 0 });
      planningHeadingRef.current?.focus();
    });
  };
  const [isUpgradeModalOpen, setIsUpgradeModalOpen] = useState(false);
  const [isEditingRunInfo, setIsEditingRunInfo] = useState(false);
  const [isSubmittingTestRun, setIsSubmittingTestRun] = useState(false);
  const [pendingExploratoryCreation, setPendingExploratoryCreation] = useState<{ documentId: string; projectId: string } | null>(null);
  const pendingExploratoryCreationRef = useRef<{ documentId: string; projectId: string } | null>(null);
  const [isFinalizingExecution, setIsFinalizingExecution] = useState(false);
  const [openingRunId, setOpeningRunId] = useState<string | null>(null);
  const [lastSyncedExecutionResults, setLastSyncedExecutionResults] = useState<TestRunResult[]>([]);
  const { data: participantDirectoryMembers = [], isLoading: isParticipantDirectoryLoading } =
    useParticipantDirectoryMembers(isModalOpen);
  const [activeTestRun, setActiveTestRun] = useState<TestRun | null>(null);
  const [completionSummary, setCompletionSummary] = useState<CompletionInput | null>(null);
  const [hasExploratoryDrafts, setHasExploratoryDrafts] = useState(false);
  const [isExportingExploratoryPdf, setIsExportingExploratoryPdf] = useState(false);
  const [jiraSendRun, setJiraSendRun] = useState<TestRun | null>(null);
  const { setDirty: setWorkspaceExploratoryDrafts } = useExploratoryNavigationGuard();
  const reportExploratoryDrafts = useCallback((dirty: boolean) => {
    setHasExploratoryDrafts(dirty);
  }, []);
  useEffect(() => {
    // A clean notebook must not clear an acknowledged creation awaiting recovery.
    setWorkspaceExploratoryDrafts(hasExploratoryDrafts || Boolean(pendingExploratoryCreation));
  }, [hasExploratoryDrafts, pendingExploratoryCreation, setWorkspaceExploratoryDrafts]);
  useEffect(() => () => setWorkspaceExploratoryDrafts(false), [setWorkspaceExploratoryDrafts]);
  useEffect(() => {
    const guard = (event: BeforeUnloadEvent) => { if (pendingExploratoryCreation) { event.preventDefault(); event.returnValue = ''; } };
    window.addEventListener('beforeunload', guard);
    return () => window.removeEventListener('beforeunload', guard);
  }, [pendingExploratoryCreation]);
  const [showLegacyExploratoryResults, setShowLegacyExploratoryResults] = useState(false);
  useEffect(() => { setShowLegacyExploratoryResults(false); reportExploratoryDrafts(false); }, [activeTestRun?.id, reportExploratoryDrafts]);
  const [form] = Form.useForm();
  const [evidenceForm] = Form.useForm();
  const [publicUatLifecycleTarget, setPublicUatLifecycleTarget] = useState<PublicUatLifecycleTarget | null>(null);
  const [publicUatForm] = Form.useForm();
  const [isPublicUatModalOpen, setIsPublicUatModalOpen] = useState(false);
  const [selectedPublicUatRun, setSelectedPublicUatRun] = useState<TestRun | null>(null);
  const [publicUatStatusModalRun, setPublicUatStatusModalRun] = useState<TestRun | null>(null);
  const [publicUatStatusInfo, setPublicUatStatusInfo] = useState<PublicUatSessionSummary | null>(
    null,
  );
  const [isLoadingPublicUatStatus, setIsLoadingPublicUatStatus] = useState(false);

  // Step 1 State
  const [selectedModules, setSelectedModules] = useState<string[]>([]);
  const [selectedFuncIds, setSelectedFuncIds] = useState<string[]>([]);
  const [excludedTestCaseIds, setExcludedTestCaseIds] = useState<string[]>([]);
  // Ids añadidos desde «Agregar sugeridas» que pertenecen a módulos no elegidos.
  const [addedBySuggestionIds, setAddedBySuggestionIds] = useState<string[]>([]);
  const addedBySuggestionIdsRef = useRef<string[]>([]);
  addedBySuggestionIdsRef.current = addedBySuggestionIds;
  const [scopeAutomationFilter, setScopeAutomationFilter] = useState<ScopeAutomationFilter>('all');
  const [scopeAutomationToolFilter, setScopeAutomationToolFilter] = useState<
    AutomationTool | 'all'
  >('all');
  const [selectedExecutionType, setSelectedExecutionType] = useState<TestType>(TestType.FUNCTIONAL);
  const [aiSuggestions, setAiSuggestions] = useState<AiExecutionSuggestion[]>([]);
  const [isSuggestingAi, setIsSuggestingAi] = useState(false);
  const [aiSuggestionMode, setAiSuggestionMode] = useState<'ai' | 'rules' | null>(null);

  // Step 2 State (Execution View)
  const [executionResults, setExecutionResults] = useState<TestRunResult[]>([]);
  const [executionSearchText, setExecutionSearchText] = useState('');
  const [executionResultFilter, setExecutionResultFilter] = useState<
    'all' | TestResult.FAILED | TestResult.NOT_EXECUTED
  >('all');
  const [executionAutomationFilter, setExecutionAutomationFilter] = useState<
    'all' | 'automated' | 'notAutomated'
  >('all');

  useEffect(() => {
    setExecutionSearchText('');
    setExecutionResultFilter('all');
    setExecutionAutomationFilter('all');
  }, [activeTestRun?.id]);

  const [isReorderModalOpen, setIsReorderModalOpen] = useState(false);
  const [reorderDraft, setReorderDraft] = useState<TestRunResult[]>([]);
  const [draggedResultId, setDraggedResultId] = useState<string | null>(null);
  const [isSavingOrder, setIsSavingOrder] = useState(false);
  const [isPlaywrightImportModalOpen, setIsPlaywrightImportModalOpen] = useState(false);
  const [playwrightImportJson, setPlaywrightImportJson] = useState('');
  const [isImportingPlaywright, setIsImportingPlaywright] = useState(false);
  const [automationImportTool, setAutomationImportTool] =
    useState<AutomationImportTool>('playwright');
  const [playwrightImportSummary, setPlaywrightImportSummary] =
    useState<AutomationImportSummary | null>(null);
  const [dismissedReferenceAlertRunIds, setDismissedReferenceAlertRunIds] = useState<string[]>([]);

  const [isEvidenceModalOpen, setIsEvidenceModalOpen] = useState(false);
  const [currentEvidenceTestCaseId, setCurrentEvidenceTestCaseId] = useState<string | null>(null);
  const [originalEvidenceRecord, setOriginalEvidenceRecord] = useState<TestRunResult | null>(null);

  // Always read the latest record from state, so evidence edits reflect immediately.
  const currentEvidenceRecord = useMemo(() => {
    if (!currentEvidenceTestCaseId) return null;
    return executionResults.find(r => r.testCaseId === currentEvidenceTestCaseId) || null;
  }, [currentEvidenceTestCaseId, executionResults]);

  const activeEvidenceTestCase = useMemo(() => {
    if (!currentEvidenceRecord) return null;
    return testCases.find(tc => tc.id === currentEvidenceRecord.testCaseId) || null;
  }, [currentEvidenceRecord, testCases]);

  const activeEvidenceFunctionality = useMemo(() => {
    if (!currentEvidenceRecord) return null;
    return functionalities.find(func => func.id === currentEvidenceRecord.functionalityId) || null;
  }, [currentEvidenceRecord, functionalities]);
  const isFailureEvidenceRequired = currentEvidenceRecord?.result === TestResult.FAILED;

  useEffect(() => {
    if (currentEvidenceRecord && isEvidenceModalOpen) {
      const baseEvidenceContent = currentEvidenceRecord.notes?.trim()
        ? currentEvidenceRecord.notes
        : buildExpectedResultEvidenceTemplate(activeEvidenceTestCase?.expectedResult);

      evidenceForm.setFieldsValue({
        evidence: mergeEvidenceContentWithImage(
          baseEvidenceContent,
          currentEvidenceRecord.evidenceImage,
        ),
        bugTitle: currentEvidenceRecord.bugTitle || '',
        severity: currentEvidenceRecord.severity,
        bugLink: currentEvidenceRecord.bugLink || '',
      });
    } else {
      evidenceForm.resetFields();
    }
  }, [
    activeEvidenceTestCase?.expectedResult,
    currentEvidenceRecord,
    evidenceForm,
    isEvidenceModalOpen,
  ]);

  const functionalityIdsWithTestCases = useMemo(() => {
    return new Set(testCases.map(testCase => testCase.functionalityId).filter(Boolean));
  }, [testCases]);

  const functionalitiesWithTestCases = useMemo(() => {
    return functionalities.filter(func => functionalityIdsWithTestCases.has(func.id));
  }, [functionalities, functionalityIdsWithTestCases]);

  const completedFunctionalities = useMemo(() => {
    return functionalities.filter(func => func.status === TestStatus.COMPLETED);
  }, [functionalities]);

  const completedFunctionalitiesWithTestCases = useMemo(() => {
    return functionalitiesWithTestCases.filter(func => func.status === TestStatus.COMPLETED);
  }, [functionalitiesWithTestCases]);

  const watchedTestType = Form.useWatch('testType', form) as TestType | undefined;
  const selectedTestType = watchedTestType || selectedExecutionType;

  const scopeFunctionalities = useMemo(() => {
    if (selectedTestType === TestType.EXPLORATORY) return functionalities;
    return completedFunctionalities.filter(func =>
      matchesFunctionalityToExecutionType(func, selectedTestType),
    );
  }, [completedFunctionalities, functionalities, selectedTestType]);

  const moduleOptions = useMemo(() => {
    const validModules = Array.from(
      new Set(scopeFunctionalities.map(func => func.module).filter(Boolean)),
    );

    const configuredModules = modulesData
      .filter(module => validModules.includes(module.name))
      .map(module => ({ label: module.name, value: module.name }));

    const configuredModuleNames = new Set(configuredModules.map(module => module.value));
    const fallbackModules = validModules
      .filter(moduleName => !configuredModuleNames.has(moduleName))
      .map(moduleName => ({ label: moduleName, value: moduleName }));

    return [...configuredModules, ...fallbackModules];
  }, [modulesData, scopeFunctionalities]);

  const openEvidenceModal = (record: TestRunResult) => {
    setOriginalEvidenceRecord({ ...record });
    setCurrentEvidenceTestCaseId(record.testCaseId);
    setIsEvidenceModalOpen(true);

    if (record.result === TestResult.FAILED && !record.bugId?.trim() && activeTestRun?.projectId) {
      void previewNextInternalBugId(
        activeTestRun.projectId,
        executionResults
          .filter(item => item.testCaseId !== record.testCaseId)
          .map(item => item.bugId),
      ).then(nextBugId => {
        updateResult(record.testCaseId, 'bugId', nextBugId);
      });
    }
  };

  const closeEvidenceModal = () => {
    setIsEvidenceModalOpen(false);
    setCurrentEvidenceTestCaseId(null);
    setOriginalEvidenceRecord(null);
    evidenceForm.resetFields();
  };

  const restoreEvidenceChanges = () => {
    if (originalEvidenceRecord) {
      setExecutionResults(prev =>
        prev.map(result =>
          result.testCaseId === originalEvidenceRecord.testCaseId ? originalEvidenceRecord : result,
        ),
      );
    }

    closeEvidenceModal();
  };

  const handleSaveEvidence = async () => {
    if (!currentEvidenceRecord) return;

    try {
      const values = await evidenceForm.validateFields();
      const evidenceHtml = String(values.evidence || '');
      const derivedEvidenceImage = extractFirstImageSrc(evidenceHtml);
      const bugDescription = stripHtmlToText(evidenceHtml);
      const mergedRecord: TestRunResult = {
        ...currentEvidenceRecord,
        notes: evidenceHtml,
        bugTitle: values.bugTitle || '',
        severity: values.severity,
        bugLink: values.bugLink || '',
        evidenceImage: derivedEvidenceImage,
      };

      setExecutionResults(prev =>
        prev.map(result => (result.testCaseId === mergedRecord.testCaseId ? mergedRecord : result)),
      );

      if (
        mergedRecord.result === TestResult.FAILED &&
        activeTestRun &&
        activeEvidenceFunctionality
      ) {
        const syncedBug = await syncBugReport({
          linkedBugId: mergedRecord.linkedBugId,
          internalBugId: mergedRecord.bugId,
          title: mergedRecord.bugTitle,
          description: bugDescription,
          severity: mergedRecord.severity,
          bugLink: mergedRecord.bugLink,
          evidenceImage: mergedRecord.evidenceImage,
          origin: BugOrigin.GENERAL_EXECUTION,
          projectId: activeTestRun.projectId,
          functionalityId: activeEvidenceFunctionality.id,
          functionalityName: activeEvidenceFunctionality.name,
          module: activeEvidenceFunctionality.module,
          sprint: activeTestRun.sprint,
          reportedBy: activeTestRun.tester,
          testCaseId: mergedRecord.testCaseId,
          testCaseTitle: activeEvidenceTestCase?.title,
          testRunId: activeTestRun.id,
          executionId: mergedRecord.id,
        });

        if (syncedBug) {
          setExecutionResults(prev =>
            prev.map(result =>
              result.testCaseId === mergedRecord.testCaseId
                ? {
                    ...result,
                    linkedBugId: syncedBug.internalBugId,
                    bugId: syncedBug.internalBugId,
                  }
                : result,
            ),
          );
          await queryClient.invalidateQueries({
            queryKey: ['bugs', activeTestRun.projectId],
          });
        }
      }

      closeEvidenceModal();
      message.success('Evidencia guardada correctamente');
    } catch (error) {
      console.error('Error saving evidence:', error);
      if (isPayloadTooLargeError(error)) {
        showPayloadTooLargeMessage();
        return;
      }
      message.error('Error al guardar la evidencia. Por favor revisa los campos.');
    }
  };

  const availableFunctionalities = useMemo(() => {
    return scopeFunctionalities.filter(f => selectedModules.includes(f.module));
  }, [scopeFunctionalities, selectedModules]);
  const watchedTitle = Form.useWatch('title', form) as string | undefined;
  const watchedSprint = Form.useWatch('sprint', form) as string | undefined;
  const watchedPriority = Form.useWatch('priority', form) as Priority | undefined;
  const watchedTester = Form.useWatch('tester', form) as string | undefined;
  const watchedEnvironment = Form.useWatch('environment', form) as Environment | undefined;
  const watchedIdentifiedRisks =
    (Form.useWatch('identifiedRisks', form) as string[] | undefined) || [];
  const watchedExitCriteria = (Form.useWatch('exitCriteria', form) as string[] | undefined) || [];

  const testCaseCountByFunctionality = useMemo(() => {
    const counts = new Map<string, number>();
    testCases.forEach(testCase => {
      counts.set(testCase.functionalityId, (counts.get(testCase.functionalityId) || 0) + 1);
    });
    return counts;
  }, [testCases]);

  const filteredTestCasesByFunctionality = useMemo(() => {
    const grouped = new Map<string, typeof testCases>();

    testCases.forEach(testCase => {
      if (!matchesTestCaseToExecutionType(testCase, selectedTestType)) {
        return;
      }

      const automationStatus = deriveAutomationStatus(testCase);
      if (!matchesAutomationScopeFilter(automationStatus, scopeAutomationFilter)) {
        return;
      }

      if (
        scopeAutomationFilter === 'automated' &&
        !matchesAutomationToolFilter(testCase.automationTool, scopeAutomationToolFilter)
      ) {
        return;
      }

      const currentGroup = grouped.get(testCase.functionalityId) || [];
      currentGroup.push(testCase);
      grouped.set(testCase.functionalityId, currentGroup);
    });

    return grouped;
  }, [scopeAutomationFilter, scopeAutomationToolFilter, selectedTestType, testCases]);

  const testCaseById = useMemo(() => {
    return new Map(testCases.map(testCase => [testCase.id, testCase]));
  }, [testCases]);

  const functionalityById = useMemo(() => {
    return new Map<string, Functionality>(functionalities.map(func => [func.id, func]));
  }, [functionalities]);

  const functionalityModuleById = useMemo(() => {
    return new Map(functionalities.map(func => [func.id, func.module || '']));
  }, [functionalities]);

  const selectedModuleOrder = useMemo(() => {
    const source = activeTestRun?.selectedModules || selectedModules;
    return new Map(source.map((moduleName, index) => [moduleName, index]));
  }, [activeTestRun?.selectedModules, selectedModules]);

  const selectedFunctionalityOrder = useMemo(() => {
    const source = activeTestRun?.selectedFunctionalities || selectedFuncIds;
    return new Map(source.map((functionalityId, index) => [functionalityId, index]));
  }, [activeTestRun?.selectedFunctionalities, selectedFuncIds]);

  const compareExecutionResults = useCallback(
    (left: TestRunResult, right: TestRunResult) => {
      const leftExplicitOrder =
        typeof left.orderIndex === 'number' ? left.orderIndex : Number.MAX_SAFE_INTEGER;
      const rightExplicitOrder =
        typeof right.orderIndex === 'number' ? right.orderIndex : Number.MAX_SAFE_INTEGER;

      if (leftExplicitOrder !== rightExplicitOrder) {
        return leftExplicitOrder - rightExplicitOrder;
      }

      const leftFunctionality = functionalityById.get(left.functionalityId);
      const rightFunctionality = functionalityById.get(right.functionalityId);
      const leftModuleOrder =
        selectedModuleOrder.get(leftFunctionality?.module || '') ?? Number.MAX_SAFE_INTEGER;
      const rightModuleOrder =
        selectedModuleOrder.get(rightFunctionality?.module || '') ?? Number.MAX_SAFE_INTEGER;

      if (leftModuleOrder !== rightModuleOrder) {
        return leftModuleOrder - rightModuleOrder;
      }

      const leftFunctionalityOrder =
        typeof leftFunctionality?.sortOrder === 'number'
          ? leftFunctionality.sortOrder
          : (selectedFunctionalityOrder.get(left.functionalityId) ?? Number.MAX_SAFE_INTEGER);
      const rightFunctionalityOrder =
        typeof rightFunctionality?.sortOrder === 'number'
          ? rightFunctionality.sortOrder
          : (selectedFunctionalityOrder.get(right.functionalityId) ?? Number.MAX_SAFE_INTEGER);

      if (leftFunctionalityOrder !== rightFunctionalityOrder) {
        return leftFunctionalityOrder - rightFunctionalityOrder;
      }

      const leftTestCase = testCaseById.get(left.testCaseId);
      const rightTestCase = testCaseById.get(right.testCaseId);
      const leftTestCaseOrder =
        typeof leftTestCase?.sortOrder === 'number'
          ? leftTestCase.sortOrder
          : Number.MAX_SAFE_INTEGER;
      const rightTestCaseOrder =
        typeof rightTestCase?.sortOrder === 'number'
          ? rightTestCase.sortOrder
          : Number.MAX_SAFE_INTEGER;

      if (leftTestCaseOrder !== rightTestCaseOrder) {
        return leftTestCaseOrder - rightTestCaseOrder;
      }

      return left.testCaseId.localeCompare(right.testCaseId);
    },
    [functionalityById, selectedFunctionalityOrder, selectedModuleOrder, testCaseById],
  );

  const openReorderModal = () => {
    setReorderDraft([...executionResults].sort(compareExecutionResults));
    setDraggedResultId(null);
    setIsReorderModalOpen(true);
  };

  const moveReorderDraftItem = (sourceId: string, targetId: string) => {
    if (sourceId === targetId) return;

    setReorderDraft(current => {
      const sourceIndex = current.findIndex(result => result.id === sourceId);
      const targetIndex = current.findIndex(result => result.id === targetId);

      if (sourceIndex < 0 || targetIndex < 0) return current;

      const next = [...current];
      const [movedResult] = next.splice(sourceIndex, 1);
      next.splice(targetIndex, 0, movedResult);
      return next;
    });
  };

  const handleSaveExecutionOrder = async () => {
    if (!activeTestRun) return;

    const orderedResults = reorderDraft.map((result, index) => ({
      ...result,
      orderIndex: index,
    }));

    try {
      setIsSavingOrder(true);
      const savedRun = await saveTestRun({
        testRun: {
          ...activeTestRun,
          results: orderedResults,
        },
        options: {
          // All results carry a new position, so the complete sequence must be synchronized.
          resultsToSync: orderedResults,
          removeMissingResults: false,
        },
      });

      setActiveTestRun(savedRun);
      setExecutionResults(savedRun.results);
      setLastSyncedExecutionResults(savedRun.results);
      setIsReorderModalOpen(false);
      message.success('El orden de los casos fue actualizado.');
    } catch (error) {
      console.error('Failed to save execution order:', error);
      if (await handlePublicUatLockError(error)) return;
      message.error(
        error instanceof Error && error.message
          ? toApiError(error).message
          : 'No fue posible guardar el orden de los casos.',
      );
    } finally {
      setIsSavingOrder(false);
    }
  };

  const selectedFunctionalityModels = useMemo(() => {
    return selectedFuncIds
      .map(id => functionalityById.get(id))
      .filter((item): item is Functionality => Boolean(item));
  }, [selectedFuncIds, functionalityById]);

  const buildRecommendationCandidate = (func: Functionality): ExecutionRecommendationCandidate => ({
    id: func.id,
    name: func.name,
    module: func.module,
    priority: func.priority,
    riskLevel: func.riskLevel,
    isCore: Boolean(func.isCore),
    isRegression: Boolean(func.isRegression),
    isSmoke: Boolean(func.isSmoke),
    lastFunctionalChangeAt: func.lastFunctionalChangeAt,
    roles: func.roles || [],
    testCaseCount: testCaseCountByFunctionality.get(func.id) || 0,
  });

  const isRecentFunctionalChange = (value?: string) => {
    if (!value) return false;
    const parsed = dayjs(value);
    return parsed.isValid() && dayjs().diff(parsed, 'day') <= 14;
  };

  const executableFunctionalityIds = useMemo(() => {
    if (selectedTestType === TestType.EXPLORATORY) return new Set(scopeFunctionalities.map(func => func.id));
    return new Set(
      completedFunctionalitiesWithTestCases
        .filter(func => (filteredTestCasesByFunctionality.get(func.id) || []).length > 0)
        .map(func => func.id),
    );
  }, [completedFunctionalitiesWithTestCases, filteredTestCasesByFunctionality, scopeFunctionalities, selectedTestType]);

  const ruleBasedSuggestionPool = useMemo(() => {
    if (!selectedModules.length) return [];

    const selectedRoleSet = new Set(selectedFunctionalityModels.flatMap(func => func.roles || []));
    const scopeIds = new Set(scopeFunctionalities.map(func => func.id));

    const scored = filterIncludableCandidates(
      completedFunctionalitiesWithTestCases,
      scopeIds,
      executableFunctionalityIds,
    )
      .filter(func => !selectedFuncIds.includes(func.id))
      .map(func => {
        let score = 0;
        const reasons: string[] = [];
        const sameModule = selectedModules.includes(func.module);
        const recentChange = isRecentFunctionalChange(func.lastFunctionalChangeAt);
        const hasHighPriority =
          func.priority === Priority.HIGH || func.priority === Priority.CRITICAL;
        const hasHighRisk = func.riskLevel === RiskLevel.HIGH;
        const sharesRoles = (func.roles || []).some(role => selectedRoleSet.has(role));

        if (sameModule) {
          score += 4;
          reasons.push('pertenece a un módulo seleccionado');
        }
        if (recentChange) {
          score += 4;
          reasons.push('tuvo un cambio reciente');
        }
        if (func.isCore) {
          score += 3;
          reasons.push('es parte del core');
        }
        if (hasHighPriority) {
          score += 2;
          reasons.push('tiene prioridad alta');
        }
        if (hasHighRisk) {
          score += 2;
          reasons.push('presenta riesgo alto');
        }
        if (sharesRoles) {
          score += 1;
          reasons.push('comparte roles con el flujo seleccionado');
        }

        if (selectedTestType === TestType.SANITY && func.isCore) {
          score += 2;
          reasons.push('encaja bien para una validación sanity');
        }
        if (selectedTestType === TestType.INTEGRATION && (hasHighRisk || recentChange)) {
          score += 2;
          reasons.push('podría impactar integraciones relacionadas');
        }
        if (selectedTestType === TestType.REGRESSION && func.isRegression) {
          score += 3;
          reasons.push('esta marcada para regresion');
        }
        if (selectedTestType === TestType.SMOKE && func.isSmoke) {
          score += 3;
          reasons.push('esta marcada para smoke');
        }
        if (
          selectedTestType === TestType.EXPLORATORY &&
          (recentChange || hasHighRisk || hasHighPriority)
        ) {
          score += 1;
          reasons.push('vale la pena explorarlo por su nivel de cambio o riesgo');
        }
        if (selectedTestType === TestType.UAT && (func.isCore || hasHighPriority)) {
          score += 1;
          reasons.push('podría afectar un flujo relevante para negocio');
        }

        return {
          func,
          score,
          reasons,
        };
      })
      .filter(item => item.score > 0)
      .sort((a, b) => b.score - a.score || a.func.name.localeCompare(b.func.name))
      .slice(0, 10);

    return scored;
  }, [
    completedFunctionalitiesWithTestCases,
    executableFunctionalityIds,
    scopeFunctionalities,
    selectedFuncIds,
    selectedFunctionalityModels,
    selectedModules,
    selectedTestType,
  ]);

  const visibleAiSuggestions = useMemo(() => {
    return aiSuggestions.filter(
      suggestion => !selectedFuncIds.includes(suggestion.functionalityId),
    );
  }, [aiSuggestions, selectedFuncIds]);

  const addedBySuggestionFunctionalities = useMemo(
    () =>
      addedBySuggestionIds
        .map(id => functionalityById.get(id))
        .filter((item): item is Functionality => Boolean(item)),
    [addedBySuggestionIds, functionalityById],
  );

  const listedFunctionalities = useMemo(
    () => [...availableFunctionalities, ...addedBySuggestionFunctionalities],
    [availableFunctionalities, addedBySuggestionFunctionalities],
  );

  const groupedFunctionalities = useMemo(
    () => groupListedFunctionalities(availableFunctionalities, addedBySuggestionFunctionalities),
    [availableFunctionalities, addedBySuggestionFunctionalities],
  );

  const selectedTestCaseCount = useMemo(
    () =>
      selectedTestType === TestType.EXPLORATORY ? 0 : selectedFuncIds.reduce(
        (total, functionalityId) =>
          total +
          (filteredTestCasesByFunctionality
            .get(functionalityId)
            ?.filter(testCase => !excludedTestCaseIds.includes(testCase.id)).length || 0),
        0,
      ),
    [excludedTestCaseIds, filteredTestCasesByFunctionality, selectedFuncIds, selectedTestType],
  );

  // En edición los casos son los que ya tiene la ejecución; al crear, los marcados en el alcance.
  const displayedTestCaseCount = isEditingRunInfo ? executionResults.length : selectedTestCaseCount;

  const lastSyncedResultByKey = useMemo(
    () => new Map(lastSyncedExecutionResults.map(result => [buildExecutionResultSyncKey(result), result])),
    [lastSyncedExecutionResults],
  );

  const availableExecutableFunctionalities = useMemo(() => {
    return listedFunctionalities.filter(func => executableFunctionalityIds.has(func.id));
  }, [listedFunctionalities, executableFunctionalityIds]);

  const executionAutomationMix = useMemo(() => {
    return executionResults.reduce(
      (acc, result) => {
        const testCase = testCaseById.get(result.testCaseId);
        const automationStatus = deriveAutomationStatus(testCase);

        if (automationStatus === AutomationStatus.AUTOMATED) {
          acc.automated += 1;
        } else {
          acc.manual += 1;
        }

        return acc;
      },
      { automated: 0, manual: 0 },
    );
  }, [executionResults, testCaseById]);

  const unavailableFunctionalitiesCount =
    listedFunctionalities.length - availableExecutableFunctionalities.length;

  const shouldShowScopeCoverageNotice =
    (selectedTestType === TestType.SMOKE || selectedTestType === TestType.REGRESSION) &&
    selectedModules.length > 0 &&
    availableFunctionalities.length > 0 &&
    unavailableFunctionalitiesCount > 0;

  const executionTestTypeOptions = useMemo(
    () =>
      Object.values(TestType).map(type => ({
        label: renderTestTypeTag(type),
        value: type,
      })),
    [],
  );

  const currentTestTypeDefaults = selectedTestType
    ? TEST_TYPE_DEFAULTS[selectedTestType]
    : undefined;

  useEffect(() => {
    // Auto-select all functionalities when modules change, keeping the ones the user
    // added from a suggestion that are still valid.
    const reconciled = reconcileSelection({
      availableExecutableIds: availableFunctionalities
        .filter(f => executableFunctionalityIds.has(f.id))
        .map(f => f.id),
      addedBySuggestionIds: addedBySuggestionIdsRef.current,
      selectedModules,
      scopeFunctionalities,
      executableIds: executableFunctionalityIds,
    });
    setSelectedFuncIds(reconciled.selectedIds);
    setAddedBySuggestionIds(reconciled.addedBySuggestionIds);
    // selectedModules is already reflected in availableFunctionalities
  }, [availableFunctionalities, executableFunctionalityIds]);

  useEffect(() => {
    setSelectedModules(prev =>
      prev.filter(moduleName => moduleOptions.some(option => option.value === moduleName)),
    );
  }, [moduleOptions]);

  useEffect(() => {
    if (watchedTestType && watchedTestType !== selectedExecutionType) {
      setSelectedExecutionType(watchedTestType);
    }
  }, [selectedExecutionType, watchedTestType]);

  useEffect(() => {
    setAiSuggestions([]);
    setAiSuggestionMode(null);
  }, [selectedModules, selectedTestType]);

  useEffect(() => {
    if (!isModalOpen || isEditingRunInfo || !selectedTestType) return;

    const defaults = TEST_TYPE_DEFAULTS[selectedTestType];
    if (!defaults) return;

    form.setFieldsValue({
      environment: defaults.environment || form.getFieldValue('environment'),
      identifiedRisks: defaults.identifiedRisks,
      exitCriteria: defaults.exitCriteria,
    });
  }, [form, isEditingRunInfo, isModalOpen, selectedTestType]);

  const buildRuleBasedSuggestions = () => {
    return ruleBasedSuggestionPool.slice(0, 5).map(item => ({
      functionalityId: item.func.id,
      reason: item.reasons.slice(0, 2).join(' y '),
      source: 'rules' as const,
    }));
  };

  const handleSuggestWithAI = async () => {
    if (!canUseAi) {
      message.warning('Las sugerencias con IA están disponibles en el plan Growth.');
      return;
    }

    if (!selectedModules.length) {
      message.warning('Selecciona al menos un módulo antes de pedir sugerencias.');
      return;
    }

    if (ruleBasedSuggestionPool.length === 0) {
      setAiSuggestions([]);
      setAiSuggestionMode(null);
      message.info('No hay candidatas relevantes para sugerir en este momento.');
      return;
    }

    const fallbackSuggestions = buildRuleBasedSuggestions();
    const { hasAiProviderConfigured, recommendExecutionFunctionalitiesWithAI } =
      await import('../services/geminiService');

    if (!(await hasAiProviderConfigured())) {
      setAiSuggestions(fallbackSuggestions);
      setAiSuggestionMode('rules');
      message.warning(
        'No se encontró configuración de proveedor IA. Se muestran sugerencias automáticas basadas en reglas.',
      );
      return;
    }

    setIsSuggestingAi(true);
    try {
      const response =
        (await recommendExecutionFunctionalitiesWithAI({
          projectId: projectId || '',
          testType: selectedTestType || TestType.FUNCTIONAL,
          selectedModules,
          selectedFunctionalities: selectedFunctionalityModels.map(buildRecommendationCandidate),
          candidateFunctionalities: ruleBasedSuggestionPool.map(item =>
            buildRecommendationCandidate(item.func),
          ),
          maxSuggestions: 5,
        })) || [];

      const allowedIds = new Set(ruleBasedSuggestionPool.map(item => item.func.id));
      const nextSuggestions = response
        .filter(item => item?.functionalityId && item?.reason)
        .filter(item => allowedIds.has(item.functionalityId))
        .slice(0, 5)
        .map(item => ({
          functionalityId: item.functionalityId,
          reason: item.reason.trim(),
          source: 'ai' as const,
        }));

      if (nextSuggestions.length === 0) {
        setAiSuggestions(fallbackSuggestions);
        setAiSuggestionMode('rules');
        message.info(
          'La IA no encontro nuevas candidatas claras. Se muestran sugerencias automaticas.',
        );
        return;
      }

      setAiSuggestions(nextSuggestions);
      setAiSuggestionMode('ai');
      message.success('Sugerencias con IA listas');
    } catch (error) {
      console.error('AI suggestion error:', error);
      const msg = (error instanceof Error ? error.message : (error as any)?.message) || '';
      if (msg === 'AI_PROVIDER_MISSING' || msg === 'GEMINI_API_KEY_MISSING') {
        message.warning(
          'Configura GEMINI_API_KEY o GROQ_API_KEY en el backend para usar sugerencias con IA.',
        );
      } else if (msg === 'GEMINI_API_KEY_INVALID' || msg === 'GEMINI_API_KEY_LEAKED') {
        message.error(
          'La configuración actual del proveedor IA no es válida. Se usarán sugerencias automáticas.',
        );
      } else {
        message.warning('No fue posible consultar la IA. Se muestran sugerencias automaticas.');
      }

      setAiSuggestions(fallbackSuggestions);
      setAiSuggestionMode('rules');
    } finally {
      setIsSuggestingAi(false);
    }
  };

  const addSuggestedFunctionalities = (functionalityIds: string[]) => {
    setSelectedFuncIds(prev => Array.from(new Set([...prev, ...functionalityIds])));
    const outsideIds = outsideModuleIds(
      functionalityIds
        .map(id => functionalityById.get(id))
        .filter((item): item is Functionality => Boolean(item)),
      selectedModules,
    );
    setAddedBySuggestionIds(prev => Array.from(new Set([...prev, ...outsideIds])));
  };

  const resetTestRunModal = () => {
    if (isSubmittingTestRun) return;
    setIsModalOpen(false);
    setPlanningStep(0);
    setIsEditingRunInfo(false);
    form.resetFields();
    setSelectedModules([]);
    setSelectedFuncIds([]);
    setAddedBySuggestionIds([]);
    setExcludedTestCaseIds([]);
  };

  const openTestRunDetail = (record: TestRun) => {
    setOpeningRunId(record.id);
    void getTestRunById(record.id)
      .then(fullRun => {
        setActiveTestRun(fullRun);
        setExecutionResults(fullRun.results);
        setLastSyncedExecutionResults(fullRun.results);
      })
      .catch(error => {
        console.error('Error loading test run detail:', error);
        message.error('No se pudo abrir la ejecución seleccionada.');
      })
      .finally(() => {
        setOpeningRunId(current => (current === record.id ? null : current));
      });
  };

  const openPublicUatActivationModal = (record: TestRun) => {
    setSelectedPublicUatRun(record);
    publicUatForm.setFieldsValue({
      participantNameSnapshot: record.publicUatSession?.participant?.name || '',
      participantEmailSnapshot: record.publicUatSession?.participant?.email || '',
      deliveryNotes: '',
      expiresAt: record.publicUatSession?.expiresAt
        ? dayjs(record.publicUatSession.expiresAt)
        : dayjs().add(7, 'day'),
    });
    setIsPublicUatModalOpen(true);
  };

  const closePublicUatActivationModal = () => {
    setIsPublicUatModalOpen(false);
    setSelectedPublicUatRun(null);
    publicUatForm.resetFields();
  };

  const copyPublicUatLink = async (record: TestRun) => {
    try {
      const session = await getPublicUatSessionStatus(record.id);
      await queryClient.invalidateQueries({ queryKey: ['test-runs', 'summary', projectId] });
      const hasExpired = Boolean(session?.expiresAt && dayjs(session.expiresAt).isBefore(dayjs()));
      if (hasExpired || session?.status === 'expired') {
        message.warning('El enlace público está vencido. Cambia la fecha de caducidad o reabre la sesión antes de copiarlo.');
        return;
      }
      if (!session?.publicUrl) {
        message.warning('Esta ejecución UAT aún no tiene un enlace público disponible.');
        return;
      }

      await navigator.clipboard.writeText(session.publicUrl);
      message.success('Enlace público copiado al portapapeles.');
    } catch (error) {
      console.error('Error copying public UAT link:', error);
      message.error('No pudimos obtener el enlace público de esta ejecución UAT.');
    }
  };

  const handlePrimaryPublicUatAction = async (record: TestRun) => {
    const sessionStatus = record.publicUatSession?.status;

    if (sessionStatus === 'active' || sessionStatus === 'completed' || sessionStatus === 'expired') {
      await copyPublicUatLink(record);
      return;
    }

    openPublicUatActivationModal(record);
  };

  const handleSubmitPublicUatActivation = async () => {
    if (!selectedPublicUatRun) return;

    try {
      const values = await publicUatForm.validateFields();
      const session = await activatePublicUatSession({
        testRunDocumentId: selectedPublicUatRun.id,
        input: {
          participantNameSnapshot: values.participantNameSnapshot || '',
          participantEmailSnapshot: values.participantEmailSnapshot || '',
          deliveryNotes: values.deliveryNotes || '',
          expiresAt: values.expiresAt ? values.expiresAt.endOf('day').toISOString() : undefined,
        },
      });

      closePublicUatActivationModal();

      if (session?.publicUrl) {
        await navigator.clipboard.writeText(session.publicUrl);
        message.success('Sesión UAT pública activada y enlace copiado.');
      } else {
        message.success('Sesión UAT pública activada correctamente.');
      }
    } catch (error) {
      console.error('Error activating public UAT session:', error);
      message.error(
        error instanceof Error
          ? toApiError(error).message
          : 'No fue posible activar la sesión pública para esta ejecución UAT.',
      );
    }
  };

  const openPublicUatStatusModal = async (record: TestRun) => {
    setPublicUatStatusModalRun(record);
    setIsLoadingPublicUatStatus(true);
    try {
      const session = await getPublicUatSessionStatus(record.id);
      setPublicUatStatusInfo(session);
      await queryClient.invalidateQueries({ queryKey: ['test-runs', 'summary', projectId] });
    } catch (error) {
      console.error('Error loading public UAT status:', error);
      setPublicUatStatusInfo(null);
      message.error('No pudimos consultar el estado de la sesión pública.');
    } finally {
      setIsLoadingPublicUatStatus(false);
    }
  };

  const closePublicUatStatusModal = () => {
    setPublicUatStatusModalRun(null);
    setPublicUatStatusInfo(null);
  };

  const confirmDeleteTestRun = (record: TestRun) => {
    Modal.confirm({
      title: '¿Eliminar la ejecución?',
      content: (
        <>
          <p>«{record.title}»</p>
          <p>{buildTestRunDeletionDetail(record.totalResults ?? record.results?.length)}</p>
        </>
      ),
      okText: 'Eliminar',
      okButtonProps: { danger: true },
      cancelText: 'Cancelar',
      onOk: async () => {
        try {
          await deleteTestRun(record.id);
          message.success('Ejecución eliminada');
        } catch (error) {
          console.error('Error deleting test run:', error);
          message.error('No se pudo eliminar la ejecución. Inténtalo de nuevo.');
        }
      },
    });
  };

  const handleClosePublicUatSession = (record: TestRun) => {
    Modal.confirm({
      title: 'Revocar acceso público',
      content: 'El enlace público dejará de permitir el acceso. Esta acción no finaliza la ejecución ni elimina sus resultados o evidencias.',
      okText: 'Revocar acceso público',
      cancelText: 'Cancelar',
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await revokePublicUatSession(record.id);
          message.success('El acceso público UAT fue revocado correctamente.');
        } catch (error) {
          console.error('Error revoking public UAT session:', error);
          message.error(error instanceof Error ? toApiError(error).message : 'No fue posible revocar el acceso público UAT.');
        }
      },
    });
  };

  const openCreateTestRunModal = () => {
    setIsEditingRunInfo(false);
    form.resetFields();
    setScopeAutomationFilter('all');
    setSelectedExecutionType(TestType.FUNCTIONAL);
    form.setFieldsValue({
      executionDate: dayjs(),
      testType: TestType.FUNCTIONAL,
      priority: Priority.MEDIUM,
      description: '',
      identifiedRisks: [],
      exitCriteria: [],
    });
    setSelectedModules([]);
    setSelectedFuncIds([]);
    setAddedBySuggestionIds([]);
    setExcludedTestCaseIds([]);
    setPlanningStep(0);
    setIsModalOpen(true);
  };

  const openEditTestRunModal = () => {
    if (!activeTestRun) return;

    setIsEditingRunInfo(true);
    setScopeAutomationFilter('all');
    setSelectedExecutionType(activeTestRun.testType);
    form.setFieldsValue({
      title: activeTestRun.title,
      description: activeTestRun.description || '',
      executionDate: activeTestRun.executionDate ? dayjs(activeTestRun.executionDate) : dayjs(),
      testType: activeTestRun.testType,
      sprint: activeTestRun.sprint || undefined,
      priority: activeTestRun.priority,
      tester: activeTestRun.tester,
      environment: activeTestRun.environment,
      buildVersion: activeTestRun.buildVersion || '',
      browser: activeTestRun.browser,
      deviceType: activeTestRun.deviceType,
      operatingSystem: activeTestRun.operatingSystem,
      browserVersion: activeTestRun.browserVersion || '',
      osVersion: activeTestRun.osVersion || '',
      resolution: activeTestRun.resolution || '',
      identifiedRisks: activeTestRun.identifiedRisks || [],
      exitCriteria: activeTestRun.exitCriteria || [],
    });
    setSelectedModules(activeTestRun.selectedModules || []);
    setSelectedFuncIds(activeTestRun.selectedFunctionalities || []);
    setAddedBySuggestionIds([]);
    setExcludedTestCaseIds(
      computeEditExcludedTestCaseIds(
        testCases,
        activeTestRun.selectedFunctionalities || [],
        executionResults,
      ),
    );
    setPlanningStep(0);
    setIsModalOpen(true);
  };

  const handleCreateTestRun = async () => {
    const loadingMessageKey = 'create-test-run';
    try {
      setIsSubmittingTestRun(true);
      message.loading({
        key: loadingMessageKey,
        content: 'Se esta creando la ejecucion de prueba, por favor espere.',
        duration: 0,
      });
      if (pendingExploratoryCreationRef.current) {
        const pending = pendingExploratoryCreationRef.current;
        const recovered = await getTestRunById(pending.documentId);
        if (recovered.id !== pending.documentId || recovered.projectId !== pending.projectId || recovered.testType !== TestType.EXPLORATORY) {
          throw new Error('No se pudo verificar la identidad de la ejecución creada. No vuelvas a crearla.');
        }
        pendingExploratoryCreationRef.current = null;
        setPendingExploratoryCreation(null);
        setActiveTestRun(recovered);
        setExecutionResults(recovered.results);
        setLastSyncedExecutionResults(recovered.results);
        resetTestRunModal();
        message.success('Se recuperó la ejecución ya creada, sin generar otra.');
        return;
      }
      const values = await form.validateFields();
      if (selectedFuncIds.length === 0 || (values.testType !== TestType.EXPLORATORY && selectedTestCaseCount === 0)) {
        message.destroy(loadingMessageKey);
        message.error(selectedTestType === TestType.EXPLORATORY ? 'Selecciona al menos una funcionalidad para explorar.' : 'Selecciona al menos un caso compatible con el filtro actual.');
        return;
      }

      const newRun: TestRun = {
        id: `TR-${Date.now()}`,
        projectId: projectId || '',
        title: values.title,
        description: values.description || '',
        executionDate: values.executionDate.format('YYYY-MM-DD'),
        status: ExecutionStatus.DRAFT,
        testType: values.testType,
        sprint: values.sprint,
        priority: values.priority,
        tester: values.tester,
        buildVersion: values.buildVersion,
        environment: values.environment,
        browser: values.browser,
        deviceType: values.deviceType,
        operatingSystem: values.operatingSystem,
        browserVersion: values.browserVersion,
        osVersion: values.osVersion,
        resolution: values.resolution,
        identifiedRisks: values.identifiedRisks || [],
        exitCriteria: values.exitCriteria || [],
        // Incluye los módulos de las funcionalidades añadidas por sugerencia para que el alcance sea coherente.
        selectedModules: Array.from(
          new Set([
            ...selectedModules,
            ...addedBySuggestionFunctionalities
              .filter(func => selectedFuncIds.includes(func.id))
              .map(func => func.module)
              .filter(Boolean),
          ]),
        ),
        selectedFunctionalities: selectedFuncIds,
        results: [],
      };

      // Prepare initial results based on test cases
      const orderedFunctionalities = values.testType === TestType.EXPLORATORY ? [] : selectedFuncIds
        .map(fId => functionalityById.get(fId))
        .filter((func): func is Functionality => Boolean(func))
        .sort((left, right) => {
          const leftModuleOrder =
            selectedModuleOrder.get(left.module || '') ?? Number.MAX_SAFE_INTEGER;
          const rightModuleOrder =
            selectedModuleOrder.get(right.module || '') ?? Number.MAX_SAFE_INTEGER;

          if (leftModuleOrder !== rightModuleOrder) {
            return leftModuleOrder - rightModuleOrder;
          }

          const leftFunctionalityOrder =
            typeof left.sortOrder === 'number'
              ? left.sortOrder
              : (selectedFunctionalityOrder.get(left.id) ?? Number.MAX_SAFE_INTEGER);
          const rightFunctionalityOrder =
            typeof right.sortOrder === 'number'
              ? right.sortOrder
              : (selectedFunctionalityOrder.get(right.id) ?? Number.MAX_SAFE_INTEGER);

          if (leftFunctionalityOrder !== rightFunctionalityOrder) {
            return leftFunctionalityOrder - rightFunctionalityOrder;
          }

          return left.name.localeCompare(right.name);
        });

      const initialResults: TestRunResult[] = [];
      orderedFunctionalities.forEach(func => {
        const orderedCases = (filteredTestCasesByFunctionality.get(func.id) || [])
          .filter(testCase => !excludedTestCaseIds.includes(testCase.id))
          .sort((left, right) => {
            const leftOrder =
              typeof left.sortOrder === 'number' ? left.sortOrder : Number.MAX_SAFE_INTEGER;
            const rightOrder =
              typeof right.sortOrder === 'number' ? right.sortOrder : Number.MAX_SAFE_INTEGER;

            if (leftOrder !== rightOrder) {
              return leftOrder - rightOrder;
            }

            return left.title.localeCompare(right.title);
          });

        orderedCases.forEach(tc => {
          initialResults.push({
            id: `${newRun.id}-${tc.id}`,
            orderIndex: initialResults.length,
            functionalityId: func.id,
            testCaseId: tc.id,
            result: TestResult.NOT_EXECUTED,
          });
        });
      });

      const savedRun = await saveTestRun({
        testRun: {
          ...newRun,
          results: initialResults,
        },
      });

      setActiveTestRun(savedRun);
      setExecutionResults(savedRun.results);
      setLastSyncedExecutionResults(savedRun.results);
      resetTestRunModal();

      message.success('Ejecución de pruebas creada. Iniciando fase de ejecución...');
    } catch (error) {
      const failure = error as { uncertain?: boolean; documentId?: string };
      if (failure?.uncertain && typeof failure.documentId === 'string' && failure.documentId) {
        const pending = { documentId: failure.documentId, projectId: projectId || '' };
        pendingExploratoryCreationRef.current = pending;
        setPendingExploratoryCreation(pending);
      }
      console.error('Validation failed:', error);
      message.error(
        error instanceof Error && error.message
          ? toApiError(error).message
          : 'No fue posible crear la ejecucion de pruebas.',
      );
    } finally {
      message.destroy(loadingMessageKey);
      setIsSubmittingTestRun(false);
    }
  };

  const handleUpdateTestRunInfo = async () => {
    if (!activeTestRun) return;
    const loadingMessageKey = 'update-test-run-info';

    try {
      setIsSubmittingTestRun(true);
      message.loading({
        key: loadingMessageKey,
        content: 'Se estan guardando los cambios de la ejecucion, por favor espere.',
        duration: 0,
      });
      const values = await form.validateFields();
      const updatedRun: TestRun = {
        ...activeTestRun,
        title: values.title,
        description: values.description || '',
        executionDate: values.executionDate.format('YYYY-MM-DD'),
        testType: values.testType,
        sprint: values.sprint,
        priority: values.priority,
        tester: values.tester,
        buildVersion: values.buildVersion,
        environment: values.environment,
        browser: values.browser,
        deviceType: values.deviceType,
        operatingSystem: values.operatingSystem,
        browserVersion: values.browserVersion,
        osVersion: values.osVersion,
        resolution: values.resolution,
        identifiedRisks: values.identifiedRisks || [],
        exitCriteria: values.exitCriteria || [],
        selectedModules: activeTestRun.selectedModules,
        selectedFunctionalities: activeTestRun.selectedFunctionalities,
        results: executionResults,
      };

      const dirtyResults = getDirtyExecutionResults(executionResults, lastSyncedExecutionResults);
      const savedRun = await saveTestRun({
        testRun: updatedRun,
        options: {
          resultsToSync: dirtyResults,
          removeMissingResults: false,
        },
      });
      setActiveTestRun(savedRun);
      setExecutionResults(savedRun.results);
      setLastSyncedExecutionResults(savedRun.results);
      resetTestRunModal();
      message.success({
        key: loadingMessageKey,
        content: 'Información de la ejecución actualizada',
      });
    } catch (error) {
      console.error('Update failed:', error);
      if (await handlePublicUatLockError(error)) {
        message.destroy(loadingMessageKey);
        return;
      }
      message.error({
        key: loadingMessageKey,
        content:
          error instanceof Error && error.message
            ? toApiError(error).message
            : 'No fue posible actualizar la información de la ejecución.',
      });
    } finally {
      message.destroy(loadingMessageKey);
      setIsSubmittingTestRun(false);
    }
  };

  const handleSaveExecution = async (status: ExecutionStatus) => {
    if (!activeTestRun) return;
    const isFinalStatus = status === ExecutionStatus.FINAL;
    const loadingMessageKey = isFinalStatus ? 'finalize-test-run' : 'save-test-run';

    if (isFinalStatus) {
      const notExecutedResults = executionResults.filter(
        result => result.result === TestResult.NOT_EXECUTED,
      );

      if (notExecutedResults.length > 0) {
        message.error(
          `No puedes finalizar la ejecución mientras existan casos sin ejecutar (${notExecutedResults.length} pendiente${notExecutedResults.length === 1 ? '' : 's'}).`,
        );
        return;
      }

      const incompleteFailedRecord = executionResults.find(
        result =>
          result.result === TestResult.FAILED &&
          (!result.notes?.trim() || !result.bugTitle?.trim() || !result.severity),
      );

      if (incompleteFailedRecord) {
        message.error(
          'No puedes finalizar la ejecución mientras exista una prueba fallida sin notas, título del bug o severidad.',
        );
        openEvidenceModal(incompleteFailedRecord);
        return;
      }
    }

    try {
      if (isFinalStatus) {
        setIsFinalizingExecution(true);
        message.loading({
          key: loadingMessageKey,
          content: 'Se esta finalizando la ejecucion, por favor espere.',
          duration: 0,
        });
      }

      const updatedRun: TestRun = {
        ...activeTestRun,
        status,
        results: executionResults,
      };

      const dirtyResults = getDirtyExecutionResults(executionResults, lastSyncedExecutionResults);
      const savedRun = await saveTestRun({
        testRun: updatedRun,
        options: {
          resultsToSync: dirtyResults,
          removeMissingResults: false,
        },
      });
      if (isFinalStatus) {
        setCompletionSummary({
          kind: 'ejecucion',
          total: executionResults.length,
          passed: executionResults.filter(result => result.result === TestResult.PASSED).length,
          failed: executionResults.filter(result => result.result === TestResult.FAILED).length,
          blocked: executionResults.filter(result => result.result === TestResult.BLOCKED).length,
        });
      } else {
        message.success(`Ejecución guardada como ${status}`);
      }
      if (isFinalStatus) {
        setActiveTestRun(null);
        setExecutionResults([]);
        setLastSyncedExecutionResults([]);
        return;
      }
      setActiveTestRun(savedRun);
      setExecutionResults(savedRun.results);
      setLastSyncedExecutionResults(savedRun.results);
    } catch (error) {
      console.error('Failed to save execution:', error);
      if (await handlePublicUatLockError(error)) return;
      message.error(
        error instanceof Error && error.message
          ? toApiError(error).message
          : isFinalStatus
            ? 'No fue posible finalizar la ejecucion.'
            : 'No fue posible guardar la ejecucion.',
      );
    } finally {
      if (isFinalStatus) {
        message.destroy(loadingMessageKey);
        setIsFinalizingExecution(false);
      }
    }
  };

  const handleExecuteAll = () => {
    setExecutionResults(prev =>
      prev.map(r =>
        r.result === TestResult.NOT_EXECUTED ? { ...r, result: TestResult.PASSED } : r,
      ),
    );
    message.success('Todos los casos pendientes marcados como Aprobados');
  };

  const handleImportPlaywrightFile = async (file: File) => {
    try {
      const text = await file.text();
      setPlaywrightImportJson(text);
      message.success(`Archivo ${labelAutomationImportTool(automationImportTool)} cargado.`);
    } catch (importError) {
      console.error(
        `Error reading ${labelAutomationImportTool(automationImportTool)} report:`,
        importError,
      );
      message.error('No pudimos leer el archivo JSON.');
    }

    return false;
  };

  const handleApplyPlaywrightImport = async () => {
    if (!activeTestRun) {
      message.warning('Primero abre una ejecución activa.');
      return;
    }

    try {
      setIsImportingPlaywright(true);
      const trimmedJson = playwrightImportJson.trim();
      if (!trimmedJson) {
        message.warning(
          `Pega o carga primero un JSON de ${labelAutomationImportToolPlural(automationImportTool)}.`,
        );
        return;
      }

      let reportResults: AutomationImportResult[] = [];
      try {
        reportResults = extractAutomationImportResults(automationImportTool, trimmedJson);
      } catch (parseError) {
        console.error(
          `Invalid ${labelAutomationImportToolPlural(automationImportTool)} JSON:`,
          parseError,
        );
        message.error('El archivo no es un JSON válido.');
        return;
      }

      if (reportResults.length === 0) {
        message.warning(
          `No encontramos resultados válidos en el JSON de ${labelAutomationImportToolPlural(automationImportTool)}.`,
        );
        return;
      }

      const { reportResultByReference, reportResultByTitle } =
        indexAutomationImportResults(reportResults);

      const now = new Date().toISOString();
      const matchedCaseIds = new Set<string>();
      const metadataUpdatesById = new Map<string, TestCase>();

      const nextResults = executionResults.map(result => {
        const testCase = testCaseById.get(result.testCaseId);
        if (!testCase) return result;

        const normalizedReference = normalizeAutomationMatchValue(testCase.automationReference);
        const normalizedTitle = normalizeAutomationMatchValue(testCase.title);
        const matchedReport =
          (normalizedReference ? reportResultByReference.get(normalizedReference) : undefined) ||
          (normalizedTitle ? reportResultByTitle.get(normalizedTitle) : undefined);

        if (!matchedReport) return result;

        matchedCaseIds.add(testCase.id);
        metadataUpdatesById.set(testCase.id, {
          ...testCase,
          automationTool:
            testCase.automationTool ||
            mapAutomationImportToolToAutomationTool(automationImportTool),
          lastAutomationStatus: matchedReport.status,
          lastAutomationRunAt: now,
        });

        return {
          ...result,
          result: resolveImportedExecutionResult(matchedReport.status, result.result),
        };
      });

      if (matchedCaseIds.size === 0) {
        message.warning(
          `No hubo coincidencias entre el reporte de ${labelAutomationImportToolPlural(automationImportTool)} y los casos de esta ejecución.`,
        );
        return;
      }

      const savedRun = await saveTestRun({
        testRun: {
          ...activeTestRun,
          results: nextResults,
        },
        options: {
          resultsToSync: getDirtyExecutionResults(nextResults, lastSyncedExecutionResults),
          removeMissingResults: false,
        },
      });

      if (metadataUpdatesById.size > 0) {
        await saveManyWithSingleRefresh(Array.from(metadataUpdatesById.values()));
      }

      setActiveTestRun(savedRun);
      setExecutionResults(savedRun.results);
      setLastSyncedExecutionResults(savedRun.results);
      setIsPlaywrightImportModalOpen(false);
      setPlaywrightImportJson('');
      message.success(`Importación completada. ${matchedCaseIds.size} caso(s) actualizados.`);
    } catch (importError) {
      console.error(
        `Error importing ${labelAutomationImportToolPlural(automationImportTool)} results into execution:`,
        importError,
      );
      if (await handlePublicUatLockError(importError)) return;
      message.error(
        `No pudimos importar el reporte de ${labelAutomationImportToolPlural(automationImportTool)}.`,
      );
    } finally {
      setIsImportingPlaywright(false);
    }
  };

  const handleApplyPlaywrightImportStrict = async () => {
    if (!activeTestRun) {
      message.warning('Primero abre una ejecución activa.');
      return;
    }

    try {
      setIsImportingPlaywright(true);
      const trimmedJson = playwrightImportJson.trim();
      if (!trimmedJson) {
        message.warning(
          `Pega o carga primero un JSON de ${labelAutomationImportToolPlural(automationImportTool)}.`,
        );
        return;
      }

      let reportResults: AutomationImportResult[] = [];
      try {
        reportResults = extractAutomationImportResults(automationImportTool, trimmedJson);
      } catch (parseError) {
        console.error(
          `Invalid ${labelAutomationImportToolPlural(automationImportTool)} JSON:`,
          parseError,
        );
        message.error('El archivo no es un JSON válido.');
        return;
      }

      if (reportResults.length === 0) {
        message.warning(
          `No encontramos resultados válidos en el JSON de ${labelAutomationImportToolPlural(automationImportTool)}.`,
        );
        return;
      }

      const { reportResultByReference } = indexAutomationImportResults(reportResults);
      const now = new Date().toISOString();
      const matchedReferences = new Set<string>();
      const metadataUpdatesById = new Map<string, TestCase>();
      const matchedExecutionCases: AutomationImportSummary['matchedExecutionCases'] = [];
      const unmatchedExecutionCases: AutomationImportSummary['unmatchedExecutionCases'] = [];
      const missingReferenceCases: AutomationImportSummary['missingReferenceCases'] = [];

      const nextResults = executionResults.map(result => {
        const testCase = testCaseById.get(result.testCaseId);
        if (!testCase) return result;

        if (deriveAutomationStatus(testCase) !== AutomationStatus.AUTOMATED) {
          return result;
        }

        const normalizedReference = normalizeAutomationMatchValue(testCase.automationReference);
        if (!normalizedReference) {
          missingReferenceCases.push({
            testCaseId: testCase.id,
            testCaseTitle: testCase.title,
          });
          return result;
        }

        const matchedReport = reportResultByReference.get(normalizedReference);

        if (!matchedReport) {
          unmatchedExecutionCases.push({
            testCaseId: testCase.id,
            testCaseTitle: testCase.title,
            reference: testCase.automationReference || '',
          });
          return result;
        }

        matchedReferences.add(normalizedReference);
        matchedExecutionCases.push({
          testCaseId: testCase.id,
          testCaseTitle: testCase.title,
          reference: testCase.automationReference || '',
          status: matchedReport.status,
          bugId: result.bugId || result.linkedBugId,
        });
        metadataUpdatesById.set(testCase.id, {
          ...testCase,
          automationTool:
            testCase.automationTool ||
            mapAutomationImportToolToAutomationTool(automationImportTool),
          lastAutomationStatus: matchedReport.status,
          lastAutomationRunAt: now,
        });

        return {
          ...result,
          result: resolveImportedExecutionResult(matchedReport.status, result.result),
        };
      });

      const unmatchedReportReferences = reportResults
        .filter(reportResult => {
          const normalizedCandidates = reportResult.referenceCandidates
            .map(candidate => normalizeAutomationMatchValue(candidate))
            .filter(Boolean);
          return !normalizedCandidates.some(candidate => matchedReferences.has(candidate));
        })
        .map(reportResult => reportResult.referenceCandidates[0] || reportResult.title)
        .filter(Boolean);

      // Solo avisan las referencias repetidas que usa algún caso automatizado de esta ejecución.
      const duplicateReportReferences = findRepeatedReportReferences(
        reportResults,
        executionResults.map(result => {
          const testCase = testCaseById.get(result.testCaseId);
          return testCase && deriveAutomationStatus(testCase) === AutomationStatus.AUTOMATED
            ? testCase.automationReference
            : undefined;
        }),
      );

      setPlaywrightImportSummary({
        matchedExecutionCases,
        unmatchedExecutionCases,
        unmatchedReportReferences,
        duplicateReportReferences,
        missingReferenceCases,
      });

      if (matchedExecutionCases.length === 0) {
        message.warning(
          `No hubo coincidencias por Referencia entre ${labelAutomationImportToolPlural(automationImportTool)} y esta ejecución.`,
        );
        return;
      }

      const savedRun = await saveTestRun({
        testRun: {
          ...activeTestRun,
          results: nextResults,
        },
        options: {
          resultsToSync: getDirtyExecutionResults(nextResults, lastSyncedExecutionResults),
          removeMissingResults: false,
        },
      });

      await saveAutomationImportHistory({
        projectId: savedRun.projectId || activeTestRun.projectId,
        testRunId: savedRun.id,
        tool: mapAutomationImportToolToAutomationTool(automationImportTool),
        importedAt: now,
        matchedCount: matchedExecutionCases.length,
        missingReferenceCount: missingReferenceCases.length,
        unmatchedExecutionCount: unmatchedExecutionCases.length,
        unmatchedReportReferenceCount: unmatchedReportReferences.length,
        duplicateReferenceCount: duplicateReportReferences.length,
        matchedCases: matchedExecutionCases,
      });

      if (metadataUpdatesById.size > 0) {
        await saveManyWithSingleRefresh(Array.from(metadataUpdatesById.values()));
      }

      setActiveTestRun(savedRun);
      setExecutionResults(savedRun.results);
      setLastSyncedExecutionResults(savedRun.results);
      setIsPlaywrightImportModalOpen(false);
      setPlaywrightImportJson('');
      message.success(
        `Importación completada. ${matchedExecutionCases.length} caso(s) actualizados.`,
      );
    } catch (importError) {
      console.error(
        `Error importing ${labelAutomationImportToolPlural(automationImportTool)} results into execution:`,
        importError,
      );
      if (await handlePublicUatLockError(importError)) return;
      message.error(
        importError instanceof Error
          ? `No pudimos importar el reporte de ${labelAutomationImportToolPlural(automationImportTool)}: ${toApiError(importError).message}`
          : `No pudimos importar el reporte de ${labelAutomationImportToolPlural(automationImportTool)}.`,
      );
    } finally {
      setIsImportingPlaywright(false);
    }
  };

  const handleExportReport = async () => {
    if (!activeTestRun) return;

    try {
      const dataToExport = executionResults.map(r => {
        const tc = testCases.find(t => t.id === r.testCaseId);
        const func = functionalities.find(f => f.id === r.functionalityId);
        return {
          'ID Caso': tc?.id,
          Módulo: func?.module,
          Funcionalidad: func?.name,
          'Título Caso': tc?.title,
          Tester: activeTestRun.tester || '',
          'Build Version': activeTestRun.buildVersion || '',
          Environment: activeTestRun.environment || '',
          Resultado: r.result,
          'Bug ID': r.bugId || 'N/A',
          Severidad: r.severity || 'N/A',
          Notas: r.notes || '',
        };
      });

      if (!projectId) {
        message.warning('No se encontro el proyecto activo para exportar.');
        return;
      }

      await runTrackedExport({
        projectId,
        action: () =>
          exportTestRunToPdf({
            testRun: activeTestRun,
            results: executionResults,
            functionalities,
            testCases,
            publicUatSession: activeTestRun.publicUatSession,
          }),
      });
      message.success('PDF exportado correctamente');
    } catch (error) {
      const exportErrorMessage =
        error instanceof Error && error.message ? toApiError(error).message : 'Error al exportar el PDF';
      message.error(exportErrorMessage);
    }
  };

  const handleExportPdfForRun = async (record: TestRun) => {
    try {
      const fullRun = await getTestRunById(record.id);
      const projectIdForExport = fullRun.projectId || projectId;

      if (!projectIdForExport) {
        message.warning('No se encontro el proyecto activo para exportar.');
        return;
      }

      // Explorations live in the notebook; legacy ones keep the per-case report (shared with Jira).
      const useExploratoryReport = shouldUseExploratoryReport(fullRun);

      await runTrackedExport({
        projectId: projectIdForExport,
        action: () =>
          useExploratoryReport
            ? exportExploratoryRunToPdf({ testRun: fullRun, functionalities })
            : exportTestRunToPdf({
                testRun: fullRun,
                results: fullRun.results,
                functionalities,
                testCases,
                publicUatSession: fullRun.publicUatSession,
              }),
      });
      message.success('PDF exportado correctamente');
    } catch (error) {
      console.error('Error exporting run pdf:', error);
      message.error(
        error instanceof Error && error.message
          ? toApiError(error).message
          : 'No fue posible exportar el PDF de esta ejecución.',
      );
    }
  };

  const updateResult = (tcId: string, field: keyof TestRunResult, value: any) => {
    setExecutionResults(prev =>
      prev.map(r => (r.testCaseId === tcId ? { ...r, [field]: value } : r)),
    );
  };

  const removeTestCase = async (tcId: string) => {
    if (!activeTestRun) return;

    const nextResults = executionResults.filter(result => result.testCaseId !== tcId);
    const removedResult = executionResults.find(result => result.testCaseId === tcId);
    if (!removedResult) return;

    try {
      await removeTestRunResult(removedResult.id);
      await queryClient.invalidateQueries({
        queryKey: ['test-runs', 'summary', projectId],
      });
    } catch (error) {
      console.error('Failed to discard test case from execution:', error);
      message.error('No fue posible descartar el caso de prueba de esta ejecucion.');
      return;
    }

    setExecutionResults(nextResults);
    setLastSyncedExecutionResults(nextResults);
    setActiveTestRun(prev => {
      if (!prev) {
        return prev;
      }

      const remainingFunctionalityIds = new Set(nextResults.map(result => result.functionalityId));

      return {
        ...prev,
        selectedFunctionalities: prev.selectedFunctionalities.filter(id =>
          remainingFunctionalityIds.has(id),
        ),
        results: nextResults,
      };
    });
    message.success('Caso de prueba descartado de esta ejecución.');
  };

  // Filters state
  const [tableFilters, setTableFilters] = useState<NativeExecutionTableFilterState>({
    status: null,
    testType: null,
    environment: null,
  });

  const nativeStatusFilters = useMemo(
    () =>
      Object.values(ExecutionStatus).map(status => ({
        text: status === ExecutionStatus.FINAL
          ? t('execution_history.status.final')
          : t('execution_history.status.in_progress'),
        value: status,
      })),
    [t],
  );

  const nativeTestTypeFilters = useMemo(
    () =>
      Array.from(new Set(testRuns.map(run => run.testType).filter(Boolean))).map(testType => ({
        text: String(testType),
        value: String(testType),
      })),
    [testRuns],
  );

  const nativeEnvironmentFilters = useMemo(
    () =>
      Array.from(new Set(testRuns.map(run => run.environment).filter(Boolean))).map(
        environment => ({
          text: labelEnvironment(environment as Environment, t),
          value: String(environment),
        }),
      ),
    [testRuns, t],
  );

  const hasActiveNativeTableFilters = useMemo(
    () => Object.values(tableFilters).some(value => Array.isArray(value) && value.length > 0),
    [tableFilters],
  );

  const clearNativeTableFilters = () => {
    setTableFilters({
      status: null,
      testType: null,
      environment: null,
    });
  };

  const automationHistoryRows = useMemo<AutomationHistoryRow[]>(
    () =>
      automationImportHistory
        .map(entry => {
          const matchedCasesWithCatalogBugIds = attachAutomationHistoryBugIdsFromCatalog(
            entry.testRunId,
            entry.matchedCases,
            bugs,
          );

          return {
            key: entry.documentId,
            runId: entry.testRunId,
            runTitle: entry.testRunTitle,
            runStatus: entry.testRunStatus,
            runType: entry.testRunType,
            importedAt: entry.importedAt,
            tool: inferAutomationHistoryTool(entry.tool, entry.matchedCases, testCaseById),
            matchedCount: entry.matchedCount,
            missingReferenceCount: entry.missingReferenceCount,
            unmatchedExecutionCount: entry.unmatchedExecutionCount,
            unmatchedReportReferenceCount: entry.unmatchedReportReferenceCount,
            duplicateReferenceCount: entry.duplicateReferenceCount,
            matchedCases:
              activeTestRun?.id === entry.testRunId
                ? mergeAutomationHistoryBugIds(matchedCasesWithCatalogBugIds, executionResults)
                : matchedCasesWithCatalogBugIds,
          };
        })
        .sort(
          (left, right) => dayjs(right.importedAt).valueOf() - dayjs(left.importedAt).valueOf(),
        ),
    [activeTestRun?.id, automationImportHistory, bugs, executionResults, testCaseById],
  );

  const testRunModalTitle = isEditingRunInfo
    ? 'Editar planificación de la ejecución'
    : 'Nueva planificación de pruebas';
  const testRunModalPrimaryLabel = isEditingRunInfo
    ? 'Guardar información'
    : pendingExploratoryCreation ? 'Verificar ejecución creada' : 'Crear Ejecución de Pruebas';

  const planningStepLabels = ['General', 'Alcance', 'Riesgos y criterios', 'Ambiente', 'Resumen'];
  const testRunModalLayout: React.ComponentProps<typeof Modal> = {
    width: '92vw',
    centered: true,
    style: { top: 0, margin: '0 auto', paddingBottom: 0, maxWidth: 1680 },
    styles: {
      wrapper: { overflow: 'hidden' },
      container: { height: '92dvh', display: 'flex', flexDirection: 'column', borderRadius: 20, overflow: 'hidden' },
      header: { flexShrink: 0 },
      body: { display: 'flex', flex: 1, minHeight: 0, overflow: 'hidden' },
      footer: { flexShrink: 0 },
    },
  };
  const testRunModalHeading = <span className="block pr-8 text-xl font-bold text-qa-text break-words">{testRunModalTitle}</span>;

  const validatePlanningStep = async (step: number) => {
    if (step === 0) {
      try {
        await form.validateFields(['title', 'testType', 'executionDate', 'sprint', 'priority', 'tester', 'environment']);
      } catch {
        goToPlanningStep(0);
        return false;
      }
    }
    if (step === 1 && !isEditingRunInfo &&
        (selectedModules.length === 0 || selectedFuncIds.length === 0 || (selectedTestType !== TestType.EXPLORATORY && selectedTestCaseCount === 0))) {
      goToPlanningStep(1);
      message.error(selectedTestType === TestType.EXPLORATORY ? 'Selecciona al menos una funcionalidad para explorar.' : 'Selecciona al menos un caso compatible con el filtro actual.');
      return false;
    }
    return true;
  };

  const submitPlanning = async () => {
    if (isSubmittingTestRun || !canRunTests) return;
    if (!isEditingRunInfo && pendingExploratoryCreationRef.current) { await handleCreateTestRun(); return; }
    if (!(await validatePlanningStep(0)) || !(await validatePlanningStep(1))) return;
    if (isEditingRunInfo) await handleUpdateTestRunInfo();
    else await handleCreateTestRun();
  };

  const testRunModalFooter = (
    <div className="flex flex-wrap justify-end gap-2">
      <Button onClick={resetTestRunModal} disabled={isSubmittingTestRun}>Cancelar</Button>
      {planningStep > 0 && (
        <Button onClick={() => goToPlanningStep(planningStep - 1)} disabled={isSubmittingTestRun}>Anterior</Button>
      )}
      {planningStep < planningStepLabels.length - 1 && !pendingExploratoryCreation ? (
        <Button type="primary" disabled={isSubmittingTestRun} onClick={async () => {
          if (await validatePlanningStep(planningStep)) goToPlanningStep(planningStep + 1);
        }}>Siguiente</Button>
      ) : canRunTests ? (
        <Button type="primary" onClick={() => void submitPlanning()} loading={isSubmittingTestRun} disabled={isSubmittingTestRun}>
          {isSubmittingTestRun ? (isEditingRunInfo ? 'Guardando información...' : 'Creando ejecución...') : testRunModalPrimaryLabel}
        </Button>
      ) : null}
    </div>
  );

  const testRunPlanningFormContent = (
    <Form
      form={form}
      style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, overflow: 'hidden' }}
      layout="vertical"
      preserve
      disabled={isSubmittingTestRun || !canRunTests || Boolean(pendingExploratoryCreation)}
      onValuesChange={changedValues => {
        if (changedValues.testType) {
          setSelectedExecutionType(changedValues.testType as TestType);
        }
      }}
      initialValues={{
        executionDate: dayjs(),
        testType: TestType.FUNCTIONAL,
        priority: Priority.MEDIUM,
      }}
    >
      {pendingExploratoryCreation && <div role="alert" className="mb-4 shrink-0 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">La ejecución {pendingExploratoryCreation.documentId} ya fue creada, pero falta verificar su lectura. Usa «Verificar ejecución creada» para recuperarla sin crear otra. Los cambios del formulario no se reenviarán.</div>}
      <div ref={planningHeadingRef} tabIndex={-1} aria-label={`Paso ${planningStep + 1}: ${planningStepLabels[planningStep]}`} className="mb-4 shrink-0 overflow-x-auto outline-none">
        <Steps
          current={planningStep}
          size="small"
          responsive={false}
          onChange={step => { if (!isSubmittingTestRun && step < planningStep) goToPlanningStep(step); }}
          items={planningStepLabels.map((title, index) => ({
            ...(isSmUp ? { title } : {}),
            disabled: isSubmittingTestRun || index > planningStep,
          }))}
        />
        {!isSmUp && (
          <div className="mt-2 text-[11px] text-qa-secondary">
            Paso {planningStep + 1} de {planningStepLabels.length} · <span className="font-semibold text-qa-text">{planningStepLabels[planningStep]}</span>
          </div>
        )}
      </div>
      <div ref={planningScrollRef} className="min-h-0 flex-1 overflow-y-auto pr-2">
        <div hidden={planningStep !== 0}>
        <PlanningSectionCard
          step="1"
          title="Información general"
          subtitle="Define el contexto principal de la ejecución antes de entrar al alcance."
        >
          <div className="mb-4 rounded-xl border border-qa-border bg-qa-bg px-4 py-3">
            <div className="mb-2 text-[11px] font-bold uppercase tracking-widest text-qa-secondary">
              Perfil recomendado
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {selectedTestType ? (
                <Tag className="m-0 rounded-full border-qa-accent/30 bg-qa-accent-soft px-3 py-1 text-[11px] font-semibold text-qa-primary">
                  {selectedTestType}
                </Tag>
              ) : null}
              {watchedPriority ? (
                <Tag className="m-0 rounded-full border-violet-200 bg-violet-50 px-3 py-1 text-[11px] font-semibold text-violet-700">
                  Prioridad: {labelPriority(watchedPriority, t)}
                </Tag>
              ) : null}
              {watchedEnvironment ? (
                <Tag className="m-0 rounded-full border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-semibold text-emerald-700">
                  Ambiente: {labelEnvironment(watchedEnvironment, t)}
                </Tag>
              ) : null}
            </div>
            <div className="mt-3 text-sm text-qa-secondary">
              {currentTestTypeDefaults?.helperText ||
                'Selecciona el tipo de prueba para cargar una guía inicial de riesgos y criterios.'}
            </div>
          </div>

          <Row gutter={20}>
            <Col span={24}>
              <Form.Item name="title" label="Título de la ejecución" rules={[{ required: true }]}>
                <Input
                  placeholder="Ej: Regresión módulo de pagos - Sprint 25"
                  className="h-10 rounded-lg"
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12} lg={8}>
              <Form.Item name="testType" label="Tipo de prueba" rules={[{ required: true }]}>
                <Select className="h-10 rounded-lg" options={executionTestTypeOptions} disabled={isEditingRunInfo} />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12} lg={8}>
              <Form.Item
                name="executionDate"
                label="Fecha de ejecución"
                rules={[{ required: true }]}
              >
                <DatePicker className="h-10 w-full rounded-lg" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12} lg={8}>
              <Form.Item name="sprint" label="Sprint" rules={[{ required: true }]}>
                <Select
                  placeholder="Selecciona el sprint"
                  className="h-10 rounded-lg"
                  options={sprintsData.map(s => ({ label: s.name, value: s.name }))}
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12} lg={8}>
              <Form.Item name="priority" label="Prioridad" rules={[{ required: true }]}>
                <Select
                  options={Object.values(Priority).map(v => ({
                    label: labelPriority(v, t),
                    value: v,
                  }))}
                  className="h-10 rounded-lg"
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12} lg={8}>
              <Form.Item name="tester" label="Tester" rules={[{ required: true }]}>
                <ParticipantSelect
                  members={participantDirectoryMembers}
                  valueField="fullName"
                  multiple={false}
                  extraOptions={[{ label: 'Cliente', value: 'Cliente' }]}
                  placeholder="Selecciona el tester o Cliente"
                  className="h-10 rounded-lg"
                  loading={isParticipantDirectoryLoading}
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12} lg={8}>
              <Form.Item name="environment" label="Environment" rules={[{ required: true }]}>
                <Select
                  placeholder="Selecciona el environment"
                  className="h-10 rounded-lg"
                  options={[
                    { label: Environment.TEST, value: Environment.TEST },
                    { label: Environment.LOCAL, value: Environment.LOCAL },
                    { label: Environment.PRODUCTION, value: Environment.PRODUCTION },
                  ]}
                />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item name="description" label="Descripción / objetivo">
                <VoiceTextArea voiceSessionKey={`${activeTestRun?.id || ""}:${selectedPublicUatRun?.id || ""}:${isModalOpen}:${isPublicUatModalOpen}`}
                  rows={3}
                  placeholder="Describe qué quieres validar, por qué se ejecuta esta prueba y qué esperas confirmar."
                  className="rounded-lg"
                />
              </Form.Item>
            </Col>
          </Row>
        </PlanningSectionCard>
        </div>

        <div hidden={planningStep !== 1}>
        <PlanningSectionCard
          step="2"
          title="Alcance de la prueba"
          subtitle="Selecciona el alcance funcional antes de entrar en detalles del ambiente."
        >
          <div className="mb-4 grid grid-cols-1 gap-3 md:grid-cols-3">
            <div className="rounded-xl border border-qa-border bg-qa-bg px-4 py-3">
              <div className="text-[11px] font-bold uppercase tracking-widest text-qa-secondary">
                Módulos
              </div>
              <div className="mt-1 text-2xl font-bold text-qa-text">{selectedModules.length}</div>
            </div>
            <div className="rounded-xl border border-qa-border bg-qa-bg px-4 py-3">
              <div className="text-[11px] font-bold uppercase tracking-widest text-qa-secondary">
                Funcionalidades
              </div>
              <div className="mt-1 text-2xl font-bold text-qa-text">{selectedFuncIds.length}</div>
            </div>
{selectedTestType !== TestType.EXPLORATORY && (            <div className="rounded-xl border border-qa-border bg-qa-bg px-4 py-3">
              <div className="text-[11px] font-bold uppercase tracking-widest text-qa-secondary">
                Casos incluidos
              </div>
              <div className="mt-1 text-2xl font-bold text-qa-text">{displayedTestCaseCount}</div>
            </div>)}
          </div>

          <Form.Item label="Módulos relacionados" required>
            <Select
              mode="multiple"
              placeholder="Selecciona uno o más módulos"
              className="w-full rounded-lg"
              onChange={setSelectedModules}
              value={selectedModules}
              options={moduleOptions}
              disabled={isEditingRunInfo}
            />
          </Form.Item>

          {selectedTestType !== TestType.EXPLORATORY && <Form.Item label="Cobertura de automatización">
            <Select
              value={scopeAutomationFilter}
              onChange={value => {
                setScopeAutomationFilter(value);
                if (value !== 'automated') {
                  setScopeAutomationToolFilter('all');
                }
              }}
              options={scopeAutomationFilterOptions}
              className="w-full rounded-lg"
              disabled={isEditingRunInfo}
            />
          </Form.Item>}

          {selectedTestType !== TestType.EXPLORATORY && scopeAutomationFilter === 'automated' ? (
            <Form.Item label="Herramienta de automatizacion">
              <Select
                value={scopeAutomationToolFilter}
                onChange={value => setScopeAutomationToolFilter(value)}
                options={executionAutomationToolFilterOptions}
                className="w-full rounded-lg"
                disabled={isEditingRunInfo}
              />
            </Form.Item>
          ) : null}

          {isEditingRunInfo ? (
            <div className="rounded-lg border border-qa-border bg-qa-bg px-4 py-3 text-sm text-qa-secondary">
              En modo edición solo se actualiza la información general. Los módulos, funcionalidades
              y resultados actuales se conservan.
            </div>
          ) : selectedModules.length > 0 ? (
            <div className="mt-4">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <span className="text-[11px] font-bold uppercase tracking-widest text-qa-secondary">
                  Funcionalidades seleccionables
                </span>
                <Space wrap>
                  <Tooltip title="Analiza el tipo de prueba, los módulos seleccionados y cambios recientes para sugerir funcionalidades relacionadas.">
                    <Button
                      size="small"
                      icon={<ThunderboltOutlined />}
                      loading={isSuggestingAi}
                      disabled={!canUseAi}
                      onClick={() => void handleSuggestWithAI()}
                      className="rounded-full"
                    >
                      Sugerir con IA
                    </Button>
                  </Tooltip>
                  <Button
                    size="small"
                    type="link"
                    onClick={() => {
                      setSelectedFuncIds(availableExecutableFunctionalities.map(f => f.id));
                      setExcludedTestCaseIds([]);
                    }}
                    className="text-[11px] p-0"
                  >
                    Seleccionar todas
                  </Button>
                  <Divider orientation="vertical" />
                  <Button
                    size="small"
                    type="link"
                    danger
                    onClick={() => {
                      setSelectedFuncIds([]);
                      setAddedBySuggestionIds([]);
                      setExcludedTestCaseIds([]);
                    }}
                    className="text-[11px] p-0"
                  >
                    Limpiar selección
                  </Button>
                </Space>
              </div>

              {canUseAiByRole && !canUseAi ? (
                <PlanUpgradeCard
                  className="mb-4"
                  variant="inline-banner"
                  eyebrow="IA disponible en Growth"
                  title="Activa sugerencias automáticas para este flujo"
                  description="Desbloquea recomendaciones inteligentes para esta ejecución sin salir del proyecto."
                  ctaHref={aiUpgradeUrl}
                  ctaText="Probar IA"
                  onCtaClick={() => handleUpgradeClick('test-execution-ai-lock')}
                />
              ) : null}

              <UpgradeModal
                open={isUpgradeModalOpen}
                onClose={() => setIsUpgradeModalOpen(false)}
                organizationName={activeMembership?.organization?.name}
                currentPlan={effectiveOrganizationPlan}
                title="Compara planes para priorizar mejor tus ejecuciones"
                description="Si quieres sumar sugerencias inteligentes, más capacidad y una operación más robusta, aquí puedes revisar el siguiente paso."
                onUpgradeGrowth={() => handleUpgradeClick('test-execution-upgrade-modal-growth')}
                onContactEnterprise={() => handleEnterpriseClick()}
              />

              {shouldShowScopeCoverageNotice ? (
                <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                  <div className="font-semibold">Cobertura parcial del alcance seleccionado</div>
                  <div className="mt-1 text-amber-800">
                    {availableExecutableFunctionalities.length} funcionalidades ya tienen casos
                    compatibles con el filtro actual y {unavailableFunctionalitiesCount} aún no.
                  </div>
                  <div className="mt-1 text-xs text-amber-700">
                    Las funcionalidades sin casos compatibles siguen visibles como referencia, pero
                    no se pueden seleccionar hasta que exista cobertura alineada con este filtro.
                  </div>
                </div>
              ) : null}

              {selectedTestType === TestType.UAT ? (
                <div className="mb-4 rounded-2xl border border-qa-accent/30 bg-qa-accent-soft px-4 py-3 text-sm text-qa-primary-deep">
                  <div className="font-semibold">Ejecución UAT con alcance exclusivo</div>
                  <div className="mt-1 text-qa-primary-deep">
                    Esta ejecución solo incluirá casos de prueba marcados como <strong>UAT</strong>.
                  </div>
                  <div className="mt-1 text-xs text-qa-primary">
                    Si una funcionalidad no tiene casos UAT, seguirá visible como referencia pero no
                    podrá seleccionarse para la ejecución.
                  </div>
                </div>
              ) : null}

              {selectedTestType === TestType.EXPLORATORY ? (
                <div className="mb-4 rounded-lg bg-cyan-50 p-3 text-sm text-cyan-900">El alcance se documenta por funcionalidades en una bitácora, sin incluir casos manuales ni automatizados.</div>
              ) : <div className="mb-4 flex flex-wrap gap-2">
                <Tag color="blue">Casos incluidos: {displayedTestCaseCount}</Tag>
                <Tag color="green">
                  Funcionalidades ejecutables: {availableExecutableFunctionalities.length}
                </Tag>
                <Tag color="default">
                  Filtro activo:{' '}
                  {scopeAutomationFilterOptions.find(
                    option => option.value === scopeAutomationFilter,
                  )?.label || 'Todos los casos'}
                </Tag>
                {scopeAutomationFilter === 'automated' && scopeAutomationToolFilter !== 'all' ? (
                  <Tag color="cyan">Herramienta: {scopeAutomationToolFilter}</Tag>
                ) : null}
              </div>}

              <div className="space-y-4">
                {Object.entries(groupedFunctionalities).map(([moduleName, funcs]) => {
                  const moduleFuncIds = funcs.map(f => f.id);
                  const executableFuncIds = funcs
                    .filter(item => executableFunctionalityIds.has(item.id))
                    .map(item => item.id);
                  const selectedInModule = selectedFuncIds.filter(id => moduleFuncIds.includes(id));
                  const selectedExecutableInModule = selectedFuncIds.filter(id =>
                    executableFuncIds.includes(id),
                  );
                  const isAllSelected =
                    executableFuncIds.length > 0 &&
                    selectedExecutableInModule.length === executableFuncIds.length;

                  return (
                    <div
                      key={moduleName}
                      className="overflow-hidden rounded-xl border border-qa-border bg-qa-bg"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-qa-border bg-white px-4 py-2">
                        <Space wrap>
                          <Checkbox
                            disabled={executableFuncIds.length === 0}
                            indeterminate={
                              selectedExecutableInModule.length > 0 &&
                              selectedExecutableInModule.length < executableFuncIds.length
                            }
                            checked={isAllSelected}
                            onChange={e => {
                              if (e.target.checked) {
                                setSelectedFuncIds(prev =>
                                  Array.from(new Set([...prev, ...executableFuncIds])),
                                );
                                setExcludedTestCaseIds(prev =>
                                  prev.filter(
                                    testCaseId =>
                                      !executableFuncIds.includes(
                                        testCaseById.get(testCaseId)?.functionalityId || '',
                                      ),
                                  ),
                                );
                              } else {
                                setSelectedFuncIds(prev =>
                                  prev.filter(id => !executableFuncIds.includes(id)),
                                );
                                setAddedBySuggestionIds(prev =>
                                  prev.filter(id => !executableFuncIds.includes(id)),
                                );
                                setExcludedTestCaseIds(prev =>
                                  prev.filter(
                                    testCaseId =>
                                      !executableFuncIds.includes(
                                        testCaseById.get(testCaseId)?.functionalityId || '',
                                      ),
                                  ),
                                );
                              }
                            }}
                          />
                          <span className="text-sm font-bold text-qa-text">{moduleName}</span>
                          <Tag className="m-0 rounded-full border-none bg-qa-bg text-[11px] text-qa-secondary">
                            {selectedExecutableInModule.length} / {executableFuncIds.length}{' '}
                            {selectedTestType === TestType.EXPLORATORY ? 'del alcance' : 'ejecutables'}
                          </Tag>
                        </Space>
                      </div>
                      <div className="p-4">
                        <Row gutter={[12, 12]}>
                          {funcs.map(item => {
                            const isExecutable = executableFunctionalityIds.has(item.id);
                            const testCaseCount =
                              filteredTestCasesByFunctionality.get(item.id)?.length || 0;
                            const selectedCases = (
                              filteredTestCasesByFunctionality.get(item.id) || []
                            ).filter(testCase => !excludedTestCaseIds.includes(testCase.id));

                            return (
                              <Col
                                xs={24}
                                md={selectedFuncIds.includes(item.id) ? 24 : 12}
                                key={item.id}
                              >
                                <div
                                  className={`rounded-lg border p-2 transition-all ${
                                    selectedFuncIds.includes(item.id)
                                      ? 'border-qa-accent/30 bg-qa-accent-soft'
                                      : isExecutable
                                        ? 'border-qa-border bg-white'
                                        : 'border-qa-border bg-qa-bg'
                                  }`}
                                >
                                  <Checkbox
                                    className="w-full"
                                    disabled={!isExecutable}
                                    checked={selectedFuncIds.includes(item.id)}
                                    onChange={event => {
                                      const isSelected = event.target.checked;
                                      setSelectedFuncIds(prev =>
                                        isSelected
                                          ? Array.from(new Set([...prev, item.id]))
                                          : prev.filter(id => id !== item.id),
                                      );
                                      if (!isSelected) {
                                        setAddedBySuggestionIds(prev =>
                                          prev.filter(id => id !== item.id),
                                        );
                                        setExcludedTestCaseIds(prev =>
                                          prev.filter(
                                            testCaseId =>
                                              testCaseById.get(testCaseId)?.functionalityId !==
                                              item.id,
                                          ),
                                        );
                                      }
                                    }}
                                  >
                                    <div className="ml-1 flex flex-col">
                                      <span className="text-xs font-bold leading-tight text-qa-text">
                                        {item.id}
                                        {addedBySuggestionIds.includes(item.id) ? (
                                          <Tag className="ml-2 rounded-full border-none bg-qa-accent-soft text-[10px] text-qa-primary-deep">
                                            Añadida por sugerencia
                                          </Tag>
                                        ) : null}
                                      </span>
                                      <span
                                        className="max-w-[200px] truncate text-[11px] text-qa-secondary"
                                        title={item.name}
                                      >
                                        {item.name}
                                      </span>
                                      <span className="text-[11px] text-qa-secondary">
                                        {selectedTestType === TestType.EXPLORATORY ? 'Explorar mediante notas y evidencias' : isExecutable
                                          ? `${selectedCases.length} de ${testCaseCount} caso${testCaseCount === 1 ? '' : 's'} incluido${selectedCases.length === 1 ? '' : 's'}`
                                          : 'Sin casos compatibles con el filtro actual'}
                                      </span>
                                    </div>
                                  </Checkbox>
                                  {selectedTestType !== TestType.EXPLORATORY && selectedFuncIds.includes(item.id) && isExecutable ? (
                                    <div className="mt-3 space-y-2 border-t border-qa-accent/30 pt-3">
                                      <span className="block text-[11px] font-semibold uppercase tracking-wide text-qa-secondary">
                                        Casos a ejecutar
                                      </span>
                                      {(filteredTestCasesByFunctionality.get(item.id) || []).map(
                                        testCase => (
                                          <Checkbox
                                            key={testCase.id}
                                            className="flex w-full items-start rounded-md px-2 py-1 text-xs text-qa-secondary transition-colors hover:bg-white"
                                            checked={!excludedTestCaseIds.includes(testCase.id)}
                                            onChange={event => {
                                              setExcludedTestCaseIds(prev =>
                                                event.target.checked
                                                  ? prev.filter(id => id !== testCase.id)
                                                  : Array.from(new Set([...prev, testCase.id])),
                                              );
                                            }}
                                          >
                                            <span className="leading-5 text-qa-text">
                                              {testCase.title}
                                            </span>
                                          </Checkbox>
                                        ),
                                      )}
                                    </div>
                                  ) : null}
                                </div>
                              </Col>
                            );
                          })}
                        </Row>
                      </div>
                    </div>
                  );
                })}
                {Object.keys(groupedFunctionalities).length === 0 && (
                  <div className="rounded-xl border border-dashed border-qa-border bg-qa-bg px-4 py-6 text-center text-sm text-qa-secondary">
                    No hay funcionalidades compatibles con el tipo de prueba en los módulos
                    seleccionados.
                  </div>
                )}
              </div>

              {(visibleAiSuggestions.length > 0 || aiSuggestionMode) && (
                <Card
                  className="mt-4 rounded-2xl border border-qa-border shadow-none"
                  styles={{ body: { padding: 16 } }}
                >
                  <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <ThunderboltOutlined className="text-cyan-600" />
                        <span className="font-semibold text-qa-text">
                          Funcionalidades sugeridas
                        </span>
                        <Tag
                          className="m-0 rounded-full border-none"
                          color={aiSuggestionMode === 'ai' ? 'blue' : 'gold'}
                        >
                          {aiSuggestionMode === 'ai' ? 'IA' : 'Reglas'}
                        </Tag>
                      </div>
                      <Text type="secondary" className="text-xs">
                        Recomendaciones complementarias para ampliar el alcance de esta ejecución.
                        Pueden venir de otros módulos, además de los elegidos.
                      </Text>
                    </div>
                    {visibleAiSuggestions.length > 0 && (
                      <Button
                        size="small"
                        type="link"
                        onClick={() =>
                          addSuggestedFunctionalities(
                            visibleAiSuggestions.map(item => item.functionalityId),
                          )
                        }
                      >
                        Agregar sugeridas
                      </Button>
                    )}
                  </div>
                  <div className="space-y-3">
                    {visibleAiSuggestions.map(suggestion => {
                      const functionality = functionalityById.get(suggestion.functionalityId);
                      if (!functionality) return null;

                      return (
                        <div
                          key={suggestion.functionalityId}
                          className="rounded-xl border border-qa-border bg-qa-bg px-4 py-3"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-qa-text">
                                {functionality.id} - {functionality.name}
                              </div>
                              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-qa-secondary">
                                <span>Módulo: {functionality.module || 'Sin módulo'}</span>
                                {selectedModules.includes(functionality.module || '') ? null : (
                                  <Tag className="m-0 rounded-full border-none bg-qa-accent-soft text-[10px] text-qa-primary-deep">
                                    Otro módulo
                                  </Tag>
                                )}
                              </div>
                              <div className="mt-1 text-xs text-qa-secondary">{suggestion.reason}</div>
                            </div>
                            <Button
                              size="small"
                              onClick={() => addSuggestedFunctionalities([suggestion.functionalityId])}
                            >
                              Agregar
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </Card>
              )}
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-qa-border bg-qa-bg px-4 py-4 text-sm text-qa-secondary">
              Selecciona al menos un módulo para definir el alcance funcional de esta ejecución.
            </div>
          )}
        </PlanningSectionCard>
        </div>

        <div hidden={planningStep !== 2}>
          <PlanningSectionCard
            step="3"
            title="Riesgos y criterios de salida"
            subtitle="Opcional. Identifica los riesgos y define las condiciones para cerrar esta ejecución."
          >
          <Form.Item name="identifiedRisks" label="Riesgos de esta ejecución">
            <Select
              mode="multiple"
              allowClear
              placeholder="Selecciona uno o más riesgos"
              className="w-full rounded-lg"
              options={EXECUTION_RISK_OPTIONS}
            />
          </Form.Item>
          <Form.Item name="exitCriteria" label="Checklist de cierre">
            <Checkbox.Group
              className="grid grid-cols-1 gap-3 md:grid-cols-2"
              options={selectedTestType === TestType.EXPLORATORY ? EXPLORATORY_EXIT_CRITERIA_OPTIONS : EXECUTION_EXIT_CRITERIA_OPTIONS}
            />
          </Form.Item>
          </PlanningSectionCard>
        </div>

        <div hidden={planningStep !== 3}>
        <PlanningSectionCard
          step="4"
          title="Ambiente de ejecución"
          subtitle="Documenta el contexto técnico para reproducibilidad y trazabilidad."
        >
          <Row gutter={20}>
            <Col span={24}>
              <Form.Item name="buildVersion" label="Build version">
                <Input placeholder="Ej: v1.2.3 (1234)" className="h-10 rounded-lg" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12} lg={8}>
              <Form.Item name="browser" label="Navegador">
                <Select
                  allowClear
                  placeholder="Selecciona navegador"
                  className="h-10 rounded-lg"
                  options={browserOptions}
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12} lg={8}>
              <Form.Item name="deviceType" label="Tipo de dispositivo">
                <Select
                  allowClear
                  placeholder="Selecciona dispositivo"
                  className="h-10 rounded-lg"
                  options={deviceTypeOptions}
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12} lg={8}>
              <Form.Item name="operatingSystem" label="Sistema operativo">
                <Select
                  allowClear
                  placeholder="Selecciona sistema operativo"
                  className="h-10 rounded-lg"
                  options={operatingSystemOptions}
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12} lg={8}>
              <Form.Item name="browserVersion" label="Versión del navegador">
                <Input placeholder="Ej: Chrome 122" className="h-10 rounded-lg" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12} lg={8}>
              <Form.Item name="osVersion" label="Versión del sistema operativo">
                <Input placeholder="Ej: iOS 17" className="h-10 rounded-lg" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12} lg={8}>
              <Form.Item name="resolution" label="Resolución de pantalla">
                <Input placeholder="Ej: 1920x1080" className="h-10 rounded-lg" />
              </Form.Item>
            </Col>
          </Row>
        </PlanningSectionCard>
        </div>

        <div hidden={planningStep !== 4}>
          <PlanningSectionCard step="5" title="Resumen" subtitle="Revisa la información antes de confirmar.">
            <Form.Item noStyle shouldUpdate>
              {() => {
                const values = form.getFieldsValue(true);
                const display = (value: unknown): string => {
                  if (Array.isArray(value)) return value.length ? value.map(String).join(', ') : 'Sin especificar';
                  return value === undefined || value === null || String(value).trim() === '' ? 'Sin especificar' : String(value);
                };
                const optionLabels = (values: string[] | undefined, options: { value: string; label: string }[]) =>
                  (values || []).map(value => options.find(option => option.value === value)?.label || value);
                const modules = isEditingRunInfo ? activeTestRun?.selectedModules || [] : selectedModules;
                const functionalityIds = isEditingRunInfo ? activeTestRun?.selectedFunctionalities || [] : selectedFuncIds;
                const items = [
                  ['Título', values.title], ['Tipo de prueba', values.testType],
                  ['Fecha', values.executionDate ? dayjs(values.executionDate).format('DD/MM/YYYY') : undefined],
                  ['Sprint', values.sprint], ['Prioridad', values.priority ? labelPriority(values.priority, t) : undefined],
                  ['Tester', values.tester], ['Descripción / objetivo', values.description],
                  ['Módulos', modules], ['Funcionalidades', functionalityIds.length],
                  ...(selectedTestType === TestType.EXPLORATORY ? [] : [['Casos incluidos', displayedTestCaseCount]]),
                  ['Environment', values.environment], ['Build version', values.buildVersion],
                  ['Navegador', values.browser], ['Tipo de dispositivo', values.deviceType],
                  ['Sistema operativo', values.operatingSystem], ['Versión del navegador', values.browserVersion],
                  ['Versión del sistema operativo', values.osVersion], ['Resolución', values.resolution],
                  ['Riesgos', optionLabels(values.identifiedRisks, EXECUTION_RISK_OPTIONS)],
                  ['Criterios de salida', optionLabels(values.exitCriteria, [...EXECUTION_EXIT_CRITERIA_OPTIONS, ...EXPLORATORY_EXIT_CRITERIA_OPTIONS])],
                ];
                return <Descriptions bordered size="small" column={1} items={items.map(([label, value]) => ({
                  key: String(label), label: String(label), children: <span className="whitespace-pre-wrap break-words">{display(value)}</span>,
                }))} />;
              }}
            </Form.Item>
          </PlanningSectionCard>
        </div>
      </div>
    </Form>
  );

  const columns = [
    {
      title: (
        <span className="text-[11px] font-bold text-qa-secondary tracking-wider uppercase">
          NOMBRE DE LA PLANIFICACIÓN
        </span>
      ),
      key: 'testType',
      width: 280,
      filters: nativeTestTypeFilters,
      filteredValue: tableFilters.testType,
      onFilter: (value: boolean | React.Key, record: TestRun) => record.testType === String(value),
      render: (_: unknown, record: TestRun) => {
        const automatedCases = testCases.filter(
          testCase =>
            record.selectedFunctionalities.includes(testCase.functionalityId) &&
            deriveAutomationStatus(testCase) === AutomationStatus.AUTOMATED,
        );
        const tools = Array.from(
          new Set(
            automatedCases.flatMap(testCase =>
              testCase.automationTool ? [testCase.automationTool] : [],
            ),
          ),
        );

        return (
          <div className="flex flex-col gap-1">
            <Tooltip title={record.title}>
              <Text strong className="block truncate text-qa-text">
                {record.title}
              </Text>
            </Tooltip>
            {renderTestTypeTag(record.testType, {
              automatedCount: automatedCases.length,
              tools,
            }, true)}
            {record.description ? (
              <Tooltip title={record.description}>
                <Text type="secondary" className="block truncate text-xs">
                  {record.description}
                </Text>
              </Tooltip>
            ) : null}
            {record.testType === TestType.UAT ? (
              <div className="min-w-0 space-y-1 break-words text-xs text-qa-secondary" data-testid="uat-access-editing">
                <div><span className="font-semibold">Acceso público:</span>{' '}{describePublicUatSession(record.publicUatSession, record.status).access}</div>
                <div><span className="font-semibold">Edición del cliente:</span>{' '}{describePublicUatSession(record.publicUatSession, record.status).editing}</div>
              </div>
            ) : null}
          </div>
        );
      },
    },
    {
      title: (
        <span className="text-[11px] font-bold text-qa-secondary tracking-wider uppercase">
          MÓDULOS
        </span>
      ),
      key: 'modules',
      width: 170,
      render: (_: unknown, record: TestRun) => {
        const modules = [...new Set(record.selectedModules.filter(Boolean))];
        if (!modules.length) return '—';
        return (
          <div className="flex min-w-0 items-center gap-1">
            <Tooltip title={modules[0]}>
              <Tag className="m-0 min-w-0 truncate">{modules[0]}</Tag>
            </Tooltip>
            {modules.length > 1 ? (
              <Tooltip title={modules.slice(1).join(', ')}>
                <Tag className="m-0 shrink-0" tabIndex={0}>+{modules.length - 1}</Tag>
              </Tooltip>
            ) : null}
          </div>
        );
      },
    },
    {
      title: (
        <span className="text-[11px] font-bold text-qa-secondary tracking-wider uppercase">
          TESTER
        </span>
      ),
      dataIndex: 'tester',
      key: 'tester',
      width: 140,
      render: (tester: string | undefined) => (
        <span className="block max-w-[120px] truncate" title={tester || undefined}>
          {tester || '—'}
        </span>
      ),
    },
    {
      title: (
        <span className="text-[11px] font-bold text-qa-secondary tracking-wider uppercase">
          ENVIRONMENT
        </span>
      ),
      dataIndex: 'environment',
      key: 'environment',
      width: 140,
      filters: nativeEnvironmentFilters,
      filteredValue: tableFilters.environment,
      onFilter: (value: boolean | React.Key, record: TestRun) =>
        record.environment === String(value),
      render: (env: Environment | undefined) =>
        env ? (
          <Tag className="m-0 text-[11px] font-semibold bg-qa-bg border-qa-border text-qa-secondary">
            {env}
          </Tag>
        ) : (
          '—'
        ),
    },
    {
      title: (
        <span className="text-[11px] font-bold text-qa-secondary tracking-wider uppercase">
          PROGRESO / ESTADO
        </span>
      ),
      key: 'status',
      width: 180,
      filters: nativeStatusFilters,
      filteredValue: tableFilters.status,
      onFilter: (value: boolean | React.Key, record: TestRun) => record.status === String(value),
      render: (_: any, record: TestRun) => {
        if (record.testType === TestType.EXPLORATORY) return <div><Tag color="cyan">Exploración</Tag><div className="text-xs text-qa-secondary">{record.selectedFunctionalities.length} funcionalidades · {record.status === ExecutionStatus.FINAL ? 'Finalizada' : 'En curso'}</div></div>;
        const total = record.totalResults ?? record.results.length;
        const executed =
          record.executedResults ??
          record.results.filter(r => r.result !== TestResult.NOT_EXECUTED).length;
        const percent = total > 0 ? Math.round((executed / total) * 100) : 0;
        return (
          <div className="min-w-[110px]">
            <div className="flex justify-between text-[11px] mb-1">
              <span>
                {executed}/{total}
              </span>
              <span>{percent}%</span>
            </div>
            <div className="h-1.5 w-full bg-qa-bg rounded-full overflow-hidden">
              <div className="h-full bg-qa-primary" style={{ width: `${percent}%` }} />
            </div>
            <div className="mt-1 flex items-center gap-1.5 text-xs font-normal text-qa-secondary">
              <span
                aria-hidden="true"
                className={`h-1.5 w-1.5 shrink-0 rounded-full ${record.status === ExecutionStatus.FINAL ? 'bg-green-500' : 'bg-orange-500'}`}
              />
              <span>
                {record.status === ExecutionStatus.FINAL
                  ? t('execution_history.status.final')
                  : t('execution_history.status.in_progress')}
              </span>
            </div>
          </div>
        );
      },
    },
    {
      title: (
        <span className="text-[11px] font-bold text-qa-secondary tracking-wider uppercase">
          FECHA DE CREACIÓN
        </span>
      ),
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 170,
      render: (date: string | undefined) =>
        date && dayjs(date).isValid() ? dayjs(date).format('DD/MM/YYYY') : '—',
    },
    {
      title: (
        <span className="text-[11px] font-bold text-qa-secondary tracking-wider uppercase">
          ACCIONES
        </span>
      ),
      key: 'actions',
      width: 180,
      render: (_: any, record: TestRun) => {
        const hasCompletedOrActivePublicSession =
          record.publicUatSession?.status === 'active' ||
          record.publicUatSession?.status === 'completed' || record.publicUatSession?.status === 'expired';
        const extraActions: MenuProps['items'] = [];

        if (record.testType === TestType.UAT) {
          if (canManagePublicUat) extraActions.push({
            key: 'public-uat-link',
            icon: hasCompletedOrActivePublicSession ? <CopyOutlined /> : <LinkOutlined />,
            label: compactMenuLabel(
              hasCompletedOrActivePublicSession
                ? 'Copiar enlace público'
                : 'Generar enlace público',
            ),
            onClick: () => void handlePrimaryPublicUatAction(record),
          });

          if (canManagePublicUat && record.publicUatSession && record.publicUatSession.status !== 'draft') {
            if (canReopenPublicUatSession(record.publicUatSession)) extraActions.push({ key: 'public-uat-reopen', icon: <ReloadOutlined aria-hidden="true" />, label: compactMenuLabel('Reabrir sesión UAT'), onClick: () => setPublicUatLifecycleTarget({ id: record.id, title: record.title, mode: 'reopen' }) });
            extraActions.push({ key: 'public-uat-expiration', icon: <CalendarOutlined aria-hidden="true" />, label: compactMenuLabel('Cambiar fecha de caducidad'), onClick: () => setPublicUatLifecycleTarget({ id: record.id, title: record.title, mode: 'expiration' }) });
          }

          if (canManagePublicUat) extraActions.push({
            key: 'public-uat-status',
            icon: <EyeOutlined />,
            label: compactMenuLabel('Ver estado de sesión'),
            disabled: !hasCompletedOrActivePublicSession && record.publicUatSession?.status !== 'revoked',
            onClick: () => void openPublicUatStatusModal(record),
          });

          if (canManagePublicUat && record.publicUatSession?.status === 'active') {
            extraActions.push({
              key: 'public-uat-close',
              icon: <StopOutlined />,
              label: compactMenuLabel('Revocar acceso público'),
              danger: true,
              onClick: () => void handleClosePublicUatSession(record),
            });
          }

          if (canExport) {
            extraActions.push({
              key: 'export-pdf',
              icon: <ExportOutlined />,
              label: compactMenuLabel('Descargar PDF'),
              disabled: !hasCompletedOrActivePublicSession,
              onClick: () => void handleExportPdfForRun(record),
            });
          }
        }

        if (canExport && record.testType === TestType.EXPLORATORY) {
          extraActions.push({
            key: 'export-pdf',
            icon: <ExportOutlined />,
            label: compactMenuLabel('Descargar PDF'),
            onClick: () => void handleExportPdfForRun(record),
          });
        }
        if (canRunTests && record.testType === TestType.EXPLORATORY) {
          extraActions.push({
            key: 'send-jira',
            icon: <SendOutlined aria-hidden="true" />,
            label: compactMenuLabel('Enviar a Jira'),
            onClick: () => setJiraSendRun(record),
          });
        }

        if (canDeleteTestRuns) {
          extraActions.push({
            key: 'delete',
            icon: <DeleteOutlined />,
            label: compactMenuLabel('Eliminar'),
            danger: true,
            onClick: () => confirmDeleteTestRun(record),
          });
        }

        // Two exploratory actions (PDF and Jira) stay as buttons; delete makes it three.
        const shouldCollapseActions = extraActions.length > (record.testType === TestType.EXPLORATORY ? 2 : 1);
        const executedResults =
          record.executedResults ??
          record.results.filter(result => result.result !== TestResult.NOT_EXECUTED).length;
        // Sin permiso para ejecutar solo se puede consultar, sea cual sea el estado.
        const isDraftForUser = canRunTests && record.status === ExecutionStatus.DRAFT;
        const executionActionLabel = isDraftForUser
          ? executedResults > 0
            ? 'Continuar ejecución de Prueba'
            : 'Iniciar ejecución de Prueba'
          : 'Ver';

        return (
          <Space size="small" className="flex-nowrap items-center">
            <Tooltip title={executionActionLabel}>
              <Button
                icon={isDraftForUser ? <EditOutlined /> : <EyeOutlined />}
                aria-label={executionActionLabel}
                size="small"
                loading={openingRunId === record.id}
                onClick={() => openTestRunDetail(record)}
                className={
                  isDraftForUser ? 'text-amber-600' : 'text-qa-primary'
                }
              />
            </Tooltip>
            {shouldCollapseActions ? (
              <Dropdown trigger={['click']} menu={{ items: extraActions }} placement="bottomRight">
                <Button icon={<MoreOutlined />} size="small" aria-label="Más acciones" />
              </Dropdown>
            ) : (
              <>
                {canManagePublicUat && record.testType === TestType.UAT ? (
                  <Tooltip
                    title={
                      hasCompletedOrActivePublicSession
                        ? 'Copiar enlace público'
                        : 'Generar enlace público'
                    }
                  >
                    <Button
                      icon={hasCompletedOrActivePublicSession ? <CopyOutlined /> : <LinkOutlined />}
                      aria-label={hasCompletedOrActivePublicSession ? 'Copiar enlace público' : 'Generar enlace público'}
                      size="small"
                      onClick={() => void handlePrimaryPublicUatAction(record)}
                    />
                  </Tooltip>
                ) : null}
                {canManagePublicUat && record.testType === TestType.UAT ? (
                  <Tooltip title="Ver estado de sesión">
                    <Button
                      icon={<EyeOutlined />}
                      aria-label="Ver estado de sesión"
                      size="small"
                      disabled={!hasCompletedOrActivePublicSession}
                      onClick={() => void openPublicUatStatusModal(record)}
                    />
                  </Tooltip>
                ) : null}
                {canManagePublicUat && record.testType === TestType.UAT &&
                record.publicUatSession?.status === 'active' ? (
                  <Tooltip title="Revocar acceso público">
                    <Button
                      icon={<StopOutlined />}
                      aria-label="Revocar acceso público"
                      size="small"
                      danger
                      loading={isRevokingPublicUatSession}
                      onClick={() => void handleClosePublicUatSession(record)}
                    />
                  </Tooltip>
                ) : null}
                {canExport && record.testType === TestType.UAT ? (
                  <Tooltip title="Descargar PDF">
                    <Button
                      icon={<ExportOutlined />}
                      aria-label="Descargar PDF"
                      size="small"
                      disabled={!hasCompletedOrActivePublicSession}
                      onClick={() => void handleExportPdfForRun(record)}
                    />
                  </Tooltip>
                ) : null}
                {canExport && record.testType === TestType.EXPLORATORY ? (
                  <Tooltip title="Descargar PDF">
                    <Button
                      icon={<ExportOutlined />}
                      aria-label="Descargar PDF"
                      size="small"
                      onClick={() => void handleExportPdfForRun(record)}
                    />
                  </Tooltip>
                ) : null}
                {canRunTests && record.testType === TestType.EXPLORATORY ? (
                  <Tooltip title="Enviar a Jira">
                    <Button
                      icon={<SendOutlined aria-hidden="true" />}
                      aria-label="Enviar a Jira"
                      size="small"
                      onClick={() => setJiraSendRun(record)}
                    />
                  </Tooltip>
                ) : null}
                {canDeleteTestRuns && (
                  <Tooltip title="Eliminar ejecución">
                    <Button
                      icon={<DeleteOutlined />}
                      aria-label="Eliminar ejecución"
                      size="small"
                      danger
                      onClick={() => confirmDeleteTestRun(record)}
                    />
                  </Tooltip>
                )}
              </>
            )}
          </Space>
        );
      },
    },
  ];

  const handleNativeTableChange = (filters: Record<string, FilterValue | null>) => {
    setTableFilters({
      status: (filters.status as React.Key[] | null) || null,
      testType: (filters.testType as React.Key[] | null) || null,
      environment: (filters.environment as React.Key[] | null) || null,
    });
  };

  const executionDetailStats = useMemo(() => {
    const searchLower = executionSearchText.toLowerCase();
    let passedCount = 0;
    let failedCount = 0;
    let blockedCount = 0;
    let notExecutedCount = 0;
    const automatedCasesWithoutReference: TestCase[] = [];
    const filteredExecutionResults = executionResults.filter(result => {
      switch (result.result) {
        case TestResult.PASSED:
          passedCount += 1;
          break;
        case TestResult.FAILED:
          failedCount += 1;
          break;
        case TestResult.BLOCKED:
          blockedCount += 1;
          break;
        case TestResult.NOT_EXECUTED:
        default:
          notExecutedCount += 1;
          break;
      }

      const testCase = testCaseById.get(result.testCaseId);
      if (
        testCase &&
        deriveAutomationStatus(testCase) === AutomationStatus.AUTOMATED &&
        !normalizeAutomationMatchValue(testCase.automationReference)
      ) {
        automatedCasesWithoutReference.push(testCase);
      }

      const func = functionalityById.get(result.functionalityId);
      const matchesSearch =
        !executionSearchText ||
        testCase?.id.toLowerCase().includes(searchLower) ||
        testCase?.title.toLowerCase().includes(searchLower) ||
        func?.module.toLowerCase().includes(searchLower) ||
        func?.name.toLowerCase().includes(searchLower);
      const matchesResult = executionResultFilter === 'all' || result.result === executionResultFilter;
      const isAutomated = deriveAutomationStatus(testCase) === AutomationStatus.AUTOMATED;
      const matchesAutomation =
        executionAutomationFilter === 'all' ||
        (executionAutomationFilter === 'automated' ? isAutomated : !isAutomated);

      return matchesSearch && matchesResult && matchesAutomation;
    });

    const orderedFilteredExecutionResults = [...filteredExecutionResults].sort(
      compareExecutionResults,
    );

    return {
      passedCount,
      failedCount,
      blockedCount,
      notExecutedCount,
      automatedCasesWithoutReference,
      filteredExecutionResults: orderedFilteredExecutionResults,
    };
  }, [
    activeTestRun?.selectedFunctionalities,
    activeTestRun?.selectedModules,
    compareExecutionResults,
    executionResults,
    executionSearchText,
    executionResultFilter,
    executionAutomationFilter,
    functionalityById,
    testCaseById,
  ]);

  const leaveExploratoryNotebook = (next: () => void) => {
    if (!hasExploratoryDrafts) return next();
    Modal.confirm({ title: '¿Salir sin guardar los borradores?', content: 'Las notas guardadas se conservan. Los borradores sin guardar se perderán al salir de la bitácora.', okText: 'Salir sin guardar', okButtonProps: { className: 'en-confirm-primary' }, cancelText: 'Seguir escribiendo', onOk: next });
  };

  const jiraSendModal = jiraSendRun ? <ExploratoryJiraSendModal
    run={jiraSendRun}
    projectKey={jiraSendRun.projectId || projectId || ''}
    functionalities={functionalities}
    testCases={testCases}
    canExport={canExport}
    hasDrafts={hasExploratoryDrafts}
    onClose={() => setJiraSendRun(null)}
  /> : null;

  if (activeTestRun?.testType === TestType.EXPLORATORY && !showLegacyExploratoryResults) {
    const runId = activeTestRun.id;
    const refreshNotebook = async () => {
      const fresh = await getTestRunById(runId);
      setActiveTestRun(previous => previous?.id === runId ? fresh : previous);
      await queryClient.invalidateQueries({ queryKey: ['test-runs', 'summary', projectId] });
    };
    const persistNotebook = async (data: ExploratoryNotebookData) => {
      const saved = await saveExploratoryNotebook(runId, data, data.revision);
      setActiveTestRun(previous => previous?.id === runId ? { ...previous, exploratoryNotebook: saved, status: saved.state === 'completed' ? ExecutionStatus.FINAL : previous.status } : previous);
      await queryClient.invalidateQueries({ queryKey: ['test-runs', 'summary', projectId] });
      return saved;
    };
    return <div className="space-y-4 pb-10">
      <div className="flex flex-wrap items-start justify-between gap-4"><div className="min-w-0"><Button icon={<ArrowLeftOutlined />} onClick={() => leaveExploratoryNotebook(() => setActiveTestRun(null))}>Volver</Button><Title level={2} className="mt-4">{activeTestRun.title}</Title><Space wrap><Tag color="cyan">Exploratoria</Tag><Text type="secondary">{activeTestRun.sprint} · {activeTestRun.tester} · {activeTestRun.environment}</Text></Space>{activeTestRun.description && <p className="mt-3 text-qa-secondary">{activeTestRun.description}</p>}</div>
      <Space wrap>
        {canExport && <Button
          icon={<ExportOutlined />}
          loading={isExportingExploratoryPdf}
          onClick={async () => {
            if (isExportingExploratoryPdf) return;
            // handleExportPdfForRun re-reads what is saved; drafts stay untouched in the editor.
            if (hasExploratoryDrafts) message.info('Los borradores sin guardar no se incluyen en el PDF.');
            setIsExportingExploratoryPdf(true);
            try { await handleExportPdfForRun(activeTestRun); } finally { setIsExportingExploratoryPdf(false); }
          }}
        >
          Descargar PDF
        </Button>}
        {canRunTests && <Button icon={<SendOutlined aria-hidden="true" />} onClick={() => setJiraSendRun(activeTestRun)}>Enviar a Jira</Button>}
        {canRunTests && activeTestRun.status !== ExecutionStatus.FINAL && <Button onClick={openEditTestRunModal}>Editar información</Button>}
      </Space></div>
      {activeTestRun.results.length > 0 && <div className="rounded-lg border border-qa-border p-3 text-sm text-qa-secondary">Esta ejecución conserva {activeTestRun.results.length} resultados históricos. No se convierten ni se eliminan al usar la bitácora. <Button type="link" onClick={() => leaveExploratoryNotebook(() => setShowLegacyExploratoryResults(true))}>Ver resultados históricos</Button></div>}
      <Suspense fallback={<Spin description="Cargando bitácora..." />}><ExploratoryNotebook key={runId} run={activeTestRun} functionalities={functionalities.filter(feature => activeTestRun.selectedFunctionalities.includes(feature.id))} canEdit={canRunTests && activeTestRun.status !== ExecutionStatus.FINAL} onSave={persistNotebook} onReload={refreshNotebook} onDirtyChange={reportExploratoryDrafts} /></Suspense>
      <Modal open={isModalOpen} title={testRunModalHeading} {...testRunModalLayout} onCancel={resetTestRunModal} footer={testRunModalFooter} destroyOnHidden>{testRunPlanningFormContent}</Modal>
      {jiraSendModal}
    </div>;
  }

  if (activeTestRun) {
    const hasActivePublicUatSession = activeTestRun.publicUatSession?.status === 'active';
    const isReadOnly =
      activeTestRun.status === ExecutionStatus.FINAL || !canRunTests || hasActivePublicUatSession || activeTestRun.testType === TestType.EXPLORATORY;
    const isReferenceAlertDismissed = dismissedReferenceAlertRunIds.includes(activeTestRun.id);
    const {
      passedCount,
      failedCount,
      notExecutedCount,
      automatedCasesWithoutReference,
      filteredExecutionResults,
    } = executionDetailStats;

    const executionModuleFilters = Array.from(
      new Set(
        executionResults
          .map(r => functionalityModuleById.get(r.functionalityId)?.trim())
          .filter((moduleName): moduleName is string => Boolean(moduleName)),
      ),
    )
      .sort((left, right) => left.localeCompare(right))
      .map(moduleName => ({
        text: moduleName,
        value: moduleName,
      }));

    const readOnlyBadge = getExecutionReadOnlyBadge({
      isReadOnly,
      isFinal: activeTestRun.status === ExecutionStatus.FINAL,
      hasActivePublicUatSession,
    });
    const managementItems: MenuProps['items'] = [];
    if (!isReadOnly && canRunTests) {
      managementItems.push(
        {
          type: 'group',
          key: 'configuration',
          label: 'CONFIGURACIÓN',
          children: [
            { key: 'edit', label: 'Editar información', icon: <EditOutlined />, onClick: openEditTestRunModal },
            { key: 'reorder', label: 'Ordenar casos', icon: <MenuOutlined />, onClick: openReorderModal },
          ],
        },
        { type: 'divider' },
        {
          type: 'group',
          key: 'automation',
          label: 'AUTOMATIZACIÓN',
          children: [
            { key: 'import', label: 'Importar automatización', icon: <UploadOutlined />, onClick: () => setIsPlaywrightImportModalOpen(true) },
          ],
        },
        { type: 'divider' },
      );
    }
    // Exportar consume el cupo de la organización: el Viewer no ve la acción.
    if (canExport) {
      managementItems.push({
        type: 'group',
        key: 'export',
        label: 'EXPORTACIÓN',
        children: [
          { key: 'pdf', label: 'Descargar PDF', icon: <ExportOutlined />, onClick: () => void handleExportReport() },
        ],
      });
    }

    return (
      <div className="space-y-6 pb-10">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
          <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-start">
            <Button
              icon={<ArrowLeftOutlined />}
              onClick={() => { if (showLegacyExploratoryResults) setShowLegacyExploratoryResults(false); else setActiveTestRun(null); }}
              className="w-fit rounded-lg"
            >
              Volver
            </Button>
            <div className="min-w-0 flex-1">
              <Title level={2} className="m-0 font-bold text-qa-text">
                Ejecución de Pruebas
              </Title>
              <div className="flex items-center gap-2">
                {readOnlyBadge && (
                  <Tag
                    color={readOnlyBadge.color}
                    className="m-0 font-bold uppercase text-[11px] px-2 py-0.5 rounded-sm"
                  >
                    {readOnlyBadge.label}
                  </Tag>
                )}
                <Title level={3} className="m-0 text-qa-text">
                  {activeTestRun.title}
                </Title>
              </div>
              <Text type="secondary" className="text-xs text-qa-secondary">
                {formatCompactId(activeTestRun.id)} • {activeTestRun.sprint || 'Sin Sprint'} •{' '}
                {activeTestRun.tester || 'Sin Tester'}
                {activeTestRun.environment ? ` • ${activeTestRun.environment}` : ''}
                {activeTestRun.buildVersion ? ` • Build ${activeTestRun.buildVersion}` : ''}
              </Text>
              {(activeTestRun.identifiedRisks?.length || activeTestRun.exitCriteria?.length) ? (
                <div className="mt-2 flex min-w-0 flex-wrap items-center gap-x-5 gap-y-1 text-xs">
                  {activeTestRun.identifiedRisks?.length ? (
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span className="shrink-0 text-qa-secondary">Riesgos:</span>
                      <Tooltip title={activeTestRun.identifiedRisks.map(risk => executionRiskLabelByValue.get(risk) || risk).join(', ')}>
                        <span tabIndex={0} className="max-w-[280px] truncate text-qa-secondary">
                          {activeTestRun.identifiedRisks.map(risk => executionRiskLabelByValue.get(risk) || risk).join(', ')}
                        </span>
                      </Tooltip>
                    </div>
                  ) : null}
                  {activeTestRun.exitCriteria?.length ? (
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span className="shrink-0 text-qa-secondary">Criterios:</span>
                      <Tooltip title={activeTestRun.exitCriteria.map(criteria => executionExitCriteriaLabelByValue.get(criteria) || criteria).join(', ')}>
                        <span tabIndex={0} className="max-w-[360px] truncate text-qa-secondary">
                          {activeTestRun.exitCriteria.map(criteria => executionExitCriteriaLabelByValue.get(criteria) || criteria).join(', ')}
                        </span>
                      </Tooltip>
                    </div>
                  ) : null}
                </div>
              ) : null}
              {(activeTestRun.browser ||
                activeTestRun.deviceType ||
                activeTestRun.operatingSystem) && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {activeTestRun.browser && (
                    <Tag className="m-0 rounded-full border-qa-border bg-qa-bg px-3 py-1 text-qa-secondary">
                      <span className="font-semibold text-qa-secondary">Navegador:</span>{' '}
                      {activeTestRun.browser}
                    </Tag>
                  )}
                  {activeTestRun.deviceType && (
                    <Tag className="m-0 rounded-full border-qa-border bg-qa-bg px-3 py-1 text-qa-secondary">
                      <span className="font-semibold text-qa-secondary">Dispositivo:</span>{' '}
                      {activeTestRun.deviceType}
                    </Tag>
                  )}
                  {activeTestRun.operatingSystem && (
                    <Tag className="m-0 rounded-full border-qa-border bg-qa-bg px-3 py-1 text-qa-secondary">
                      <span className="font-semibold text-qa-secondary">Sistema operativo:</span>{' '}
                      {activeTestRun.operatingSystem}
                    </Tag>
                  )}
                </div>
              )}
              {automatedCasesWithoutReference.length > 0 && !isReferenceAlertDismissed && (
                <div className="mt-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 shadow-sm">
                  <div className="mb-1 flex justify-end">
                    <button
                      type="button"
                      aria-label="Ocultar alerta de referencias"
                      className="rounded-full p-1 text-amber-500 transition hover:bg-amber-100 hover:text-amber-700"
                      onClick={() =>
                        setDismissedReferenceAlertRunIds(prev =>
                          prev.includes(activeTestRun.id) ? prev : [...prev, activeTestRun.id],
                        )
                      }
                    >
                      <CloseCircleOutlined className="text-base" />
                    </button>
                  </div>
                  <div className="font-semibold">Faltan referencias de automatización</div>
                  <div className="mt-1 text-amber-800">
                    {automatedCasesWithoutReference.length} caso(s) automatizado(s) de esta
                    ejecución no tienen `Referencia`, así que la herramienta seleccionada no podrá
                    hacer match con ellos.
                  </div>
                </div>
              )}
            </div>
          </div>
          {managementItems.length > 0 ? <Space wrap size="middle" className="w-full xl:w-auto xl:justify-end">
            <Dropdown
              trigger={['click']}
              placement="bottomRight"
              menu={{ items: managementItems }}
              classNames={{ root: '[&_.ant-dropdown-menu]:min-w-[280px] [&_.ant-dropdown-menu]:rounded-2xl [&_.ant-dropdown-menu]:p-2 [&_.ant-dropdown-menu-item]:rounded-lg [&_.ant-dropdown-menu-item-group-title]:text-xs [&_.ant-dropdown-menu-item-group-title]:font-semibold' }}
            >
              <Button icon={<ControlOutlined />} className="rounded-lg">
                Gestionar <DownOutlined className="text-xs" />
              </Button>
            </Dropdown>
          </Space> : null}
        </div>

        {/* Metrics Row */}
        <Row gutter={[20, 16]}>
          <Col xs={12} md={8} xl={4}>
            <Card classNames={{ body: '!p-3 sm:!p-6' }} className="h-full rounded-2xl shadow-sm border-qa-border text-center py-2">
              <div className="mb-1 flex min-h-[42px] flex-col items-center justify-center gap-1">
                <BarChartOutlined className="text-qa-muted text-lg" />
                <div className="min-w-0 break-words text-[11px] font-semibold uppercase tracking-normal sm:tracking-wide leading-tight text-qa-secondary">
                  Total de pruebas
                </div>
              </div>
              <div className="text-2xl font-black text-qa-text">{executionResults.length}</div>
            </Card>
          </Col>
          <Col xs={12} md={8} xl={4}>
            <Card classNames={{ body: '!p-3 sm:!p-6' }} className="h-full rounded-2xl shadow-sm border-qa-border text-center py-2 bg-qa-accent-soft/30">
              <div className="mb-1 flex min-h-[42px] flex-col items-center justify-center gap-1">
                <CheckCircleOutlined className="text-qa-primary text-lg" />
                <div className="min-w-0 break-words text-[11px] font-semibold uppercase tracking-normal sm:tracking-wide leading-tight text-qa-secondary">
                  Automatizados
                </div>
              </div>
              <div className="text-2xl font-black text-qa-primary">
                {executionAutomationMix.automated}
              </div>
            </Card>
          </Col>
          <Col xs={12} md={8} xl={4}>
            <Card classNames={{ body: '!p-3 sm:!p-6' }} className="h-full rounded-2xl shadow-sm border-qa-border text-center py-2 bg-qa-bg">
              <div className="mb-1 flex min-h-[42px] flex-col items-center justify-center gap-1">
                <ClockCircleOutlined className="text-qa-secondary text-lg" />
                <div className="min-w-0 break-words text-[11px] font-semibold uppercase tracking-normal sm:tracking-wide leading-tight text-qa-secondary">
                  Manuales
                </div>
              </div>
              <div className="text-2xl font-black text-qa-text">
                {executionAutomationMix.manual}
              </div>
            </Card>
          </Col>
          <Col xs={12} md={8} xl={4}>
            <Card classNames={{ body: '!p-3 sm:!p-6' }} className="h-full rounded-2xl shadow-sm border-qa-border text-center py-2 bg-emerald-50/30">
              <div className="mb-1 flex min-h-[42px] flex-col items-center justify-center gap-1">
                <CheckCircleOutlined className="text-emerald-500 text-lg" />
                <div className="min-w-0 break-words text-[11px] font-semibold uppercase tracking-normal sm:tracking-wide leading-tight text-qa-secondary">
                  Aprobadas
                </div>
              </div>
              <div className="flex items-center justify-center gap-2">
                <span className="text-2xl font-black text-qa-text">{passedCount}</span>
                <Text type="secondary" className="text-xs font-bold text-emerald-600">
                  (
                  {executionResults.length > 0
                    ? Math.round((passedCount / executionResults.length) * 100)
                    : 0}
                  %)
                </Text>
              </div>
            </Card>
          </Col>
          <Col xs={12} md={8} xl={4}>
            <Card classNames={{ body: '!p-3 sm:!p-6' }} className="h-full rounded-2xl shadow-sm border-qa-border text-center py-2 bg-rose-50/30">
              <div className="mb-1 flex min-h-[42px] flex-col items-center justify-center gap-1">
                <CloseCircleOutlined className="text-rose-500 text-lg" />
                <div className="min-w-0 break-words text-[11px] font-semibold uppercase tracking-normal sm:tracking-wide leading-tight text-qa-secondary">
                  Fallidas
                </div>
              </div>
              <div className="text-2xl font-black text-rose-600">{failedCount}</div>
            </Card>
          </Col>
          <Col xs={12} md={8} xl={4}>
            <Card classNames={{ body: '!p-3 sm:!p-6' }} className="h-full rounded-2xl shadow-sm border-qa-border text-center py-2 bg-amber-50/30">
              <div className="mb-1 flex min-h-[42px] flex-col items-center justify-center gap-1">
                <ClockCircleOutlined className="text-amber-500 text-lg" />
                <div className="min-w-0 break-words text-[11px] font-semibold uppercase tracking-normal sm:tracking-wide leading-tight text-qa-secondary">
                  Pendientes
                </div>
              </div>
              <div className="text-2xl font-black text-amber-600">{notExecutedCount}</div>
            </Card>
          </Col>
        </Row>

        <Card className="rounded-2xl shadow-sm border-qa-border overflow-hidden">
          <div className="p-4 border-b border-qa-border flex flex-wrap items-end gap-4 bg-white">
            <Input
              placeholder="Buscar por módulo o funcionalidad..."
              prefix={<SearchOutlined className="text-qa-muted" />}
              className="rounded-lg h-10 border-qa-border"
              style={{ flex: '1 1 240px', minWidth: 0, maxWidth: 320 }}
              value={executionSearchText}
              onChange={e => setExecutionSearchText(e.target.value)}
            />
            <Space size={12} align="end" wrap className="max-w-full [&_.ant-btn]:h-10">
              <div className="flex min-w-0 flex-col gap-1">
                <label htmlFor="execution-automation-filter" className="text-xs text-qa-secondary">
                  Automatización
                </label>
                <Select
                  id="execution-automation-filter"
                  aria-label="Filtrar por automatización"
                  value={executionAutomationFilter}
                  onChange={setExecutionAutomationFilter}
                  className="!w-full sm:!w-[190px]"
                  style={{ maxWidth: '100%', height: 40 }}
                  options={[
                    { label: 'Todos', value: 'all' },
                    { label: 'Automatizados', value: 'automated' },
                    { label: 'No automatizados', value: 'notAutomated' },
                  ]}
                />
              </div>
              <Button
                type={executionResultFilter === 'all' ? 'primary' : 'default'}
                aria-pressed={executionResultFilter === 'all'}
                className="rounded-lg px-6"
                onClick={() => setExecutionResultFilter('all')}
              >
                Todos
              </Button>
              <Button
                type={executionResultFilter === TestResult.FAILED ? 'primary' : 'default'}
                aria-pressed={executionResultFilter === TestResult.FAILED}
                className="rounded-lg px-6"
                onClick={() => setExecutionResultFilter(TestResult.FAILED)}
              >
                Test fallidos
              </Button>
              <Button
                type={executionResultFilter === TestResult.NOT_EXECUTED ? 'primary' : 'default'}
                aria-pressed={executionResultFilter === TestResult.NOT_EXECUTED}
                className="rounded-lg px-6"
                onClick={() => setExecutionResultFilter(TestResult.NOT_EXECUTED)}
              >
                Test pendientes
              </Button>
              <Button
                title="Limpiar búsqueda, resultado y automatización"
                disabled={!executionSearchText && executionResultFilter === 'all' && executionAutomationFilter === 'all'}
                onClick={() => {
                  setExecutionSearchText('');
                  setExecutionResultFilter('all');
                  setExecutionAutomationFilter('all');
                }}
              >
                Limpiar filtros
              </Button>
            </Space>
          </div>
          <Table
            dataSource={filteredExecutionResults}
            rowKey="testCaseId"
            pagination={false}
            scroll={{ x: 'max-content' }}
            className="execution-detail-table"
            columns={[
              {
                title: (
                  <span className="text-[11px] font-bold text-qa-secondary uppercase tracking-widest">
                    MODULO
                  </span>
                ),
                key: 'module',
                filters: executionModuleFilters,
                filterSearch: true,
                onFilter: (value, record) => {
                  const moduleName = functionalityModuleById.get(record.functionalityId)?.trim();
                  return moduleName === value;
                },
                width: '14%',
                render: (_, record) => {
                  const func = functionalityById.get(record.functionalityId);
                  return (
                    <Text strong className="text-qa-text">
                      {func?.module}
                    </Text>
                  );
                },
              },
              {
                title: (
                  <span className="text-[11px] font-bold text-qa-secondary uppercase tracking-widest">
                    FUNCIONALIDAD / CASO
                  </span>
                ),
                key: 'case',
                width: '30%',
                render: (_, record) => {
                  const tc = testCaseById.get(record.testCaseId);
                  const func = functionalityById.get(record.functionalityId);
                  return (
                    <div className="flex flex-col">
                      <Text className="text-qa-text text-sm">{tc?.title}</Text>
                      <Text type="secondary" className="text-[11px] opacity-60">
                        {func?.name}
                      </Text>
                    </div>
                  );
                },
              },
              {
                title: (
                  <span className="text-[11px] font-bold text-qa-secondary uppercase tracking-widest">
                    AUTOMATIZACIÓN
                  </span>
                ),
                key: 'automation',
                width: '16%',
                render: (_, record) => {
                  const tc = testCaseById.get(record.testCaseId);
                  const automationStatus = deriveAutomationStatus(tc);

                  return (
                    <div className="flex flex-col gap-1">
                      <Tag
                        color={getAutomationStatusTagColor(automationStatus)}
                        className="m-0 w-fit"
                      >
                        {automationStatus}
                      </Tag>
                      {tc?.automationTool ? (
                        <span className="text-[11px] text-qa-secondary">{tc.automationTool}</span>
                      ) : (
                        <span className="text-[11px] text-qa-secondary">Sin herramienta</span>
                      )}
                    </div>
                  );
                },
              },
              {
                title: (
                  <span className="text-[11px] font-bold text-qa-secondary uppercase tracking-widest">
                    EJECUTADO
                  </span>
                ),
                key: 'executed',
                width: '9%',
                align: 'center',
                render: (_, record) => {
                  const executed = record.result !== TestResult.NOT_EXECUTED;

                  return (
                    <div
                      className={`w-6 h-6 rounded-full flex items-center justify-center ${
                        !isReadOnly ? 'cursor-pointer' : 'cursor-not-allowed'
                      } transition-colors ${
                        executed ? 'bg-emerald-100 text-emerald-600' : 'bg-qa-bg text-qa-muted'
                      }`}
                      onClick={
                        !isReadOnly
                          ? () => {
                              updateResult(
                                record.testCaseId,
                                'result',
                                executed ? TestResult.NOT_EXECUTED : TestResult.PASSED,
                              );
                            }
                          : undefined
                      }
                    >
                      {executed ? <CheckCircleOutlined /> : <ClockCircleOutlined />}
                    </div>
                  );
                },
              },
              {
                title: (
                  <span className="text-[11px] font-bold text-qa-secondary uppercase tracking-widest">
                    REGISTRADO
                  </span>
                ),
                key: 'date',
                width: '10%',
                render: (_, record) => {
                  const cell = resolveExecutionRecordedCell(
                    record,
                    lastSyncedResultByKey.get(buildExecutionResultSyncKey(record)),
                  );
                  if (cell.kind === 'none') {
                    return <span className="text-[11px] text-qa-secondary">—</span>;
                  }
                  if (cell.kind === 'unsaved') {
                    return <span className="text-[11px] text-qa-secondary">Sin guardar</span>;
                  }
                  if (cell.kind === 'legacy') {
                    return <span className="text-[11px] text-qa-secondary">Sin registro</span>;
                  }
                  const executedAt = dayjs(cell.executedAt);
                  return (
                    <Tooltip
                      title={`${executedAt.format('DD/MM/YYYY HH:mm')}${cell.executedByName ? ` · ${cell.executedByName}` : ''}`}
                    >
                      <div className="flex min-w-0 flex-col text-[11px] text-qa-secondary leading-tight">
                        <span>{executedAt.format('DD MMM,')}</span>
                        <span>{executedAt.format('YYYY')}</span>
                        {cell.executedByName ? (
                          <span className="mt-0.5 truncate">{cell.executedByName}</span>
                        ) : null}
                      </div>
                    </Tooltip>
                  );
                },
              },
              {
                title: (
                  <span className="text-[11px] font-bold text-qa-secondary uppercase tracking-widest">
                    RESULTADO
                  </span>
                ),
                key: 'result',
                width: '16%',
                render: (_, record) => (
                  <div className="flex flex-col gap-1.5">
                    <Select
                      className={`w-full custom-result-select-v2 ${record.result.toLowerCase().replace(' ', '_')}`}
                      value={record.result}
                      disabled={isReadOnly}
                      variant="borderless"
                      onChange={val => updateResult(record.testCaseId, 'result', val)}
                      suffixIcon={<ArrowDownOutlined className="text-[10px] opacity-40" />}
                      options={Object.values(TestResult).map(r => ({
                        label: (
                          <Space size={6}>
                            <div
                              className={`w-2 h-2 rounded-full ${
                                r === TestResult.PASSED
                                  ? 'bg-emerald-500'
                                  : r === TestResult.FAILED
                                    ? 'bg-rose-500'
                                    : r === TestResult.BLOCKED
                                      ? 'bg-amber-500'
                                      : 'bg-qa-border'
                              }`}
                            />
                            <span className="text-xs">{labelTestResult(r, t)}</span>
                          </Space>
                        ),
                        value: r,
                      }))}
                    />
                    {record.bugId && (
                      <div className="flex flex-wrap gap-1">
                        <Tag className="m-0 flex items-center gap-1.5 bg-rose-50 border-rose-100 text-rose-600 px-2 py-0.5 rounded-md w-fit">
                          <BugOutlined className="text-[10px]" />
                          {record.bugLink ? (
                            <a
                              href={record.bugLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[11px] font-bold text-rose-600 hover:underline truncate max-w-[120px]"
                            >
                              {record.bugId}
                            </a>
                          ) : (
                            <span className="text-[11px] font-bold text-rose-600 truncate max-w-[120px]">
                              {record.bugId}
                            </span>
                          )}
                        </Tag>
                        {record.severity && (
                          <Tag className="m-0 text-[11px] font-black uppercase bg-qa-primary-deep text-white border-none px-1.5 rounded-sm">
                            {record.severity}
                          </Tag>
                        )}
                      </div>
                    )}
                  </div>
                ),
              },
              {
                title: (
                  <span className="text-[11px] font-bold text-qa-secondary uppercase tracking-widest">
                    EVIDENCIA
                  </span>
                ),
                key: 'evidence',
                width: '10%',
                align: 'center',
                render: (_, record) => (
                  <Button
                    type="link"
                    className="text-qa-primary text-xs flex items-center gap-1 p-0 h-auto"
                    onClick={() => openEvidenceModal(record)}
                  >
                    {record.evidenceImage || record.notes ? (
                      <>
                        <EyeOutlined /> Ver
                      </>
                    ) : (
                      <>
                        <PlusOutlined /> Nota
                      </>
                    )}
                  </Button>
                ),
              },
              ...(!isReadOnly
                ? [
                    {
                      title: (
                        <span className="text-[11px] font-bold text-qa-secondary uppercase tracking-widest">
                          ACCIONES
                        </span>
                      ),
                      key: 'actions',
                      width: '8%',
                      align: 'center' as const,
                      render: (_: unknown, record: TestRunResult) => (
                        <Popconfirm
                          title="Descartar caso de prueba"
                          description="Este caso se quitará de esta ejecución."
                          okText="Descartar"
                          cancelText="Cancelar"
                          onConfirm={() => removeTestCase(record.testCaseId)}
                        >
                          <Button
                            type="text"
                            danger
                            icon={<DeleteOutlined />}
                            aria-label="Descartar caso de prueba"
                            className="text-rose-500"
                          />
                        </Popconfirm>
                      ),
                    },
                  ]
                : []),
            ]}
            expandable={{
              rowExpandable: record => Boolean(testCaseById.get(record.testCaseId)),
              expandIcon: ({ expanded, onExpand, record }) => (
                <button
                  type="button"
                  aria-label={expanded ? 'Ocultar detalle del caso' : 'Ver detalle del caso'}
                  className="flex h-6 w-6 items-center justify-center rounded-full border border-qa-border bg-white text-qa-secondary transition-colors hover:border-qa-accent/30 hover:text-qa-primary"
                  onClick={event => onExpand(record, event)}
                >
                  {expanded ? (
                    <MinusOutlined className="text-[10px]" />
                  ) : (
                    <PlusOutlined className="text-[10px]" />
                  )}
                </button>
              ),
              expandedRowRender: record => {
                const testCase = testCaseById.get(record.testCaseId);

                if (!testCase) return null;

                return (
                  <div className="rounded-xl bg-qa-bg p-5">
                    <div className="mb-4">
                      <Text strong>Descripción:</Text>
                      {renderRichTextContent(testCase.description)}
                    </div>
                    <div className="mb-4">
                      <Text strong>Precondiciones:</Text>
                      {renderRichTextContent(testCase.preconditions)}
                    </div>
                    <div className="mb-4">
                      <Text strong>Pasos de Prueba:</Text>
                      {renderRichTextContent(testCase.testSteps)}
                    </div>
                    <div>
                      <Text strong>Resultado Esperado:</Text>
                      {renderRichTextContent(testCase.expectedResult)}
                    </div>
                  </div>
                );
              },
            }}
          />
        </Card>
        <Modal
          title="Ordenar casos de prueba"
          open={isReorderModalOpen}
          onCancel={() => {
            if (!isSavingOrder) {
              setIsReorderModalOpen(false);
              setDraggedResultId(null);
            }
          }}
          closable={!isSavingOrder}
          mask={{ closable: !isSavingOrder }}
          keyboard={!isSavingOrder}
          width={720}
          footer={[
            <Button
              key="cancel"
              disabled={isSavingOrder}
              onClick={() => setIsReorderModalOpen(false)}
            >
              Cancelar
            </Button>,
            <Button
              key="save"
              type="primary"
              loading={isSavingOrder}
              onClick={() => void handleSaveExecutionOrder()}
            >
              Guardar orden
            </Button>,
          ]}
        >
          <Text type="secondary" className="mb-4 block text-sm">
            Arrastra los casos para definir la secuencia de ejecución. Este mismo orden se usará en
            el PDF.
          </Text>
          <List
            className="max-h-[55vh] overflow-y-auto rounded-xl border border-qa-border"
            dataSource={reorderDraft}
            locale={{ emptyText: 'No hay casos para ordenar.' }}
            renderItem={(result, index) => {
              const testCase = testCaseById.get(result.testCaseId);
              const functionality = functionalityById.get(result.functionalityId);
              const isDragging = draggedResultId === result.id;

              return (
                <List.Item
                  key={result.id}
                  draggable={!isSavingOrder}
                  className={`cursor-grab px-4 py-3 transition ${
                    isDragging ? 'bg-qa-accent-soft opacity-60' : 'bg-white hover:bg-qa-bg'
                  } ${isSavingOrder ? 'cursor-not-allowed' : 'active:cursor-grabbing'}`}
                  onDragStart={event => {
                    setDraggedResultId(result.id);
                    event.dataTransfer.effectAllowed = 'move';
                  }}
                  onDragOver={event => event.preventDefault()}
                  onDrop={event => {
                    event.preventDefault();
                    if (draggedResultId) {
                      moveReorderDraftItem(draggedResultId, result.id);
                    }
                    setDraggedResultId(null);
                  }}
                  onDragEnd={() => setDraggedResultId(null)}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-qa-accent-soft text-xs font-bold text-qa-primary">
                      {index + 1}
                    </span>
                    <MenuOutlined className="shrink-0 text-qa-muted" />
                    <div className="min-w-0">
                      <Text strong className="block truncate text-qa-text">
                        {testCase?.title || result.testCaseTitle || 'Caso de prueba'}
                      </Text>
                      <Text type="secondary" className="block truncate text-xs">
                        {functionality?.module || result.moduleName || 'Sin módulo'} •{' '}
                        {functionality?.name || result.functionalityName || 'Sin funcionalidad'}
                      </Text>
                    </div>
                  </div>
                </List.Item>
              );
            }}
          />
        </Modal>
        {!isReadOnly && canRunTests && (
          <div className="p-6 bg-qa-bg border-t border-qa-border flex justify-end gap-3">
            {canManageAutomation && <RunAutomationButton
              key={activeTestRun.id}
              runId={activeTestRun.id}
              hasUnsavedChanges={getDirtyExecutionResults(executionResults, lastSyncedExecutionResults).length > 0}
              onResults={async job => {
                const refreshed = await getTestRunById(activeTestRun.id);
                const ids = new Set(job.cases.map(item => item.resultId));
                const merge = (previous: TestRunResult[]) => previous.map(item =>
                  ids.has(item.id) ? refreshed.results.find(result => result.id === item.id) || item : item);
                setExecutionResults(merge);
                setLastSyncedExecutionResults(merge);
                await queryClient.invalidateQueries({ queryKey: ['test-runs', projectId] });
                await queryClient.invalidateQueries({ queryKey: ['test-runs', 'summary', projectId] });
                await queryClient.invalidateQueries({ queryKey: ['test-cases', projectId] });
              }}
            />}
            <Button
              icon={<SaveOutlined />}
              onClick={() => void handleSaveExecution(ExecutionStatus.DRAFT)}
              className="rounded-lg h-10 px-6"
            >
              Guardar Borrador
            </Button>
            <Tooltip
              title={
                notExecutedCount > 0
                  ? `Debes ejecutar todos los casos antes de finalizar. Quedan ${notExecutedCount} pendiente${notExecutedCount === 1 ? '' : 's'}.`
                  : undefined
              }
            >
              <span>
                <Button
                  type="primary"
                  icon={<CheckCircleOutlined />}
                  onClick={() => void handleSaveExecution(ExecutionStatus.FINAL)}
                  disabled={notExecutedCount > 0 || isFinalizingExecution}
                  loading={isFinalizingExecution}
                  className="rounded-lg h-10 px-8"
                >
                  Finalizar Ejecución
                </Button>
              </span>
            </Tooltip>
          </div>
        )}

        <Modal
          title={testRunModalHeading}
          open={isModalOpen}
          onCancel={isSubmittingTestRun ? undefined : resetTestRunModal}
          closable={!isSubmittingTestRun}
          mask={{ closable: !isSubmittingTestRun }}
          keyboard={!isSubmittingTestRun}
          {...testRunModalLayout}
          footer={testRunModalFooter}
        >
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-hidden">
            {isSubmittingTestRun && (
              <div className="flex items-center gap-3 rounded-xl border border-qa-accent/30 bg-qa-accent-soft px-4 py-3 text-qa-primary-deep">
                <Spin size="small" />
                <span className="text-sm font-medium">
                  {isEditingRunInfo
                    ? 'Se están guardando los cambios de la ejecución, por favor espere.'
                    : 'Se está creando la ejecución de prueba, por favor espere.'}
                </span>
              </div>
            )}
            {testRunPlanningFormContent}
          </div>
        </Modal>

        {/* Evidence Modal */}
        <Modal
          title={<span className="text-lg font-bold text-qa-text">Evidencia de Ejecución</span>}
          open={isEvidenceModalOpen}
          onCancel={restoreEvidenceChanges}
          width={1440}
          className="execution-evidence-modal"
          style={{ maxWidth: 'calc(100vw - 32px)' }}
          styles={{ body: { flex: '1 1 auto', minHeight: 0, overflowY: 'auto', overflowX: 'hidden' } }}
          centered
          footer={[
            <Button key="close" onClick={restoreEvidenceChanges} className="rounded-lg">
              Cancelar
            </Button>,
            !isReadOnly && (
              <Button
                key="save"
                type="primary"
                onClick={handleSaveEvidence}
                className="rounded-lg"
              >
                Guardar Evidencia
              </Button>
            ),
          ]}
        >
          {currentEvidenceRecord && (
            <div key={currentEvidenceRecord.testCaseId} className="space-y-5 py-2">
              <div className="bg-qa-bg p-3 rounded-xl border border-qa-border">
                <Text
                  type="secondary"
                  className="text-[11px] font-bold uppercase tracking-widest block mb-1"
                >
                  Funcionalidad
                </Text>
                <Text strong className="text-qa-text">
                  {activeEvidenceTestCase?.id} - {activeEvidenceTestCase?.title}
                </Text>
              </div>

              <Form form={evidenceForm} layout="vertical">
                <div className={`execution-evidence-layout${isFailureEvidenceRequired ? ' execution-evidence-layout-split' : ''}`}>
                <section aria-label="Notas y evidencia" className="execution-evidence-notes">
                <Form.Item
                  name="evidence"
                  label={<span className="font-semibold text-qa-secondary">Notas de Ejecución</span>}
                >
                  <EvidenceRichEditorField
                    projectId={isEvidenceModalOpen ? projectId : undefined}
                    allowAi={canUseAiByRole}
                    enableImageEditing
                    aiRecordId={currentEvidenceRecord.id} voiceSessionKey={`${currentEvidenceRecord.id}:${isEvidenceModalOpen}`}
                    aiContext={JSON.stringify(activeEvidenceTestCase && {
                      title: activeEvidenceTestCase.title,
                      preconditions: activeEvidenceTestCase.preconditions,
                      testSteps: activeEvidenceTestCase.testSteps,
                      expectedResult: activeEvidenceTestCase.expectedResult,
                    })}
                    placeholder="Escribe aquí las notas de la ejecución. Puedes usar emojis, pegar una captura o subir una imagen."
                    disabled={isReadOnly}
                  />
                </Form.Item>
                </section>
                {isFailureEvidenceRequired && (
                  <section aria-label="Reporte de Bug"
                    className="execution-evidence-bug">
                      <h3 className="mb-4 flex items-center gap-2 text-xs font-bold text-qa-secondary uppercase tracking-widest">
                        <span>Reporte de Bug</span>
                        <Tooltip
                          title="Al registrar un bug desde una prueba fallida, se creará o actualizará automáticamente en el Historial de Bugs con estado inicial Pendiente."
                          placement="top"
                          trigger={['hover', 'focus', 'click']}
                        >
                          <Button
                            type="text"
                            size="small"
                            shape="circle"
                            aria-label="Información sobre el registro de bugs"
                            icon={<InfoCircleOutlined />}
                            className="!text-qa-muted hover:!text-qa-primary"
                          />
                        </Tooltip>
                      </h3>

                    <Form.Item
                      name="bugTitle"
                      required
                      label={<span className="font-semibold text-qa-secondary">Título del Bug</span>}
                      rules={[{ required: true, whitespace: true, max: 255, message: 'El título del bug es obligatorio y admite hasta 255 caracteres.' }]}
                    >
                      <Input
                        placeholder="Resume el error detectado"
                        disabled={isReadOnly}
                        className="rounded-lg border-qa-border"
                      />
                    </Form.Item>

                    <Form.Item
                      name="severity"
                      label={<span className="font-semibold text-qa-secondary">Severidad</span>}
                    >
                      <Select
                        className="w-full rounded-lg"
                        placeholder="Seleccionar"
                        disabled={isReadOnly}
                        options={Object.values(Severity).map(s => ({ label: s, value: s }))}
                      />
                    </Form.Item>

                    <Form.Item
                      name="bugLink"
                      label={<span className="font-semibold text-qa-secondary">Link al Bug</span>}
                    >
                      <Input
                        placeholder="https://jira.atlassian.net/browse/..."
                        disabled={isReadOnly}
                        className="rounded-lg border-qa-border"
                      />
                    </Form.Item>

                    {activeTestRun && currentEvidenceRecord && <JiraIssueButton
                      key={`${activeTestRun.id}:${currentEvidenceRecord.testCaseId}`}
                      projectKey={activeTestRun.projectId}
                      disabled={isReadOnly}
                      prepare={async () => {
                        await evidenceForm.validateFields(['bugTitle']);
                        const values = evidenceForm.getFieldsValue();
                        const title = String(values.bugTitle || '').trim();
                        if (!title) throw new Error('Title required');
                        return { testRunId: activeTestRun.id, testCaseId: currentEvidenceRecord.testCaseId, title,
                          description: stripHtmlToText(values.evidence || ''),
                          evidenceImage: extractFirstImageSrc(values.evidence || ''),
                        };
                      }}
                      onCreated={issue => {
                        evidenceForm.setFieldValue('bugLink', issue.url);
                        const updated = { ...currentEvidenceRecord, bugLink: issue.url, bugTitle: evidenceForm.getFieldValue('bugTitle') };
                        setExecutionResults(prev => prev.map(item => item.testCaseId === updated.testCaseId ? { ...item, bugLink: issue.url, bugTitle: updated.bugTitle } : item));
                        setOriginalEvidenceRecord(updated);
                      }}
                    />}
                  </section>
                )}
                </div>
              </Form>
            </div>
          )}
        </Modal>

        <Modal
          title={`Importar resultados de ${labelAutomationImportTool(automationImportTool)}`}
          open={isPlaywrightImportModalOpen}
          onCancel={() => {
            if (isImportingPlaywright) return;
            setIsPlaywrightImportModalOpen(false);
          }}
          onOk={() => void handleApplyPlaywrightImportStrict()}
          okText="Aplicar resultados"
          cancelText="Cancelar"
          confirmLoading={isImportingPlaywright}
          destroyOnHidden
        >
          {(() => {
            const importGuide = getAutomationImportGuide(automationImportTool);

            return (
              <div className="space-y-4">
                <div>
                  <Text type="secondary" className="mb-2 block text-xs uppercase tracking-wide">
                    Herramienta
                  </Text>
                  <Select
                    className="w-full"
                    value={automationImportTool}
                    options={automationImportToolOptions}
                    onChange={value => setAutomationImportTool(value)}
                  />
                </div>
                <div className="rounded-xl border border-qa-accent/30 bg-qa-accent-soft px-4 py-3 text-sm text-qa-secondary">
                  QA Tracker hará match solo por `automationReference` para evitar falsos positivos.
                </div>
                <div className="rounded-xl border border-qa-border bg-white px-4 py-3 text-sm text-qa-secondary">
                  {importGuide.matchRule}
                </div>
                <details className="rounded-xl border border-qa-border bg-qa-bg px-4 py-3">
                  <summary className="cursor-pointer list-none text-sm font-medium text-qa-text">
                    Ver estructura esperada del JSON
                  </summary>
                  <div className="mt-3 space-y-3">
                    <div className="text-xs text-qa-secondary">
                      <span className="font-semibold text-qa-text">Estados interpretados:</span>{' '}
                      {importGuide.supportedStatuses}
                    </div>
                    <div className="flex justify-end">
                      <Button
                        size="small"
                        icon={<CopyOutlined />}
                        onClick={() => {
                          void navigator.clipboard.writeText(importGuide.example).then(() => {
                            message.success('Ejemplo copiado.');
                          });
                        }}
                      >
                        Copiar ejemplo
                      </Button>
                    </div>
                    <pre className="overflow-x-auto rounded-xl bg-qa-primary-deep/95 p-3 text-xs text-white">
                      <code>{importGuide.example}</code>
                    </pre>
                  </div>
                </details>
                <Upload
                  accept=".json"
                  beforeUpload={handleImportPlaywrightFile}
                  showUploadList={false}
                >
                  <Button icon={<UploadOutlined />}>Cargar JSON</Button>
                </Upload>
                <Input.TextArea
                  rows={10}
                  value={playwrightImportJson}
                  onChange={event => setPlaywrightImportJson(event.target.value)}
                  placeholder={importGuide.placeholder}
                />
              </div>
            );
          })()}
        </Modal>

        <Modal
          title={`Resumen de importación ${labelAutomationImportTool(automationImportTool)}`}
          open={Boolean(playwrightImportSummary)}
          onCancel={() => setPlaywrightImportSummary(null)}
          footer={[
            <Button key="close" type="primary" onClick={() => setPlaywrightImportSummary(null)}>
              Cerrar
            </Button>,
          ]}
          width={760}
          destroyOnHidden
        >
          {playwrightImportSummary && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
                <div className="rounded-2xl border border-emerald-100 bg-emerald-50 px-4 py-3">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">
                    Match
                  </div>
                  <div className="mt-1 text-2xl font-bold text-emerald-800">
                    {playwrightImportSummary.matchedExecutionCases.length}
                  </div>
                </div>
                <div className="rounded-2xl border border-amber-100 bg-amber-50 px-4 py-3">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-amber-700">
                    Sin referencia
                  </div>
                  <div className="mt-1 text-2xl font-bold text-amber-800">
                    {playwrightImportSummary.missingReferenceCases.length}
                  </div>
                </div>
                <div className="rounded-2xl border border-rose-100 bg-rose-50 px-4 py-3">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-rose-700">
                    Casos sin match
                  </div>
                  <div className="mt-1 text-2xl font-bold text-rose-800">
                    {playwrightImportSummary.unmatchedExecutionCases.length}
                  </div>
                </div>
                <div className="rounded-2xl border border-qa-border bg-qa-bg px-4 py-3">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-qa-secondary">
                    Referencias extra
                  </div>
                  <div className="mt-1 text-2xl font-bold text-qa-text">
                    {playwrightImportSummary.unmatchedReportReferences.length}
                  </div>
                </div>
                <div className="rounded-2xl border border-violet-100 bg-violet-50 px-4 py-3">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-violet-700">
                    Repetidas
                  </div>
                  <div className="mt-1 text-2xl font-bold text-violet-800">
                    {playwrightImportSummary.duplicateReportReferences.length}
                  </div>
                </div>
              </div>

              {playwrightImportSummary.matchedExecutionCases.length > 0 && (
                <div>
                  <div className="mb-2 text-sm font-semibold text-qa-text">
                    Casos actualizados
                  </div>
                  {playwrightImportSummary.matchedExecutionCases.some(
                    item => item.status === AutomationResultStatus.SKIPPED,
                  ) ? (
                    <div className="mb-2 text-xs text-qa-secondary">
                      Los casos omitidos quedan como No ejecutado; si ya tenían un resultado, se
                      conserva.
                    </div>
                  ) : null}
                  <List
                    size="small"
                    bordered
                    dataSource={playwrightImportSummary.matchedExecutionCases}
                    renderItem={item => (
                      <List.Item>
                        <div className="flex w-full flex-col gap-1 md:flex-row md:items-center md:justify-between">
                          <span className="text-sm text-qa-text">
                            {item.testCaseTitle}
                            <span className="ml-2 text-xs text-qa-secondary">{item.reference}</span>
                          </span>
                          <Tag color="green" className="m-0 w-fit">
                            {item.status}
                          </Tag>
                        </div>
                      </List.Item>
                    )}
                  />
                </div>
              )}

              {playwrightImportSummary.missingReferenceCases.length > 0 && (
                <div>
                  <div className="mb-2 text-sm font-semibold text-qa-text">
                    Casos automatizados sin referencia
                  </div>
                  <List
                    size="small"
                    bordered
                    dataSource={playwrightImportSummary.missingReferenceCases}
                    renderItem={item => <List.Item>{item.testCaseTitle}</List.Item>}
                  />
                </div>
              )}

              {playwrightImportSummary.unmatchedExecutionCases.length > 0 && (
                <div>
                  <div className="mb-2 text-sm font-semibold text-qa-text">
                    Casos de la ejecución sin match en{' '}
                    {labelAutomationImportTool(automationImportTool)}
                  </div>
                  <List
                    size="small"
                    bordered
                    dataSource={playwrightImportSummary.unmatchedExecutionCases}
                    renderItem={item => (
                      <List.Item>
                        {item.testCaseTitle}
                        <span className="ml-2 text-xs text-qa-secondary">{item.reference}</span>
                      </List.Item>
                    )}
                  />
                </div>
              )}

              {playwrightImportSummary.unmatchedReportReferences.length > 0 && (
                <div>
                  <div className="mb-2 text-sm font-semibold text-qa-text">
                    Referencias del JSON sin caso asociado
                  </div>
                  <List
                    size="small"
                    bordered
                    dataSource={playwrightImportSummary.unmatchedReportReferences}
                    renderItem={item => <List.Item>{item}</List.Item>}
                  />
                </div>
              )}

              {playwrightImportSummary.duplicateReportReferences.length > 0 && (
                <div>
                  <div className="mb-2 text-sm font-semibold text-qa-text">
                    Referencias repetidas en el reporte
                  </div>
                  <div className="mb-2 text-xs text-qa-secondary">
                    Estas referencias aparecen en más de un resultado. Para cada caso se usó el primero.
                  </div>
                  <List
                    size="small"
                    bordered
                    dataSource={playwrightImportSummary.duplicateReportReferences}
                    renderItem={item => <List.Item>{item}</List.Item>}
                  />
                </div>
              )}
            </div>
          )}
        </Modal>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-10">
      <PlanBillingBanner
        organizationName={activeMembership?.organization?.name}
        contractedPlan={activeOrganizationPlan}
        effectivePlan={effectiveOrganizationPlan}
        billing={activeBillingState}
        onRenewClick={() => handleUpgradeClick('test-execution-billing-banner')}
      />

      <div className="flex flex-wrap justify-between items-start gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <Title level={2} className="m-0 font-bold text-qa-text">
            Planificación y Ejecución de Pruebas
          </Title>
          <Text type="secondary" className="text-qa-secondary">
            {canRunTests
              ? 'Planifica el alcance de las pruebas, crea ejecuciones y monitorea sus resultados.'
              : 'Consulta las ejecuciones del equipo y el avance de sus resultados.'}
          </Text>
        </div>
        {canRunTests ? (
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={openCreateTestRunModal}
            className="rounded-lg h-10 px-6"
          >
            Nueva planificación
          </Button>
        ) : null}
      </div>

      {canRunTests && isPlanningNoticeVisible && (
        <Card className="relative mb-6 rounded-2xl border-qa-accent/30 bg-qa-accent-soft/70 shadow-sm">
          <Button
            type="text"
            icon={<CloseOutlined />}
            aria-label="Cerrar aviso de planificación"
            title="Cerrar aviso"
            onClick={() => setIsPlanningNoticeVisible(false)}
            className="!absolute right-2 top-2"
          />
          <div className="flex items-start gap-4 pr-6">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white text-qa-primary shadow-sm">
              <InfoCircleOutlined className="text-lg" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-qa-text">
                Planifica antes de ejecutar
              </div>
              <div className="mt-1 text-sm text-qa-secondary">
                Selecciona los módulos impactados, identifica las funcionalidades aplicables y elige
                los casos de prueba que formarán parte de la validación.
                <br />
                Cuando la planificación esté lista, podrás registrar los resultados de la ejecución.
              </div>
            </div>
          </div>
        </Card>
      )}

      <Tabs
        defaultActiveKey="executions"
        items={[
          {
            key: 'executions',
            label: 'Historial de Ejecuciones',
            children: (
              <div className="space-y-6">
                <Card
                  className="rounded-2xl shadow-sm border-qa-border"
                  title={
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex min-w-0 flex-col gap-1 max-sm:whitespace-normal">
                        <span className="text-qa-text font-bold">Historial de Ejecuciones</span>
                        <span className="text-xs text-qa-secondary">
                          Usa los filtros nativos de la tabla en estado, tipo de prueba y
                          environment.
                        </span>
                      </div>
                      <Button
                        onClick={clearNativeTableFilters}
                        disabled={!hasActiveNativeTableFilters}
                        className="self-start rounded-lg h-9 px-4 text-qa-secondary sm:self-auto"
                      >
                        Limpiar filtros tabla
                      </Button>
                    </div>
                  }
                >
                  <Table
                    columns={columns}
                    dataSource={testRuns}
                    rowKey="id"
                    className="executive-table [&_thead_th]:whitespace-nowrap"
                    tableLayout="fixed"
                    scroll={{ x: 1260 }}
                    locale={
                      testRuns.length === 0 && activeRoleCode
                        ? {
                            emptyText: (
                              <BugitoEmpty
                                pose="explorando"
                                size={104}
                                description={getExecutionsEmptyDescription(canRunTests)}
                              />
                            ),
                          }
                        : undefined
                    }
                    onChange={(_, filters) => handleNativeTableChange(filters)}
                  />
                </Card>
              </div>
            ),
          },
          {
            key: 'automation-history',
            label: 'Historial de Automatización',
            children: (
              <div className="space-y-6">
                <Card
                  className="rounded-2xl shadow-sm border-qa-border"
                  title={
                    <div className="flex flex-col gap-1 max-sm:whitespace-normal">
                      <span className="text-qa-text font-bold">Historial de Automatización</span>
                      <span className="text-xs text-qa-secondary">
                        Registro de importaciones automáticas por ejecución, herramienta y match
                        aplicado.
                      </span>
                    </div>
                  }
                >
                  <Table
                    rowKey="key"
                    className="executive-table"
                    scroll={{ x: 'max-content' }}
                    dataSource={automationHistoryRows}
                    locale={{
                      emptyText:
                        'Aún no hay importaciones automáticas registradas en este proyecto.',
                    }}
                    columns={[
                      {
                        title: 'Ejecución',
                        key: 'runTitle',
                        render: (_, record: AutomationHistoryRow) => (
                          <div className="flex flex-col gap-1">
                            <span className="font-medium text-qa-text">{record.runTitle}</span>
                            <div className="flex flex-wrap gap-2">
                              {renderTestTypeTag(record.runType)}
                              <Tag color="default">{labelExecutionStatus(record.runStatus, t)}</Tag>
                            </div>
                          </div>
                        ),
                      },
                      {
                        title: 'Herramienta',
                        dataIndex: 'tool',
                        key: 'tool',
                        width: 140,
                        render: (tool: AutomationTool) => <Tag color="blue">{tool}</Tag>,
                      },
                      {
                        title: 'Fecha de ejecución',
                        dataIndex: 'importedAt',
                        key: 'importedAt',
                        width: 170,
                        render: (value: string) => dayjs(value).format('DD/MM/YYYY HH:mm'),
                      },
                      {
                        title: 'Resumen',
                        key: 'summary',
                        render: (_, record: AutomationHistoryRow) =>
                          renderAutomationHistorySummary(record),
                      },
                      {
                        title: 'Acción',
                        key: 'action',
                        width: 120,
                        render: (_, record: AutomationHistoryRow) => {
                          const relatedRun = testRuns.find(run => run.id === record.runId);
                          return (
                            <Button
                              size="small"
                              icon={<EyeOutlined />}
                              disabled={!relatedRun}
                              loading={openingRunId === record.runId}
                              onClick={() => {
                                if (relatedRun) {
                                  void openTestRunDetail(relatedRun);
                                }
                              }}
                            >
                              Ver
                            </Button>
                          );
                        },
                      },
                    ]}
                    expandable={{
                      rowExpandable: record => record.matchedCases.length > 0,
                      expandedRowRender: record => (
                        <div className="space-y-3 rounded-xl bg-qa-bg p-4">
                          {renderAutomationHistorySummary(record)}
                          <div className="text-sm font-semibold text-qa-text">
                            Casos actualizados en esta importación
                          </div>
                          <List
                            size="small"
                            bordered
                            dataSource={record.matchedCases}
                            renderItem={item => (
                              <List.Item>
                                <div className="flex w-full flex-col gap-2 md:flex-row md:items-center md:justify-between">
                                  <div className="flex flex-col gap-2">
                                    <span className="text-sm font-medium text-qa-text">
                                      {item.testCaseTitle}
                                    </span>
                                    <div className="flex flex-wrap gap-2">
                                      <Tag color="default">{item.reference}</Tag>
                                      {item.bugId ? (
                                        <Tag color="red">Bug: {item.bugId}</Tag>
                                      ) : item.status === AutomationResultStatus.FAILED ? (
                                        <Tag color="warning">Bug sin registrar</Tag>
                                      ) : null}
                                    </div>
                                  </div>
                                  <Tag
                                    color={
                                      item.status === AutomationResultStatus.PASSED
                                        ? 'green'
                                        : item.status === AutomationResultStatus.FAILED
                                          ? 'red'
                                          : item.status === AutomationResultStatus.SKIPPED
                                            ? 'orange'
                                            : 'default'
                                    }
                                    className="m-0 w-fit"
                                  >
                                    {item.status}
                                  </Tag>
                                </div>
                              </List.Item>
                            )}
                          />
                        </div>
                      ),
                    }}
                  />
                </Card>
              </div>
            ),
          },
          {
            key: 'bugs',
            label: 'Historial de Bugs',
            children: <BugHistoryView projectId={projectId} />,
          },
        ]}
      />

      {publicUatLifecycleTarget && <PublicUatLifecycleDialog key={publicUatLifecycleTarget.id + publicUatLifecycleTarget.mode} projectId={projectId} target={publicUatLifecycleTarget} onClose={() => setPublicUatLifecycleTarget(null)} />}
      <Modal
        title={<span className="text-lg font-bold text-qa-text">Generar enlace público UAT</span>}
        open={isPublicUatModalOpen}
        onCancel={closePublicUatActivationModal}
        confirmLoading={isActivatingPublicUatSession}
        onOk={() => void handleSubmitPublicUatActivation()}
        okText="Activar y copiar enlace"
        cancelText="Cancelar"
      >
        <div className="mb-4 rounded-xl border border-qa-accent/30 bg-qa-accent-soft px-4 py-3 text-sm text-qa-secondary">
          <p className="m-0 font-semibold text-qa-text">
            {selectedPublicUatRun?.title || 'Ejecución UAT'}
          </p>
          <p className="m-0 mt-1">
            Al activar esta sesión, la ejecución se compartirá mediante un enlace público y la
            edición interna de resultados quedará bloqueada mientras la sesión esté activa.
          </p>
        </div>

        <Form form={publicUatForm} layout="vertical">
          <Form.Item
            name="participantNameSnapshot"
            label="Nombre del participante"
            rules={[{ required: true, message: 'Ingresa el nombre del participante.' }]}
          >
            <Input placeholder="Ej: María Gómez" className="rounded-lg" />
          </Form.Item>
          <Form.Item
            name="participantEmailSnapshot"
            label="Correo del participante"
            rules={[
              { required: true, message: 'Ingresa el correo del participante.' },
              { type: 'email', message: 'Ingresa un correo válido.' },
            ]}
          >
            <Input placeholder="cliente@empresa.com" className="rounded-lg" />
          </Form.Item>
          <Form.Item
            name="expiresAt"
            label="Fecha de expiración"
            extra="El enlace vence al finalizar el día seleccionado, según tu hora local."
          >
            <DatePicker className="w-full rounded-lg" />
          </Form.Item>
          <Form.Item name="deliveryNotes" label="Indicaciones para el cliente">
            <VoiceTextArea voiceSessionKey={`${activeTestRun?.id || ""}:${selectedPublicUatRun?.id || ""}:${isModalOpen}:${isPublicUatModalOpen}`}
              rows={4}
              placeholder="Comparte aquí el contexto o las instrucciones de esta validación UAT."
              className="rounded-lg"
            />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={`Importar resultados de ${labelAutomationImportTool(automationImportTool)}`}
        open={isPlaywrightImportModalOpen}
        onCancel={() => {
          if (isImportingPlaywright) return;
          setIsPlaywrightImportModalOpen(false);
        }}
        onOk={() => void handleApplyPlaywrightImportStrict()}
        okText="Aplicar resultados"
        cancelText="Cancelar"
        confirmLoading={isImportingPlaywright}
        destroyOnHidden
      >
        <div className="space-y-4">
          <div>
            <Text type="secondary" className="mb-2 block text-xs uppercase tracking-wide">
              Herramienta
            </Text>
            <Select
              className="w-full"
              value={automationImportTool}
              options={automationImportToolOptions}
              onChange={value => setAutomationImportTool(value)}
            />
          </div>
          <div className="rounded-xl border border-qa-accent/30 bg-qa-accent-soft px-4 py-3 text-sm text-qa-secondary">
            QA Tracker hará match solo por `automationReference` para evitar falsos positivos.
          </div>
          <Upload accept=".json" beforeUpload={handleImportPlaywrightFile} showUploadList={false}>
            <Button icon={<UploadOutlined />}>Cargar JSON</Button>
          </Upload>
          <Input.TextArea
            rows={10}
            value={playwrightImportJson}
            onChange={event => setPlaywrightImportJson(event.target.value)}
            placeholder={getAutomationImportGuide(automationImportTool).placeholder}
          />
        </div>
      </Modal>

      <Modal
        title={
          <span className="text-lg font-bold text-qa-text">Estado de sesión pública UAT</span>
        }
        open={Boolean(publicUatStatusModalRun)}
        onCancel={closePublicUatStatusModal}
        footer={[
          !isLoadingPublicUatStatus && canManagePublicUat && publicUatStatusModalRun && canReopenPublicUatSession(publicUatStatusInfo) ? <Button key="reopen" onClick={() => { setPublicUatLifecycleTarget({ id: publicUatStatusModalRun.id, title: publicUatStatusModalRun.title, mode: 'reopen' }); closePublicUatStatusModal(); }}>Reabrir sesión UAT</Button> : null,
          !isLoadingPublicUatStatus && canManagePublicUat && publicUatStatusModalRun && publicUatStatusInfo && publicUatStatusInfo.status !== 'draft' ? <Button key="expiration" onClick={() => { setPublicUatLifecycleTarget({ id: publicUatStatusModalRun.id, title: publicUatStatusModalRun.title, mode: 'expiration' }); closePublicUatStatusModal(); }}>Cambiar fecha de caducidad</Button> : null,
          <Button key="close" onClick={closePublicUatStatusModal}>
            Cerrar
          </Button>,
          publicUatStatusInfo?.publicUrl ? (
            <Button
              key="copy"
              type="primary"
              icon={<CopyOutlined />}
              onClick={() => {
                void navigator.clipboard.writeText(publicUatStatusInfo.publicUrl || '').then(() => {
                  message.success('Enlace público copiado.');
                });
              }}
            >
              Copiar enlace
            </Button>
          ) : null,
        ]}
      >
        {isLoadingPublicUatStatus ? (
          <div className="flex items-center justify-center py-10">
            <Spin />
          </div>
        ) : publicUatStatusInfo ? (
          <div className="space-y-4 text-sm text-qa-secondary">
            <div className="rounded-xl border border-qa-border bg-qa-bg p-4">
              <div className="space-y-2 break-words">
                <div><span className="font-semibold text-qa-text">Ejecución:</span>{' '}{describePublicUatSession(publicUatStatusInfo, publicUatStatusModalRun?.status || ExecutionStatus.DRAFT).execution}</div>
                <div><span className="font-semibold text-qa-text">Acceso público:</span>{' '}{describePublicUatSession(publicUatStatusInfo, publicUatStatusModalRun?.status || ExecutionStatus.DRAFT).access}</div>
                <div><span className="font-semibold text-qa-text">Edición del cliente:</span>{' '}{describePublicUatSession(publicUatStatusInfo, publicUatStatusModalRun?.status || ExecutionStatus.DRAFT).editing}</div>
              </div>
              <p className="mt-3 text-xs leading-relaxed text-qa-secondary">
                Ampliar la caducidad recupera el acceso de un enlace vencido, pero no elimina el bloqueo por finalización ni la revocación.
                {' '}Reabrir habilita la edición según los permisos configurados y devuelve la ejecución a En curso; si el enlace venció, requiere una fecha futura.
              </p>
              <div className="mt-3 space-y-1 break-words border-t border-qa-border pt-3 text-xs">
                <div className="font-semibold text-qa-text">Permisos configurados (no anulan los bloqueos):</div>
                <div>Resultados: {publicUatStatusInfo.allowResultEditing !== false ? 'Permitido' : 'No permitido'}</div>
                <div>Evidencias: {publicUatStatusInfo.allowEvidenceUpload !== false ? 'Permitido' : 'No permitido'}</div>
                <div>Comentarios: {publicUatStatusInfo.allowCommentEditing !== false ? 'Permitido' : 'No permitido'}</div>
              </div>
              <div className="mt-3 space-y-1">
                <div>
                  <span className="font-semibold text-qa-text">Nombre de la ejecución:</span>{' '}
                  {publicUatStatusModalRun?.title}
                </div>
                <div>
                  <span className="font-semibold text-qa-text">Participante:</span>{' '}
                  {publicUatStatusInfo.participant?.name || 'No definido'}
                </div>
                <div>
                  <span className="font-semibold text-qa-text">Correo:</span>{' '}
                  {publicUatStatusInfo.participant?.email || 'No definido'}
                </div>
                <div>
                  <span className="font-semibold text-qa-text">Activada:</span>{' '}
                  {formatPublicSessionDate(publicUatStatusInfo.activatedAt)}
                </div>
                <div>
                  <span className="font-semibold text-qa-text">Caducidad del acceso público:</span>{' '}
                  {formatPublicSessionDate(publicUatStatusInfo.expiresAt)}
                </div>
                <div>
                  <span className="font-semibold text-qa-text">Último acceso:</span>{' '}
                  {formatPublicSessionDate(publicUatStatusInfo.lastAccessedAt, 'Sin accesos aún')}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="py-6 text-sm text-qa-secondary">
            Esta ejecución aún no tiene una sesión pública asociada.
          </div>
        )}
      </Modal>

      <Modal
        title={testRunModalHeading}
        open={isModalOpen}
        onCancel={isSubmittingTestRun ? undefined : resetTestRunModal}
        closable={!isSubmittingTestRun}
        mask={{ closable: !isSubmittingTestRun }}
        keyboard={!isSubmittingTestRun}
        {...testRunModalLayout}
        footer={testRunModalFooter}
      >
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-hidden">
          {isSubmittingTestRun && (
            <div className="flex items-center gap-3 rounded-xl border border-qa-accent/30 bg-qa-accent-soft px-4 py-3 text-qa-primary-deep">
              <Spin size="small" />
              <span className="text-sm font-medium">
                {isEditingRunInfo
                  ? 'Se están guardando los cambios de la ejecución, por favor espere.'
                  : 'Se está creando la ejecución de prueba, por favor espere.'}
              </span>
            </div>
          )}
          {testRunPlanningFormContent}
        </div>
      </Modal>
      {jiraSendModal}
      <BugitoCompletionModal
        summary={completionSummary}
        onClose={() => setCompletionSummary(null)}
      />
    </div>
  );
}
