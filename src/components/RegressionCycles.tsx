import ResultIndicatorBadge from './ResultIndicatorBadge';
import { getCycleStatusPresentation } from '../utils/cycleStatus';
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
import {
  labelDeviceType,
  labelEnvironment,
  labelExecutionMode,
  labelSeverity,
  labelTestResult,
} from '../i18n/labels';
import { datePattern, tr } from '../i18n/format';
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

const operatingSystemOptions = Object.values(OperatingSystem).map(value => ({
  label: value,
  value,
}));
const getCycleRiskOptions = () => [
  { label: tr('reports.cycles.riskDatabase'), value: 'database-changes' },
  { label: tr('reports.cycles.riskAuth'), value: 'auth-changes' },
  { label: tr('reports.cycles.riskIntegrations'), value: 'external-integrations' },
  { label: tr('reports.cycles.riskUi'), value: 'ui-ux-changes' },
  { label: tr('reports.cycles.riskApi'), value: 'api-changes' },
  { label: tr('reports.cycles.riskRegression'), value: 'high-regression-risk' },
  { label: tr('reports.cycles.riskOther'), value: 'other' },
];
const getCycleExitCriteriaOptions = () => [
  { label: tr('reports.cycles.exitAllExecuted'), value: 'all-executed' },
  { label: tr('reports.cycles.exitNoCritical'), value: 'no-critical-bugs' },
  { label: tr('reports.cycles.exitNoBlockers'), value: 'no-active-blockers' },
  { label: tr('reports.cycles.exitPassRate'), value: 'pass-rate-90' },
  { label: tr('reports.cycles.exitBugsFixed'), value: 'all-bugs-fixed' },
  { label: tr('reports.cycles.exitPoApproval'), value: 'po-approval' },
];

