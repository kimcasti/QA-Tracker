import VoiceTextArea from './VoiceTextArea';
import {
  Alert,
  Button,
  Card,
  Col,
  DatePicker,
  Form,
  Input,
  Modal,
  Progress,
  Row,
  Select,
  Space,
  Table,
  Tag,
  Typography,
  Tooltip,
  message,
  Divider,
  Checkbox,
} from 'antd';
import { useQueryClient } from '@tanstack/react-query';
import {
  PlusOutlined,
  SearchOutlined,
  BarChartOutlined,
  CheckCircleOutlined,
  CloseOutlined,
  CloseCircleOutlined,
  ClockCircleOutlined,
  EyeOutlined,
  FileTextOutlined,
  ArrowLeftOutlined,
  SettingOutlined,
  BugOutlined,
  RollbackOutlined,
  SaveOutlined,
  InfoCircleOutlined,
} from '@ant-design/icons';
import { Suspense, lazy, useState, useEffect, useMemo } from 'react';
import type { ColumnsType, FilterDropdownProps, FilterValue } from 'antd/es/table/interface';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { toApiError } from '../config/http';
import { runTrackedExport } from '../modules/plans/services/planAccessService';
import { useFunctionalities } from '../modules/functionalities/hooks/useFunctionalities';
import { useParticipantDirectoryMembers } from '../modules/participant-directory/hooks/useParticipantDirectoryMembers';
import { ParticipantSelect } from '../modules/participant-directory/components/ParticipantSelect';
import { useSprints } from '../modules/settings/hooks/useSprints';
import { useTestCases } from '../modules/test-cases/hooks/useTestCases';
import { useRegressionCycles } from '../modules/test-cycles/hooks/useRegressionCycles';
import { saveTestCycleExecution } from '../modules/test-cycles/services/testCyclesService';
import { useWorkspaceAccess } from '../modules/workspace/hooks/useWorkspaceAccess';
import { useAuthSession } from '../modules/auth/context/AuthSessionProvider';
import {
  buildModuleAssignmentState,
  canEditAssignedExecution,
  getCycleTesterAssignmentValue,
  groupItemsByModule,
  normalizeModuleAssignmentKey,
  resolveAssignmentSelection,
  resolveCycleTesterAssignments,
  resolveSelectedTesterAssignment,
} from '../modules/test-cycles/utils/executionIntegrity';
import {
  Browser,
  DeviceType,
  RegressionCycle,
  TestResult,
  TestStatus,
  TestType,
  RegressionExecution,
  Severity,
  Environment,
  ExecutionMode,
  BugOrigin,
  Priority,
  RiskLevel,
  Functionality,
  OperatingSystem,
} from '../types';
import { labelTestResult } from '../i18n/labels';
import { BugitoEmpty } from './bugito/BugitoEmpty';
import { BugitoCompletionModal } from './bugito/BugitoCompletionModal';
import type { CompletionInput } from './bugito/completionSummary';
import { exportCycleToCSV } from '../utils/exportUtils';
import { previewNextInternalBugId, syncBugReport } from '../services/bugTrackerService';
import dayjs from 'dayjs';
import { isPayloadTooLargeError, showPayloadTooLargeMessage } from '../utils/uploadValidation';
import {
  extractFirstImageSrc,
  hasMeaningfulEvidenceContent,
  mergeEvidenceContentWithImage,
  stripHtmlToText,
} from '../utils/evidenceRichText';

const { Title, Text, Paragraph } = Typography;
const { RangePicker } = DatePicker;
const RECENT_CHANGE_WINDOW_DAYS = 14;
const EvidenceRichEditor = lazy(() => import('./EvidenceRichEditor'));
const browserOptions = Object.values(Browser).map(value => ({ label: value, value }));
const deviceTypeOptions = Object.values(DeviceType).map(value => ({ label: value, value }));
const operatingSystemOptions = Object.values(OperatingSystem).map(value => ({
  label: value,
  value,
}));
const CYCLE_RISK_OPTIONS = [
  { label: 'Cambios en base de datos', value: 'database-changes' },
  { label: 'Cambios de autenticacion', value: 'auth-changes' },
  { label: 'Integraciones externas', value: 'external-integrations' },
  { label: 'Cambios UI/UX', value: 'ui-ux-changes' },
  { label: 'APIs modificadas', value: 'api-changes' },
  { label: 'Riesgo alto de regresion', value: 'high-regression-risk' },
  { label: 'Otro', value: 'other' },
];
const CYCLE_EXIT_CRITERIA_OPTIONS = [
  { label: '100% de casos ejecutados', value: 'all-executed' },
  { label: 'Sin bugs criticos', value: 'no-critical-bugs' },
  { label: 'Sin bloqueos activos', value: 'no-active-blockers' },
  { label: 'Pass Rate >= 90%', value: 'pass-rate-90' },
  { label: 'Todos los bugs corregidos', value: 'all-bugs-fixed' },
  { label: 'Aprobacion del Product Owner', value: 'po-approval' },
];
const REGRESSION_CYCLE_DEFAULTS = {
  environment: Environment.TEST,
  identifiedRisks: ['high-regression-risk', 'api-changes', 'database-changes'],
  exitCriteria: ['all-executed', 'no-critical-bugs', 'pass-rate-90'],
  helperText:
    'Enfocada en estabilidad transversal y riesgo acumulado antes de un despliegue o cierre de sprint.',
};

function EvidenceRichEditorField(props: React.ComponentProps<typeof EvidenceRichEditor>) {
  return (
    <Suspense fallback={<div className="py-3 text-sm text-qa-secondary">Cargando editor...</div>}>
      <EvidenceRichEditor {...props} />
    </Suspense>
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

function normalizeSprintName(value?: string) {
  return value?.trim() || undefined;
}

function normalizeSprintKey(value?: string) {
  return (value || '')
    .trim()
    .toLowerCase()
    .replace(/^sprint\s*/i, '');
}

function parseTesterValue(value?: string) {
  if (!value) return [];
  return value
    .split(',')
    .map(item => item.trim())
    .filter(Boolean);
}

function serializeTesterValue(value?: string | string[]) {
  if (Array.isArray(value)) {
    return value
      .map(item => item.trim())
      .filter(Boolean)
      .join(', ');
  }

  return value?.trim() || '';
}

function summarizeTesterValue(value?: string) {
  const testers = parseTesterValue(value);
  if (testers.length === 0) return null;
  if (testers.length === 1) {
    return { label: testers[0], tooltip: testers[0] };
  }

  return {
    label: `${testers.length} testers`,
    tooltip: testers.join(', '),
  };
}

function getOptionLabel(options: Array<{ label: string; value: string }>, value?: string | null) {
  if (!value) return '';
  return options.find(option => option.value === value)?.label || value;
}

function getApiErrorMessage(error: unknown) {
  if (!error || typeof error !== 'object') return undefined;

  const candidate = error as {
    message?: string;
    response?: {
      data?: {
        error?: {
          message?: string;
        };
      };
    };
  };

  return candidate.response?.data?.error?.message || candidate.message;
}

function isExecutionConflictError(error: unknown) {
  const message = getApiErrorMessage(error) || '';

  return (
    message.includes(
      'This execution already contains progress. Refresh the cycle before making destructive changes.',
    ) ||
    message.includes(
      'This execution was updated by another tester. Refresh the cycle before saving again.',
    )
  );
}

function isRecentlyChanged(functionality: Functionality) {
  if (!functionality.lastFunctionalChangeAt) return false;

  const changedAt = dayjs(functionality.lastFunctionalChangeAt);
  return changedAt.isValid() && dayjs().diff(changedAt, 'day') <= RECENT_CHANGE_WINDOW_DAYS;
}

function getExecutionModeLabel(mode?: ExecutionMode) {
  return mode || ExecutionMode.MANUAL;
}

function hasFunctionalTestCases(
  functionalityId: string,
  functionalityIdsWithTestCases: Set<string>,
) {
  return functionalityIdsWithTestCases.has(functionalityId);
}

export default function RegressionCycles({ projectId }: { projectId?: string }) {
  type NativeCycleTableFilterState = {
    cycleId: React.Key[] | null;
    date: React.Key[] | null;
    sprint: React.Key[] | null;
    status: React.Key[] | null;
  };

  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const testCyclesQueryKey = ['test-cycles', 'regression', projectId] as const;
  const { t } = useTranslation();
  const { data: cyclesData, save, isSaving } = useRegressionCycles(projectId);
  const { data: functionalitiesData } = useFunctionalities(projectId);
  const { data: allTestCases } = useTestCases(projectId);
  const { data: sprintsData = [] } = useSprints(projectId);
  const { user } = useAuthSession();
  const { isOwner, isViewer, activeRoleCode, canManageCycleConfig, canRunTests, canExport, canUseAiByRole } = useWorkspaceAccess();

  const cycles = Array.isArray(cyclesData) ? cyclesData : [];
  const functionalities = Array.isArray(functionalitiesData) ? functionalitiesData : [];
  const testCases = Array.isArray(allTestCases) ? allTestCases : [];
  const hasHistoricalCycles = cycles.length > 0;
  const latestCycle = Array.isArray(cycles) && cycles.length > 0 ? cycles[0] : null;
  const [isModalOpen, setIsModalOpen] = useState(false);
  const { data: participantDirectoryMembers = [], isLoading: isParticipantDirectoryLoading } =
    useParticipantDirectoryMembers(isModalOpen);
  const [editingCycle, setEditingCycle] = useState<RegressionCycle | null>(null);
  const [selectedCycleId, setSelectedCycleId] = useState<string | null>(null);
  const [completionSummary, setCompletionSummary] = useState<CompletionInput | null>(null);
  const [selectedFunctionalityIds, setSelectedFunctionalityIds] = useState<string[]>([]);
  const [assignmentSelections, setAssignmentSelections] = useState<
    Record<string, string | undefined>
  >({});
  const [moduleAssignmentSelections, setModuleAssignmentSelections] = useState<
    Record<string, string | undefined>
  >({});
  const [suggestionModuleFilter, setSuggestionModuleFilter] = useState<string | undefined>(
    undefined,
  );
  const [executionDrafts, setExecutionDrafts] = useState<
    Record<string, Partial<RegressionExecution>>
  >({});
  const [savingExecutionIds, setSavingExecutionIds] = useState<string[]>([]);
  const [form] = Form.useForm();
  const selectedCycle = selectedCycleId
    ? cycles.find(cycle => cycle.id === selectedCycleId) || null
    : null;
  const watchedCycleId = Form.useWatch('cycleId', form) as string | undefined;
  const watchedSprint = Form.useWatch('sprint', form) as string | undefined;
  const watchedDate = Form.useWatch('date', form) as dayjs.Dayjs | undefined;
  const watchedEnvironment = Form.useWatch('environment', form) as Environment | undefined;
  const watchedIdentifiedRisks =
    (Form.useWatch('identifiedRisks', form) as string[] | undefined) || [];
  const watchedExitCriteria = (Form.useWatch('exitCriteria', form) as string[] | undefined) || [];
  const [tableFilters, setTableFilters] = useState<NativeCycleTableFilterState>({
    cycleId: null,
    date: null,
    sprint: null,
    status: null,
  });
  const [detailSearch, setDetailSearch] = useState('');
  const [detailFilter, setDetailFilter] = useState<'ALL' | 'FAILED' | 'PENDING'>('ALL');
  const [showCompletedOnlyNotice, setShowCompletedOnlyNotice] = useState(false);

  // Evidence Modal State
  const [evidenceModalOpen, setEvidenceModalOpen] = useState(false);
  const [currentExecution, setCurrentExecution] = useState<RegressionExecution | null>(null);
  const [evidenceForm] = Form.useForm();
  const selectedTesterValues = (Form.useWatch('tester', form) as string[] | undefined) || [];
  const availableTesterAssignments = resolveCycleTesterAssignments(
    selectedTesterValues,
    participantDirectoryMembers,
  );
  const availableTesterOptions = availableTesterAssignments.map(assignment => ({
    label: assignment.name,
    value: getCycleTesterAssignmentValue(assignment),
  }));
  const editingExecutionGroups = groupItemsByModule(selectedCycle?.executions || []);
  const getEffectiveAssignmentSelection = (
    itemId: string,
    moduleName: string,
    fallbackSelection?: string,
  ) =>
    resolveAssignmentSelection(
      assignmentSelections[itemId],
      moduleAssignmentSelections[normalizeModuleAssignmentKey(moduleName)],
      fallbackSelection,
    );
  const handleModuleAssignmentChange = (moduleName: string, value?: string) => {
    const moduleKey = normalizeModuleAssignmentKey(moduleName);
    setModuleAssignmentSelections(current => ({
      ...current,
      [moduleKey]: value,
    }));
  };
  const handleItemAssignmentChange = (itemId: string, moduleName: string, value?: string) => {
    const moduleKey = normalizeModuleAssignmentKey(moduleName);
    setAssignmentSelections(current => ({
      ...current,
      [itemId]: value && value !== moduleAssignmentSelections[moduleKey] ? value : undefined,
    }));
  };

  // Registrar resultados de ejecución es de ingeniería (Owner, QA Lead, QA Engineer): Manager y Viewer consultan.
  const isReadOnly = selectedCycle?.status === 'FINALIZADA' || !canRunTests;
  const isFailureEvidenceRequired = currentExecution?.result === TestResult.FAILED;
  const currentUserEmail = user?.email || null;
  const currentUserName = user?.username || null;

  const canEditExecutionRecord = (execution: RegressionExecution) =>
    !isReadOnly &&
    canEditAssignedExecution(execution, currentUserEmail, canManageCycleConfig, currentUserName);

  const getExecutionAssignmentLabel = (execution: RegressionExecution) =>
    execution.assignedTesterName || execution.assignedTesterEmail || null;
  const isCurrentExecutionReadOnly = currentExecution
    ? !canEditExecutionRecord(currentExecution)
    : isReadOnly;

  const handleCloseEvidenceModal = () => {
    setEvidenceModalOpen(false);
    setCurrentExecution(null);
    evidenceForm.resetFields();
  };

  // Sync form values when currentExecution changes
  useEffect(() => {
    if (currentExecution) {
      evidenceForm.setFieldsValue({
        evidence: mergeEvidenceContentWithImage(
          currentExecution.evidence,
          currentExecution.evidenceImage,
        ),
        bugTitle: currentExecution.bugTitle,
        bugId: currentExecution.bugId,
        bugLink: currentExecution.bugLink,
        severity: currentExecution.severity,
      });
    } else {
      evidenceForm.resetFields();
    }
  }, [currentExecution, evidenceForm]);

  useEffect(() => {
    if (
      !currentExecution ||
      currentExecution.result !== TestResult.FAILED ||
      currentExecution.bugId?.trim() ||
      !selectedCycle?.projectId
    ) {
      return;
    }

    void previewNextInternalBugId(
      selectedCycle.projectId,
      selectedCycle.executions
        .filter(execution => execution.id !== currentExecution.id)
        .map(execution => execution.bugId),
    )
      .then(nextBugId => {
        evidenceForm.setFieldValue('bugId', nextBugId);
      })
      .catch(() => undefined);
  }, [currentExecution, evidenceForm, selectedCycle]);

  useEffect(() => {
    if (!isModalOpen) {
      setShowCompletedOnlyNotice(false);
      return;
    }

    setShowCompletedOnlyNotice(true);
    const timeoutId = window.setTimeout(() => {
      setShowCompletedOnlyNotice(false);
    }, 5000);

    return () => window.clearTimeout(timeoutId);
  }, [isModalOpen]);

  // Filter regression functionalities for new cycles
  const regressionFuncs = Array.isArray(functionalities)
    ? functionalities.filter(
        f =>
          f?.status === TestStatus.COMPLETED &&
          (f?.isRegression || f?.testTypes?.includes(TestType.REGRESSION)),
      )
    : [];

  const regressionMandatoryFuncs = regressionFuncs.filter(
    functionality =>
      functionality.isCore ||
      functionality.priority === Priority.CRITICAL ||
      functionality.priority === Priority.HIGH ||
      functionality.riskLevel === RiskLevel.HIGH,
  );

  const regressionRecommendedFuncs = regressionFuncs.filter(
    functionality =>
      !regressionMandatoryFuncs.some(item => item.id === functionality.id) &&
      isRecentlyChanged(functionality),
  );

  const getSuggestedFunctionalityIds = () =>
    Array.from(
      new Set([
        ...regressionMandatoryFuncs.map(item => item.id),
        ...regressionRecommendedFuncs.map(item => item.id),
      ]),
    );

  const regressionOptionalFuncs = regressionFuncs.filter(
    functionality =>
      !regressionMandatoryFuncs.some(item => item.id === functionality.id) &&
      !regressionRecommendedFuncs.some(item => item.id === functionality.id),
  );

  const functionalityIdsWithTestCases = new Set(
    testCases.map(item => item.functionalityId).filter(Boolean),
  );

  const regressionModuleOptions = Array.from(
    new Set(regressionFuncs.map(item => item.module).filter(Boolean)),
  )
    .sort((a, b) => a.localeCompare(b))
    .map(module => ({ label: module, value: module }));

  const planningScopeItems = editingCycle
    ? (selectedCycle?.executions || []).map(execution => ({
        id: execution.functionalityId,
        module: execution.module,
      }))
    : regressionFuncs
        .filter(item => selectedFunctionalityIds.includes(item.id))
        .map(item => ({ id: item.id, module: item.module }));
  const selectedTestCaseCount = useMemo(
    () =>
      testCases.filter(item =>
        planningScopeItems.some(scopeItem => scopeItem.id === item.functionalityId),
      ).length,
    [planningScopeItems, testCases],
  );
  const selectedModuleCount = useMemo(
    () => new Set(planningScopeItems.map(item => item.module).filter(Boolean)).size,
    [planningScopeItems],
  );
  const regressionPlanningSteps = useMemo(() => {
    const sections = [
      {
        key: 'general',
        label: 'General',
        complete: Boolean(
          watchedCycleId && watchedSprint && watchedDate && selectedTesterValues.length,
        ),
      },
      { key: 'scope', label: 'Alcance', complete: planningScopeItems.length > 0 },
      { key: 'environment', label: 'Ambiente', complete: Boolean(watchedEnvironment) },
      { key: 'risks', label: 'Riesgos', complete: watchedIdentifiedRisks.length > 0 },
      { key: 'criteria', label: 'Criterios', complete: watchedExitCriteria.length > 0 },
      { key: 'create', label: editingCycle ? 'Guardar' : 'Crear', complete: false },
    ];
    const currentIndex = sections.findIndex(section => !section.complete);
    return {
      sections,
      currentIndex: currentIndex === -1 ? sections.length - 1 : currentIndex,
    };
  }, [
    editingCycle,
    planningScopeItems.length,
    selectedTesterValues.length,
    watchedCycleId,
    watchedDate,
    watchedEnvironment,
    watchedExitCriteria.length,
    watchedIdentifiedRisks.length,
    watchedSprint,
  ]);

  const filterByModule = (items: Functionality[]) =>
    suggestionModuleFilter ? items.filter(item => item.module === suggestionModuleFilter) : items;

  const resetCycleModal = () => {
    setIsModalOpen(false);
    setEditingCycle(null);
    setSelectedFunctionalityIds([]);
    setAssignmentSelections({});
    setModuleAssignmentSelections({});
    setSuggestionModuleFilter(undefined);
    form.resetFields();
  };

  const goToTestExecution = () => {
    if (!projectId) return;
    navigate(`/projects/${encodeURIComponent(projectId)}/testing`);
  };

  const handleOpenModal = () => {
    resetCycleModal();
    const nextNumber =
      cycles.length > 0
        ? Math.max(
            ...cycles.map(c => {
              const match = c.cycleId?.match(/\d+/);
              return match ? parseInt(match[0], 10) : 0;
            }),
          ) + 1
        : 1;

    setSelectedFunctionalityIds(getSuggestedFunctionalityIds());
    setAssignmentSelections({});
    setModuleAssignmentSelections({});
    form.setFieldsValue({
      cycleId: `C-${nextNumber.toString().padStart(2, '0')}`,
      sprint: undefined,
      status: 'EN_PROGRESO',
      date: dayjs(),
      note: '',
      tester: [],
      environment: REGRESSION_CYCLE_DEFAULTS.environment,
      buildVersion: '',
      browser: undefined,
      deviceType: undefined,
      operatingSystem: undefined,
      browserVersion: '',
      osVersion: '',
      resolution: '',
      identifiedRisks: REGRESSION_CYCLE_DEFAULTS.identifiedRisks,
      exitCriteria: REGRESSION_CYCLE_DEFAULTS.exitCriteria,
    });
    setIsModalOpen(true);
  };

  const handleEdit = (cycle: RegressionCycle) => {
    const assignmentState = buildModuleAssignmentState(cycle.executions);
    setEditingCycle(cycle);
    setSelectedCycleId(cycle.id); // Show the detail view in the background
    setSelectedFunctionalityIds([]);
    setAssignmentSelections(assignmentState.itemSelections);
    setModuleAssignmentSelections(assignmentState.moduleSelections);
    setSuggestionModuleFilter(undefined);
    form.setFieldsValue({
      cycleId: cycle.cycleId,
      status: cycle.status,
      sprint: normalizeSprintName(cycle.sprint),
      date: dayjs(cycle.date),
      note: cycle.note,
      tester: parseTesterValue(cycle.tester),
      environment: cycle.environment,
      buildVersion: cycle.buildVersion || '',
      browser: cycle.browser,
      deviceType: cycle.deviceType,
      operatingSystem: cycle.operatingSystem,
      browserVersion: cycle.browserVersion || '',
      osVersion: cycle.osVersion || '',
      resolution: cycle.resolution || '',
      identifiedRisks: cycle.identifiedRisks || [],
      exitCriteria: cycle.exitCriteria || [],
    });
    setIsModalOpen(true);
  };

  const renderReasonTags = (functionality: Functionality) => {
    const tags: { label: string; color: string }[] = [];

    if (functionality.isCore) tags.push({ label: 'Core', color: 'blue' });
    if (functionality.priority === Priority.CRITICAL || functionality.priority === Priority.HIGH) {
      tags.push({ label: 'Alta prioridad', color: 'gold' });
    }
    if (functionality.riskLevel === RiskLevel.HIGH) {
      tags.push({ label: 'Riesgo alto', color: 'red' });
    }
    if (isRecentlyChanged(functionality)) {
      tags.push({ label: 'Cambio reciente', color: 'green' });
    }

    return (
      <Space size={[4, 4]} wrap>
        {tags.map(tag => (
          <Tag key={`${functionality.id}-${tag.label}`} color={tag.color} className="m-0">
            {tag.label}
          </Tag>
        ))}
      </Space>
    );
  };

  const renderSuggestionSection = (
    title: string,
    subtitle: string,
    colorClassName: string,
    items: Functionality[],
  ) => (
    <div className="rounded-xl border border-qa-border overflow-hidden">
      <div className={`px-4 py-3 border-b border-qa-border ${colorClassName}`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-qa-text mb-1">{title}</p>
            <p className="text-xs text-qa-secondary mb-0">{subtitle}</p>
          </div>
          <Space size={8} wrap>
            {items.filter(item => !hasFunctionalTestCases(item.id, functionalityIdsWithTestCases))
              .length > 0 && (
              <Tag color="orange" className="m-0">
                Sin casos:{' '}
                {
                  items.filter(
                    item => !hasFunctionalTestCases(item.id, functionalityIdsWithTestCases),
                  ).length
                }
              </Tag>
            )}
            <Tag className="m-0">{items.length}</Tag>
          </Space>
        </div>
      </div>

      {items.length > 0 ? (
        <div className="divide-y divide-qa-border">
          {groupItemsByModule(items).map(group => {
            const selectedItemsInModule = group.items.filter(item =>
              selectedFunctionalityIds.includes(item.id),
            );
            const moduleSelection = moduleAssignmentSelections[group.module];

            return (
              <div key={`${title}-${group.module}`} className="px-4 py-4">
                <div className="flex flex-col gap-3 rounded-xl border border-qa-border bg-qa-bg/70 p-3">
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Tag color="geekblue" className="m-0">
                          {group.module}
                        </Tag>
                        <span className="text-xs text-qa-secondary">
                          {selectedItemsInModule.length}/{group.items.length} funcionalidades
                          seleccionadas
                        </span>
                      </div>
                      <p className="text-xs text-qa-secondary mb-0 mt-2">
                        Asigna una QA al módulo y las funcionalidades heredarán ese valor.
                      </p>
                    </div>
                    <Select
                      placeholder="Asignar tester al módulo"
                      className="w-full sm:w-auto sm:min-w-[240px]"
                      value={moduleSelection}
                      options={availableTesterOptions}
                      disabled={
                        availableTesterOptions.length === 0 || selectedItemsInModule.length === 0
                      }
                      allowClear
                      onChange={value => handleModuleAssignmentChange(group.module, value)}
                    />
                  </div>

                  <div className="divide-y divide-qa-border rounded-lg border border-qa-border bg-white">
                    {group.items.map(item => {
                      const isSelected = selectedFunctionalityIds.includes(item.id);
                      const effectiveSelection = getEffectiveAssignmentSelection(
                        item.id,
                        group.module,
                      );
                      const hasIndividualOverride = Boolean(assignmentSelections[item.id]);

                      return (
                        <label
                          key={item.id}
                          className="flex items-start gap-3 px-4 py-3 cursor-pointer hover:bg-qa-bg transition-colors"
                        >
                          <Checkbox
                            className="mt-1"
                            checked={isSelected}
                            onChange={event => {
                              setSelectedFunctionalityIds(current =>
                                event.target.checked
                                  ? Array.from(new Set([...current, item.id]))
                                  : current.filter(id => id !== item.id),
                              );
                            }}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-sm font-semibold text-qa-text">
                                    {item.name}
                                  </span>
                                  {!hasFunctionalTestCases(
                                    item.id,
                                    functionalityIdsWithTestCases,
                                  ) && (
                                    <Tag color="orange" className="m-0">
                                      Sin casos de prueba
                                    </Tag>
                                  )}
                                </div>
                                <div className="mt-2">{renderReasonTags(item)}</div>
                              </div>
                              <div className="w-full sm:w-auto sm:min-w-[240px]">
                                <Select
                                  placeholder={
                                    moduleSelection
                                      ? 'Hereda del módulo'
                                      : 'Asignar tester a la funcionalidad'
                                  }
                                  className="w-full"
                                  value={effectiveSelection}
                                  options={availableTesterOptions}
                                  disabled={!isSelected || availableTesterOptions.length === 0}
                                  allowClear
                                  onClick={event => event.stopPropagation()}
                                  onChange={value =>
                                    handleItemAssignmentChange(item.id, group.module, value)
                                  }
                                />
                                {isSelected && (
                                  <div className="mt-2 text-[11px] text-qa-secondary">
                                    {hasIndividualOverride
                                      ? 'Override individual para esta funcionalidad.'
                                      : moduleSelection
                                        ? 'Heredando asignación del módulo.'
                                        : 'Sin tester asignado todavia.'}
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="px-4 py-5 text-sm text-qa-secondary">
          No hay funcionalidades en esta categoría.
        </div>
      )}
    </div>
  );

  const nativeSprintFilters = Array.from(
    new Set(
      [...sprintsData.map(sprint => sprint.name), ...cycles.map(cycle => cycle.sprint)].filter(
        Boolean,
      ),
    ),
  )
    .sort((a, b) => String(a).localeCompare(String(b)))
    .map(sprint => ({
      text: String(sprint),
      value: String(sprint),
    }));

  const nativeStatusFilters = [
    { text: 'Finalizado', value: 'FINALIZADA' },
    { text: 'En progreso', value: 'EN_PROGRESO' },
  ];

  const columns: ColumnsType<RegressionCycle> = [
    {
      title: (
        <span className="text-[11px] font-bold text-qa-secondary tracking-wider uppercase">CICLO</span>
      ),
      dataIndex: 'cycleId',
      key: 'cycleId',
      filteredValue: tableFilters.cycleId,
      filterDropdown: (props: FilterDropdownProps) => (
        <div className="w-[min(16rem,calc(100vw-3rem))] p-3" onKeyDown={event => event.stopPropagation()}>
          <Input
            autoFocus
            placeholder="Buscar ciclo..."
            value={(props.selectedKeys[0] as string) || ''}
            onChange={event =>
              props.setSelectedKeys(event.target.value ? [event.target.value] : [])
            }
            onPressEnter={() => props.confirm()}
            className="h-9 rounded-lg"
          />
          <div className="mt-2 flex items-center gap-2">
            <Button type="primary" size="small" onClick={() => props.confirm()}>
              Aplicar
            </Button>
            <Button
              size="small"
              onClick={() => {
                props.clearFilters?.();
                props.confirm();
              }}
            >
              Limpiar
            </Button>
          </div>
        </div>
      ),
      filterIcon: filtered => (
        <SearchOutlined className={filtered ? 'text-qa-primary' : 'text-qa-muted'} />
      ),
      onFilter: (value: boolean | React.Key, record: RegressionCycle) =>
        (record.cycleId || '').toLowerCase().includes(String(value).toLowerCase()),
      render: (text: string, record: RegressionCycle) => (
        <Button
          type="link"
          className="p-0 h-auto font-bold text-qa-primary"
          onClick={() => setSelectedCycleId(record.id)}
        >
          {text}
        </Button>
      ),
    },
    {
      title: (
        <span className="text-[11px] font-bold text-qa-secondary tracking-wider uppercase">FECHA</span>
      ),
      dataIndex: 'date',
      key: 'date',
      filteredValue: tableFilters.date,
      filterDropdown: (props: FilterDropdownProps) => {
        const serializedValue = (props.selectedKeys[0] as string) || '';
        const [start, end] = serializedValue.split('|');
        const rangeValue =
          start && end ? ([dayjs(start), dayjs(end)] as [dayjs.Dayjs, dayjs.Dayjs]) : null;

        return (
          <div className="w-[min(18rem,calc(100vw-3rem))] p-3" onKeyDown={event => event.stopPropagation()}>
            <RangePicker
              className="w-full"
              value={rangeValue}
              onChange={value => {
                if (value?.[0] && value?.[1]) {
                  props.setSelectedKeys([
                    `${value[0].startOf('day').toISOString()}|${value[1].endOf('day').toISOString()}`,
                  ]);
                  return;
                }

                props.setSelectedKeys([]);
              }}
            />
            <div className="mt-2 flex items-center gap-2">
              <Button type="primary" size="small" onClick={() => props.confirm()}>
                Aplicar
              </Button>
              <Button
                size="small"
                onClick={() => {
                  props.clearFilters?.();
                  props.confirm();
                }}
              >
                Limpiar
              </Button>
            </div>
          </div>
        );
      },
      onFilter: (value: boolean | React.Key, record: RegressionCycle) => {
        const [start, end] = String(value).split('|');
        if (!start || !end || !record.date) return true;

        const currentDate = dayjs(record.date);
        return (
          currentDate.isValid() &&
          currentDate.isAfter(dayjs(start).subtract(1, 'millisecond')) &&
          currentDate.isBefore(dayjs(end).add(1, 'millisecond'))
        );
      },
      render: (date: string) => (
        <div className="flex flex-col">
          <span className="text-qa-text font-medium">{dayjs(date).format('DD MMM')}</span>
          <span className="text-qa-secondary text-xs">{dayjs(date).format('YYYY')}</span>
        </div>
      ),
    },
    {
      title: (
        <span className="text-[11px] font-bold text-qa-secondary tracking-wider uppercase">
          SPRINT
        </span>
      ),
      dataIndex: 'sprint',
      key: 'sprint',
      filters: nativeSprintFilters,
      filteredValue: tableFilters.sprint,
      onFilter: (value: boolean | React.Key, record: RegressionCycle) =>
        normalizeSprintKey(record.sprint) === normalizeSprintKey(String(value)),
      render: (sprint?: string) => sprint || '—',
    },
    {
      title: (
        <span className="text-[11px] font-bold text-qa-secondary tracking-wider uppercase">
          ESTADO
        </span>
      ),
      dataIndex: 'status',
      key: 'status',
      filters: nativeStatusFilters,
      filteredValue: tableFilters.status,
      onFilter: (value: boolean | React.Key, record: RegressionCycle) =>
        record.status === String(value),
      render: (status: RegressionCycle['status']) => (
        <Tag
          color={status === 'FINALIZADA' ? 'green' : 'blue'}
          className="rounded-full px-3 py-[2px] font-semibold border-0"
        >
          {status === 'FINALIZADA' ? 'Finalizado' : 'En progreso'}
        </Tag>
      ),
    },
    {
      title: (
        <span className="text-[11px] font-bold text-qa-secondary tracking-wider uppercase">
          TOTAL TEST
        </span>
      ),
      dataIndex: 'totalTests',
      key: 'totalTests',
      render: (val: number) => <Text strong>{val}</Text>,
    },
    {
      title: (
        <span className="text-[11px] font-bold text-qa-secondary tracking-wider uppercase">
          APROBADOS
        </span>
      ),
      dataIndex: 'passed',
      key: 'passed',
      render: (val: number) => (
        <div className="bg-emerald-50 text-emerald-700 px-3 py-1 rounded-lg font-bold inline-block">
          {val}
        </div>
      ),
    },
    {
      title: (
        <span className="text-[11px] font-bold text-qa-secondary tracking-wider uppercase">
          FALLIDOS
        </span>
      ),
      dataIndex: 'failed',
      key: 'failed',
      render: (val: number) => (
        <div className="bg-red-50 text-red-700 px-3 py-1 rounded-lg font-bold inline-block">
          {val}
        </div>
      ),
    },
    {
      title: (
        <span className="text-[11px] font-bold text-qa-secondary tracking-wider uppercase">
          PENDIENTES
        </span>
      ),
      dataIndex: 'pending',
      key: 'pending',
      render: (val: number) => (
        <div className="bg-qa-bg text-qa-secondary px-3 py-1 rounded-lg font-bold inline-block">
          {val || 0}
        </div>
      ),
    },
    {
      title: (
        <span className="text-[11px] font-bold text-qa-secondary tracking-wider uppercase">
          % APROB.
        </span>
      ),
      dataIndex: 'passRate',
      key: 'passRate',
      render: (rate: number) => (
        <div className="flex items-center gap-3 min-w-[120px]">
          <Progress
            percent={rate}
            size="small"
            showInfo={false}
            strokeColor={rate >= 85 ? '#10b981' : rate >= 70 ? '#f59e0b' : '#ef4444'}
            railColor="#f1f5f9"
          />
          <span className="font-bold text-qa-text">{rate}%</span>
        </div>
      ),
    },
    {
      title: (
        <span className="text-[11px] font-bold text-qa-secondary tracking-wider uppercase">
          ACCIONES
        </span>
      ),
      key: 'actions',
      render: (_: any, record: RegressionCycle) => (
        <Space>
          <Button
            icon={<EyeOutlined />}
            onClick={() => setSelectedCycleId(record.id)}
            className="rounded-lg border-qa-border text-qa-secondary"
          >
            Ver Detalle
          </Button>
          {canManageCycleConfig && !isViewer ? (
            <Button
              icon={<SettingOutlined />}
              onClick={() => handleEdit(record)}
              className="rounded-lg border-qa-border text-qa-secondary"
            >
              Editar
            </Button>
          ) : null}
        </Space>
      ),
    },
  ];

  const handleNativeTableChange = (filters: Record<string, FilterValue | null>) => {
    setTableFilters({
      cycleId: (filters.cycleId as React.Key[] | null) || null,
      date: (filters.date as React.Key[] | null) || null,
      sprint: (filters.sprint as React.Key[] | null) || null,
      status: (filters.status as React.Key[] | null) || null,
    });
  };

  const handleSave = async () => {
    if (isSaving) return;

    try {
      const values = await form.validateFields();
      const testerAssignments = resolveCycleTesterAssignments(
        values.tester || [],
        participantDirectoryMembers,
      );

      if (editingCycle) {
        const reassignedExecutions = editingCycle.executions.map(execution => {
          const selectionValue = getEffectiveAssignmentSelection(
            execution.id,
            execution.module,
            execution.assignedTesterEmail || execution.assignedTesterName,
          );
          const selectedAssignment = resolveSelectedTesterAssignment(
            testerAssignments,
            selectionValue,
          );

          if (!selectedAssignment) {
            throw new Error(
              `Completa la asignación manual para "${execution.functionalityName}" antes de guardar el ciclo.`,
            );
          }

          return {
            ...execution,
            assignedTesterName: selectedAssignment.name,
            assignedTesterEmail: selectedAssignment.email,
          };
        });

        const updatedCycle: RegressionCycle = {
          ...editingCycle,
          ...values,
          sprint: normalizeSprintName(values.sprint),
          tester: serializeTesterValue(values.tester),
          date: values.date.format('YYYY-MM-DD'),
          executions: reassignedExecutions,
        };
        const savedCycle = await save(updatedCycle);
        setSelectedCycleId(savedCycle.id);
        message.success('Ciclo actualizado correctamente');
      } else {
        const selectedFunctionalities = regressionFuncs.filter(f =>
          selectedFunctionalityIds.includes(f.id),
        );

        if (selectedFunctionalities.length === 0) {
          message.error('Selecciona al menos una funcionalidad para el ciclo de regresión.');
          return;
        }

        const initialExecutions: RegressionExecution[] = selectedFunctionalities.map(
          functionality => {
            const selectedAssignment = resolveSelectedTesterAssignment(
              testerAssignments,
              getEffectiveAssignmentSelection(functionality.id, functionality.module),
            );

            if (!selectedAssignment) {
              throw new Error(
                `Asigna manualmente un tester para "${functionality.name}" antes de crear el ciclo.`,
              );
            }

            return {
              id: Math.random().toString(36).substr(2, 9),
              functionalityId: functionality.id,
              module: functionality.module,
              functionalityName: functionality.name,
              executionMode: ExecutionMode.MANUAL,
              executed: false,
              result: TestResult.NOT_EXECUTED,
              date: undefined,
              assignedTesterName: selectedAssignment.name,
              assignedTesterEmail: selectedAssignment.email,
            };
          },
        );

        const newCycle: RegressionCycle = {
          id: Date.now().toString(),
          projectId: projectId || '',
          type: 'REGRESSION',
          ...values,
          sprint: normalizeSprintName(values.sprint),
          tester: serializeTesterValue(values.tester),
          date: values.date.format('YYYY-MM-DD'),
          totalTests: initialExecutions.length,
          passed: 0,
          failed: 0,
          blocked: 0,
          pending: initialExecutions.length,
          passRate: 0,
          status: values.status || 'EN_PROGRESO',
          executions: initialExecutions,
        };

        const savePromise = save(newCycle);
        resetCycleModal();
        message.loading({
          key: 'regression-cycle-create',
          content: 'Creando ciclo y sincronizando pruebas...',
          duration: 0,
        });

        const savedCycle = await savePromise;
        setSelectedCycleId(savedCycle.id);
        message.success({
          key: 'regression-cycle-create',
          content: 'Ciclo creado correctamente',
        });
        return;
      }

      resetCycleModal();
    } catch (error) {
      if (typeof error === 'object' && error !== null && 'errorFields' in error) {
        return;
      }
      if (error instanceof Error && error.message) {
        message.error(toApiError(error).message);
        return;
      }

      console.error('Failed to save regression cycle:', error);
      message.error('No pudimos guardar el ciclo. Intenta nuevamente.');
    }
  };

  const updateExecution = async (
    cycleId: string,
    executionId: string,
    updates: Partial<RegressionExecution>,
  ): Promise<boolean> => {
    const cycle = cycles.find(c => c.id === cycleId);
    if (!cycle) return false;
    const targetExecution = cycle.executions.find(item => item.id === executionId);
    if (!targetExecution) return false;
    if (
      !canEditAssignedExecution(
        targetExecution,
        currentUserEmail,
        canManageCycleConfig,
        currentUserName,
      )
    ) {
      message.warning(
        'Esta prueba esta asignada a otra QA. Solo la persona asignada o QA Lead/Owner puede guardarla.',
      );
      return false;
    }
    const nextUpdates: Partial<RegressionExecution> = {
      ...updates,
      ...(updates.executed ? { date: updates.date || dayjs().format('YYYY-MM-DD') } : {}),
    };
    const optimisticExecutions = cycle.executions.map(item =>
      item.id === executionId ? { ...item, ...nextUpdates } : item,
    );
    const optimisticPassed = optimisticExecutions.filter(
      item => item.result === TestResult.PASSED,
    ).length;
    const optimisticFailed = optimisticExecutions.filter(
      item => item.result === TestResult.FAILED,
    ).length;
    const optimisticBlocked = optimisticExecutions.filter(
      item => item.result === TestResult.BLOCKED,
    ).length;
    const optimisticPending = optimisticExecutions.filter(item => !item.executed).length;
    const optimisticCycle: RegressionCycle = {
      ...cycle,
      executions: optimisticExecutions,
      totalTests: optimisticExecutions.length,
      passed: optimisticPassed,
      failed: optimisticFailed,
      blocked: optimisticBlocked,
      pending: optimisticPending,
      passRate:
        optimisticExecutions.length > 0
          ? Math.round((optimisticPassed / optimisticExecutions.length) * 1000) / 10
          : 0,
    };
    const previousCycles = queryClient.getQueryData<RegressionCycle[] | undefined>(
      testCyclesQueryKey,
    );
    queryClient.setQueryData<RegressionCycle[] | undefined>(testCyclesQueryKey, previous =>
      previous
        ? previous.map(item => (item.id === cycleId ? optimisticCycle : item))
        : [optimisticCycle],
    );

    try {
      const savedCycle = await saveTestCycleExecution(
        cycleId,
        cycle.projectId,
        executionId,
        nextUpdates,
        targetExecution.updatedAt,
      );
      queryClient.setQueryData<RegressionCycle[] | undefined>(testCyclesQueryKey, previous =>
        previous
          ? previous.map(item => (item.id === savedCycle.id ? savedCycle : item))
          : [savedCycle],
      );
      if (selectedCycleId === cycleId) {
        setSelectedCycleId(savedCycle.id);
      }
      return true;
    } catch (error) {
      queryClient.setQueryData(testCyclesQueryKey, previousCycles);
      void queryClient.invalidateQueries({ queryKey: testCyclesQueryKey });
      if (isExecutionConflictError(error)) {
        message.warning(
          'Otra QA actualizó esta prueba antes que tú. Recargamos el ciclo para mostrar la versión más reciente.',
        );
        return false;
      }

      console.error('Failed to update regression execution:', error);
      message.error('No pudimos guardar este cambio. Intenta nuevamente.');
      return false;
    }
  };

  const handleExecuteAll = async (cycle: RegressionCycle) => {
    const updatedExecutions = cycle.executions.map(ex => ({
      ...ex,
      executed: true,
      result: TestResult.PASSED,
      date: dayjs().format('YYYY-MM-DD'),
    }));

    const updatedCycle: RegressionCycle = {
      ...cycle,
      executions: updatedExecutions,
      passed: updatedExecutions.length,
      failed: 0,
      blocked: 0,
      pending: 0,
      passRate: 100,
      // Keep status manual; user must finalize explicitly.
      status: cycle.status || 'EN_PROGRESO',
    };

    const savedCycle = await save(updatedCycle);
    setSelectedCycleId(savedCycle.id);
  };

  const handleFinalizeCycle = async (cycle: RegressionCycle) => {
    if (!isOwner) {
      message.error('Solo Owner puede finalizar ciclos.');
      return;
    }

    if (cycle.pending > 0) {
      message.warning('Aún hay casos pendientes por ejecutar');
      return;
    }

    const updatedCycle: RegressionCycle = {
      ...cycle,
      status: 'FINALIZADA',
    };

    const savedCycle = await save(updatedCycle);
    setSelectedCycleId(savedCycle.id);
    setCompletionSummary({
      kind: 'ciclo',
      total: cycle.totalTests,
      passed: cycle.passed,
      failed: cycle.failed,
      blocked: cycle.blocked,
    });
  };

  const handleReopenCycle = async (cycle: RegressionCycle) => {
    if (!isOwner) {
      message.error('Solo el admin de la organización puede reabrir ciclos.');
      return;
    }

    const updatedCycle: RegressionCycle = {
      ...cycle,
      status: 'EN_PROGRESO',
    };

    const savedCycle = await save(updatedCycle);
    setSelectedCycleId(savedCycle.id);
    message.success('Ciclo reabierto (EN PROGRESO)');
  };

  const hasActiveNativeTableFilters = Object.values(tableFilters).some(
    value => Array.isArray(value) && value.length > 0,
  );

  const clearNativeTableFilters = () => {
    setTableFilters({
      cycleId: null,
      date: null,
      sprint: null,
      status: null,
    });
  };

  const getExecutionDraft = (executionId: string) => executionDrafts[executionId] || {};

  const mergeExecutionDraft = (execution: RegressionExecution): RegressionExecution => ({
    ...execution,
    ...getExecutionDraft(execution.id),
  });

  const filteredExecutions = (selectedCycle?.executions || []).filter(ex => {
    if (!ex) return false;
    const mergedExecution = mergeExecutionDraft(ex);
    const normalizedSearch = detailSearch.toLowerCase();
    const matchesSearch =
      (mergedExecution.functionalityId || '').toLowerCase().includes(normalizedSearch) ||
      (mergedExecution.module || '').toLowerCase().includes(normalizedSearch) ||
      (mergedExecution.functionalityName || '').toLowerCase().includes(normalizedSearch) ||
      (mergedExecution.assignedTesterName || '').toLowerCase().includes(normalizedSearch) ||
      (mergedExecution.assignedTesterEmail || '').toLowerCase().includes(normalizedSearch);

    const matchesFilter =
      detailFilter === 'ALL' ||
      (detailFilter === 'FAILED' && mergedExecution.result === TestResult.FAILED) ||
      (detailFilter === 'PENDING' &&
        (!mergedExecution.executed || mergedExecution.result === TestResult.NOT_EXECUTED));

    return matchesSearch && matchesFilter;
  });

  const automatedExecutionsCount = (selectedCycle?.executions || []).filter(
    execution => getExecutionModeLabel(execution.executionMode) === ExecutionMode.AUTOMATED,
  ).length;
  const manualExecutionsCount = Math.max(
    (selectedCycle?.executions || []).length - automatedExecutionsCount,
    0,
  );
  const automationRate = selectedCycle?.totalTests
    ? Math.round((automatedExecutionsCount / selectedCycle.totalTests) * 100)
    : 0;

  const functionalityLookup = new Map(functionalities.map(item => [item.id, item] as const));

  const stageExecutionDraft = (executionId: string, updates: Partial<RegressionExecution>) => {
    setExecutionDrafts(previous => ({
      ...previous,
      [executionId]: {
        ...previous[executionId],
        ...updates,
      },
    }));
  };

  const clearExecutionDraft = (executionId: string) => {
    setExecutionDrafts(previous => {
      if (!previous[executionId]) return previous;

      const next = { ...previous };
      delete next[executionId];
      return next;
    });
  };

  const saveExecutionDraft = async (record: RegressionExecution) => {
    if (!canEditExecutionRecord(record)) {
      message.warning(
        'Esta prueba esta asignada a otra QA. Solo la persona asignada o QA Lead/Owner puede guardarla.',
      );
      return;
    }

    const mergedExecution = mergeExecutionDraft(record);
    if (
      mergedExecution.result === TestResult.FAILED &&
      (!mergedExecution.evidence?.trim() ||
        !mergedExecution.bugTitle?.trim() ||
        !mergedExecution.severity)
    ) {
      setCurrentExecution(mergedExecution);
      setEvidenceModalOpen(true);
      message.warning(
        'Completa las notas, el título del bug y la severidad antes de guardar una prueba fallida.',
      );
      return;
    }

    const updates: Partial<RegressionExecution> = {
      executionMode: mergedExecution.executionMode,
      executed: mergedExecution.executed,
      date: mergedExecution.executed ? mergedExecution.date || dayjs().format('YYYY-MM-DD') : '',
      result: mergedExecution.result,
      evidence: mergedExecution.evidence,
      evidenceImage: mergedExecution.evidenceImage,
      bugTitle: mergedExecution.bugTitle,
      bugLink: mergedExecution.bugLink,
      severity: mergedExecution.severity,
      linkedBugId: mergedExecution.linkedBugId,
    };

    setSavingExecutionIds(previous =>
      previous.includes(record.id) ? previous : [...previous, record.id],
    );

    try {
      const didSave = await updateExecution(selectedCycle.id, record.id, updates);
      if (didSave) {
        clearExecutionDraft(record.id);
        message.success('Ejecución guardada correctamente.');
      }
    } finally {
      setSavingExecutionIds(previous => previous.filter(item => item !== record.id));
    }
  };

  return (
    <>
      {selectedCycle ? (
        <div className="space-y-6">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="flex min-w-0 items-center gap-4">
              <Button
                icon={<ArrowLeftOutlined />}
                onClick={() => {
                  setExecutionDrafts({});
                  setSelectedCycleId(null);
                }}
                className="rounded-xl h-10 w-10 shrink-0 flex items-center justify-center border-qa-border"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-3 [&>span]:hidden">
                  <Tag
                    color={selectedCycle.status === 'FINALIZADA' ? 'green' : 'blue'}
                    className={`rounded-full px-3 font-bold uppercase text-[11px] ${!isReadOnly && canManageCycleConfig ? 'cursor-pointer hover:opacity-80' : ''} transition-opacity`}
                    onClick={
                      !isReadOnly && canManageCycleConfig
                        ? () => handleEdit(selectedCycle)
                        : undefined
                    }
                  >
                    {selectedCycle.status === 'FINALIZADA' ? 'Finalizada' : 'En Progreso'}
                  </Tag>
                  <span className="text-qa-secondary text-sm">
                    • {selectedCycle.sprint || 'Sin Sprint'}
                  </span>
                  {selectedCycle.tester && (
                    <span className="text-qa-secondary text-sm">• {selectedCycle.tester}</span>
                  )}
                  {selectedCycle.environment && (
                    <span className="text-qa-secondary text-sm">• {selectedCycle.environment}</span>
                  )}
                  {selectedCycle.buildVersion && (
                    <span className="text-qa-secondary text-sm">
                      • Build {selectedCycle.buildVersion}
                    </span>
                  )}
                </div>
                <Title level={2} className="!m-0 uppercase tracking-tight">
                  {selectedCycle.cycleId}
                </Title>
                <Paragraph type="secondary" className="!m-0">
                  {selectedCycle.note}
                </Paragraph>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <Tag className="rounded-full border-qa-border bg-qa-bg px-3 py-1 text-qa-secondary">
                    <span className="font-semibold text-qa-secondary">Sprint:</span>{' '}
                    {selectedCycle.sprint || 'Sin Sprint'}
                  </Tag>
                  {(() => {
                    const testerSummary = summarizeTesterValue(selectedCycle.tester);
                    if (!testerSummary) return null;

                    return (
                      <Tooltip title={testerSummary.tooltip}>
                        <Tag className="rounded-full border-qa-border bg-qa-bg px-3 py-1 text-qa-secondary">
                          <span className="font-semibold text-qa-secondary">Tester:</span>{' '}
                          {testerSummary.label}
                        </Tag>
                      </Tooltip>
                    );
                  })()}
                  {selectedCycle.environment && (
                    <Tag className="rounded-full border-qa-border bg-qa-bg px-3 py-1 text-qa-secondary">
                      <span className="font-semibold text-qa-secondary">Entorno:</span>{' '}
                      {selectedCycle.environment}
                    </Tag>
                  )}
                  {selectedCycle.buildVersion && (
                    <Tag className="rounded-full border-qa-border bg-qa-bg px-3 py-1 text-qa-secondary">
                      <span className="font-semibold text-qa-secondary">Build:</span>{' '}
                      {selectedCycle.buildVersion}
                    </Tag>
                  )}
                  {selectedCycle.browser && (
                    <Tag className="rounded-full border-qa-border bg-qa-bg px-3 py-1 text-qa-secondary">
                      <span className="font-semibold text-qa-secondary">Navegador:</span>{' '}
                      {selectedCycle.browser}
                    </Tag>
                  )}
                  {selectedCycle.deviceType && (
                    <Tag className="rounded-full border-qa-border bg-qa-bg px-3 py-1 text-qa-secondary">
                      <span className="font-semibold text-qa-secondary">Dispositivo:</span>{' '}
                      {selectedCycle.deviceType}
                    </Tag>
                  )}
                  {selectedCycle.operatingSystem && (
                    <Tag className="rounded-full border-qa-border bg-qa-bg px-3 py-1 text-qa-secondary">
                      <span className="font-semibold text-qa-secondary">Sistema operativo:</span>{' '}
                      {selectedCycle.operatingSystem}
                    </Tag>
                  )}
                </div>
              </div>
            </div>
            <Space size="middle" wrap>
              {isReadOnly && isOwner && !isViewer && (
                <Button
                  icon={<RollbackOutlined />}
                  onClick={() => void handleReopenCycle(selectedCycle)}
                  className="rounded-xl h-11 px-4 border-qa-border text-qa-secondary font-semibold"
                >
                  Reabrir Ciclo
                </Button>
              )}
              {!isReadOnly && canManageCycleConfig && !isViewer && (
                <Button
                  icon={<SettingOutlined />}
                  onClick={() => handleEdit(selectedCycle)}
                  className="rounded-xl h-11 px-4 border-qa-border text-qa-secondary font-semibold"
                >
                  Editar Info
                </Button>
              )}
              {canExport && (
                <Button
                  icon={<FileTextOutlined />}
                  className="rounded-xl h-11 px-6 border-qa-border text-qa-secondary font-semibold"
                  onClick={() =>
                    void runTrackedExport({
                      projectId: projectId || '',
                      action: () => exportCycleToCSV(selectedCycle),
                    }).catch(() => {
                      message.error('No fue posible exportar el reporte del ciclo.');
                    })
                  }
                >
                  Export Report
                </Button>
              )}
              {!isReadOnly && !isViewer && isOwner && (
                <Tooltip
                  title={
                    selectedCycle.pending > 0 ? 'Ejecute todos los casos antes de finalizar' : ''
                  }
                >
                  <span>
                    <Button
                      type={selectedCycle.pending > 0 ? 'default' : 'primary'}
                      icon={<CheckCircleOutlined />}
                      size="large"
                      disabled={selectedCycle.pending > 0}
                      className={`rounded-xl h-11 px-8 font-bold ${
                        selectedCycle.pending > 0
                          ? 'border-qa-border bg-qa-bg text-qa-secondary shadow-none'
                          : 'bg-emerald-600 hover:bg-emerald-700 border-none text-white shadow-lg shadow-emerald-200'
                      }`}
                      onClick={() => void handleFinalizeCycle(selectedCycle)}
                    >
                      Finalizar Ciclo
                    </Button>
                  </span>
                </Tooltip>
              )}
              {selectedCycle.totalTests > 0 && (
                <div className="ml-2 flex items-center gap-2 rounded-2xl border border-qa-border bg-white/80 px-3 py-2">
                  <Tag color="blue" className="m-0 rounded-full px-3 py-1 font-semibold">
                    Automatizadas {automatedExecutionsCount}/{selectedCycle.totalTests}
                  </Tag>
                  <Tag className="m-0 rounded-full px-3 py-1 font-semibold">
                    Manuales {manualExecutionsCount}
                  </Tag>
                  {automationRate === 100 && (
                    <Tag color="green" className="m-0 rounded-full px-3 py-1 font-semibold">
                      Todo automatizado
                    </Tag>
                  )}
                </div>
              )}
            </Space>
          </div>

          <Row gutter={[20, 16]}>
            <Col xs={12} md={6}>
              <Card className="rounded-2xl border-qa-border shadow-sm">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-qa-bg rounded-2xl flex items-center justify-center">
                    <BarChartOutlined className="text-qa-muted text-xl" />
                  </div>
                  <div>
                    <Text
                      type="secondary"
                      className="text-[11px] font-bold uppercase tracking-wider"
                    >
                      Total de pruebas
                    </Text>
                    <div className="text-2xl font-bold text-qa-text leading-none mt-1">
                      {selectedCycle.totalTests}
                    </div>
                  </div>
                </div>
              </Card>
            </Col>
            <Col xs={12} md={6}>
              <Card className="rounded-2xl border-qa-border shadow-sm">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-emerald-50 rounded-2xl flex items-center justify-center">
                    <CheckCircleOutlined className="text-emerald-500 text-xl" />
                  </div>
                  <div>
                    <Text
                      type="secondary"
                      className="text-[11px] font-bold uppercase tracking-wider"
                    >
                      Aprobadas
                    </Text>
                    <div className="flex items-baseline gap-2 mt-1">
                      <span className="text-2xl font-bold text-emerald-600 leading-none">
                        {selectedCycle.passed}
                      </span>
                      <span className="text-xs text-emerald-500 font-bold">
                        (
                        {selectedCycle.totalTests > 0
                          ? Math.round((selectedCycle.passed / selectedCycle.totalTests) * 100)
                          : 0}
                        %)
                      </span>
                    </div>
                  </div>
                </div>
              </Card>
            </Col>
            <Col xs={12} md={6}>
              <Card className="rounded-2xl border-qa-border shadow-sm">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-red-50 rounded-2xl flex items-center justify-center">
                    <CloseCircleOutlined className="text-red-500 text-xl" />
                  </div>
                  <div>
                    <Text
                      type="secondary"
                      className="text-[11px] font-bold uppercase tracking-wider"
                    >
                      Fallidas
                    </Text>
                    <div className="text-2xl font-bold text-red-600 leading-none mt-1">
                      {selectedCycle.failed}
                    </div>
                  </div>
                </div>
              </Card>
            </Col>
            <Col xs={12} md={6}>
              <Card className="rounded-2xl border-qa-border shadow-sm">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-amber-50 rounded-2xl flex items-center justify-center">
                    <ClockCircleOutlined className="text-amber-500 text-xl" />
                  </div>
                  <div>
                    <Text
                      type="secondary"
                      className="text-[11px] font-bold uppercase tracking-wider"
                    >
                      Pendientes
                    </Text>
                    <div className="text-2xl font-bold text-amber-600 leading-none mt-1">
                      {selectedCycle.pending}
                    </div>
                  </div>
                </div>
              </Card>
            </Col>
          </Row>

          {(selectedCycle.identifiedRisks?.length || selectedCycle.exitCriteria?.length) && (
            <Row gutter={[20, 16]}>
              <Col xs={24} xl={12}>
                <Card className="rounded-2xl border-amber-100 shadow-sm">
                  <div className="flex items-start gap-4">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-50">
                      <BugOutlined className="text-xl text-amber-500" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <Text
                        type="secondary"
                        className="text-[11px] font-bold uppercase tracking-wider"
                      >
                        Riesgos del ciclo
                      </Text>
                      <div className="mt-1 text-sm text-qa-secondary">
                        Contexto que justifica esta regresion antes de ejecutar.
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {(selectedCycle.identifiedRisks || []).length > 0 ? (
                          (selectedCycle.identifiedRisks || []).map(risk => (
                            <Tag
                              key={risk}
                              className="m-0 rounded-full border-amber-200 bg-amber-50 px-3 py-1 text-amber-700"
                            >
                              {getOptionLabel(CYCLE_RISK_OPTIONS, risk)}
                            </Tag>
                          ))
                        ) : (
                          <Text type="secondary" className="text-xs">
                            Sin riesgos documentados.
                          </Text>
                        )}
                      </div>
                    </div>
                  </div>
                </Card>
              </Col>
              <Col xs={24} xl={12}>
                <Card className="rounded-2xl border-emerald-100 shadow-sm">
                  <div className="flex items-start gap-4">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-50">
                      <CheckCircleOutlined className="text-xl text-emerald-500" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <Text
                        type="secondary"
                        className="text-[11px] font-bold uppercase tracking-wider"
                      >
                        Criterios de salida
                      </Text>
                      <div className="mt-1 text-sm text-qa-secondary">
                        La vara minima para cerrar este ciclo con confianza.
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {(selectedCycle.exitCriteria || []).length > 0 ? (
                          (selectedCycle.exitCriteria || []).map(criteria => (
                            <Tag
                              key={criteria}
                              className="m-0 rounded-full border-emerald-200 bg-emerald-50 px-3 py-1 text-emerald-700"
                            >
                              {getOptionLabel(CYCLE_EXIT_CRITERIA_OPTIONS, criteria)}
                            </Tag>
                          ))
                        ) : (
                          <Text type="secondary" className="text-xs">
                            Sin criterios definidos.
                          </Text>
                        )}
                      </div>
                    </div>
                  </div>
                </Card>
              </Col>
            </Row>
          )}

          <Card className="rounded-2xl border-qa-border shadow-sm">
            <div className="mb-6 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div className="flex w-full min-w-0 items-center gap-4 md:max-w-md md:flex-1">
                <Input
                  prefix={<SearchOutlined className="text-qa-muted" />}
                  placeholder="Buscar por módulo, funcionalidad o tester..."
                  className="h-11 rounded-xl bg-qa-bg border-none"
                  value={detailSearch}
                  onChange={e => setDetailSearch(e.target.value)}
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type={detailFilter === 'ALL' ? 'primary' : 'default'}
                  className="rounded-lg h-9"
                  onClick={() => setDetailFilter('ALL')}
                >
                  Todas
                </Button>
                <Button
                  type={detailFilter === 'FAILED' ? 'primary' : 'default'}
                  className="rounded-lg h-9"
                  onClick={() => setDetailFilter('FAILED')}
                >
                  Solo fallidas
                </Button>
                <Button
                  type={detailFilter === 'PENDING' ? 'primary' : 'default'}
                  className="rounded-lg h-9"
                  onClick={() => setDetailFilter('PENDING')}
                >
                  Solo pendientes
                </Button>
              </div>
            </div>

            <Table
              dataSource={filteredExecutions}
              rowKey="id"
              pagination={false}
              scroll={{ x: 'max-content' }}
              className="regression-table"
              columns={[
                {
                  title: (
                    <span className="text-[11px] font-bold text-qa-secondary uppercase">MODULO</span>
                  ),
                  dataIndex: 'module',
                  key: 'module',
                  render: m => <span className="font-bold text-qa-text">{m}</span>,
                },
                {
                  title: (
                    <span className="text-[11px] font-bold text-qa-secondary uppercase">
                      FUNCIONALIDAD
                    </span>
                  ),
                  dataIndex: 'functionalityName',
                  key: 'name',
                  render: (n, record) => {
                    const functionality = functionalityLookup.get(record.functionalityId);
                    const assignmentLabel = getExecutionAssignmentLabel(record);

                    return (
                      <div>
                        <div className="text-qa-text font-medium">{n}</div>
                        {functionality && (
                          <div className="mt-2">{renderReasonTags(functionality)}</div>
                        )}
                        {assignmentLabel && (
                          <div className="mt-2">
                            <Tag className="m-0 rounded-full border-qa-border bg-qa-bg text-qa-secondary">
                              Asignada a {assignmentLabel}
                            </Tag>
                          </div>
                        )}
                      </div>
                    );
                  },
                },
                {
                  title: (
                    <span className="text-[11px] font-bold text-qa-secondary uppercase">
                      EJECUCIÓN
                    </span>
                  ),
                  dataIndex: 'executionMode',
                  key: 'executionMode',
                  render: (_executionMode, record) => {
                    const draftRecord = mergeExecutionDraft(record);
                    const rowReadOnly = !canEditExecutionRecord(record);

                    return (
                      <Select
                        value={getExecutionModeLabel(draftRecord.executionMode)}
                        onChange={val =>
                          stageExecutionDraft(record.id, {
                            executionMode: val,
                          })
                        }
                        className="w-36"
                        variant="borderless"
                        disabled={rowReadOnly}
                        options={[
                          { label: ExecutionMode.AUTOMATED, value: ExecutionMode.AUTOMATED },
                          { label: ExecutionMode.MANUAL, value: ExecutionMode.MANUAL },
                        ]}
                      />
                    );
                  },
                },
                {
                  title: (
                    <span className="text-[11px] font-bold text-qa-secondary uppercase">
                      EJECUTADO
                    </span>
                  ),
                  dataIndex: 'executed',
                  key: 'executed',
                  align: 'center',
                  render: (_executed, record) => {
                    const draftRecord = mergeExecutionDraft(record);
                    const rowReadOnly = !canEditExecutionRecord(record);

                    return (
                      <div
                        className={`w-6 h-6 rounded-full flex items-center justify-center ${!rowReadOnly ? 'cursor-pointer' : 'cursor-not-allowed'} transition-colors ${draftRecord.executed ? 'bg-emerald-100 text-emerald-600' : 'bg-qa-bg text-qa-muted'}`}
                        onClick={
                          !rowReadOnly
                            ? () =>
                                stageExecutionDraft(record.id, {
                                  executed: !draftRecord.executed,
                                  result: !draftRecord.executed
                                    ? TestResult.PASSED
                                    : TestResult.NOT_EXECUTED,
                                  date: !draftRecord.executed ? dayjs().format('YYYY-MM-DD') : '',
                                })
                            : undefined
                        }
                      >
                        <CheckCircleOutlined />
                      </div>
                    );
                  },
                },
                {
                  title: (
                    <span className="text-[11px] font-bold text-qa-secondary uppercase">FECHA</span>
                  ),
                  dataIndex: 'date',
                  key: 'date',
                  render: (_date, record) => {
                    const draftRecord = mergeExecutionDraft(record);

                    return (
                      <span className="text-qa-secondary">
                        {draftRecord.date ? dayjs(draftRecord.date).format('DD MMM, YYYY') : '—'}
                      </span>
                    );
                  },
                },
                {
                  title: (
                    <span className="text-[11px] font-bold text-qa-secondary uppercase">
                      RESULTADO
                    </span>
                  ),
                  dataIndex: 'result',
                  key: 'result',
                  render: (_result, record) => {
                    const draftRecord = mergeExecutionDraft(record);
                    const rowReadOnly = !canEditExecutionRecord(record);

                    return (
                      <div className="flex flex-col gap-1">
                        <Select
                          value={draftRecord.result}
                          onChange={val => {
                            const nextExecution: RegressionExecution = {
                              ...draftRecord,
                              result: val,
                              executed: val !== TestResult.NOT_EXECUTED,
                              date:
                                val !== TestResult.NOT_EXECUTED
                                  ? draftRecord.date || dayjs().format('YYYY-MM-DD')
                                  : '',
                            };

                            stageExecutionDraft(record.id, {
                              result: val,
                              executed: val !== TestResult.NOT_EXECUTED,
                              date: nextExecution.date,
                            });

                            if (val === TestResult.FAILED) {
                              setCurrentExecution(nextExecution);
                              setEvidenceModalOpen(true);
                              message.info(
                                'Adjunta evidencia y registra el bug para completar la prueba fallida.',
                              );
                            }
                          }}
                          className="w-32"
                          variant="borderless"
                          disabled={rowReadOnly}
                          styles={{ popup: { root: { borderRadius: '12px' } } }}
                          options={Object.values(TestResult).map(r => ({
                            label: (
                              <div className="flex items-center gap-2">
                                <div
                                  className={`w-2 h-2 rounded-full ${
                                    r === TestResult.PASSED
                                      ? 'bg-emerald-500'
                                      : r === TestResult.FAILED
                                        ? 'bg-red-500'
                                        : r === TestResult.BLOCKED
                                          ? 'bg-amber-500'
                                          : 'bg-qa-border'
                                  }`}
                                />
                                <span
                                  className={
                                    r === TestResult.PASSED
                                      ? 'text-emerald-600'
                                      : r === TestResult.FAILED
                                        ? 'text-red-600'
                                        : r === TestResult.BLOCKED
                                          ? 'text-amber-600'
                                          : 'text-qa-secondary'
                                  }
                                >
                                  {labelTestResult(r, t)}
                                </span>
                              </div>
                            ),
                            value: r,
                          }))}
                        />
                        {(() => {
                          const raw = (draftRecord.bugLink || draftRecord.bugId || '').trim();
                          if (!raw) return null;

                          const isUrl = /^https?:\/\//i.test(raw) || /^www\./i.test(raw);
                          const href = isUrl
                            ? raw.startsWith('http')
                              ? raw
                              : `https://${raw}`
                            : null;
                          const label = (draftRecord.bugId || raw).trim();

                          return (
                            <Tag
                              color="magenta"
                              icon={<BugOutlined />}
                              className="text-[11px] m-0 w-fit"
                            >
                              {href ? (
                                <a
                                  href={href}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-inherit underline"
                                  onClick={e => e.stopPropagation()}
                                >
                                  {label}
                                </a>
                              ) : (
                                label
                              )}
                            </Tag>
                          );
                        })()}
                      </div>
                    );
                  },
                },
                {
                  title: (
                    <span className="text-[11px] font-bold text-qa-secondary uppercase">
                      EVIDENCIA
                    </span>
                  ),
                  dataIndex: 'evidence',
                  key: 'evidence',
                  render: (_ev, record) => {
                    const draftRecord = mergeExecutionDraft(record);
                    const rowReadOnly = !canEditExecutionRecord(record);
                    const hasEvidence = Boolean(draftRecord.evidence || draftRecord.evidenceImage);

                    return (
                      <div
                        className={`flex items-center gap-2 font-medium ${hasEvidence ? 'text-qa-primary hover:text-qa-primary' : rowReadOnly ? 'text-qa-muted cursor-not-allowed' : 'text-qa-primary hover:text-qa-primary'}`}
                      >
                        {hasEvidence ? (
                          <div
                            className="flex items-center gap-1"
                            onClick={e => {
                              e.stopPropagation();
                              setCurrentExecution(draftRecord);
                              setEvidenceModalOpen(true);
                            }}
                          >
                            <EyeOutlined /> <span>Ver</span>
                          </div>
                        ) : rowReadOnly ? (
                          <div className="flex items-center gap-1">
                            <PlusOutlined /> <span>Asignada</span>
                          </div>
                        ) : (
                          <div
                            className={`flex items-center gap-1 ${draftRecord.result === TestResult.FAILED ? 'text-red-500' : 'text-qa-secondary'}`}
                            onClick={e => {
                              e.stopPropagation();
                              setCurrentExecution(draftRecord);
                              setEvidenceModalOpen(true);
                            }}
                          >
                            <PlusOutlined />{' '}
                            <span>
                              {draftRecord.result === TestResult.FAILED ? 'Requerida' : 'Note'}
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  },
                },
                {
                  title: (
                    <span className="text-[11px] font-bold text-qa-secondary uppercase">ACCIÓN</span>
                  ),
                  key: 'save',
                  align: 'center',
                  render: (_, record) => {
                    const hasDraft = Boolean(executionDrafts[record.id]);
                    const isSavingRow = savingExecutionIds.includes(record.id);
                    const rowReadOnly = !canEditExecutionRecord(record);

                    return (
                      <Button
                        type={hasDraft ? 'primary' : 'default'}
                        icon={<SaveOutlined />}
                        size="small"
                        disabled={rowReadOnly || !hasDraft}
                        loading={isSavingRow}
                        onClick={event => {
                          event.stopPropagation();
                          void saveExecutionDraft(record);
                        }}
                      >
                        Guardar
                      </Button>
                    );
                  },
                },
              ]}
            />
          </Card>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
            <div className="min-w-0">
              <Title level={2} className="!mb-1">
                Control de Regresión
              </Title>
              <Paragraph type="secondary">
                Consulta histórica de ciclos de regresión ya ejecutados.
              </Paragraph>
              <Space size={[8, 8]} wrap className="mb-2">
                <Tag color="default" className="rounded-full px-3 py-1 font-semibold">
                  Legacy
                </Tag>
                <Tag color="blue" className="rounded-full px-3 py-1 font-semibold">
                  Solo consulta
                </Tag>
              </Space>
              {activeRoleCode && !canRunTests && (
                <Space size={[8, 8]} wrap>
                  <Tag color="default" className="rounded-full px-3 py-1 font-semibold">
                    Solo lectura
                  </Tag>
                  <Text type="secondary">
                    Puedes consultar ciclos y resultados, pero no registrar resultados ni ejecutar acciones.
                  </Text>
                </Space>
              )}
            </div>
            <Button
              icon={<RollbackOutlined />}
              size="large"
              className="rounded-xl h-12 px-6"
              onClick={goToTestExecution}
            >
              Ir a Ejecución de Pruebas
            </Button>
          </div>

          <Alert
            showIcon
            type="info"
            className="rounded-2xl border-qa-accent/30 bg-qa-accent-soft/70 shadow-sm"
            title="Historial y compatibilidad"
            description={
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <span>
                  Esta vista queda disponible solo para consultar ciclos anteriores. Las nuevas
                  corridas de regresión deben crearse desde Ejecución de Pruebas.
                </span>
                {canRunTests ? (
                  <Button
                    size="small"
                    className="w-fit shrink-0 rounded-lg"
                    onClick={goToTestExecution}
                  >
                    Crear ejecución nueva
                  </Button>
                ) : null}
              </div>
            }
          />

          <Card className="mb-6 rounded-2xl border-qa-accent/30 bg-qa-accent-soft/70 shadow-sm">
            <div className="flex items-start gap-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white text-qa-primary shadow-sm">
                <InfoCircleOutlined className="text-lg" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-qa-text">
                  Los ciclos de regresión se construyen a partir de las funcionalidades registradas
                  en el proyecto.
                </div>
                <div className="mt-1 text-sm text-qa-secondary">
                  QA Tracker toma esas funcionalidades para definir el alcance del ciclo y ordenar
                  la validación sobre los cambios con mayor impacto. Los resultados se registran
                  dentro del ciclo como evidencia consolidada de la regresión.
                </div>
              </div>
            </div>
          </Card>

          {hasHistoricalCycles ? (
            <>
            {latestCycle && (
            <div className="space-y-4 mt-4">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 bg-qa-primary rounded-lg flex items-center justify-center">
                  <BarChartOutlined className="text-white" />
                </div>
                <span className="font-bold text-qa-text text-lg">Última Regresión</span>
                <Tag
                  color="blue"
                  className="rounded-full px-3 font-bold border-qa-accent/30 bg-qa-accent-soft text-qa-primary"
                >
                  {latestCycle.cycleId} (FINALIZADA)
                </Tag>
              </div>

              <Row gutter={[16, 16]}>
                <Col xs={12} md={8} xl={5}>
                  <Card className="rounded-2xl border-qa-border shadow-sm hover:shadow-md transition-shadow">
                    <div className="flex justify-between items-start">
                      <div>
                        <Text
                          type="secondary"
                          className="text-[11px] font-bold uppercase tracking-wider text-qa-secondary"
                        >
                          Total de pruebas
                        </Text>
                        <div className="text-3xl font-bold text-qa-text mt-1">
                          {latestCycle.totalTests}
                        </div>
                      </div>
                      <Tag
                        color="blue"
                        className="m-0 border-none bg-qa-accent-soft text-qa-primary font-bold rounded-full px-3"
                      >
                        Total
                      </Tag>
                    </div>
                  </Card>
                </Col>
                <Col xs={12} md={8} xl={5}>
                  <Card className="rounded-2xl border-qa-border shadow-sm hover:shadow-md transition-shadow">
                    <div className="flex justify-between items-start">
                      <div>
                        <Text
                          type="secondary"
                          className="text-[11px] font-bold uppercase tracking-wider text-qa-secondary"
                        >
                          Aprobados
                        </Text>
                        <div className="flex items-baseline gap-2 mt-1">
                          <span className="text-3xl font-bold text-emerald-600">
                            {latestCycle.passed}
                          </span>
                        </div>
                      </div>
                      <Tag
                        color="green"
                        className="m-0 border-none bg-emerald-50 text-emerald-500 font-bold rounded-full px-3"
                      >
                        {latestCycle.totalTests > 0
                          ? Math.round((latestCycle.passed / latestCycle.totalTests) * 100)
                          : 0}
                        %
                      </Tag>
                    </div>
                  </Card>
                </Col>
                <Col xs={12} md={8} xl={5}>
                  <Card className="rounded-2xl border-qa-border shadow-sm hover:shadow-md transition-shadow">
                    <div className="flex justify-between items-start">
                      <div>
                        <Text
                          type="secondary"
                          className="text-[11px] font-bold uppercase tracking-wider text-qa-secondary"
                        >
                          Fallidos
                        </Text>
                        <div className="text-3xl font-bold text-red-600 mt-1">
                          {latestCycle.failed}
                        </div>
                      </div>
                      <Tag
                        color="red"
                        className="m-0 border-none bg-rose-50 text-rose-500 font-bold rounded-full px-3"
                      >
                        {latestCycle.totalTests > 0
                          ? Math.round((latestCycle.failed / latestCycle.totalTests) * 100)
                          : 0}
                        %
                      </Tag>
                    </div>
                  </Card>
                </Col>
                <Col xs={12} md={8} xl={5}>
                  <Card className="rounded-2xl border-qa-border shadow-sm hover:shadow-md transition-shadow">
                    <div className="flex justify-between items-start">
                      <div>
                        <Text
                          type="secondary"
                          className="text-[11px] font-bold uppercase tracking-wider text-qa-secondary"
                        >
                          Bloqueados
                        </Text>
                        <div className="text-3xl font-bold text-amber-600 mt-1">
                          {latestCycle.blocked || 0}
                        </div>
                      </div>
                      <Tag
                        color="orange"
                        className="m-0 border-none bg-amber-50 text-amber-500 font-bold rounded-full px-3"
                      >
                        {latestCycle.totalTests > 0
                          ? Math.round(((latestCycle.blocked || 0) / latestCycle.totalTests) * 100)
                          : 0}
                        %
                      </Tag>
                    </div>
                  </Card>
                </Col>
                <Col xs={24} md={8} xl={4}>
                  <Card className="rounded-2xl border-qa-border shadow-sm hover:shadow-md transition-shadow">
                    <div className="flex justify-between items-start">
                      <div>
                        <Text
                          type="secondary"
                          className="text-[11px] font-bold uppercase tracking-wider text-qa-secondary"
                        >
                          Aprobación
                        </Text>
                        <div className="text-3xl font-bold text-qa-primary mt-1">
                          {latestCycle.passRate}%
                        </div>
                      </div>
                      <div className="w-8 h-8 bg-qa-accent-soft rounded-lg flex items-center justify-center">
                        <BarChartOutlined className="text-qa-primary" />
                      </div>
                    </div>
                  </Card>
                </Col>
              </Row>
            </div>
          )}

          <Card
            className="rounded-2xl border-qa-border shadow-sm"
            title={
              <div className="flex flex-col gap-1">
                <span className="text-qa-text font-bold">Historial de Ciclos</span>
                <span className="text-xs text-qa-secondary">
                  Usa los filtros nativos en ciclo, fecha, sprint y estado.
                </span>
              </div>
            }
            extra={
              <Button
                onClick={clearNativeTableFilters}
                disabled={!hasActiveNativeTableFilters}
                className="rounded-lg h-9 px-4 text-qa-secondary"
              >
                Limpiar filtros tabla
              </Button>
            }
          >
            <Table
              columns={columns}
              dataSource={cycles}
              rowKey="id"
              scroll={{ x: 'max-content' }}
              pagination={{
                pageSize: 5,
                showTotal: (total, range) =>
                  `Mostrando ${range[0]}-${range[1]} de ${total} registros`,
              }}
              className="executive-table"
              onChange={(_, filters) => handleNativeTableChange(filters)}
            />
          </Card>
            </>
          ) : (
            <Card className="rounded-2xl border-qa-border shadow-sm">
              <div className="py-6">
                <BugitoEmpty pose="dormido" description="No hay ciclos históricos de regresión para este proyecto." />
                <div className="mt-4 flex justify-center">
                  <Button
                    type="primary"
                    className="rounded-xl h-11 px-6 shadow-lg shadow-qa-primary/20"
                    onClick={goToTestExecution}
                  >
                    Crear ejecución desde Ejecución de Pruebas
                  </Button>
                </div>
                <div className="mt-4 text-center text-sm text-qa-secondary">
                  Cuando este proyecto tenga ciclos legacy, se mostrarán aquí para consulta y
                  compatibilidad histórica.
                </div>
              </div>
            </Card>
          )}
        </div>
      )}

      <Modal
        title={
          <span className="text-lg font-bold text-qa-text">
            {editingCycle ? 'Editar Ciclo de Regresión' : 'Registrar Nuevo Ciclo de Regresión'}
          </span>
        }
        open={isModalOpen}
        onOk={!isViewer ? () => void handleSave() : undefined}
        onCancel={() => {
          if (isSaving) return;
          resetCycleModal();
        }}
        width={800}
        centered
        confirmLoading={isSaving}
        okText={editingCycle ? 'Guardar Cambios' : 'Crear Ciclo y Comenzar'}
        cancelText="Cancelar"
        className="executive-modal"
        okButtonProps={{
          style: { display: isViewer ? 'none' : undefined },
          loading: isSaving,
        }}
        cancelButtonProps={{ disabled: isSaving }}
        mask={{ closable: !isSaving }}
        keyboard={!isSaving}
      >
        <Form
          form={form}
          layout="vertical"
          className="mt-4"
          initialValues={{ date: dayjs(), status: 'EN_PROGRESO' }}
        >
          {showCompletedOnlyNotice ? (
            <Alert
              className="mb-4 rounded-2xl"
              type="info"
              showIcon
              title="Solo se muestran funcionalidades completadas"
              description="Las sugerencias y la selección del ciclo consideran únicamente funcionalidades en estado Completed."
            />
          ) : null}

          <div className="mb-6 grid gap-3 md:grid-cols-6">
            {regressionPlanningSteps.sections.map((section, index) => {
              const isCurrent = regressionPlanningSteps.currentIndex === index;
              const isComplete = section.complete;

              return (
                <div
                  key={section.key}
                  className={`rounded-2xl border px-3 py-3 transition-all ${
                    isCurrent
                      ? 'border-qa-accent/30 bg-qa-accent-soft shadow-sm'
                      : isComplete
                        ? 'border-emerald-100 bg-emerald-50'
                        : 'border-qa-border bg-qa-bg'
                  }`}
                >
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span
                      className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${
                        isCurrent
                          ? 'bg-qa-accent-soft text-qa-primary'
                          : isComplete
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-white text-qa-secondary'
                      }`}
                    >
                      {index + 1}
                    </span>
                    <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-qa-secondary">
                      {isComplete ? 'Listo' : isCurrent ? 'Actual' : 'Pendiente'}
                    </span>
                  </div>
                  <div className="text-xs font-semibold text-qa-text">{section.label}</div>
                </div>
              );
            })}
          </div>

          <div className="space-y-5">
            <PlanningSectionCard
              step="01"
              title="Informacion general y ambiente"
              subtitle="Completa el contexto del ciclo y la base tecnica de la regresion."
            >
              <Row gutter={16}>
                <Col xs={24} sm={12} md={8}>
                  <Form.Item
                    name="cycleId"
                    label={<span className="font-semibold text-qa-secondary">ID del Ciclo</span>}
                    rules={[{ required: true }]}
                  >
                    <Input placeholder="Ej: C-49" className="h-10 rounded-lg" />
                  </Form.Item>
                </Col>
                <Col xs={24} sm={12} md={8}>
                  <Form.Item
                    name="status"
                    label={<span className="font-semibold text-qa-secondary">Estado</span>}
                    rules={[{ required: true }]}
                  >
                    <Select className="h-10 rounded-lg">
                      <Select.Option value="EN_PROGRESO">EN PROGRESO</Select.Option>
                    </Select>
                  </Form.Item>
                </Col>
                <Col xs={24} sm={12} md={8}>
                  <Form.Item
                    name="date"
                    label={<span className="font-semibold text-qa-secondary">Fecha de Inicio</span>}
                    rules={[{ required: true }]}
                  >
                    <DatePicker className="w-full h-10 rounded-lg" />
                  </Form.Item>
                </Col>
              </Row>

              <Row gutter={16}>
                <Col xs={24} sm={12}>
                  <Form.Item
                    name="sprint"
                    label={<span className="font-semibold text-qa-secondary">Sprint</span>}
                    rules={[{ required: true }]}
                  >
                    <Select
                      placeholder="Selecciona Sprint"
                      className="h-10 rounded-lg"
                      options={sprintsData.map(s => ({ label: s.name, value: s.name }))}
                    />
                  </Form.Item>
                </Col>
                <Col xs={24} sm={12}>
                  <Form.Item
                    label={
                      <span className="font-semibold text-qa-secondary">
                        Funcionalidades a Incluir
                      </span>
                    }
                  >
                    <div className="bg-qa-bg p-3 rounded-lg border border-qa-border">
                      <span className="text-qa-primary font-bold">
                        {editingCycle
                          ? selectedCycle?.executions?.length || 0
                          : selectedFunctionalityIds.length}
                      </span>{' '}
                      funcionalidades sugeridas/seleccionadas para
                      <Tag color="blue" className="m-0 ml-1">
                        Regresión
                      </Tag>
                      .
                    </div>
                  </Form.Item>
                </Col>
              </Row>

              <Row gutter={16}>
                <Col xs={24} sm={12} md={8}>
                  <Form.Item
                    name="tester"
                    label={<span className="font-semibold text-qa-secondary">Tester</span>}
                    rules={[{ required: true }]}
                  >
                    <ParticipantSelect
                      members={participantDirectoryMembers}
                      valueField="fullName"
                      multiple
                      placeholder="Selecciona uno o más testers del workspace"
                      className="h-10 rounded-lg"
                      loading={isParticipantDirectoryLoading}
                    />
                  </Form.Item>
                </Col>
                <Col xs={24} sm={12} md={8}>
                  <Form.Item
                    name="environment"
                    label={<span className="font-semibold text-qa-secondary">Environment</span>}
                    rules={[{ required: true }]}
                  >
                    <Select
                      placeholder="Selecciona Environment"
                      className="h-10 rounded-lg"
                      options={[
                        { label: Environment.TEST, value: Environment.TEST },
                        { label: Environment.LOCAL, value: Environment.LOCAL },
                        { label: Environment.PRODUCTION, value: Environment.PRODUCTION },
                      ]}
                    />
                  </Form.Item>
                </Col>
                <Col xs={24} sm={12} md={8}>
                  <Form.Item
                    name="buildVersion"
                    label={<span className="font-semibold text-qa-secondary">Build version</span>}
                  >
                    <Input placeholder="Ej: v1.2.3 (1234)" className="h-10 rounded-lg" />
                  </Form.Item>
                </Col>
              </Row>

              <Row gutter={16}>
                <Col xs={24} sm={12} md={8}>
                  <Form.Item
                    name="browser"
                    label={<span className="font-semibold text-qa-secondary">Navegador</span>}
                  >
                    <Select
                      allowClear
                      placeholder="Selecciona navegador"
                      className="h-10 rounded-lg"
                      options={browserOptions}
                    />
                  </Form.Item>
                </Col>
                <Col xs={24} sm={12} md={8}>
                  <Form.Item
                    name="deviceType"
                    label={
                      <span className="font-semibold text-qa-secondary">Tipo de dispositivo</span>
                    }
                  >
                    <Select
                      allowClear
                      placeholder="Selecciona dispositivo"
                      className="h-10 rounded-lg"
                      options={deviceTypeOptions}
                    />
                  </Form.Item>
                </Col>
                <Col xs={24} sm={12} md={8}>
                  <Form.Item
                    name="operatingSystem"
                    label={<span className="font-semibold text-qa-secondary">Sistema operativo</span>}
                  >
                    <Select
                      allowClear
                      placeholder="Selecciona sistema operativo"
                      className="h-10 rounded-lg"
                      options={operatingSystemOptions}
                    />
                  </Form.Item>
                </Col>
              </Row>

              <Row gutter={16}>
                <Col xs={24} sm={12} md={8}>
                  <Form.Item
                    name="browserVersion"
                    label={
                      <span className="font-semibold text-qa-secondary">Versión del navegador</span>
                    }
                  >
                    <Input placeholder="Ej: Chrome 122" className="h-10 rounded-lg" />
                  </Form.Item>
                </Col>
                <Col xs={24} sm={12} md={8}>
                  <Form.Item
                    name="osVersion"
                    label={
                      <span className="font-semibold text-qa-secondary">
                        Versión del sistema operativo
                      </span>
                    }
                  >
                    <Input placeholder="Ej: iOS 17" className="h-10 rounded-lg" />
                  </Form.Item>
                </Col>
                <Col xs={24} sm={12} md={8}>
                  <Form.Item
                    name="resolution"
                    label={
                      <span className="font-semibold text-qa-secondary">Resolución de pantalla</span>
                    }
                  >
                    <Input placeholder="Ej: 1920x1080" className="h-10 rounded-lg" />
                  </Form.Item>
                </Col>
              </Row>

              <Form.Item
                name="note"
                label={
                  <span className="font-semibold text-qa-secondary">Objetivo de la Regresión</span>
                }
              >
                <VoiceTextArea voiceSessionKey={`${editingCycle?.id || 'new'}:${isModalOpen}`}
                  rows={3}
                  placeholder="Ej: Asegurar estabilidad de módulos core antes de despliegue..."
                  className="rounded-lg"
                />
              </Form.Item>
            </PlanningSectionCard>

            <PlanningSectionCard
              step="02"
              title="Alcance de la prueba"
              subtitle="Revisa cobertura, modulos implicados y selecciona las funcionalidades que entran en la regresion."
            >
              <Row gutter={16} className="mb-4">
                <Col xs={24} sm={12} md={8}>
                  <div className="rounded-2xl border border-qa-border bg-qa-bg px-4 py-3">
                    <div className="text-[11px] font-bold uppercase tracking-[0.2em] text-qa-secondary">
                      Modulos relacionados
                    </div>
                    <div className="mt-2 text-2xl font-bold text-qa-text">
                      {selectedModuleCount}
                    </div>
                  </div>
                </Col>
                <Col xs={24} sm={12} md={8}>
                  <div className="rounded-2xl border border-qa-accent/30 bg-qa-accent-soft px-4 py-3">
                    <div className="text-[11px] font-bold uppercase tracking-[0.2em] text-qa-secondary">
                      Funcionalidades
                    </div>
                    <div className="mt-2 text-2xl font-bold text-qa-primary">
                      {planningScopeItems.length}
                    </div>
                  </div>
                </Col>
                <Col xs={24} sm={12} md={8}>
                  <div className="rounded-2xl border border-qa-border bg-qa-bg px-4 py-3">
                    <div className="text-[11px] font-bold uppercase tracking-[0.2em] text-qa-secondary">
                      Casos incluidos
                    </div>
                    <div className="mt-2 text-2xl font-bold text-qa-text">
                      {selectedTestCaseCount}
                    </div>
                  </div>
                </Col>
              </Row>

              {!editingCycle ? (
                <div className="mt-4">
                  <div className="mb-3 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                    <span className="text-[11px] font-bold text-qa-secondary uppercase block min-w-0">
                      Sugerencia Automatica de Funcionalidades
                    </span>
                    <Space size={8} wrap>
                      <Button
                        size="small"
                        onClick={() =>
                          setSelectedFunctionalityIds(
                            Array.from(
                              new Set([
                                ...regressionMandatoryFuncs.map(item => item.id),
                                ...regressionRecommendedFuncs.map(item => item.id),
                              ]),
                            ),
                          )
                        }
                      >
                        Aplicar sugeridas
                      </Button>
                      <Button size="small" onClick={() => setSelectedFunctionalityIds([])}>
                        Limpiar
                      </Button>
                      <Select
                        allowClear
                        size="small"
                        placeholder="Filtrar por módulo"
                        className="min-w-0 sm:min-w-[180px]"
                        value={suggestionModuleFilter}
                        onChange={value => setSuggestionModuleFilter(value)}
                        options={regressionModuleOptions}
                      />
                    </Space>
                  </div>

                  <Space orientation="vertical" size={12} className="w-full">
                    {renderSuggestionSection(
                      'Obligatorias',
                      'Core de regresión con prioridad o riesgo elevado.',
                      'bg-qa-accent-soft',
                      filterByModule(regressionMandatoryFuncs),
                    )}
                    {renderSuggestionSection(
                      'Recomendadas',
                      'Funcionalidades con cambio reciente para revisar en el ciclo.',
                      'bg-amber-50',
                      filterByModule(regressionRecommendedFuncs),
                    )}
                    {renderSuggestionSection(
                      'Opcionales',
                      'Cobertura adicional para ampliar el alcance del ciclo.',
                      'bg-qa-bg',
                      filterByModule(regressionOptionalFuncs),
                    )}
                  </Space>
                </div>
              ) : (
                <div className="mt-4">
                  <span className="text-[11px] font-bold text-qa-secondary uppercase block mb-3">
                    Vista Previa de Funcionalidades
                  </span>
                  <Space orientation="vertical" size={12} className="w-full mb-3">
                    {editingExecutionGroups.map(group => (
                      <div
                        key={`edit-module-${group.module}`}
                        className="flex flex-col gap-3 rounded-xl border border-qa-border bg-qa-bg px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <Tag color="geekblue" className="m-0">
                              {group.module}
                            </Tag>
                            <span className="text-xs text-qa-secondary">
                              {group.items.length} funcionalidades
                            </span>
                          </div>
                          <div className="mt-1 text-[11px] text-qa-secondary">
                            La asignación del módulo se puede sobrescribir por funcionalidad en la
                            tabla.
                          </div>
                        </div>
                        <Select
                          placeholder="Asignar tester al módulo"
                          className="w-full sm:w-auto sm:min-w-[240px]"
                          value={moduleAssignmentSelections[group.module]}
                          options={availableTesterOptions}
                          allowClear
                          onChange={value => handleModuleAssignmentChange(group.module, value)}
                        />
                      </div>
                    ))}
                  </Space>
                  <div className="max-h-[200px] overflow-y-auto rounded-lg border border-qa-border">
                    <Table
                      dataSource={(selectedCycle?.executions || []).map(execution => ({
                        id: execution.id,
                        module: execution.module,
                        name: execution.functionalityName,
                        assignedTesterName: execution.assignedTesterName,
                        assignedTesterEmail: execution.assignedTesterEmail,
                      }))}
                      rowKey="id"
                      pagination={false}
                      scroll={{ x: 'max-content' }}
                      size="small"
                      columns={[
                        {
                          title: 'Módulo',
                          dataIndex: 'module',
                          key: 'module',
                          render: m => <span className="text-xs font-medium">{m}</span>,
                        },
                        {
                          title: 'Funcionalidad',
                          dataIndex: 'name',
                          key: 'name',
                          render: n => <span className="text-xs text-qa-secondary">{n}</span>,
                        },
                        {
                          title: 'Tester asignado',
                          key: 'assignedTester',
                          render: (
                            _,
                            row: {
                              id: string;
                              module: string;
                              assignedTesterName?: string;
                              assignedTesterEmail?: string;
                            },
                          ) => (
                            <Select
                              placeholder={
                                moduleAssignmentSelections[row.module]
                                  ? 'Hereda del módulo'
                                  : 'Asignar tester'
                              }
                              className="min-w-[220px]"
                              value={getEffectiveAssignmentSelection(
                                row.id,
                                row.module,
                                row.assignedTesterEmail || row.assignedTesterName,
                              )}
                              options={availableTesterOptions}
                              allowClear
                              onChange={value =>
                                handleItemAssignmentChange(row.id, row.module, value)
                              }
                            />
                          ),
                        },
                      ]}
                    />
                  </div>
                </div>
              )}
            </PlanningSectionCard>

            <PlanningSectionCard
              step="03"
              title="Riesgos identificados"
              subtitle="Aterriza el riesgo que justifica la regresion antes de ejecutarla."
            >
              <Form.Item name="identifiedRisks" label="Riesgos de este ciclo">
                <Checkbox.Group
                  className="grid gap-3 md:grid-cols-2"
                  options={CYCLE_RISK_OPTIONS}
                />
              </Form.Item>
            </PlanningSectionCard>

            <PlanningSectionCard
              step="04"
              title="Criterios de salida"
              subtitle="Define la vara minima para cerrar la regresion con confianza."
            >
              <Form.Item name="exitCriteria" label="Checklist de cierre">
                <Checkbox.Group
                  className="grid gap-3 md:grid-cols-2"
                  options={CYCLE_EXIT_CRITERIA_OPTIONS}
                />
              </Form.Item>
            </PlanningSectionCard>
          </div>
        </Form>
      </Modal>

      <Modal
        title={<span className="text-lg font-bold text-qa-text">Evidencia de Ejecución</span>}
        open={evidenceModalOpen}
        onCancel={handleCloseEvidenceModal}
        closeIcon={<CloseOutlined onClick={handleCloseEvidenceModal} />}
        onOk={async () => {
          try {
            if (!selectedCycle || !currentExecution) {
              message.error('No se pudo identificar la ejecución actual');
              return;
            }
            if (isCurrentExecutionReadOnly) {
              setEvidenceModalOpen(false);
              setCurrentExecution(null);
              return;
            }
            const values = await evidenceForm.validateFields();
            const mergedExecution = mergeExecutionDraft(currentExecution);
            const evidenceHtml = String(values.evidence || '');
            const derivedEvidenceImage = extractFirstImageSrc(evidenceHtml);
            const bugDescription = stripHtmlToText(evidenceHtml);
            const evidencePayload = {
              evidence: evidenceHtml,
              evidenceImage: derivedEvidenceImage,
              bugTitle: values.bugTitle,
              bugId: values.bugId,
              bugLink: values.bugLink,
              severity: values.severity,
            };

            if (
              mergedExecution.result === TestResult.FAILED &&
              !hasMeaningfulEvidenceContent(evidenceHtml)
            ) {
              message.error('Las notas de ejecución son obligatorias para pruebas fallidas.');
              return;
            }

            if (mergedExecution.result === TestResult.FAILED && !derivedEvidenceImage?.trim()) {
              message.error(
                'Para pruebas fallidas son obligatorias las notas de ejecución, el título del bug, la severidad y una imagen pegada o subida dentro del editor.',
              );
              return;
            }

            let linkedBugId = mergedExecution.linkedBugId;
            if (mergedExecution.result === TestResult.FAILED) {
              const syncedBug = await syncBugReport({
                linkedBugId: mergedExecution.linkedBugId,
                internalBugId: values.bugId,
                title: values.bugTitle,
                description: bugDescription,
                severity: values.severity,
                bugLink: values.bugLink,
                evidenceImage: derivedEvidenceImage,
                origin: BugOrigin.REGRESSION_CYCLE,
                projectId: selectedCycle.projectId,
                functionalityId: mergedExecution.functionalityId,
                functionalityName: mergedExecution.functionalityName,
                module: mergedExecution.module,
                sprint: selectedCycle.sprint,
                cycleId: selectedCycle.cycleId,
                reportedBy: selectedCycle.tester,
                executionId: mergedExecution.id,
              });
              linkedBugId = syncedBug?.internalBugId;
              if (syncedBug) {
                void queryClient.invalidateQueries({
                  queryKey: ['bugs', selectedCycle.projectId],
                });
              }
            }

            const didSave = await updateExecution(selectedCycle.id, mergedExecution.id, {
              executionMode: mergedExecution.executionMode,
              executed: mergedExecution.executed,
              date: mergedExecution.executed
                ? mergedExecution.date || dayjs().format('YYYY-MM-DD')
                : '',
              result: mergedExecution.result,
              ...evidencePayload,
              linkedBugId,
            });
            if (!didSave) return;
            clearExecutionDraft(mergedExecution.id);
            handleCloseEvidenceModal();
            message.success('Evidencia guardada correctamente');
          } catch (error) {
            console.error('Error saving evidence:', error);
            if (isPayloadTooLargeError(error)) {
              showPayloadTooLargeMessage();
              return;
            }
            message.error('Error al guardar la evidencia. Por favor revisa los campos.');
          }
        }}
        width={600}
        centered
        okText="Guardar Evidencia"
        cancelText="Cerrar"
        footer={
          isCurrentExecutionReadOnly
            ? [
                <Button key="close" onClick={handleCloseEvidenceModal}>
                  Cerrar
                </Button>,
              ]
            : undefined
        }
      >
        <div className="space-y-4 mt-4">
          <div className="bg-qa-bg p-3 rounded-lg border border-qa-border">
            <div className="text-[11px] uppercase font-bold text-qa-secondary mb-1">Funcionalidad</div>
            <div className="font-bold text-qa-text">
              {currentExecution?.functionalityId} - {currentExecution?.functionalityName}
            </div>
          </div>

          <Form form={evidenceForm} layout="vertical">
            <Form.Item
              name="evidence"
              required={isFailureEvidenceRequired}
              label={<span className="font-semibold text-qa-secondary">Notas de Ejecución</span>}
              rules={
                isFailureEvidenceRequired
                  ? [{ required: true, message: 'Las notas de ejecución son obligatorias.' }]
                  : undefined
              }
            >
              <EvidenceRichEditorField allowAi={canUseAiByRole} enableImageEditing voiceSessionKey={`${currentExecution?.id || ""}:${evidenceModalOpen}`}
                projectId={evidenceModalOpen ? selectedCycle?.projectId || projectId : undefined}
                aiRecordId={currentExecution?.id}
                aiContext={currentExecution?.functionalityName}
                placeholder="Describe los hallazgos, errores encontrados o pasos realizados. Puedes usar emojis, pegar una captura o subir una imagen."
                disabled={isCurrentExecutionReadOnly}
              />
            </Form.Item>

            <Form.Item name="bugId" hidden>
              <Input />
            </Form.Item>

            {isFailureEvidenceRequired && (
              <>
                <Divider titlePlacement="left" className="!m-0 !mb-4">
                  <span className="text-xs font-bold text-qa-secondary uppercase tracking-widest">
                    Reporte de Bug
                  </span>
                </Divider>

                <Form.Item
                  name="bugTitle"
                  required
                  label={<span className="font-semibold text-qa-secondary">Título del bug</span>}
                  rules={[{ required: true, message: 'El título del bug es obligatorio.' }]}
                >
                  <Input
                    placeholder="Resume el error detectado"
                    className="rounded-lg"
                    disabled={isCurrentExecutionReadOnly}
                  />
                </Form.Item>

                <Form.Item
                  name="severity"
                  required
                  label={<span className="font-semibold text-qa-secondary">Severidad</span>}
                  rules={[{ required: true, message: 'La severidad es obligatoria.' }]}
                >
                  <Select
                    placeholder="Selecciona severidad"
                    className="rounded-lg"
                    disabled={isCurrentExecutionReadOnly}
                    options={Object.values(Severity).map(s => ({ label: s, value: s }))}
                  />
                </Form.Item>

                <Form.Item
                  name="bugLink"
                  label={<span className="font-semibold text-qa-secondary">Link al Bug</span>}
                >
                  <Input
                    placeholder="https://..."
                    className="rounded-lg"
                    disabled={isCurrentExecutionReadOnly}
                  />
                </Form.Item>

                <Text type="secondary" className="text-[11px] block -mt-2 mb-3">
                  Al guardar una prueba fallida, este bug también se registrará automáticamente en
                  el Historial de Bugs con estado Pendiente.
                </Text>
              </>
            )}
          </Form>
        </div>
      </Modal>
      <BugitoCompletionModal
        summary={completionSummary}
        onClose={() => setCompletionSummary(null)}
      />
    </>
  );
}