function EvidenceRichEditorField(props: React.ComponentProps<typeof EvidenceRichEditor>) {
  const { t } = useTranslation();
  return (
    <Suspense fallback={<div className="py-3 text-sm text-qa-secondary">{t('reports.cycles.loadingEditor')}</div>}>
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
    label: tr('reports.cycles.testersCount', { count: testers.length }),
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
  const [assignmentSelections, setAssignmentSelections] = useState<
    Record<string, string | undefined>
  >({});
  const [moduleAssignmentSelections, setModuleAssignmentSelections] = useState<
    Record<string, string | undefined>
  >({});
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

  const planningScopeItems = (selectedCycle?.executions || []).map(execution => ({
    id: execution.functionalityId,
    module: execution.module,
  }));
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
        label: t('reports.cycles.general'),
        complete: Boolean(
          watchedCycleId && watchedSprint && watchedDate && selectedTesterValues.length,
        ),
      },
      { key: 'scope', label: t('reports.cycles.stepScope'), complete: planningScopeItems.length > 0 },
      { key: 'environment', label: t('reports.cycles.stepEnvironment'), complete: Boolean(watchedEnvironment) },
      { key: 'risks', label: t('reports.cycles.stepRisks'), complete: watchedIdentifiedRisks.length > 0 },
      { key: 'criteria', label: t('reports.cycles.stepCriteria'), complete: watchedExitCriteria.length > 0 },
      { key: 'create', label: t('reports.cycles.save'), complete: false },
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
    t,
  ]);

  const resetCycleModal = () => {
    setIsModalOpen(false);
    setEditingCycle(null);
    setAssignmentSelections({});
    setModuleAssignmentSelections({});
    form.resetFields();
  };

  const goToTestExecution = () => {
    if (!projectId) return;
    navigate(`/projects/${encodeURIComponent(projectId)}/testing`);
  };

  const handleEdit = (cycle: RegressionCycle) => {
    const assignmentState = buildModuleAssignmentState(cycle.executions);
    setEditingCycle(cycle);
    setSelectedCycleId(cycle.id); // Show the detail view in the background
    setAssignmentSelections(assignmentState.itemSelections);
    setModuleAssignmentSelections(assignmentState.moduleSelections);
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
      tags.push({ label: t('reports.cycles.tagHighPriority'), color: 'gold' });
    }
    if (functionality.riskLevel === RiskLevel.HIGH) {
      tags.push({ label: t('reports.cycles.tagHighRisk'), color: 'red' });
    }
    if (isRecentlyChanged(functionality)) {
      tags.push({ label: t('reports.cycles.tagRecentChange'), color: 'green' });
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
    { text: t('reports.common.completed'), value: 'FINALIZADA' },
    { text: t('reports.common.inProgress'), value: 'EN_PROGRESO' },
  ];

  const columns: ColumnsType<RegressionCycle> = [
    {
      title: (
        <span className="text-[11px] font-bold text-qa-secondary tracking-wider uppercase">{t('reports.cycles.colCycle')}</span>
      ),
      dataIndex: 'cycleId',
      key: 'cycleId',
      filterDropdownProps: { placement: 'bottomLeft' },
      filteredValue: tableFilters.cycleId,
      filterDropdown: (props: FilterDropdownProps) => (
        <div className="w-[min(16rem,calc(100vw-3rem))] p-3" onKeyDown={event => event.stopPropagation()}>
          <Input
            autoFocus
            placeholder={t('reports.cycles.searchCycle')}
            value={(props.selectedKeys[0] as string) || ''}
            onChange={event =>
              props.setSelectedKeys(event.target.value ? [event.target.value] : [])
            }
            onPressEnter={() => props.confirm()}
            className="h-9 rounded-lg"
          />
          <div className="mt-2 flex items-center gap-2">
            <Button type="primary" size="small" onClick={() => props.confirm()}>
              {t('reports.cycles.apply')}
            </Button>
            <Button
              size="small"
              onClick={() => {
                props.clearFilters?.();
                props.confirm();
              }}
            >
              {t('reports.cycles.clear')}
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
        <span className="text-[11px] font-bold text-qa-secondary tracking-wider uppercase">{t('reports.cycles.colDate')}</span>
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
                {t('reports.cycles.apply')}
              </Button>
              <Button
                size="small"
                onClick={() => {
                  props.clearFilters?.();
                  props.confirm();
                }}
              >
                {t('reports.cycles.clear')}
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
          <span className="text-qa-text font-medium">{dayjs(date).format(datePattern('dayMonthShort'))}</span>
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
          {t('reports.cycles.colStatus')}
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
          {status === 'FINALIZADA' ? t('reports.common.completed') : t('reports.common.inProgress')}
        </Tag>
      ),
    },
    {
      title: (
        <span className="text-[11px] font-bold text-qa-secondary tracking-wider uppercase">
          {t('reports.cycles.colTotalTest')}
        </span>
      ),
      dataIndex: 'totalTests',
      key: 'totalTests',
      render: (val: number) => <Text strong>{val}</Text>,
    },
    {
      title: (
        <span className="text-[11px] font-bold text-qa-secondary tracking-wider uppercase">
          {t('reports.cycles.colPassed')}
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
          {t('reports.cycles.colFailed')}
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
          {t('reports.cycles.colPending')}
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
          {t('reports.cycles.colPassRate')}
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
          {t('reports.cycles.colActions')}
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
            {t('reports.cycles.viewDetail')}
          </Button>
          {canManageCycleConfig && !isViewer ? (
            <Button
              icon={<SettingOutlined />}
              onClick={() => handleEdit(record)}
              className="rounded-lg border-qa-border text-qa-secondary"
            >
              {t('reports.cycles.edit')}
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
              t('reports.cycles.completeManualAssignment', { name: execution.functionalityName }),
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
        message.success(t('reports.cycles.updatedOk'));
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
      message.error(t('reports.cycles.saveCycleError'));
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
        t('reports.cycles.assignedToOther'),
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
          t('reports.cycles.conflict'),
        );
        return false;
      }

      console.error('Failed to update regression execution:', error);
      message.error(t('reports.cycles.saveChangeError'));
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
      message.error(t('reports.cycles.onlyOwnerFinalize'));
      return;
    }

    if (cycle.pending > 0) {
      message.warning(t('reports.cycles.pendingCases'));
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
      message.error(t('reports.cycles.onlyAdminReopen'));
      return;
    }

    const updatedCycle: RegressionCycle = {
      ...cycle,
      status: 'EN_PROGRESO',
    };

    const savedCycle = await save(updatedCycle);
    setSelectedCycleId(savedCycle.id);
    message.success(t('reports.cycles.reopened'));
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
        t('reports.cycles.assignedToOther'),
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
        t('reports.cycles.completeFailedFields'),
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
        message.success(t('reports.cycles.executionSaved'));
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
                    {selectedCycle.status === 'FINALIZADA' ? t('reports.cycles.tagFinalized') : t('reports.cycles.tagInProgress')}
                  </Tag>
                  <span className="text-qa-secondary text-sm">
                    • {selectedCycle.sprint || t('reports.cycles.noSprint')}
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
                    <span className="font-semibold text-qa-secondary">{t('reports.cycles.labelSprint')}</span>{' '}
                    {selectedCycle.sprint || t('reports.cycles.noSprint')}
                  </Tag>
                  {(() => {
                    const testerSummary = summarizeTesterValue(selectedCycle.tester);
                    if (!testerSummary) return null;

                    return (
                      <Tooltip title={testerSummary.tooltip}>
                        <Tag className="rounded-full border-qa-border bg-qa-bg px-3 py-1 text-qa-secondary">
                          <span className="font-semibold text-qa-secondary">{t('reports.cycles.labelTester')}</span>{' '}
                          {testerSummary.label}
                        </Tag>
                      </Tooltip>
                    );
                  })()}
                  {selectedCycle.environment && (
                    <Tag className="rounded-full border-qa-border bg-qa-bg px-3 py-1 text-qa-secondary">
                      <span className="font-semibold text-qa-secondary">{t('reports.cycles.labelEnvironment')}</span>{' '}
                      {selectedCycle.environment}
                    </Tag>
                  )}
                  {selectedCycle.buildVersion && (
                    <Tag className="rounded-full border-qa-border bg-qa-bg px-3 py-1 text-qa-secondary">
                      <span className="font-semibold text-qa-secondary">{t('reports.cycles.labelBuild')}</span>{' '}
                      {selectedCycle.buildVersion}
                    </Tag>
                  )}
                  {selectedCycle.browser && (
                    <Tag className="rounded-full border-qa-border bg-qa-bg px-3 py-1 text-qa-secondary">
                      <span className="font-semibold text-qa-secondary">{t('reports.cycles.labelBrowser')}</span>{' '}
                      {selectedCycle.browser}
                    </Tag>
                  )}
                  {selectedCycle.deviceType && (
                    <Tag className="rounded-full border-qa-border bg-qa-bg px-3 py-1 text-qa-secondary">
                      <span className="font-semibold text-qa-secondary">{t('reports.cycles.labelDevice')}</span>{' '}
                      {selectedCycle.deviceType}
                    </Tag>
                  )}
                  {selectedCycle.operatingSystem && (
                    <Tag className="rounded-full border-qa-border bg-qa-bg px-3 py-1 text-qa-secondary">
                      <span className="font-semibold text-qa-secondary">{t('reports.cycles.labelOs')}</span>{' '}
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
                  {t('reports.cycles.reopenCycle')}
                </Button>
              )}
              {!isReadOnly && canManageCycleConfig && !isViewer && (
                <Button
                  icon={<SettingOutlined />}
                  onClick={() => handleEdit(selectedCycle)}
                  className="rounded-xl h-11 px-4 border-qa-border text-qa-secondary font-semibold"
                >
                  {t('reports.cycles.editInfo')}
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
                      message.error(t('reports.cycles.exportError'));
                    })
                  }
                >
                  {t('reports.cycles.exportReport')}
                </Button>
              )}
              {!isReadOnly && !isViewer && isOwner && (
                <Tooltip
                  title={
                    selectedCycle.pending > 0 ? t('reports.cycles.runAllFirst') : ''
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
                      {t('reports.cycles.finalizeCycle')}
                    </Button>
                  </span>
                </Tooltip>
              )}
              {selectedCycle.totalTests > 0 && (
                <div className="ml-2 flex items-center gap-2 rounded-2xl border border-qa-border bg-white/80 px-3 py-2">
                  <Tag color="blue" className="m-0 rounded-full px-3 py-1 font-semibold">
                    {t('reports.cycles.automatedCount', { automated: automatedExecutionsCount, total: selectedCycle.totalTests })}
                  </Tag>
                  <Tag className="m-0 rounded-full px-3 py-1 font-semibold">
                    {t('reports.cycles.manualCount', { count: manualExecutionsCount })}
                  </Tag>
                  {automationRate === 100 && (
                    <Tag color="green" className="m-0 rounded-full px-3 py-1 font-semibold">
                      {t('reports.cycles.allAutomated')}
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
                      {t('reports.cycles.totalTestsLabel')}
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
                      {t('reports.cycles.passedFem')}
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
                      {t('reports.cycles.failedFem')}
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
                      {t('reports.cycles.pendingFem')}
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
                        {t('reports.cycles.cycleRisks')}
                      </Text>
                      <div className="mt-1 text-sm text-qa-secondary">
                        {t('reports.regression.riskContext')}
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {(selectedCycle.identifiedRisks || []).length > 0 ? (
                          (selectedCycle.identifiedRisks || []).map(risk => (
                            <Tag
                              key={risk}
                              className="m-0 rounded-full border-amber-200 bg-amber-50 px-3 py-1 text-amber-700"
                            >
                              {getOptionLabel(getCycleRiskOptions(), risk)}
                            </Tag>
                          ))
                        ) : (
                          <Text type="secondary" className="text-xs">
                            {t('reports.cycles.noRisksDocumented')}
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
                        {t('reports.cycles.exitCriteria')}
                      </Text>
                      <div className="mt-1 text-sm text-qa-secondary">
                        {t('reports.cycles.exitCriteriaHint')}
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {(selectedCycle.exitCriteria || []).length > 0 ? (
                          (selectedCycle.exitCriteria || []).map(criteria => (
                            <Tag
                              key={criteria}
                              className="m-0 rounded-full border-emerald-200 bg-emerald-50 px-3 py-1 text-emerald-700"
                            >
                              {getOptionLabel(getCycleExitCriteriaOptions(), criteria)}
                            </Tag>
                          ))
                        ) : (
                          <Text type="secondary" className="text-xs">
                            {t('reports.cycles.noCriteriaDefined')}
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
                  placeholder={t('reports.cycles.searchDetail')}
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
                  {t('reports.cycles.filterAll')}
                </Button>
                <Button
                  type={detailFilter === 'FAILED' ? 'primary' : 'default'}
                  className="rounded-lg h-9"
                  onClick={() => setDetailFilter('FAILED')}
                >
                  {t('reports.cycles.filterFailed')}
                </Button>
                <Button
                  type={detailFilter === 'PENDING' ? 'primary' : 'default'}
                  className="rounded-lg h-9"
                  onClick={() => setDetailFilter('PENDING')}
                >
                  {t('reports.cycles.filterPending')}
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
                    <span className="text-[11px] font-bold text-qa-secondary uppercase">{t('reports.cycles.colModule')}</span>
                  ),
                  dataIndex: 'module',
                  key: 'module',
                  render: m => <span className="font-bold text-qa-text">{m}</span>,
                },
                {
                  title: (
                    <span className="text-[11px] font-bold text-qa-secondary uppercase">
                      {t('reports.cycles.colFunctionality')}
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
                              {t('reports.cycles.assignedTo', { name: assignmentLabel })}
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
                      {t('reports.cycles.colExecution')}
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
                          { label: labelExecutionMode(ExecutionMode.AUTOMATED, t), value: ExecutionMode.AUTOMATED },
                          { label: labelExecutionMode(ExecutionMode.MANUAL, t), value: ExecutionMode.MANUAL },
                        ]}
                      />
                    );
                  },
                },
                {
                  title: (
                    <span className="text-[11px] font-bold text-qa-secondary uppercase">
                      {t('reports.cycles.colExecuted')}
                    </span>
                  ),
                  dataIndex: 'executed',
                  key: 'executed',
                  align: 'center',
                  render: (_executed, record) => {
                    const draftRecord = mergeExecutionDraft(record);
                    const rowReadOnly = !canEditExecutionRecord(record);

                    return (
                      <ResultIndicatorBadge
                        result={draftRecord.result}
                        readOnly={rowReadOnly}
                        onClick={() =>
                          stageExecutionDraft(record.id, {
                            executed: !draftRecord.executed,
                            result: !draftRecord.executed
                              ? TestResult.PASSED
                              : TestResult.NOT_EXECUTED,
                            date: !draftRecord.executed ? dayjs().format('YYYY-MM-DD') : '',
                          })
                        }
                      />
                    );
                  },
                },
                {
                  title: (
                    <span className="text-[11px] font-bold text-qa-secondary uppercase">{t('reports.cycles.colDate')}</span>
                  ),
                  dataIndex: 'date',
                  key: 'date',
                  render: (_date, record) => {
                    const draftRecord = mergeExecutionDraft(record);

                    return (
                      <span className="text-qa-secondary">
                        {draftRecord.date ? dayjs(draftRecord.date).format(datePattern('mediumComma')) : '—'}
                      </span>
                    );
                  },
                },
                {
                  title: (
                    <span className="text-[11px] font-bold text-qa-secondary uppercase">
                      {t('reports.cycles.colResult')}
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
                                t('reports.cycles.attachEvidenceInfo'),
                              );
                            }
                          }}
                          className="w-40"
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
                      {t('reports.cycles.colEvidence')}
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
                            <EyeOutlined /> <span>{t('reports.cycles.evidenceView')}</span>
                          </div>
                        ) : rowReadOnly ? (
                          <div className="flex items-center gap-1">
                            <PlusOutlined /> <span>{t('reports.cycles.evidenceAssigned')}</span>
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
                              {draftRecord.result === TestResult.FAILED ? t('reports.cycles.evidenceRequired') : t('reports.cycles.evidenceNote')}
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  },
                },
                {
                  title: (
                    <span className="text-[11px] font-bold text-qa-secondary uppercase">{t('reports.cycles.colAction')}</span>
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
                        {t('reports.cycles.save')}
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
                {t('reports.regression.title')}
              </Title>
              <Paragraph type="secondary">
                {t('reports.regression.subtitle')}
              </Paragraph>
              <Space size={[8, 8]} wrap className="mb-2">
                <Tag color="default" className="rounded-full px-3 py-1 font-semibold">
                  {t('reports.cycles.legacyTag')}
                </Tag>
                <Tag color="blue" className="rounded-full px-3 py-1 font-semibold">
                  {t('reports.cycles.queryOnly')}
                </Tag>
              </Space>
              {activeRoleCode && !canRunTests && (
                <Space size={[8, 8]} wrap>
                  <Tag color="default" className="rounded-full px-3 py-1 font-semibold">
                    {t('reports.cycles.readOnlyTag')}
                  </Tag>
                  <Text type="secondary">
                    {t('reports.cycles.readOnlyHint')}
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
              {t('reports.cycles.goToExecution')}
            </Button>
          </div>

          <Alert
            showIcon
            type="info"
            className="rounded-2xl border-qa-accent/30 bg-qa-accent-soft/70 shadow-sm"
            title={t('reports.cycles.historyCompat')}
            description={
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <span>
                  {t('reports.regression.historyNote')}
                </span>
                {canRunTests ? (
                  <Button
                    size="small"
                    className="w-fit shrink-0 rounded-lg"
                    onClick={goToTestExecution}
                  >
                    {t('reports.cycles.createNewRun')}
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
                  {t('reports.regression.infoTitle')}
                </div>
                <div className="mt-1 text-sm text-qa-secondary">
                  {t('reports.regression.infoBody')}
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
                <span className="font-bold text-qa-text text-lg">{t('reports.regression.latest')}</span>
                <Tag
                  color={getCycleStatusPresentation(latestCycle.status).color}
                  className="rounded-full px-3 font-bold border-0"
                >
                  {latestCycle.cycleId} ({getCycleStatusPresentation(latestCycle.status).label})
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
                          {t('reports.cycles.totalTestsLabel')}
                        </Text>
                        <div className="text-3xl font-bold text-qa-text mt-1">
                          {latestCycle.totalTests}
                        </div>
                      </div>
                      <Tag
                        color="blue"
                        className="m-0 border-none bg-qa-accent-soft text-qa-primary font-bold rounded-full px-3"
                      >
                        {t('reports.cycles.totalTag')}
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
                          {t('reports.cycles.passedMasc')}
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
                          {t('reports.cycles.failedMasc')}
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
                          {t('reports.cycles.blockedMasc')}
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
                          {t('reports.cycles.approvalLabel')}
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
                <span className="text-qa-text font-bold">{t('reports.cycles.cycleHistory')}</span>
                <span className="text-xs text-qa-secondary">
                  {t('reports.cycles.nativeFiltersHint')}
                </span>
              </div>
            }
            extra={
              <Button
                onClick={clearNativeTableFilters}
                disabled={!hasActiveNativeTableFilters}
                className="rounded-lg h-9 px-4 text-qa-secondary"
              >
                {t('reports.cycles.clearTableFilters')}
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
                  t('reports.cycles.showingRecords', { from: range[0], to: range[1], total }),
              }}
              className="executive-table"
              onChange={(_, filters) => handleNativeTableChange(filters)}
            />
          </Card>
            </>
          ) : (
            <Card className="rounded-2xl border-qa-border shadow-sm">
              <div className="py-6">
                <BugitoEmpty pose="dormido" description={t('reports.regression.emptyHistory')} />
                <div className="mt-4 flex justify-center">
                  <Button
                    type="primary"
                    className="rounded-xl h-11 px-6 shadow-lg shadow-qa-primary/20"
                    onClick={goToTestExecution}
                  >
                    {t('reports.cycles.createFromExecution')}
                  </Button>
                </div>
                <div className="mt-4 text-center text-sm text-qa-secondary">
                  {t('reports.cycles.legacyHint')}
                </div>
              </div>
            </Card>
          )}
        </div>
      )}

      <Modal
        title={
          <span className="text-lg font-bold text-qa-text">
            {t('reports.regression.editTitle')}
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
        okText={t('reports.cycles.saveChanges')}
        cancelText={t('reports.common.cancel')}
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
                      {isComplete ? t('reports.cycles.stepDone') : isCurrent ? t('reports.cycles.stepCurrent') : t('reports.cycles.stepPending')}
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
              title={t('reports.cycles.generalInfoTitle')}
              subtitle={t('reports.regression.generalSubtitle')}
            >
              <Row gutter={16}>
                <Col xs={24} sm={12} md={8}>
                  <Form.Item
                    name="cycleId"
                    label={<span className="font-semibold text-qa-secondary">{t('reports.cycles.cycleIdLabel')}</span>}
                    rules={[{ required: true, message: t('reports.cycles.cycleIdRequired') }]}
                  >
                    <Input placeholder="Ej: C-49" className="h-10 rounded-lg" />
                  </Form.Item>
                </Col>
                <Col xs={24} sm={12} md={8}>
                  <Form.Item
                    name="status"
                    label={<span className="font-semibold text-qa-secondary">{t('reports.cycles.statusLabel')}</span>}
                    rules={[{ required: true, message: t('reports.cycles.statusRequired') }]}
                  >
                    <Select className="h-10 rounded-lg">
                      <Select.Option value="EN_PROGRESO">{t('reports.cycles.statusInProgressOption')}</Select.Option>
                    </Select>
                  </Form.Item>
                </Col>
                <Col xs={24} sm={12} md={8}>
                  <Form.Item
                    name="date"
                    label={<span className="font-semibold text-qa-secondary">{t('reports.cycles.startDate')}</span>}
                    rules={[{ required: true, message: t('reports.cycles.startDateRequired') }]}
                  >
                    <DatePicker className="w-full h-10 rounded-lg" />
                  </Form.Item>
                </Col>
              </Row>

              <Row gutter={16}>
                <Col xs={24} sm={12}>
                  <Form.Item
                    name="sprint"
                    label={<span className="font-semibold text-qa-secondary">{t('reports.cycles.sprintLabel')}</span>}
                    rules={[{ required: true, message: t('reports.cycles.sprintRequired') }]}
                  >
                    <Select
                      placeholder={t('reports.cycles.selectSprint')}
                      className="h-10 rounded-lg"
                      options={sprintsData.map(s => ({ label: s.name, value: s.name }))}
                    />
                  </Form.Item>
                </Col>
                <Col xs={24} sm={12}>
                  <Form.Item
                    label={
                      <span className="font-semibold text-qa-secondary">
                        {t('reports.cycles.functionalitiesToInclude')}
                      </span>
                    }
                  >
                    <div className="bg-qa-bg p-3 rounded-lg border border-qa-border">
                      <span className="text-qa-primary font-bold">
                        {selectedCycle?.executions?.length || 0}
                      </span>{' '}
                      {t('reports.cycles.suggestedFunctionalitiesFor')}
                      <Tag color="blue" className="m-0 ml-1">
                        {t('reports.regression.tagRegression')}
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
                    label={<span className="font-semibold text-qa-secondary">{t('reports.cycles.testerLabel')}</span>}
                    rules={[{ required: true, message: t('reports.cycles.testerRequired') }]}
                  >
                    <ParticipantSelect
                      members={participantDirectoryMembers}
                      valueField="fullName"
                      multiple
                      placeholder={t('reports.cycles.testersPlaceholder')}
                      className="h-10 rounded-lg"
                      loading={isParticipantDirectoryLoading}
                    />
                  </Form.Item>
                </Col>
                <Col xs={24} sm={12} md={8}>
                  <Form.Item
                    name="environment"
                    label={<span className="font-semibold text-qa-secondary">{t('reports.cycles.environmentLabel')}</span>}
                    rules={[{ required: true, message: t('reports.cycles.environmentRequired') }]}
                  >
                    <Select
                      placeholder={t('reports.cycles.selectEnvironment')}
                      className="h-10 rounded-lg"
                      options={[
                        { label: labelEnvironment(Environment.TEST, t), value: Environment.TEST },
                        { label: labelEnvironment(Environment.LOCAL, t), value: Environment.LOCAL },
                        { label: labelEnvironment(Environment.PRODUCTION, t), value: Environment.PRODUCTION },
                      ]}
                    />
                  </Form.Item>
                </Col>
                <Col xs={24} sm={12} md={8}>
                  <Form.Item
                    name="buildVersion"
                    label={<span className="font-semibold text-qa-secondary">{t('reports.cycles.buildVersion')}</span>}
                  >
                    <Input placeholder={t('reports.cycles.buildVersionPlaceholder')} className="h-10 rounded-lg" />
                  </Form.Item>
                </Col>
              </Row>

              <Row gutter={16}>
                <Col xs={24} sm={12} md={8}>
                  <Form.Item
                    name="browser"
                    label={<span className="font-semibold text-qa-secondary">{t('reports.cycles.browser')}</span>}
                  >
                    <Select
                      allowClear
                      placeholder={t('reports.cycles.selectBrowser')}
                      className="h-10 rounded-lg"
                      options={browserOptions}
                    />
                  </Form.Item>
                </Col>
                <Col xs={24} sm={12} md={8}>
                  <Form.Item
                    name="deviceType"
                    label={
                      <span className="font-semibold text-qa-secondary">{t('reports.cycles.deviceType')}</span>
                    }
                  >
                    <Select
                      allowClear
                      placeholder={t('reports.cycles.selectDevice')}
                      className="h-10 rounded-lg"
                      options={Object.values(DeviceType).map(value => ({ label: labelDeviceType(value, t), value }))}
                    />
                  </Form.Item>
                </Col>
                <Col xs={24} sm={12} md={8}>
                  <Form.Item
                    name="operatingSystem"
                    label={<span className="font-semibold text-qa-secondary">{t('reports.cycles.operatingSystem')}</span>}
                  >
                    <Select
                      allowClear
                      placeholder={t('reports.cycles.selectOs')}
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
                      <span className="font-semibold text-qa-secondary">{t('reports.cycles.browserVersion')}</span>
                    }
                  >
                    <Input placeholder={t('reports.cycles.browserVersionPlaceholder')} className="h-10 rounded-lg" />
                  </Form.Item>
                </Col>
                <Col xs={24} sm={12} md={8}>
                  <Form.Item
                    name="osVersion"
                    label={
                      <span className="font-semibold text-qa-secondary">
                        {t('reports.cycles.osVersion')}
                      </span>
                    }
                  >
                    <Input placeholder={t('reports.cycles.osVersionPlaceholder')} className="h-10 rounded-lg" />
                  </Form.Item>
                </Col>
                <Col xs={24} sm={12} md={8}>
                  <Form.Item
                    name="resolution"
                    label={
                      <span className="font-semibold text-qa-secondary">{t('reports.cycles.resolution')}</span>
                    }
                  >
                    <Input placeholder={t('reports.cycles.resolutionPlaceholder')} className="h-10 rounded-lg" />
                  </Form.Item>
                </Col>
              </Row>

              <Form.Item
                name="note"
                label={
                  <span className="font-semibold text-qa-secondary">{t('reports.regression.objective')}</span>
                }
              >
                <VoiceTextArea voiceSessionKey={`${editingCycle?.id || 'new'}:${isModalOpen}`}
                  rows={3}
                  placeholder={t('reports.regression.objectivePlaceholder')}
                  className="rounded-lg"
                />
              </Form.Item>
            </PlanningSectionCard>

            <PlanningSectionCard
              step="02"
              title={t('reports.cycles.scopeTitle')}
              subtitle={t('reports.regression.scopeSubtitle')}
            >
              <Row gutter={16} className="mb-4">
                <Col xs={24} sm={12} md={8}>
                  <div className="rounded-2xl border border-qa-border bg-qa-bg px-4 py-3">
                    <div className="text-[11px] font-bold uppercase tracking-[0.2em] text-qa-secondary">
                      {t('reports.cycles.relatedModules')}
                    </div>
                    <div className="mt-2 text-2xl font-bold text-qa-text">
                      {selectedModuleCount}
                    </div>
                  </div>
                </Col>
                <Col xs={24} sm={12} md={8}>
                  <div className="rounded-2xl border border-qa-accent/30 bg-qa-accent-soft px-4 py-3">
                    <div className="text-[11px] font-bold uppercase tracking-[0.2em] text-qa-secondary">
                      {t('reports.cycles.functionalitiesLabel')}
                    </div>
                    <div className="mt-2 text-2xl font-bold text-qa-primary">
                      {planningScopeItems.length}
                    </div>
                  </div>
                </Col>
                <Col xs={24} sm={12} md={8}>
                  <div className="rounded-2xl border border-qa-border bg-qa-bg px-4 py-3">
                    <div className="text-[11px] font-bold uppercase tracking-[0.2em] text-qa-secondary">
                      {t('reports.cycles.casesIncluded')}
                    </div>
                    <div className="mt-2 text-2xl font-bold text-qa-text">
                      {selectedTestCaseCount}
                    </div>
                  </div>
                </Col>
              </Row>

              <div className="mt-4">
                <span className="text-[11px] font-bold text-qa-secondary uppercase block mb-3">
                  {t('reports.cycles.functionalitiesPreview')}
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
                            {t('reports.cycles.functionalitiesCount', { count: group.items.length })}
                          </span>
                        </div>
                        <div className="mt-1 text-[11px] text-qa-secondary">
                          {t('reports.cycles.moduleAssignmentHint')}
                        </div>
                      </div>
                      <Select
                        placeholder={t('reports.cycles.assignTesterToModule')}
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
                        title: t('reports.cycles.moduleCol'),
                        dataIndex: 'module',
                        key: 'module',
                        render: m => <span className="text-xs font-medium">{m}</span>,
                      },
                      {
                        title: t('reports.cycles.functionalityCol'),
                        dataIndex: 'name',
                        key: 'name',
                        render: n => <span className="text-xs text-qa-secondary">{n}</span>,
                      },
                      {
                        title: t('reports.cycles.assignedTesterCol'),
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
                                ? t('reports.cycles.inheritsFromModule')
                                : t('reports.cycles.assignTester')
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
            </PlanningSectionCard>

            <PlanningSectionCard
              step="03"
              title={t('reports.cycles.risksIdentified')}
              subtitle={t('reports.regression.risksSubtitle')}
            >
              <Form.Item name="identifiedRisks" label={t('reports.cycles.risksOfCycle')}>
                <Checkbox.Group
                  className="grid gap-3 md:grid-cols-2"
                  options={getCycleRiskOptions()}
                />
              </Form.Item>
            </PlanningSectionCard>

            <PlanningSectionCard
              step="04"
              title={t('reports.cycles.exitCriteria')}
              subtitle={t('reports.regression.criteriaSubtitle')}
            >
              <Form.Item name="exitCriteria" label={t('reports.cycles.closingChecklist')}>
                <Checkbox.Group
                  className="grid gap-3 md:grid-cols-2"
                  options={getCycleExitCriteriaOptions()}
                />
              </Form.Item>
            </PlanningSectionCard>
          </div>
        </Form>
      </Modal>

      <Modal
        title={<span className="text-lg font-bold text-qa-text">{t('reports.cycles.evidenceModalTitle')}</span>}
        open={evidenceModalOpen}
        onCancel={handleCloseEvidenceModal}
        closeIcon={<CloseOutlined onClick={handleCloseEvidenceModal} />}
        onOk={async () => {
          try {
            if (!selectedCycle || !currentExecution) {
              message.error(t('reports.cycles.cannotIdentifyRun'));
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
              message.error(t('reports.cycles.failedNotesRequired'));
              return;
            }

            if (mergedExecution.result === TestResult.FAILED && !derivedEvidenceImage?.trim()) {
              message.error(
                t('reports.cycles.failedAllRequired'),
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
            message.success(t('reports.cycles.evidenceSaved'));
          } catch (error) {
            console.error('Error saving evidence:', error);
            if (isPayloadTooLargeError(error)) {
              showPayloadTooLargeMessage();
              return;
            }
            message.error(t('reports.cycles.evidenceSaveError'));
          }
        }}
        width={600}
        centered
        okText={t('reports.cycles.saveEvidence')}
        cancelText={t('reports.cycles.close')}
        footer={
          isCurrentExecutionReadOnly
            ? [
                <Button key="close" onClick={handleCloseEvidenceModal}>
                  {t('reports.cycles.close')}
                </Button>,
              ]
            : undefined
        }
      >
        <div className="space-y-4 mt-4">
          <div className="bg-qa-bg p-3 rounded-lg border border-qa-border">
            <div className="text-[11px] uppercase font-bold text-qa-secondary mb-1">{t('reports.cycles.functionalityCol')}</div>
            <div className="font-bold text-qa-text">
              {currentExecution?.functionalityId} - {currentExecution?.functionalityName}
            </div>
          </div>

          <Form form={evidenceForm} layout="vertical">
            <Form.Item
              name="evidence"
              required={isFailureEvidenceRequired}
              label={<span className="font-semibold text-qa-secondary">{t('reports.cycles.executionNotes')}</span>}
              rules={
                isFailureEvidenceRequired
                  ? [{ required: true, message: t('reports.cycles.notesRequired') }]
                  : undefined
              }
            >
              <EvidenceRichEditorField allowAi={canUseAiByRole} enableImageEditing voiceSessionKey={`${currentExecution?.id || ""}:${evidenceModalOpen}`}
                projectId={evidenceModalOpen ? selectedCycle?.projectId || projectId : undefined}
                aiRecordId={currentExecution?.id}
                aiContext={currentExecution?.functionalityName}
                placeholder={t('reports.cycles.evidenceEditorPlaceholder')}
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
                    {t('reports.cycles.bugReport')}
                  </span>
                </Divider>

                <Form.Item
                  name="bugTitle"
                  required
                  label={<span className="font-semibold text-qa-secondary">{t('reports.cycles.bugTitle')}</span>}
                  rules={[{ required: true, message: t('reports.cycles.bugTitleRequired') }]}
                >
                  <Input
                    placeholder={t('reports.cycles.bugTitlePlaceholder')}
                    className="rounded-lg"
                    disabled={isCurrentExecutionReadOnly}
                  />
                </Form.Item>

                <Form.Item
                  name="severity"
                  required
                  label={<span className="font-semibold text-qa-secondary">{t('reports.cycles.severity')}</span>}
                  rules={[{ required: true, message: t('reports.cycles.severityRequired') }]}
                >
                  <Select
                    placeholder={t('reports.cycles.selectSeverity')}
                    className="rounded-lg"
                    disabled={isCurrentExecutionReadOnly}
                    options={Object.values(Severity).map(s => ({ label: labelSeverity(s, t), value: s }))}
                  />
                </Form.Item>

                <Form.Item
                  name="bugLink"
                  label={<span className="font-semibold text-qa-secondary">{t('reports.cycles.bugLink')}</span>}
                >
                  <Input
                    placeholder="https://..."
                    className="rounded-lg"
                    disabled={isCurrentExecutionReadOnly}
                  />
                </Form.Item>

                <Text type="secondary" className="text-[11px] block -mt-2 mb-3">
                  {t('reports.cycles.bugSyncedNote')}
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
