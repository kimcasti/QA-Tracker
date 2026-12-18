import React from 'react';
import { reportHasAutomatedCoverage, reportIdentityMap } from '../utils/reportAutomationMetrics';
import { useLocation } from 'react-router-dom';
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Col,
  Drawer,
  Dropdown,
  Grid,
  Input,
  Modal,
  Popover,
  Progress,
  Radio,
  Row,
  Select,
  Spin,
  Table,
  Tabs,
  Tooltip,
  Typography,
  message,
  List,
} from 'antd';
import {
  CommentOutlined,
  DownloadOutlined,
  EditOutlined,
  FileSearchOutlined,
  InfoCircleOutlined,
  MenuOutlined,
  MinusOutlined,
  PlusOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons';
import {
  Building2,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  ChevronsUp,
  Clock3,
  Flame,
  Info,
  RefreshCw,
  Settings2,
  Star,
  TriangleAlert,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { ColumnsType } from 'antd/es/table';
import type { ExpandableConfig, FilterValue } from 'antd/es/table/interface';
import type { MenuProps } from 'antd';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useFunctionalities } from '../modules/functionalities/hooks/useFunctionalities';
import { useTestCases } from '../modules/test-cases/hooks/useTestCases';
import { planFunctionalityOrder } from '../utils/functionalityOrder';
import { countSelectedOutsideFilter, formatSelectionSummary } from '../utils/selectionScope';
import {
  buildCandidateAnalysisConfirmation,
  decideCandidateAnalysisAction,
} from '../utils/qaStrategyAiAction';
import { manualCasesForFunctionalities } from '../modules/test-cases/utils/automationCandidates';
import { AutomationCandidatePicker } from '../modules/test-cases/components/AutomationCandidatePicker';
import { ExportAutomationReferencesButton } from '../modules/test-cases/components/ExportAutomationReferencesButton';
import { useWorkspaceAccess } from '../modules/workspace/hooks/useWorkspaceAccess';
import ProjectCommentsDrawer from '../modules/project-comments/components/ProjectCommentsDrawer';
import { useProjectComments } from '../modules/project-comments/hooks/useProjectComments';
import {
  AutomationResultStatus,
  AutomationStatus,
  Functionality,
  FUNCTIONALITY_DEVELOPMENT_STATUSES,
  ImpactLevel,
  Priority,
  ProbabilityLevel,
  RiskLevel,
  TestCase,
  TestStatus,
  deriveAutomationStatus,
  isAutomatedCoverageStatus,
} from '../types';
import type {
  QaStrategyCandidateAnalysisResult,
  QaStrategyCandidateCategory,
  QaStrategyCandidateInput,
  QaStrategyCandidatePriority,
  QaStrategyCandidateRecommendation,
  QaStrategyCandidateTool,
} from '../services/geminiService';
import {
  labelImpact,
  labelPriority,
  labelProbability,
  labelRisk,
  labelTestStatus,
} from '../i18n/labels';
import { calculateRiskLevel } from '../modules/functionalities/utils/riskMatrix';
import { runTrackedExport } from '../modules/plans/services/planAccessService';
import { useMediaQuery } from '../hooks/useMediaQuery';

const { Title, Text, Paragraph } = Typography;
const { useBreakpoint } = Grid;
const TestCaseManagement = React.lazy(() => import('./TestCaseManagement'));
const CatalogComparisonDrawer = React.lazy(() => import('../modules/automation/components/CatalogComparisonDrawer'));
const INFO_TOOLTIP_OVERLAY_STYLE = { maxWidth: 320 };
const INFO_TOOLTIP_INNER_STYLE: React.CSSProperties = {
  whiteSpace: 'normal',
  lineHeight: 1.45,
};
const COVERAGE_CHART_COLORS = ['#f59e0b', '#7c3aed', '#f97316', '#cbd5e1'];
const PRIORITY_CHART_COLORS = ['#ef4444', '#f97316', '#0ea5e9', '#94a3b8'];
const PLANNING_TABLE_COLUMN_STORAGE_KEY = 'qa-planning-table-visible-columns-v2';
const PLANNING_TABLE_COLUMN_ORDER = [
  'name',
  'cases',
  'priority',
  'riskLevel',
  'coverage',
  'status',
  'module',
  'id',
  'impactLevel',
  'probabilityLevel',
] as const;
const DEFAULT_VISIBLE_COLUMN_KEYS = [
  'name',
  'cases',
  'priority',
  'riskLevel',
  'coverage',
  'status',
] as const satisfies readonly (typeof PLANNING_TABLE_COLUMN_ORDER)[number][];

type PlanningColumnKey = (typeof PLANNING_TABLE_COLUMN_ORDER)[number];

type MetricCardProps = {
  label: string;
  value: number;
  valueClassName: string;
};

type RecommendationKey =
  | 'critical_outside_smoke'
  | 'high_risk_without_cases'
  | 'high_priority_without_regression'
  | 'without_coverage'
  | 'recent_changes'
  | 'automation_candidates'
  | 'with_automated_cases';

type RecommendationCardProps = {
  active: boolean;
  count: number;
  description: string;
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  outlineClassName: string;
  toneClassName: string;
};


type PlanningColumnOption = {
  key: PlanningColumnKey;
  label: string;
};

type ChipSelectOption<TValue extends string> = {
  label: React.ReactNode;
  value: TValue;
};

type PlanningTableFilters = {
  module: React.Key[] | null;
  coverage: React.Key[] | null;
  riskLevel: React.Key[] | null;
  priority: React.Key[] | null;
  status: React.Key[] | null;
};

type BulkEditDraft = {
  markAutomationCandidates?: boolean;
  priority?: Priority;
  status?: TestStatus;
  isCore?: boolean;
  isSmoke?: boolean;
  isRegression?: boolean;
};

type DetailEditDraft = {
  priority: Priority;
  impactLevel: ImpactLevel;
  probabilityLevel: ProbabilityLevel;
  isCore: boolean;
  isSmoke: boolean;
  isRegression: boolean;
  status: TestStatus;
  sprint: string;
  markRecentChange: boolean;
};

type AiRecommendationFilter = 'all' | QaStrategyCandidateCategory;
type AiMetricFilter = 'all' | 'actionable' | 'high_priority' | 'covered' | 'coverage_suggested';

const INITIAL_TABLE_FILTERS: PlanningTableFilters = {
  module: null,
  coverage: null,
  riskLevel: null,
  priority: null,
  status: null,
};

const INITIAL_BULK_EDIT_DRAFT: BulkEditDraft = {
  priority: undefined,
  status: undefined,
  isCore: undefined,
  isSmoke: undefined,
  isRegression: undefined,
};

const PLANNING_TABLE_COLUMN_OPTIONS: PlanningColumnOption[] = [
  { key: 'id', label: 'ID' },
  { key: 'module', label: 'Módulo' },
  { key: 'name', label: 'Funcionalidad' },
  { key: 'cases', label: 'Casos' },
  { key: 'priority', label: 'Prioridad' },
  { key: 'impactLevel', label: 'Impacto' },
  { key: 'probabilityLevel', label: 'Probabilidad' },
  { key: 'riskLevel', label: 'Riesgo' },
  { key: 'coverage', label: 'Cobertura' },
  { key: 'status', label: 'Estado de desarrollo' },
];

const RISK_BADGE_CLASSNAMES: Record<RiskLevel, string> = {
  [RiskLevel.HIGH]: 'border-red-200 bg-red-50 text-red-700',
  [RiskLevel.MEDIUM]: 'border-amber-200 bg-amber-50 text-amber-700',
  [RiskLevel.LOW]: 'border-emerald-200 bg-emerald-50 text-emerald-700',
};

const RISK_DOT_CLASSNAMES: Record<RiskLevel, string> = {
  [RiskLevel.HIGH]: 'bg-gradient-to-br from-rose-300 to-red-600',
  [RiskLevel.MEDIUM]: 'bg-gradient-to-br from-amber-200 to-yellow-500',
  [RiskLevel.LOW]: 'bg-gradient-to-br from-emerald-300 to-green-500',
};

const PRIORITY_BADGE_CLASSNAMES: Record<Priority, string> = {
  [Priority.CRITICAL]: 'border-red-200 bg-red-50 text-red-700',
  [Priority.HIGH]: 'border-orange-200 bg-orange-50 text-orange-700',
  [Priority.MEDIUM]: 'border-qa-accent/30 bg-qa-accent-soft text-qa-primary',
  [Priority.LOW]: 'border-qa-border bg-qa-bg text-qa-secondary',
};

function getAutomationStatusBadgeClassName(status: AutomationStatus) {
  switch (status) {
    case AutomationStatus.AUTOMATED:
      return 'border-emerald-200 bg-emerald-50 text-emerald-700';
    case AutomationStatus.CANDIDATE:
      return 'border-amber-200 bg-amber-50 text-amber-700';
    case AutomationStatus.OBSOLETE:
      return 'border-rose-200 bg-rose-50 text-rose-700';
    case AutomationStatus.NOT_AUTOMATED:
    default:
      return 'border-qa-border bg-qa-bg text-qa-secondary';
  }
}

function getAutomationResultBadgeClassName(status?: AutomationResultStatus) {
  switch (status) {
    case AutomationResultStatus.PASSED:
      return 'border-emerald-200 bg-emerald-50 text-emerald-700';
    case AutomationResultStatus.FAILED:
      return 'border-rose-200 bg-rose-50 text-rose-700';
    case AutomationResultStatus.SKIPPED:
      return 'border-amber-200 bg-amber-50 text-amber-700';
    case AutomationResultStatus.UNKNOWN:
    default:
      return 'border-qa-border bg-qa-bg text-qa-secondary';
  }
}

function getQaStrategyRecommendationLabel(category: QaStrategyCandidateCategory) {
  switch (category) {
    case 'ui_automation':
      return 'UI';
    case 'api_postman':
      return 'Postman';
    case 'performance_k6':
      return 'k6';
    case 'already_covered':
      return 'Ya cubierta';
    case 'not_recommended':
    default:
      return 'No prioritaria';
  }
}

function getQaStrategyRecommendationBadgeClassName(category: QaStrategyCandidateCategory) {
  switch (category) {
    case 'ui_automation':
      return 'border-qa-accent/30 bg-qa-accent-soft text-qa-primary';
    case 'api_postman':
      return 'border-emerald-200 bg-emerald-50 text-emerald-700';
    case 'performance_k6':
      return 'border-violet-200 bg-violet-50 text-violet-700';
    case 'already_covered':
      return 'border-qa-border bg-qa-bg text-qa-text';
    case 'not_recommended':
    default:
      return 'border-amber-200 bg-amber-50 text-amber-700';
  }
}

function getQaStrategyPriorityBadgeClassName(priority: QaStrategyCandidatePriority) {
  switch (priority) {
    case 'high':
      return 'border-red-200 bg-red-50 text-red-700';
    case 'medium':
      return 'border-amber-200 bg-amber-50 text-amber-700';
    case 'low':
    default:
      return 'border-qa-border bg-qa-bg text-qa-secondary';
  }
}

function getQaStrategyPriorityLabel(priority: QaStrategyCandidatePriority) {
  switch (priority) {
    case 'high':
      return 'Alta';
    case 'medium':
      return 'Media';
    case 'low':
    default:
      return 'Baja';
  }
}

function getQaStrategyToolLabel(tool: QaStrategyCandidateTool) {
  switch (tool) {
    case 'playwright':
      return 'Playwright';
    case 'postman':
      return 'Postman';
    case 'k6':
      return 'k6';
    case 'none':
    default:
      return 'Cobertura existente';
  }
}

function truncateText(value: string, maxLength: number) {
  const normalized = value.replace(/\s+/g, ' ').trim();
  if (normalized.length <= maxLength) {
    return normalized;
  }

  return `${normalized.slice(0, maxLength - 1)}...`;
}

const PRIORITY_TEXT_CLASSNAMES: Record<Priority, string> = {
  [Priority.CRITICAL]: 'text-red-700',
  [Priority.HIGH]: 'text-orange-700',
  [Priority.MEDIUM]: 'text-qa-primary',
  [Priority.LOW]: 'text-qa-secondary',
};

const IMPACT_BADGE_CLASSNAMES: Record<ImpactLevel, string> = {
  [ImpactLevel.HIGH]: 'border-red-200 bg-red-50 text-red-700',
  [ImpactLevel.MEDIUM]: 'border-amber-200 bg-amber-50 text-amber-700',
  [ImpactLevel.LOW]: 'border-emerald-200 bg-emerald-50 text-emerald-700',
};

const PROBABILITY_BADGE_CLASSNAMES: Record<ProbabilityLevel, string> = {
  [ProbabilityLevel.HIGH]: 'border-red-200 bg-red-50 text-red-700',
  [ProbabilityLevel.MEDIUM]: 'border-amber-200 bg-amber-50 text-amber-700',
  [ProbabilityLevel.LOW]: 'border-emerald-200 bg-emerald-50 text-emerald-700',
};

const STATUS_CHIP_CLASSNAMES: Partial<Record<TestStatus, string>> = {
  [TestStatus.BACKLOG]: 'border-qa-border bg-qa-bg text-qa-secondary',
  [TestStatus.IN_PROGRESS]: 'border-qa-accent/30 bg-qa-accent-soft text-qa-primary',
  [TestStatus.COMPLETED]: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  [TestStatus.MVP]: 'border-amber-200 bg-amber-50 text-amber-700',
  [TestStatus.FAILED]: 'border-qa-accent/30 bg-qa-accent-soft text-qa-primary',
};

const STATUS_BADGE_CONFIG: Partial<Record<TestStatus, { bg: string; text: string; dot: string }>> =
  {
    [TestStatus.BACKLOG]: { bg: 'bg-qa-bg', text: 'text-qa-secondary', dot: 'bg-qa-secondary' },
    [TestStatus.IN_PROGRESS]: { bg: 'bg-qa-accent-soft', text: 'text-qa-primary', dot: 'bg-qa-primary' },
    [TestStatus.COMPLETED]: {
      bg: 'bg-emerald-100',
      text: 'text-emerald-700',
      dot: 'bg-emerald-500',
    },
    [TestStatus.MVP]: { bg: 'bg-amber-100', text: 'text-amber-700', dot: 'bg-amber-500' },
    [TestStatus.FAILED]: { bg: 'bg-qa-accent-soft', text: 'text-qa-primary', dot: 'bg-qa-primary' },
  };

const FALLBACK_STATUS_BADGE_CONFIG = {
  bg: 'bg-qa-bg',
  text: 'text-qa-secondary',
  dot: 'bg-qa-secondary',
};

const MOJIBAKE_PATTERN = /Ãƒ.|Ã‚/g;

function repairMojibakeText(text: string) {
  if (!MOJIBAKE_PATTERN.test(text)) {
    return text;
  }

  let normalizedText = text;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const decodedText = new TextDecoder('utf-8').decode(
        Uint8Array.from(normalizedText, character => character.charCodeAt(0)),
      );

      if (decodedText === normalizedText) {
        break;
      }

      normalizedText = decodedText;
      if (!MOJIBAKE_PATTERN.test(normalizedText)) {
        break;
      }
    } catch {
      break;
    }
  }

  return normalizedText;
}

function getRiskImpactText(risk: RiskLevel) {
  switch (risk) {
    case RiskLevel.HIGH:
      return 'Alto: resalta brechas sin cobertura y aumenta la atención en planificación.';
    case RiskLevel.MEDIUM:
      return 'Medio: mantiene seguimiento regular dentro del alcance QA.';
    case RiskLevel.LOW:
      return 'Bajo: menor urgencia funcional, pero sigue visible en el inventario.';
    default:
      return '';
  }
}

function getImpactLevelText(impact: ImpactLevel) {
  switch (impact) {
    case ImpactLevel.HIGH:
      return 'Alto: si falla, el impacto en negocio o usuarios es significativo.';
    case ImpactLevel.MEDIUM:
      return 'Medio: afecta el flujo, pero existe contención operativa.';
    case ImpactLevel.LOW:
      return 'Bajo: el daño esperado es acotado.';
    default:
      return '';
  }
}

function getProbabilityImpactText(probability: ProbabilityLevel) {
  switch (probability) {
    case ProbabilityLevel.HIGH:
      return 'Alta: es más probable que falle por complejidad o cambios recientes.';
    case ProbabilityLevel.MEDIUM:
      return 'Media: requiere seguimiento normal.';
    case ProbabilityLevel.LOW:
      return 'Baja: se espera estabilidad relativa.';
    default:
      return '';
  }
}

function getPriorityImpactText(priority: Priority) {
  switch (priority) {
    case Priority.CRITICAL:
      return 'Crítico: se prioriza en regresión y ejecución.';
    case Priority.HIGH:
      return 'Alto: gana peso para regresión y seguimiento de salida.';
    case Priority.MEDIUM:
      return 'Medio: seguimiento normal dentro del flujo QA.';
    case Priority.LOW:
      return 'Bajo: menor urgencia frente a otras funcionalidades.';
    default:
      return '';
  }
}

function getCoverageImpactText(type: 'isCore' | 'isRegression' | 'isSmoke') {
  switch (type) {
    case 'isCore':
      return 'Core business: funcionalidad base o crítica para validar los flujos esenciales.';
    case 'isRegression':
      return 'Regresión: se incluye dentro del alcance de validaciones de regresión.';
    case 'isSmoke':
      return 'Smoke: entra en la revisión rápida inicial para comprobar estabilidad básica.';
    default:
      return '';
  }
}

function MetricCard({ label, value, valueClassName }: MetricCardProps) {
  return (
    <Col xs={12} sm={12} lg={4}>
      <Card className="h-full rounded-2xl border-qa-border shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
        <Text type="secondary" className="break-words text-xs font-semibold uppercase tracking-wider">
          {label}
        </Text>
        <div className={`mt-2 text-3xl font-bold ${valueClassName}`}>{value}</div>
      </Card>
    </Col>
  );
}

function RecommendationCard({
  active,
  count,
  description,
  icon,
  label,
  onClick,
  outlineClassName,
  toneClassName,
}: RecommendationCardProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`h-full w-full cursor-pointer rounded-2xl border px-4 py-4 text-left transition duration-200 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-qa-primary focus-visible:ring-offset-2 motion-safe:hover:-translate-y-0.5 ${
        active
          ? 'border-qa-accent bg-qa-accent-soft ring-1 ring-qa-accent/30 shadow-[0_10px_28px_rgba(14,116,144,0.10)]'
          : 'border-qa-border bg-white hover:border-qa-accent/30 hover:bg-qa-accent-soft/50'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex items-start gap-2.5">
          <span
            className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${outlineClassName}`}
          >
            {icon}
          </span>
          <div className="min-w-0">
            <div className="text-sm font-semibold leading-5 text-qa-text">{label}</div>
            <div className="mt-1 line-clamp-2 text-xs leading-5 text-qa-secondary">{description}</div>
          </div>
        </div>
        <div className={`rounded-full px-2.5 py-1 text-xs font-bold ${toneClassName}`}>{count}</div>
      </div>
    </button>
  );
}

function InlineChipSelect<TValue extends string>({
  value,
  options,
  disabled,
  chipClassName,
  onSelect,
  getDescription,
}: {
  value: TValue;
  options: ChipSelectOption<TValue>[];
  disabled?: boolean;
  chipClassName: string;
  onSelect: (value: TValue) => void;
  getDescription: (value: TValue) => string;
}) {
  const selectedOption = options.find(option => option.value === value) || options[0];

  const items: NonNullable<MenuProps['items']> = options.map(option => ({
    key: option.value,
    label: (
      <div className="py-0.5 pr-2">
        <div className="text-xs font-semibold text-qa-text">{option.label}</div>
        <div className="mt-1 whitespace-normal text-[11px] leading-4 text-qa-secondary">
          {getDescription(option.value)}
        </div>
      </div>
    ),
  }));

  return (
    <Dropdown
      trigger={disabled ? [] : ['click']}
      placement="bottomLeft"
      menu={{
        items,
        selectable: true,
        selectedKeys: [value],
        onClick: ({ key }) => onSelect(key as TValue),
      }}
      classNames={{ root: '[&_.ant-dropdown-menu]:rounded-2xl [&_.ant-dropdown-menu]:p-1 [&_.ant-dropdown-menu-item]:rounded-xl [&_.ant-dropdown-menu-item]:px-3 [&_.ant-dropdown-menu-item]:py-2' }}
    >
      <button
        type="button"
        disabled={disabled}
        className={`relative inline-flex h-6 w-full min-w-0 items-center justify-center gap-1 rounded-full border px-3 pr-7 text-[11px] font-semibold leading-none transition ${chipClassName} ${
          disabled ? 'cursor-not-allowed opacity-70' : 'hover:brightness-95'
        }`}
      >
        <span className="truncate">{selectedOption?.label}</span>
        <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 opacity-60">
          <ChevronDown size={12} strokeWidth={2} />
        </span>
      </button>
    </Dropdown>
  );
}

function getPlanningMetrics(functionalities: Functionality[]) {
  return {
    total: functionalities.length,
    withoutCoverage: functionalities.filter(
      item => !item.isCore && !item.isRegression && !item.isSmoke,
    ).length,
    smoke: functionalities.filter(item => item.isSmoke).length,
    regression: functionalities.filter(item => item.isRegression).length,
    highRisk: functionalities.filter(item => item.riskLevel === RiskLevel.HIGH).length,
    highPriority: functionalities.filter(
      item => item.priority === Priority.CRITICAL || item.priority === Priority.HIGH,
    ).length,
  };
}

function getStableFunctionalitySortOrder(functionality: Pick<Functionality, 'sortOrder'>) {
  return typeof functionality.sortOrder === 'number' && Number.isFinite(functionality.sortOrder)
    ? functionality.sortOrder
    : Number.MAX_SAFE_INTEGER;
}

function matchesCoverageFilter(
  record: Functionality,
  value: string,
  automatedCaseCountByFunctionality?: Map<string, number>,
) {
  const automatedCount = automatedCaseCountByFunctionality?.get(record.id) || 0;

  switch (value) {
    case 'core':
      return Boolean(record.isCore);
    case 'regression':
      return Boolean(record.isRegression);
    case 'smoke':
      return Boolean(record.isSmoke);
    case 'with-automation':
      return automatedCount > 0;
    case 'without-automation':
      return automatedCount === 0;
    case 'without-coverage':
      return !record.isCore && !record.isRegression && !record.isSmoke;
    default:
      return false;
  }
}

function matchesTableFilters(
  record: Functionality,
  filters: PlanningTableFilters,
  automatedCaseCountByFunctionality?: Map<string, number>,
) {
  if (filters.module?.length && !filters.module.some(value => record.module === String(value))) {
    return false;
  }

  if (
    filters.coverage?.length &&
    !filters.coverage.some(value =>
      matchesCoverageFilter(record, String(value), automatedCaseCountByFunctionality),
    )
  ) {
    return false;
  }

  if (
    filters.riskLevel?.length &&
    !filters.riskLevel.some(value => record.riskLevel === String(value))
  ) {
    return false;
  }

  if (
    filters.priority?.length &&
    !filters.priority.some(value => record.priority === String(value))
  ) {
    return false;
  }

  if (filters.status?.length && !filters.status.some(value => record.status === String(value))) {
    return false;
  }

  return true;
}

function getRowClassName(record: Functionality) {
  const hasCoverage = record.isCore || record.isRegression || record.isSmoke;
  const isHighRisk = record.riskLevel === RiskLevel.HIGH;
  const isHighPriority = record.priority === Priority.CRITICAL || record.priority === Priority.HIGH;

  if (!hasCoverage && isHighRisk && isHighPriority) return 'bg-red-50/60';
  if (!hasCoverage && (isHighRisk || isHighPriority)) return 'bg-amber-50/60';
  return '';
}

function isHighPriorityFunctionality(record: Functionality) {
  return record.priority === Priority.CRITICAL || record.priority === Priority.HIGH;
}

function isRecentlyChanged(record: Functionality) {
  if (!record.lastFunctionalChangeAt) return false;

  const changedAt = new Date(record.lastFunctionalChangeAt);
  if (Number.isNaN(changedAt.getTime())) return false;

  const today = new Date();
  const diffInDays = (today.getTime() - changedAt.getTime()) / (1000 * 60 * 60 * 24);

  return diffInDays <= 14;
}

function formatRecentChangeBadge(value?: string) {
  if (!value) return null;

  const parsed = new Date(`${value}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return null;

  const today = new Date();
  const todayAtMidnight = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const diffInDays = Math.round(
    (todayAtMidnight.getTime() - parsed.getTime()) / (1000 * 60 * 60 * 24),
  );

  if (diffInDays <= 0) return 'Actualizado hoy';
  if (diffInDays === 1) return 'Actualizado hace 1 día';

  return `Actualizado hace ${diffInDays} días`;
}

function getCoverageSummary(record: Functionality) {
  const coverageItems: Array<{ key: 'core' | 'smoke' | 'regression'; label: string }> = [];

  if (record.isCore) coverageItems.push({ key: 'core', label: 'Core' });
  if (record.isSmoke) coverageItems.push({ key: 'smoke', label: 'Smoke' });
  if (record.isRegression) coverageItems.push({ key: 'regression', label: 'Regresión' });

  return coverageItems;
}

function getCoverageChipClassName(key: 'core' | 'smoke' | 'regression') {
  switch (key) {
    case 'core':
      return 'border-amber-200 bg-amber-50 text-amber-700';
    case 'smoke':
      return 'border-orange-200 bg-orange-50 text-orange-700';
    case 'regression':
      return 'border-violet-200 bg-violet-50 text-violet-700';
    default:
      return 'border-qa-border bg-qa-bg text-qa-secondary';
  }
}

function getCoverageChipIcon(key: 'core' | 'smoke' | 'regression') {
  const iconClassName = 'h-4 w-4';

  switch (key) {
    case 'core':
      return (
        <span className={`${iconClassName} text-qa-primary`}>
          <Building2 size={13} strokeWidth={2} />
        </span>
      );
    case 'smoke':
      return (
        <span className={`${iconClassName} text-orange-500`}>
          <Flame size={13} strokeWidth={2} />
        </span>
      );
    case 'regression':
      return (
        <span className={`${iconClassName} text-violet-600`}>
          <RefreshCw size={13} strokeWidth={2} />
        </span>
      );
    default:
      return null;
  }
}

function getPriorityVisualLabel(priority: Priority) {
  switch (priority) {
    case Priority.CRITICAL:
      return {
        icon: <ChevronsUp size={15} strokeWidth={2.25} />,
        label: 'Crítico',
      };
    case Priority.HIGH:
      return {
        icon: <ChevronUp size={15} strokeWidth={2.5} />,
        label: 'Alto',
      };
    case Priority.MEDIUM:
      return {
        icon: <ChevronRight size={15} strokeWidth={2.5} />,
        label: 'Medio',
      };
    case Priority.LOW:
      return {
        icon: <ChevronDown size={15} strokeWidth={2.5} />,
        label: 'Bajo',
      };
    default:
      return {
        icon: <ChevronRight size={15} strokeWidth={2.5} />,
        label: String(priority),
      };
  }
}

export default function QaPlanningPage({ projectId }: { projectId?: string }) {
  const location = useLocation();
  const openedCaseLink = React.useRef<string | null>(null);
  const { t } = useTranslation();
  const screens = useBreakpoint();
  const isMdUp = useMediaQuery('(min-width: 768px)');
  const { isViewer, activeRoleCode, canExport, canUseAiByRole, canUseAi, isArchivedProject } = useWorkspaceAccess();
  const canCompareReferences =
    !isArchivedProject && ['owner', 'qa-lead', 'qa-engineer'].includes(activeRoleCode);
  const { data: projectComments = [] } = useProjectComments(projectId);
  const {
    data: functionalitiesData,
    isLoading,
    isFetching,
    bulkUpdate,
    reorder,
    save,
  } = useFunctionalities(projectId);
  const {
    data: testCasesData = [],
    isPending: areTestCasesPending,
    isError: hasTestCasesError,
    refetch: refetchTestCases,
    markManualCandidates,
  } = useTestCases(projectId);

  const [searchTerm, setSearchTerm] = React.useState('');
  const [isRecommendationsExpanded, setIsRecommendationsExpanded] = React.useState(false);
  const [isProjectCommentsOpen, setIsProjectCommentsOpen] = React.useState(false);
  const [isCatalogComparisonOpen, setIsCatalogComparisonOpen] = React.useState(false);
  const [activePlanningTab, setActivePlanningTab] = React.useState('table');
  const [isClassificationExpanded, setIsClassificationExpanded] = React.useState(false);
  const [savingIds, setSavingIds] = React.useState<string[]>([]);
  const [isBulkSaving, setIsBulkSaving] = React.useState(false);
  const [selectedRowKeys, setSelectedRowKeys] = React.useState<React.Key[]>([]);
  const [activeRecommendation, setActiveRecommendation] = React.useState<RecommendationKey | null>(
    null,
  );
  const [tableFilters, setTableFilters] =
    React.useState<PlanningTableFilters>(INITIAL_TABLE_FILTERS);
  const [visibleColumnKeys, setVisibleColumnKeys] = React.useState<PlanningColumnKey[]>([
    ...DEFAULT_VISIBLE_COLUMN_KEYS,
  ]);
  const [moduleCoverageFilter, setModuleCoverageFilter] = React.useState<string[]>([]);
  const [isTestCaseDrawerOpen, setIsTestCaseDrawerOpen] = React.useState(false);
  const [selectedFunctionality, setSelectedFunctionality] = React.useState<Functionality | null>(
    null,
  );
  const [isBulkDrawerOpen, setIsBulkDrawerOpen] = React.useState(false);
  const [bulkModuleFilter, setBulkModuleFilter] = React.useState<string[]>([]);
  const [bulkFunctionalitySearch, setBulkFunctionalitySearch] = React.useState('');
  const [activeBulkTab, setActiveBulkTab] = React.useState('all');
  const [isBulkNoticeVisible, setIsBulkNoticeVisible] = React.useState(false);

  React.useEffect(() => {
    if (!isBulkDrawerOpen) return;
    setIsBulkNoticeVisible(true);
    const timer = window.setTimeout(() => setIsBulkNoticeVisible(false), 10_000);
    return () => window.clearTimeout(timer);
  }, [isBulkDrawerOpen]);
  const [detailEditDraft, setDetailEditDraft] = React.useState<DetailEditDraft | null>(null);
  const [bulkEditDraft, setBulkEditDraft] = React.useState<BulkEditDraft>(INITIAL_BULK_EDIT_DRAFT);
  const [candidateSaveError, setCandidateSaveError] = React.useState('');
  const [selectedCandidateIds, setSelectedCandidateIds] = React.useState<string[]>([]);
  const [isAiAnalysisModalOpen, setIsAiAnalysisModalOpen] = React.useState(false);
  const [isAiAnalysisLoading, setIsAiAnalysisLoading] = React.useState(false);
  const [isAiConfirmOpen, setIsAiConfirmOpen] = React.useState(false);
  // Evita el doble clic y descarta respuestas de un proyecto anterior.
  const aiRunLock = React.useRef(false);
  const aiRunToken = React.useRef(0);
  const [aiAnalysisResult, setAiAnalysisResult] =
    React.useState<QaStrategyCandidateAnalysisResult | null>(null);
  const [aiRecommendationFilter, setAiRecommendationFilter] =
    React.useState<AiRecommendationFilter>('all');
  const [aiMetricFilter, setAiMetricFilter] = React.useState<AiMetricFilter>('all');
  const [aiModuleFilter, setAiModuleFilter] = React.useState<string>('all');
  const [aiSearchTerm, setAiSearchTerm] = React.useState('');
  const [isFunctionalityReorderModalOpen, setIsFunctionalityReorderModalOpen] =
    React.useState(false);
  const [functionalityReorderDraft, setFunctionalityReorderDraft] = React.useState<
    Functionality[]
  >([]);
  const [draggedFunctionalityId, setDraggedFunctionalityId] = React.useState<string | null>(null);
  const [isFunctionalityReordering, setIsFunctionalityReordering] = React.useState(false);

  const functionalities = Array.isArray(functionalitiesData) ? functionalitiesData : [];
  const testCases = Array.isArray(testCasesData) ? testCasesData : [];

  const moduleFunctionalities = React.useMemo(
    () =>
      selectedFunctionality
        ? functionalities
            .filter(item =>
              item.projectId === selectedFunctionality.projectId &&
              item.module === selectedFunctionality.module,
            )
            .sort((left, right) =>
              getStableFunctionalitySortOrder(left) - getStableFunctionalitySortOrder(right) ||
              String(left.id).localeCompare(String(right.id)),
            )
        : [],
    [functionalities, selectedFunctionality],
  );
  const currentModuleFunctionalityIndex = moduleFunctionalities.findIndex(
    item => item.id === selectedFunctionality?.id,
  );
  const previousModuleFunctionality = moduleFunctionalities[currentModuleFunctionalityIndex - 1];
  const nextModuleFunctionality = currentModuleFunctionalityIndex >= 0
    ? moduleFunctionalities[currentModuleFunctionalityIndex + 1]
    : undefined;

  const testCasesByFunctionality = React.useMemo(() => {
    const identities = reportIdentityMap(functionalities);
    return testCases.reduce((acc, testCase: TestCase) => {
      const functionality = identities.get(testCase.functionalityId);
      if (!functionality || testCase.projectId !== functionality.projectId) return acc;
      const current = acc.get(functionality.id) || [];
      current.push(testCase);
      acc.set(functionality.id, current);
      return acc;
    }, new Map<string, TestCase[]>());
  }, [testCases, functionalities]);

  const testCaseCountByFunctionality = React.useMemo(() => {
    const identities = reportIdentityMap(functionalities);
    return testCases.reduce((acc, testCase: TestCase) => {
      const functionality = identities.get(testCase.functionalityId);
      if (!functionality || testCase.projectId !== functionality.projectId) return acc;
      acc.set(functionality.id, (acc.get(functionality.id) || 0) + 1);
      return acc;
    }, new Map<string, number>());
  }, [testCases, functionalities]);

  const automatedCaseCountByFunctionality = React.useMemo(() => {
    const identities = reportIdentityMap(functionalities);
    return testCases.reduce((acc, testCase: TestCase) => {
      const functionality = identities.get(testCase.functionalityId);
      if (!functionality || testCase.projectId !== functionality.projectId || !reportHasAutomatedCoverage(testCase)) return acc;
      acc.set(functionality.id, (acc.get(functionality.id) || 0) + 1);
      return acc;
    }, new Map<string, number>());
  }, [testCases, functionalities]);

  const automatedToolsByFunctionality = React.useMemo(() => {
    const identities = reportIdentityMap(functionalities);
    return testCases.reduce((acc, testCase: TestCase) => {
      const functionality = identities.get(testCase.functionalityId);
      if (!functionality || testCase.projectId !== functionality.projectId || !reportHasAutomatedCoverage(testCase)) return acc;

      const currentTools = acc.get(functionality.id) || new Set<string>();
      if (testCase.automationTool) {
        currentTools.add(testCase.automationTool);
      }

      acc.set(functionality.id, currentTools);
      return acc;
    }, new Map<string, Set<string>>());
  }, [testCases, functionalities]);

  const candidateCaseCountByFunctionality = React.useMemo(() => {
    const identities = reportIdentityMap(functionalities);
    return testCases.reduce((acc, testCase: TestCase) => {
      const functionality = identities.get(testCase.functionalityId);
      if (!functionality || testCase.projectId !== functionality.projectId) return acc;
      if (deriveAutomationStatus(testCase) !== AutomationStatus.CANDIDATE) return acc;

      acc.set(functionality.id, (acc.get(functionality.id) || 0) + 1);
      return acc;
    }, new Map<string, number>());
  }, [testCases, functionalities]);

  const openTestCaseDrawer = React.useCallback((record: Functionality) => {
    setSelectedFunctionality(record);
    setIsTestCaseDrawerOpen(true);
  }, []);

  React.useEffect(() => {
    const functionalityId = new URLSearchParams(location.search).get('testCasesFor');
    const linkKey = `${projectId}:${functionalityId}`;
    if (!functionalityId || openedCaseLink.current === linkKey) return;
    const record = functionalities.find(item => item.id === functionalityId);
    if (!record) return;
    openedCaseLink.current = linkKey;
    openTestCaseDrawer(record);
  }, [functionalities, location.search, openTestCaseDrawer, projectId]);

  React.useEffect(() => {
    if (!isBulkDrawerOpen) return;
    const refreshCases = () => {
      if (document.visibilityState === 'visible') void refetchTestCases();
    };
    window.addEventListener('focus', refreshCases);
    document.addEventListener('visibilitychange', refreshCases);
    return () => {
      window.removeEventListener('focus', refreshCases);
      document.removeEventListener('visibilitychange', refreshCases);
    };
  }, [isBulkDrawerOpen, refetchTestCases]);

  React.useEffect(() => {
    if (typeof window === 'undefined') return;

    const storageKey = `${PLANNING_TABLE_COLUMN_STORAGE_KEY}:${projectId || 'default'}`;
    const storedValue = window.localStorage.getItem(storageKey);
    if (!storedValue) return;

    try {
      const parsed = JSON.parse(storedValue);
      if (!Array.isArray(parsed)) return;

      const sanitizedKeys = PLANNING_TABLE_COLUMN_ORDER.filter(columnKey =>
        parsed.includes(columnKey),
      );

      if (sanitizedKeys.length > 0) {
        setVisibleColumnKeys(sanitizedKeys);
      }
    } catch {
      window.localStorage.removeItem(storageKey);
    }
  }, [projectId]);

  React.useEffect(() => {
    if (typeof window === 'undefined') return;

    const storageKey = `${PLANNING_TABLE_COLUMN_STORAGE_KEY}:${projectId || 'default'}`;
    window.localStorage.setItem(storageKey, JSON.stringify(visibleColumnKeys));
  }, [projectId, visibleColumnKeys]);

  React.useEffect(() => {
    if (!selectedFunctionality) return;

    const refreshedSelection =
      functionalities.find(item => item.id === selectedFunctionality.id) || null;
    setSelectedFunctionality(refreshedSelection);
  }, [functionalities, selectedFunctionality]);

  React.useEffect(() => {
    setIsClassificationExpanded(false);
  }, [selectedFunctionality?.id]);

  React.useEffect(() => {
    if (!selectedFunctionality) {
      setIsTestCaseDrawerOpen(false);
    }
  }, [selectedFunctionality]);

  React.useEffect(() => {
    if (!selectedFunctionality) {
      setDetailEditDraft(null);
      return;
    }

    setDetailEditDraft({
      priority: selectedFunctionality.priority,
      impactLevel: selectedFunctionality.impactLevel,
      probabilityLevel: selectedFunctionality.probabilityLevel,
      isCore: Boolean(selectedFunctionality.isCore),
      isSmoke: Boolean(selectedFunctionality.isSmoke),
      isRegression: Boolean(selectedFunctionality.isRegression),
      status: selectedFunctionality.status,
      sprint: selectedFunctionality.sprint || '',
      markRecentChange: false,
    });
  }, [selectedFunctionality]);

  React.useEffect(() => {
    if (selectedRowKeys.length === 0) {
      setBulkEditDraft(INITIAL_BULK_EDIT_DRAFT);
      setCandidateSaveError('');
    }
  }, [selectedRowKeys]);

  const filteredFunctionalities = React.useMemo(() => {
    const normalized = searchTerm.trim().toLowerCase();

    const items = !normalized
      ? functionalities
      : functionalities.filter(item => {
          return (
            String(item.id || '')
              .toLowerCase()
              .includes(normalized) ||
            String(item.module || '')
              .toLowerCase()
              .includes(normalized) ||
            String(item.name || '')
              .toLowerCase()
              .includes(normalized)
          );
        });

    return [...items].sort((left, right) => {
      const moduleCompare = String(left.module || '').localeCompare(String(right.module || ''));
      if (moduleCompare !== 0) return moduleCompare;

      const sortOrderCompare =
        getStableFunctionalitySortOrder(left) - getStableFunctionalitySortOrder(right);
      if (sortOrderCompare !== 0) return sortOrderCompare;

      return String(left.id).localeCompare(String(right.id));
    });
  }, [functionalities, searchTerm]);

  const metrics = React.useMemo(
    () => getPlanningMetrics(filteredFunctionalities),
    [filteredFunctionalities],
  );

  const recommendationBuckets = React.useMemo(() => {
    const criticalOutsideSmoke = filteredFunctionalities.filter(
      item => item.priority === Priority.CRITICAL && !item.isSmoke,
    );
    const highRiskWithoutCases = filteredFunctionalities.filter(
      item =>
        item.riskLevel === RiskLevel.HIGH && (testCaseCountByFunctionality.get(item.id) || 0) === 0,
    );
    const highPriorityWithoutRegression = filteredFunctionalities.filter(
      item => isHighPriorityFunctionality(item) && !item.isRegression,
    );
    const withoutCoverage = filteredFunctionalities.filter(
      item => !item.isCore && !item.isRegression && !item.isSmoke,
    );
    const recentChanges = filteredFunctionalities.filter(item => isRecentlyChanged(item));
    const automationCandidates = filteredFunctionalities.filter(
      item => (candidateCaseCountByFunctionality.get(item.id) || 0) > 0,
    );
    const withAutomatedCases = filteredFunctionalities.filter(
      item => (automatedCaseCountByFunctionality.get(item.id) || 0) > 0,
    );

    return {
      critical_outside_smoke: criticalOutsideSmoke,
      high_risk_without_cases: highRiskWithoutCases,
      high_priority_without_regression: highPriorityWithoutRegression,
      without_coverage: withoutCoverage,
      recent_changes: recentChanges,
      automation_candidates: automationCandidates,
      with_automated_cases: withAutomatedCases,
    } satisfies Record<RecommendationKey, Functionality[]>;
  }, [
    filteredFunctionalities,
    testCaseCountByFunctionality,
    candidateCaseCountByFunctionality,
    automatedCaseCountByFunctionality,
  ]);

  const recommendationCards = React.useMemo(
    () => [
      {
        key: 'critical_outside_smoke' as RecommendationKey,
        label: 'Críticas fuera de Smoke',
        description: 'Funcionalidades críticas que todavía no entran en la validación rápida.',
        icon: <TriangleAlert size={12} className="text-red-500" />,
        outlineClassName: 'border-red-200 bg-red-50 text-red-600',
        toneClassName: 'bg-red-50 text-red-700',
      },
      {
        key: 'high_risk_without_cases' as RecommendationKey,
        label: 'Alto riesgo sin casos',
        description: 'Puntos sensibles que siguen sin casos de prueba asociados.',
        icon: <TriangleAlert size={12} className="text-amber-500" />,
        outlineClassName: 'border-amber-200 bg-amber-50 text-amber-600',
        toneClassName: 'bg-amber-50 text-amber-700',
      },
      {
        key: 'high_priority_without_regression' as RecommendationKey,
        label: 'Alta prioridad fuera de Regresión',
        description: 'Ítems de negocio relevantes que aún no quedaron cubiertos en regresión.',
        icon: <Star size={12} className="text-orange-500" />,
        outlineClassName: 'border-orange-200 bg-orange-50 text-orange-600',
        toneClassName: 'bg-orange-50 text-orange-700',
      },
      {
        key: 'without_coverage' as RecommendationKey,
        label: 'Sin clasificación QA',
        description: 'Funcionalidades sin marca en Core business, Smoke o Regresión.',
        icon: <Info size={12} className="text-qa-primary" />,
        outlineClassName: 'border-qa-accent/30 bg-qa-accent-soft text-qa-primary',
        toneClassName: 'bg-qa-bg text-qa-text',
      },
      {
        key: 'recent_changes' as RecommendationKey,
        label: 'Cambios recientes',
        description: 'Funcionalidades con actualización funcional reciente para revisar primero.',
        icon: <RefreshCw size={12} className="text-emerald-500" />,
        outlineClassName: 'border-emerald-200 bg-emerald-50 text-emerald-600',
        toneClassName: 'bg-qa-accent-soft text-qa-primary',
      },
      {
        key: 'automation_candidates' as RecommendationKey,
        label: 'Candidatas a automatización',
        description: 'Funcionalidades con al menos un caso marcado como candidata.',
        icon: <Info size={12} className="text-amber-500" />,
        outlineClassName: 'border-amber-200 bg-amber-50 text-amber-700',
        toneClassName: 'bg-amber-50 text-amber-700',
      },
      {
        key: 'with_automated_cases' as RecommendationKey,
        label: 'Con casos automatizados',
        description: 'Funcionalidades con al menos un caso automatizado registrado.',
        icon: <Check size={12} className="text-emerald-500" />,
        outlineClassName: 'border-emerald-200 bg-emerald-50 text-emerald-700',
        toneClassName: 'bg-emerald-50 text-emerald-700',
      },
    ],
    [],
  );

  const recommendationFilteredFunctionalities = React.useMemo(() => {
    if (!activeRecommendation) return filteredFunctionalities;
    return recommendationBuckets[activeRecommendation];
  }, [activeRecommendation, filteredFunctionalities, recommendationBuckets]);

  const visibleFunctionalities = React.useMemo(
    () =>
      recommendationFilteredFunctionalities.filter(record =>
        matchesTableFilters(record, tableFilters, automatedCaseCountByFunctionality),
      ),
    [recommendationFilteredFunctionalities, tableFilters, automatedCaseCountByFunctionality],
  );

  const selectedOutsideFilterCount = React.useMemo(
    () =>
      countSelectedOutsideFilter(
        selectedRowKeys,
        visibleFunctionalities.map(record => record.documentId || record.id),
      ),
    [selectedRowKeys, visibleFunctionalities],
  );

  // Al cambiar de proyecto no se arrastran la selección ni el análisis IA anterior.
  React.useEffect(() => {
    setSelectedRowKeys([]);
    aiRunToken.current += 1;
    aiRunLock.current = false;
    setAiAnalysisResult(null);
    setIsAiAnalysisLoading(false);
    setIsAiAnalysisModalOpen(false);
    setIsAiConfirmOpen(false);
  }, [projectId]);

  const analytics = React.useMemo(() => {
    const totalVisible = visibleFunctionalities.length;
    const withCoverage = visibleFunctionalities.filter(
      item => item.isCore || item.isRegression || item.isSmoke,
    ).length;

    const coverageByType = [
      {
        name: 'Core business',
        value: visibleFunctionalities.filter(item => item.isCore).length,
      },
      {
        name: 'Regresión',
        value: visibleFunctionalities.filter(item => item.isRegression).length,
      },
      {
        name: 'Smoke',
        value: visibleFunctionalities.filter(item => item.isSmoke).length,
      },
      {
        name: 'Sin cobertura',
        value: visibleFunctionalities.filter(
          item => !item.isCore && !item.isRegression && !item.isSmoke,
        ).length,
      },
    ];

    const priorityDistribution = [
      {
        name: 'Critica',
        value: visibleFunctionalities.filter(item => item.priority === Priority.CRITICAL).length,
      },
      {
        name: 'Alta',
        value: visibleFunctionalities.filter(item => item.priority === Priority.HIGH).length,
      },
      {
        name: 'Media',
        value: visibleFunctionalities.filter(item => item.priority === Priority.MEDIUM).length,
      },
      {
        name: 'Baja',
        value: visibleFunctionalities.filter(item => item.priority === Priority.LOW).length,
      },
    ];

    const moduleCoverage = Array.from(
      visibleFunctionalities.reduce((acc, item) => {
        const key = item.module || 'N/A';
        const hasQaClassification = Boolean(item.isCore || item.isRegression || item.isSmoke);
        const totalCases = testCaseCountByFunctionality.get(item.id) || 0;
        const automatedCases = automatedCaseCountByFunctionality.get(item.id) || 0;
        const hasTestCases = totalCases > 0;
        const current = acc.get(key) || {
          module: key,
          total: 0,
          qaCovered: 0,
          tested: 0,
          classifiedAndTested: 0,
          withoutCoverage: 0,
          totalCases: 0,
          automatedCases: 0,
        };
        current.total += 1;
        current.totalCases += totalCases;
        current.automatedCases += automatedCases;
        if (hasQaClassification) current.qaCovered += 1;
        if (hasTestCases) current.tested += 1;
        if (hasQaClassification && hasTestCases) current.classifiedAndTested += 1;
        if (!hasTestCases) current.withoutCoverage += 1;
        acc.set(key, current);
        return acc;
      }, new Map<
        string,
        {
          module: string;
          total: number;
          qaCovered: number;
          tested: number;
          classifiedAndTested: number;
          withoutCoverage: number;
          totalCases: number;
          automatedCases: number;
        }
      >()),
    )
      .map(([, value]) => ({
        ...value,
        testedPercent: value.total > 0 ? Math.round((value.tested / value.total) * 100) : 0,
        automatedPercent:
          value.totalCases > 0 ? Math.round((value.automatedCases / value.totalCases) * 100) : 0,
        classifiedAndTestedPercent:
          value.total > 0 ? Math.round((value.classifiedAndTested / value.total) * 100) : 0,
      }))
      .sort((left, right) => right.total - left.total);

    const riskCoverageMatrix = [
      {
        risk: 'Alto',
        cells: [
          visibleFunctionalities.filter(
            item =>
              item.riskLevel === RiskLevel.HIGH &&
              !item.isCore &&
              !item.isRegression &&
              !item.isSmoke,
          ).length,
          visibleFunctionalities.filter(
            item =>
              item.riskLevel === RiskLevel.HIGH &&
              Number(Boolean(item.isCore)) +
                Number(Boolean(item.isRegression)) +
                Number(Boolean(item.isSmoke)) ===
                1,
          ).length,
          visibleFunctionalities.filter(
            item =>
              item.riskLevel === RiskLevel.HIGH &&
              Number(Boolean(item.isCore)) +
                Number(Boolean(item.isRegression)) +
                Number(Boolean(item.isSmoke)) >=
                2,
          ).length,
        ],
      },
      {
        risk: 'Medio',
        cells: [
          visibleFunctionalities.filter(
            item =>
              item.riskLevel === RiskLevel.MEDIUM &&
              !item.isCore &&
              !item.isRegression &&
              !item.isSmoke,
          ).length,
          visibleFunctionalities.filter(
            item =>
              item.riskLevel === RiskLevel.MEDIUM &&
              Number(Boolean(item.isCore)) +
                Number(Boolean(item.isRegression)) +
                Number(Boolean(item.isSmoke)) ===
                1,
          ).length,
          visibleFunctionalities.filter(
            item =>
              item.riskLevel === RiskLevel.MEDIUM &&
              Number(Boolean(item.isCore)) +
                Number(Boolean(item.isRegression)) +
                Number(Boolean(item.isSmoke)) >=
                2,
          ).length,
        ],
      },
      {
        risk: 'Bajo',
        cells: [
          visibleFunctionalities.filter(
            item =>
              item.riskLevel === RiskLevel.LOW &&
              !item.isCore &&
              !item.isRegression &&
              !item.isSmoke,
          ).length,
          visibleFunctionalities.filter(
            item =>
              item.riskLevel === RiskLevel.LOW &&
              Number(Boolean(item.isCore)) +
                Number(Boolean(item.isRegression)) +
                Number(Boolean(item.isSmoke)) ===
                1,
          ).length,
          visibleFunctionalities.filter(
            item =>
              item.riskLevel === RiskLevel.LOW &&
              Number(Boolean(item.isCore)) +
                Number(Boolean(item.isRegression)) +
                Number(Boolean(item.isSmoke)) >=
                2,
          ).length,
        ],
      },
    ];

    return {
      coverageByType,
      coveragePercent: totalVisible > 0 ? Math.round((withCoverage / totalVisible) * 100) : 0,
      moduleCoverage,
      priorityDistribution,
      riskCoverageMatrix,
      totalVisible,
    };
  }, [automatedCaseCountByFunctionality, testCaseCountByFunctionality, visibleFunctionalities]);

  const qaStrategyAiInput = React.useMemo<QaStrategyCandidateInput[]>(() => {
    return visibleFunctionalities.map(functionality => {
      const relatedTestCases = testCasesByFunctionality.get(functionality.id) || [];
      const totalCases = relatedTestCases.length;
      const automatedCases = automatedCaseCountByFunctionality.get(functionality.id) || 0;
      const candidateCases = candidateCaseCountByFunctionality.get(functionality.id) || 0;

      return {
        id: functionality.id,
        name: functionality.name,
        module: functionality.module || 'Sin modulo',
        priority: functionality.priority,
        riskLevel: functionality.riskLevel,
        status: functionality.status,
        isCore: Boolean(functionality.isCore),
        isRegression: Boolean(functionality.isRegression),
        isSmoke: Boolean(functionality.isSmoke),
        lastFunctionalChangeAt: functionality.lastFunctionalChangeAt,
        coverage: {
          totalCases,
          automatedCases,
          candidateCases,
          manualCases: Math.max(totalCases - automatedCases, 0),
        },
        testCases: relatedTestCases.slice(0, 12).map(testCase => ({
          id: testCase.id,
          title: testCase.title,
          testType: testCase.testType,
          priority: testCase.priority,
          automationStatus: deriveAutomationStatus(testCase),
          automationType: testCase.automationType || null,
          automationTool: testCase.automationTool || null,
          summary: truncateText(
            [testCase.description, testCase.preconditions, testCase.testSteps, testCase.expectedResult]
              .filter(Boolean)
              .join(' '),
            280,
          ),
        })),
      };
    });
  }, [
    visibleFunctionalities,
    testCasesByFunctionality,
    automatedCaseCountByFunctionality,
    candidateCaseCountByFunctionality,
  ]);

  const aiRecommendationRows = React.useMemo(() => {
    if (!aiAnalysisResult) return [];

    const normalizedSearch = aiSearchTerm.trim().toLowerCase();

    const priorityWeight: Record<QaStrategyCandidatePriority, number> = {
      high: 3,
      medium: 2,
      low: 1,
    };

    const categoryWeight: Record<QaStrategyCandidateCategory, number> = {
      ui_automation: 5,
      api_postman: 4,
      performance_k6: 3,
      not_recommended: 2,
      already_covered: 1,
    };

    return aiAnalysisResult.recommendations
      .filter(recommendation => {
        if (aiMetricFilter === 'actionable') {
          const isActionable =
            recommendation.recommendedCategory === 'ui_automation' ||
            recommendation.recommendedCategory === 'api_postman' ||
            recommendation.recommendedCategory === 'performance_k6';
          if (!isActionable) return false;
        }

        if (aiMetricFilter === 'high_priority' && recommendation.priority !== 'high') {
          return false;
        }

        if (
          aiMetricFilter === 'covered' &&
          recommendation.recommendedCategory !== 'already_covered'
        ) {
          return false;
        }

        if (aiMetricFilter === 'coverage_suggested') {
          const needsAutomation =
            recommendation.recommendedCategory === 'ui_automation' ||
            recommendation.recommendedCategory === 'api_postman' ||
            recommendation.recommendedCategory === 'performance_k6';
          if (!needsAutomation) return false;
        }

        if (
          aiRecommendationFilter !== 'all' &&
          recommendation.recommendedCategory !== aiRecommendationFilter
        ) {
          return false;
        }

        if (aiModuleFilter !== 'all' && recommendation.module !== aiModuleFilter) {
          return false;
        }

        if (!normalizedSearch) {
          return true;
        }

        return (
          recommendation.functionalityName.toLowerCase().includes(normalizedSearch) ||
          recommendation.module.toLowerCase().includes(normalizedSearch) ||
          recommendation.reasons.some(reason => reason.toLowerCase().includes(normalizedSearch))
        );
      })
      .sort((left, right) => {
        const categoryDifference =
          categoryWeight[right.recommendedCategory] - categoryWeight[left.recommendedCategory];
        if (categoryDifference !== 0) return categoryDifference;

        const priorityDifference = priorityWeight[right.priority] - priorityWeight[left.priority];
        if (priorityDifference !== 0) return priorityDifference;

        if (right.score !== left.score) return right.score - left.score;

        return left.functionalityName.localeCompare(right.functionalityName);
      });
  }, [aiAnalysisResult, aiMetricFilter, aiRecommendationFilter, aiModuleFilter, aiSearchTerm]);

  const aiRecommendationModuleOptions = React.useMemo(() => {
    if (!aiAnalysisResult) return [];

    return Array.from(new Set(aiAnalysisResult.recommendations.map(item => item.module)))
      .sort((left, right) => left.localeCompare(right))
      .map(module => ({
        label: module,
        value: module,
      }));
  }, [aiAnalysisResult]);

  const aiRecommendationMetrics = React.useMemo(() => {
    const recommendations = aiAnalysisResult?.recommendations || [];
    const actionable = recommendations.filter(
      item =>
        item.recommendedCategory === 'ui_automation' ||
        item.recommendedCategory === 'api_postman' ||
        item.recommendedCategory === 'performance_k6',
    );
    const highPriority = actionable.filter(item => item.priority === 'high');
    const covered = recommendations.filter(item => item.recommendedCategory === 'already_covered');
    const notRecommended = recommendations.filter(
      item => item.recommendedCategory === 'not_recommended',
    );
    const uiCount = actionable.filter(item => item.recommendedCategory === 'ui_automation').length;
    const postmanCount = actionable.filter(
      item => item.recommendedCategory === 'api_postman',
    ).length;
    const k6Count = actionable.filter(
      item => item.recommendedCategory === 'performance_k6',
    ).length;
    const suggestedCoveragePercent =
      recommendations.length > 0 ? Math.round((actionable.length / recommendations.length) * 100) : 0;

    return {
      actionableCount: actionable.length,
      highPriorityCount: highPriority.length,
      coveredCount: covered.length,
      notRecommendedCount: notRecommended.length,
      uiCount,
      postmanCount,
      k6Count,
      suggestedCoveragePercent,
      total: recommendations.length,
    };
  }, [aiAnalysisResult]);

  const runQaStrategyAiAnalysis = React.useCallback(async () => {
    if (!projectId) {
      message.error('Selecciona un proyecto antes de ejecutar el análisis IA.');
      return;
    }

    if (qaStrategyAiInput.length === 0) {
      message.info('No hay funcionalidades visibles para analizar con los filtros actuales.');
      return;
    }

    if (!canUseAi) {
      message.warning(
        'Tu plan no incluye análisis con IA o ya usaste todas las consultas de este periodo.',
      );
      return;
    }

    if (aiRunLock.current) return;
    aiRunLock.current = true;
    const token = aiRunToken.current;
    const hadPreviousResult = Boolean(aiAnalysisResult);

    setIsAiAnalysisModalOpen(true);
    setIsAiAnalysisLoading(true);

    try {
      const { analyzeQaStrategyCandidatesWithAI, hasAiProviderConfigured } = await import(
        '../services/geminiService'
      );

      const isConfigured = await hasAiProviderConfigured();
      if (!isConfigured) {
        throw new Error('Configura Gemini o Groq para usar este análisis.');
      }

      const result = await analyzeQaStrategyCandidatesWithAI({
        projectId,
        functionalities: qaStrategyAiInput,
      });

      if (token !== aiRunToken.current) return;
      setAiMetricFilter('all');
      setAiRecommendationFilter('all');
      setAiModuleFilter('all');
      setAiSearchTerm('');
      setAiAnalysisResult(result);
    } catch (error) {
      if (token !== aiRunToken.current) return;
      const nextMessage =
        error instanceof Error && error.message
          ? error.message
          : 'No pudimos completar el análisis IA en este momento.';
      message.error(nextMessage);
      // Sin resultado previo, la ventana quedaría vacía: se cierra y el motivo queda en el aviso.
      if (!hadPreviousResult) setIsAiAnalysisModalOpen(false);
    } finally {
      if (token === aiRunToken.current) {
        aiRunLock.current = false;
        setIsAiAnalysisLoading(false);
      }
    }
  }, [aiAnalysisResult, canUseAi, message, projectId, qaStrategyAiInput]);

  const handleAnalyzeCandidatesClick = () => {
    const decision = decideCandidateAnalysisAction({
      hasProject: Boolean(projectId),
      visibleCount: qaStrategyAiInput.length,
      canUseAi,
      hasResult: Boolean(aiAnalysisResult),
      isLoading: isAiAnalysisLoading,
    });

    switch (decision) {
      case 'open-result':
        setIsAiAnalysisModalOpen(true);
        break;
      case 'confirm':
        setIsAiConfirmOpen(true);
        break;
      case 'no-project':
        message.error('Selecciona un proyecto antes de ejecutar el análisis IA.');
        break;
      case 'no-functionalities':
        message.info('No hay funcionalidades visibles para analizar con los filtros actuales.');
        break;
      case 'blocked-by-plan':
        message.warning(
          'Tu plan no incluye análisis con IA o ya usaste todas las consultas de este periodo.',
        );
        break;
      default:
        break;
    }
  };

  const handleExportAiAnalysisPdf = React.useCallback(async () => {
    if (!projectId) {
      message.warning('No se encontró el proyecto activo para exportar.');
      return;
    }

    if (!aiAnalysisResult) {
      message.info('Genera primero el análisis IA antes de exportarlo.');
      return;
    }

    try {
      const { exportQaStrategyCandidatesToPdf } = await import('../utils/reportUtils');

      await runTrackedExport({
        projectId,
        action: () =>
          exportQaStrategyCandidatesToPdf({
            projectName: 'QA Strategy Candidates',
            generatedAt: aiAnalysisResult.generatedAt,
            summary: aiRecommendationMetrics,
            recommendations: aiRecommendationRows.map(item => ({
              functionalityName: item.functionalityName,
              module: item.module,
              currentCoverage: item.currentCoverage,
              recommendedCategory: getQaStrategyRecommendationLabel(item.recommendedCategory),
              recommendedTool: getQaStrategyToolLabel(item.recommendedTool),
              priority: getQaStrategyPriorityLabel(item.priority),
              score: item.score,
              reasons: item.reasons,
              relatedTestCases: item.relatedTestCases,
            })),
          }),
      });

      message.success('PDF exportado correctamente');
    } catch (error) {
      const exportErrorMessage =
        error instanceof Error && error.message
          ? error.message
          : 'No fue posible exportar el PDF del análisis.';
      message.error(exportErrorMessage);
    }
  }, [aiAnalysisResult, aiRecommendationMetrics, aiRecommendationRows, message, projectId]);

  const visibleModuleCoverage = React.useMemo(() => {
    if (moduleCoverageFilter.length === 0) {
      return analytics.moduleCoverage;
    }

    const selectedModules = new Set(moduleCoverageFilter);
    return analytics.moduleCoverage.filter(item => selectedModules.has(item.module));
  }, [analytics.moduleCoverage, moduleCoverageFilter]);

  const selectedFunctionalityCasesCount = React.useMemo(
    () =>
      selectedFunctionality ? testCaseCountByFunctionality.get(selectedFunctionality.id) || 0 : 0,
    [selectedFunctionality, testCaseCountByFunctionality],
  );

  const selectedFunctionalityAutomationSummary = React.useMemo(() => {
    if (!selectedFunctionality) {
      return null;
    }

    const functionalityCases = testCases.filter(
      testCase => testCase.functionalityId === selectedFunctionality.id,
    );
    const byStatus = {
      automated: 0,
      candidate: 0,
      obsolete: 0,
      manual: 0,
    };
    const toolCounts = new Map<string, number>();
    const resultCounts = new Map<string, number>();

    for (const testCase of functionalityCases) {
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

    const automatedCoverage =
      functionalityCases.length > 0
        ? Math.round((byStatus.automated / functionalityCases.length) * 100)
        : 0;
    const leadingTool =
      [...toolCounts.entries()].sort((left, right) => right[1] - left[1])[0]?.[0] || null;
    const leadingResult =
      [...resultCounts.entries()].sort((left, right) => right[1] - left[1])[0]?.[0] || null;
    const highlightedCases = functionalityCases
      .filter(testCase => {
        const status = deriveAutomationStatus(testCase);
        return status !== AutomationStatus.NOT_AUTOMATED || Boolean(testCase.lastAutomationStatus);
      })
      .slice(0, 3);

    return {
      total: functionalityCases.length,
      automatedCoverage,
      byStatus,
      leadingTool,
      leadingResult,
      highlightedCases,
    };
  }, [selectedFunctionality, testCases]);

  const selectedFunctionalityGuidance = React.useMemo(() => {
    if (!selectedFunctionality) {
      return {
        recommendations: [] as string[],
        reasons: [] as string[],
        actionable: false,
      };
    }

    const recommendations: string[] = [];
    const reasons: string[] = [];

    if (selectedFunctionality.priority === Priority.CRITICAL && !selectedFunctionality.isSmoke) {
      recommendations.push('Debe permanecer en Smoke');
      reasons.push('Funcionalidad crítica para validación rápida.');
    }

    if (isHighPriorityFunctionality(selectedFunctionality) && !selectedFunctionality.isRegression) {
      recommendations.push('Debe permanecer en Regresión');
      reasons.push('Alta prioridad con necesidad de cobertura transversal.');
    }

    if (
      selectedFunctionality.riskLevel === RiskLevel.HIGH &&
      selectedFunctionalityCasesCount === 0
    ) {
      recommendations.push('Necesita casos de prueba');
      reasons.push('Alto riesgo sin casos asociados.');
    }

    if (
      !selectedFunctionality.isCore &&
      !selectedFunctionality.isSmoke &&
      !selectedFunctionality.isRegression
    ) {
      recommendations.push('Requiere clasificación QA');
      reasons.push('Aún no tiene cobertura QA definida.');
    }

    if (isRecentlyChanged(selectedFunctionality)) {
      recommendations.push('Conviene revisar cambio reciente');
      reasons.push('Tuvo cambios funcionales recientes.');
    }

    if (selectedFunctionality.isCore) {
      reasons.push('Está marcada como funcionalidad core del negocio.');
    }

    if (recommendations.length === 0) {
      recommendations.push('Tiene cobertura suficiente');
    }

    return {
      recommendations,
      reasons,
      actionable:
        (selectedFunctionality.priority === Priority.CRITICAL && !selectedFunctionality.isSmoke) ||
        (isHighPriorityFunctionality(selectedFunctionality) &&
          !selectedFunctionality.isRegression) ||
        isRecentlyChanged(selectedFunctionality),
    };
  }, [selectedFunctionality, selectedFunctionalityCasesCount]);

  const selectedFunctionalityCoverageItems = React.useMemo(
    () => (selectedFunctionality ? getCoverageSummary(selectedFunctionality) : []),
    [selectedFunctionality],
  );

  const selectedFunctionalityQaScore = React.useMemo(() => {
    if (!selectedFunctionality) {
      return { value: 0, label: 'Sin evaluar' };
    }

    const coveragePoints = selectedFunctionalityCoverageItems.length * 22;
    const casesPoints = selectedFunctionalityCasesCount > 0 ? 16 : 0;
    const corePoints = selectedFunctionality.isCore ? 12 : 0;
    const recentPenalty = isRecentlyChanged(selectedFunctionality) ? -6 : 4;
    const riskPoints =
      selectedFunctionality.riskLevel === RiskLevel.LOW
        ? 18
        : selectedFunctionality.riskLevel === RiskLevel.MEDIUM
          ? 10
          : 2;

    const value = Math.max(
      0,
      Math.min(100, coveragePoints + casesPoints + corePoints + recentPenalty + riskPoints),
    );

    const label =
      value >= 85
        ? 'Muy bueno'
        : value >= 70
          ? 'Bueno'
          : value >= 50
            ? 'Aceptable'
            : 'Por reforzar';

    return { value, label };
  }, [selectedFunctionality, selectedFunctionalityCasesCount, selectedFunctionalityCoverageItems]);

  const detailCalculatedRisk = React.useMemo(() => {
    if (!detailEditDraft) return RiskLevel.MEDIUM;

    return calculateRiskLevel(detailEditDraft.impactLevel, detailEditDraft.probabilityLevel);
  }, [detailEditDraft]);

  const selectedBulkFunctionalities = React.useMemo(
    () => functionalities.filter(item => selectedRowKeys.includes(item.documentId || item.id)),
    [functionalities, selectedRowKeys],
  );

  const bulkModuleOptions = React.useMemo(
    () => Array.from(new Set(functionalities.map(item => item.module || '')))
      .sort((left, right) => left.localeCompare(right))
      .map(module => ({ label: module || 'Sin módulo', value: module })),
    [functionalities],
  );
  const filteredBulkFunctionalities = React.useMemo(
    () => selectedBulkFunctionalities.filter(item =>
      bulkModuleFilter.length === 0 || bulkModuleFilter.includes(item.module || ''),
    ),
    [selectedBulkFunctionalities, bulkModuleFilter],
  );

  const bulkAvailableFunctionalities = React.useMemo(
    () => functionalities.filter(item =>
      bulkModuleFilter.length === 0 || bulkModuleFilter.includes(item.module || ''),
    ),
    [functionalities, bulkModuleFilter],
  );
  const searchedBulkFunctionalities = React.useMemo(
    () => bulkAvailableFunctionalities.filter(item =>
      item.name.toLocaleLowerCase().includes(bulkFunctionalitySearch.trim().toLocaleLowerCase()),
    ),
    [bulkAvailableFunctionalities, bulkFunctionalitySearch],
  );
  const bulkTabs = bulkModuleFilter.length > 0
    ? bulkModuleFilter.map(module => ({ key: `module:${module}`, module, label: module || 'Sin módulo' }))
    : [{ key: 'all', module: null, label: 'Todas' }];
  const resolvedBulkTab = bulkTabs.some(tab => tab.key === activeBulkTab)
    ? activeBulkTab
    : bulkTabs[0].key;

  React.useEffect(() => {
    setSelectedRowKeys([]);
  }, [activeRecommendation]);

  const priorityOptions = React.useMemo(
    () =>
      Object.values(Priority).map(priority => ({
        label: (
          <span className="inline-flex items-center gap-1.5">
            {getPriorityVisualLabel(priority).icon}
            <span>{getPriorityVisualLabel(priority).label}</span>
          </span>
        ),
        value: priority,
      })),
    [],
  );

  const impactOptions = React.useMemo(
    () =>
      Object.values(ImpactLevel).map(impact => ({
        label: labelImpact(impact),
        value: impact,
      })),
    [],
  );

  const probabilityOptions = React.useMemo(
    () =>
      Object.values(ProbabilityLevel).map(probability => ({
        label: labelProbability(probability),
        value: probability,
      })),
    [],
  );

  const hasCoverageChanges =
    bulkEditDraft.isCore !== undefined ||
    bulkEditDraft.isSmoke !== undefined ||
    bulkEditDraft.isRegression !== undefined;

  const bulkChangesCount =
    Number(Boolean(bulkEditDraft.markAutomationCandidates)) +
    Number(bulkEditDraft.priority !== undefined) +
    Number(bulkEditDraft.status !== undefined) +
    Number(hasCoverageChanges);
  const manualCandidateCases = manualCasesForFunctionalities(testCases, projectId || '',
    filteredBulkFunctionalities.map(item => item.id));
  const selectedManualCandidateCases = manualCandidateCases.filter(item => selectedCandidateIds.includes(item.id));
  React.useEffect(() => {
    const eligible = new Set(manualCandidateCases.map(item => item.id));
    setSelectedCandidateIds(current => {
      const next = current.filter(id => eligible.has(id));
      return next.length === current.length ? current : next;
    });
  }, [testCases, filteredBulkFunctionalities]);
  React.useEffect(() => {
    if (!isBulkDrawerOpen) setSelectedCandidateIds([]);
  }, [isBulkDrawerOpen]);

  const riskOptions = React.useMemo(
    () =>
      Object.values(RiskLevel).map(risk => ({
        label: labelRisk(risk, t),
        value: risk,
      })),
    [t],
  );

  const moduleFilters = React.useMemo(
    () =>
      Array.from(new Set(functionalities.map(item => item.module).filter(Boolean)))
        .sort((left, right) => String(left).localeCompare(String(right)))
        .map(module => ({
          text: String(module),
          value: String(module),
        })),
    [functionalities],
  );
  const hasActiveTableFilters = React.useMemo(
    () =>
      Boolean(searchTerm.trim()) ||
      Boolean(activeRecommendation) ||
      Object.values(tableFilters).some(value => Array.isArray(value) && value.length > 0),
    [searchTerm, tableFilters, activeRecommendation],
  );
  const selectedModuleForReorder =
    tableFilters.module?.length === 1 ? String(tableFilters.module[0]) : null;
  const selectedModuleFunctionalities = React.useMemo(
    () =>
      selectedModuleForReorder
        ? functionalities
            .filter(item => item.module === selectedModuleForReorder)
            .sort((left, right) => {
              const sortOrderCompare =
                getStableFunctionalitySortOrder(left) - getStableFunctionalitySortOrder(right);
              return sortOrderCompare || String(left.id).localeCompare(String(right.id));
            })
        : [],
    [functionalities, selectedModuleForReorder],
  );
  const isModuleReorderAvailable = selectedModuleFunctionalities.length > 3;
  const isModuleReorderBlocked =
    Boolean(searchTerm.trim()) ||
    Boolean(activeRecommendation) ||
    Boolean(tableFilters.coverage?.length) ||
    Boolean(tableFilters.riskLevel?.length) ||
    Boolean(tableFilters.priority?.length) ||
    Boolean(tableFilters.status?.length);

  const handleClearTableFilters = React.useCallback(() => {
    setActiveRecommendation(null);
    setSearchTerm('');
    setTableFilters(INITIAL_TABLE_FILTERS);
  }, []);

  const openFunctionalityReorderModal = () => {
    if (isModuleReorderBlocked || !isModuleReorderAvailable) return;

    setFunctionalityReorderDraft(selectedModuleFunctionalities);
    setDraggedFunctionalityId(null);
    setIsFunctionalityReorderModalOpen(true);
  };

  const moveFunctionalityReorderDraftItem = (sourceId: string, targetId: string) => {
    if (sourceId === targetId) return;

    setFunctionalityReorderDraft(current => {
      const sourceIndex = current.findIndex(item => item.id === sourceId);
      const targetIndex = current.findIndex(item => item.id === targetId);
      if (sourceIndex < 0 || targetIndex < 0) return current;

      const next = [...current];
      const [movedFunctionality] = next.splice(sourceIndex, 1);
      next.splice(targetIndex, 0, movedFunctionality);
      return next;
    });
  };

  const handleSaveFunctionalityOrder = async () => {
    // Solo cambian las que se mueven de verdad; el resto conserva su sortOrder.
    const changedItems = planFunctionalityOrder(functionalityReorderDraft)
      .filter((item): item is typeof item & { documentId: string } => Boolean(item.documentId))
      .map(item => ({ documentId: item.documentId, sortOrder: item.sortOrder }));

    try {
      setIsFunctionalityReordering(true);
      if (changedItems.length > 0) {
        await reorder(changedItems);
      }
      setIsFunctionalityReorderModalOpen(false);
      setDraggedFunctionalityId(null);
      message.success('Orden de funcionalidades actualizado');
    } catch (error) {
      console.error('Qa planning functionality reorder failed:', error);
      message.error('No se pudo actualizar el orden de las funcionalidades.');
    } finally {
      setIsFunctionalityReordering(false);
    }
  };

  const statusFilters = React.useMemo(
    () =>
      FUNCTIONALITY_DEVELOPMENT_STATUSES.map(status => ({
          text: labelTestStatus(status, t),
        value: status,
      })),
    [t],
  );

  const coverageFilters = React.useMemo(
    () => [
      { text: 'Core business', value: 'core' },
      { text: 'Regresión', value: 'regression' },
      { text: 'Smoke', value: 'smoke' },
      { text: 'Con automatizacion', value: 'with-automation' },
      { text: 'Sin automatizacion', value: 'without-automation' },
      { text: 'Sin cobertura', value: 'without-coverage' },
    ],
    [],
  );

  const isRowSaving = React.useCallback((id: string) => savingIds.includes(id), [savingIds]);

  const saveRowUpdate = React.useCallback(
    async (record: Functionality, updates: Partial<Functionality>, successMessage?: string) => {
      const rowId = record.documentId || record.id;
      setSavingIds(current => [...current, rowId]);

      try {
        await save({
          ...record,
          ...updates,
        });
        if (successMessage) {
          message.success(successMessage);
        }
      } catch (error) {
        console.error('Qa planning save failed:', error);
        message.error('No se pudo guardar el cambio en la funcionalidad.');
      } finally {
        setSavingIds(current => current.filter(id => id !== rowId));
      }
    },
    [save],
  );

  const saveBulkUpdate = React.useCallback(
    async (updates: Partial<Functionality>, successMessage: string, targetRows?: Functionality[]) => {
      if (selectedRowKeys.length === 0 || isBulkSaving) return;

      const selectedRows = targetRows ?? selectedBulkFunctionalities;

      if (selectedRows.length === 0) return;

      const currentSavingIds = selectedRows.map(item => item.documentId || item.id);
      setIsBulkSaving(true);
      setSavingIds(current => [...current, ...currentSavingIds]);

      try {
        await bulkUpdate({ functionalities: selectedRows, updates });
        message.success(successMessage);
        setIsBulkDrawerOpen(false);
        setBulkModuleFilter([]);
        setSelectedRowKeys([]);
      } catch (error) {
        console.error('Qa planning bulk save failed:', error);
        message.error('No se pudo aplicar la actualización masiva.');
      } finally {
        setIsBulkSaving(false);
        setSavingIds(current => current.filter(id => !currentSavingIds.includes(id)));
      }
    },
    [bulkUpdate, isBulkSaving, selectedBulkFunctionalities, selectedRowKeys],
  );

  const applyBulkDraft = React.useCallback(async () => {
    if (isBulkSaving || isViewer) return;
    if (
      bulkEditDraft.priority === undefined &&
      bulkEditDraft.status === undefined &&
      !hasCoverageChanges && !bulkEditDraft.markAutomationCandidates
    ) {
      message.info('Selecciona al menos un cambio antes de aplicar la edición masiva.');
      return;
    }

    const updates: Partial<Functionality> = {};

    if (bulkEditDraft.priority !== undefined) {
      updates.priority = bulkEditDraft.priority;
    }

    if (bulkEditDraft.status !== undefined) {
      updates.status = bulkEditDraft.status;
    }

    if (bulkEditDraft.isCore !== undefined) {
      updates.isCore = bulkEditDraft.isCore;
    }
    if (bulkEditDraft.isSmoke !== undefined) {
      updates.isSmoke = bulkEditDraft.isSmoke;
    }
    if (bulkEditDraft.isRegression !== undefined) {
      updates.isRegression = bulkEditDraft.isRegression;
    }

    if (!bulkEditDraft.markAutomationCandidates) {
      await saveBulkUpdate(updates, 'Cambios masivos aplicados correctamente.', filteredBulkFunctionalities);
      return;
    }
    if (areTestCasesPending || hasTestCasesError || !filteredBulkFunctionalities.length) return;
    if (!selectedManualCandidateCases.length && !Object.keys(updates).length) return;
    setIsBulkSaving(true);
    setCandidateSaveError('');
    let confirmedCount = 0;
    let savedFunctionalities = 0;
    try {
      const result = await markManualCandidates(filteredBulkFunctionalities.map(item => item.id), selectedManualCandidateCases.map(item => item.id));
      confirmedCount = result.confirmed.length;
      if (result.failed) {
        setCandidateSaveError(`${confirmedCount} casos guardados como candidatos. Quedaron ${result.pending.length} sin confirmar; se detuvo en «${result.pending[0]?.title}». ${result.failed.message} Los demás cambios de funcionalidad no se aplicaron. Puedes revisar y reintentar.`);
        return;
      }
      if (Object.keys(updates).length) {
        for (const functionality of filteredBulkFunctionalities) {
          await save({ ...functionality, ...updates });
          savedFunctionalities += 1;
        }
      }
      message.success(`${confirmedCount} casos marcados como candidatos. Cambios aplicados.`);
      setIsBulkDrawerOpen(false);
      setBulkModuleFilter([]);
      setSelectedRowKeys([]);
    } catch {
      const pending = Object.keys(updates).length
        ? ` ${savedFunctionalities} funcionalidades confirmadas; pendientes de confirmar: ${filteredBulkFunctionalities.slice(savedFunctionalities).map(item => item.name).join(', ')}.` : '';
      setCandidateSaveError(`${confirmedCount} casos confirmados como candidatos.${pending} No se pudo completar la operación. Revisa los datos actualizados antes de reintentar.`);
    } finally {
      setIsBulkSaving(false);
    }
  }, [bulkEditDraft, hasCoverageChanges, saveBulkUpdate, filteredBulkFunctionalities, isBulkSaving, isViewer,
    areTestCasesPending, hasTestCasesError, markManualCandidates, save, selectedManualCandidateCases]);

  const detailPendingUpdates = React.useMemo<Partial<Functionality>>(() => {
    if (!selectedFunctionality || !detailEditDraft) return {};

    const updates: Partial<Functionality> = {};

    if (detailEditDraft.priority !== selectedFunctionality.priority) {
      updates.priority = detailEditDraft.priority;
    }

    if (detailEditDraft.impactLevel !== selectedFunctionality.impactLevel) {
      updates.impactLevel = detailEditDraft.impactLevel;
    }

    if (detailEditDraft.probabilityLevel !== selectedFunctionality.probabilityLevel) {
      updates.probabilityLevel = detailEditDraft.probabilityLevel;
    }

    if (
      detailEditDraft.impactLevel !== selectedFunctionality.impactLevel ||
      detailEditDraft.probabilityLevel !== selectedFunctionality.probabilityLevel
    ) {
      updates.riskLevel = detailCalculatedRisk;
    }

    if (detailEditDraft.isCore !== Boolean(selectedFunctionality.isCore)) {
      updates.isCore = detailEditDraft.isCore;
    }

    if (detailEditDraft.isSmoke !== Boolean(selectedFunctionality.isSmoke)) {
      updates.isSmoke = detailEditDraft.isSmoke;
    }

    if (detailEditDraft.isRegression !== Boolean(selectedFunctionality.isRegression)) {
      updates.isRegression = detailEditDraft.isRegression;
    }

    if (detailEditDraft.status !== selectedFunctionality.status) {
      updates.status = detailEditDraft.status;
    }

    if ((detailEditDraft.sprint || '') !== (selectedFunctionality.sprint || '')) {
      updates.sprint = detailEditDraft.sprint || undefined;
    }

    if (detailEditDraft.markRecentChange) {
      updates.lastFunctionalChangeAt = new Date().toISOString().split('T')[0];
    }

    return updates;
  }, [detailCalculatedRisk, detailEditDraft, selectedFunctionality]);

  const hasDetailChanges = Object.keys(detailPendingUpdates).length > 0;

  const saveDetailChanges = React.useCallback(async () => {
    if (!selectedFunctionality || isViewer || !isClassificationExpanded || !hasDetailChanges) return;

    await saveRowUpdate(selectedFunctionality, detailPendingUpdates, 'Funcionalidad actualizada correctamente.');
  }, [detailPendingUpdates, hasDetailChanges, isClassificationExpanded, isViewer, saveRowUpdate, selectedFunctionality]);

  const applyDetailRecommendation = React.useCallback(() => {
    if (!selectedFunctionality || !detailEditDraft) return;

    let changed = false;
    const nextDraft: DetailEditDraft = { ...detailEditDraft };

    if (selectedFunctionality.priority === Priority.CRITICAL && !nextDraft.isSmoke) {
      nextDraft.isSmoke = true;
      changed = true;
    }

    if (isHighPriorityFunctionality(selectedFunctionality) && !nextDraft.isRegression) {
      nextDraft.isRegression = true;
      changed = true;
    }

    if (isRecentlyChanged(selectedFunctionality) && !nextDraft.markRecentChange) {
      nextDraft.markRecentChange = true;
      changed = true;
    }

    if (!changed) {
      message.info('Esta funcionalidad ya refleja la recomendación actual.');
      return;
    }

    setIsClassificationExpanded(true);
    setDetailEditDraft(nextDraft);
    message.success('Recomendación aplicada al formulario. Recuerda guardar los cambios.');
  }, [detailEditDraft, selectedFunctionality]);

  const handleTableChange = React.useCallback((filters: Record<string, FilterValue | null>) => {
    setTableFilters({
      module: (filters.module as React.Key[] | null) || null,
      coverage: (filters.coverage as React.Key[] | null) || null,
      riskLevel: (filters.riskLevel as React.Key[] | null) || null,
      priority: (filters.priority as React.Key[] | null) || null,
      status: (filters.status as React.Key[] | null) || null,
    });
  }, []);

  const columns = React.useMemo<ColumnsType<Functionality>>(
    () => [
      {
        title: (
          <span className="text-[11px] font-bold uppercase tracking-wider text-qa-secondary">ID</span>
        ),
        dataIndex: 'id',
        key: 'id',
        align: 'center',
        width: 92,
        render: (value: string) => (
          <span className="whitespace-nowrap font-medium text-qa-text">{value}</span>
        ),
      },
      {
        title: (
          <span className="text-[11px] font-bold uppercase tracking-wider text-qa-secondary">
            Módulo
          </span>
        ),
        dataIndex: 'module',
        key: 'module',
        align: 'center',
        width: 120,
        filters: moduleFilters,
        filteredValue: tableFilters.module,
        onFilter: (value: boolean | React.Key, record: Functionality) =>
          record.module === String(value),
        render: (value?: string) => value || 'N/A',
      },
      {
        title: (
          <span className="whitespace-nowrap text-[11px] font-bold uppercase tracking-wider text-qa-secondary">
            Funcionalidad
          </span>
        ),
        dataIndex: 'name',
        key: 'name',
        ellipsis: true,
        width: 320,
        render: (value: string, record: Functionality) => {
          const recentChangeLabel = formatRecentChangeBadge(record.lastFunctionalChangeAt);
          const automatedCount = automatedCaseCountByFunctionality.get(record.id) || 0;
          const automationTools = Array.from(automatedToolsByFunctionality.get(record.id) || []);

          return (
            <div className="flex min-w-0 max-w-[360px] flex-col gap-1">
              <div className="flex min-w-0 items-center gap-1.5">
                <Tooltip title={value}>
                  <span className="block truncate text-sm font-medium leading-5 text-qa-text">
                    {value}
                  </span>
                </Tooltip>
                {automatedCount > 0 ? (
                  <Tooltip
                    title={
                      automationTools.length > 0
                        ? `${automatedCount} caso(s) automatizado(s) - ${automationTools.join(', ')}`
                        : `${automatedCount} caso(s) automatizado(s)`
                    }
                  >
                    <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-qa-accent-soft text-qa-primary ring-1 ring-qa-accent/30">
                      <ThunderboltOutlined className="text-[11px]" />
                    </span>
                  </Tooltip>
                ) : null}
              </div>
              {recentChangeLabel ? (
                <Tooltip title={`Último cambio funcional: ${record.lastFunctionalChangeAt}`}>
                  <span className="inline-flex w-fit max-w-full items-center gap-1 rounded-full border border-qa-accent/30 bg-qa-accent-soft px-2 py-0.5 text-[11px] font-medium text-qa-primary">
                    <Clock3 size={11} strokeWidth={2} />
                    <span className="truncate">{recentChangeLabel}</span>
                  </span>
                </Tooltip>
              ) : null}
            </div>
          );
        },
      },
      {
        title: (
          <span className="whitespace-nowrap text-[11px] font-bold uppercase tracking-wider text-qa-secondary">
            Casos
          </span>
        ),
        key: 'cases',
        align: 'center',
        width: 60,
        render: (_: unknown, record: Functionality) => {
          const count = testCaseCountByFunctionality.get(record.id) || 0;

          return (
            <div className="flex min-w-[24px] flex-col items-center">
              <Button
                type="link"
                size="small"
                aria-label={`Ver ${count} casos de prueba de ${record.name}`}
                onClick={event => {
                  event.stopPropagation();
                  openTestCaseDrawer(record);
                }}
                className={`!px-2 text-sm font-semibold hover:underline ${
                  count > 0 ? 'text-qa-text' : 'text-amber-700'
                }`}
              >
                {count}
              </Button>
            </div>
          );
        },
      },
      {
        title: (
          <span className="whitespace-nowrap text-[11px] font-bold uppercase tracking-wider text-qa-secondary">
            Cobertura
          </span>
        ),
        key: 'coverage',
        align: 'center',
        width: 170,
        filters: coverageFilters,
        filteredValue: tableFilters.coverage,
        onFilter: (value: boolean | React.Key, record: Functionality) =>
          matchesCoverageFilter(record, String(value)),
        render: (_: unknown, record: Functionality) => {
          const coverageItems = getCoverageSummary(record);

          return (
            <div className="flex min-w-0 flex-wrap justify-center gap-1">
              {coverageItems.length > 0 ? (
                coverageItems.map(item => (
                  <Tooltip key={item.key} title={
                      item.key === 'core'
                        ? 'Core business: funcionalidades esenciales del negocio'
                        : item.key === 'smoke'
                          ? 'Smoke: validar en cada release'
                          : 'Regresión: revalidar ante cambios'
                    } placement="top">
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-qa-text">
                      {getCoverageChipIcon(item.key)}
                      <span>{item.label}</span>
                    </span>
                  </Tooltip>
                ))
              ) : (
                <span className="inline-flex h-6 items-center rounded-full border border-qa-border bg-qa-bg px-2 text-[11px] font-semibold text-qa-secondary">
                  Sin cobertura
                </span>
              )}
            </div>
          );
        },
      },
      {
        title: (
          <span className="whitespace-nowrap text-[11px] font-bold uppercase tracking-wider text-qa-secondary">
            Prioridad
          </span>
        ),
        dataIndex: 'priority',
        key: 'priority',
        align: 'center',
        width: 88,
        filters: Object.values(Priority).map(priority => ({
          text: getPriorityVisualLabel(priority).label,
          value: priority,
        })),
        filteredValue: tableFilters.priority,
        onFilter: (value: boolean | React.Key, record: Functionality) => record.priority === value,
        render: (priority: Priority, record: Functionality) => (
          <Tooltip
            title={`${getPriorityVisualLabel(priority).label}: definir orden de ejecución`}
            placement="top"
            styles={{ root: INFO_TOOLTIP_OVERLAY_STYLE, container: INFO_TOOLTIP_INNER_STYLE }}
          >
            <div onClick={event => event.stopPropagation()}>
              <Dropdown
                trigger={isViewer || isRowSaving(record.documentId || record.id) ? [] : ['click']}
                placement="bottomLeft"
                menu={{
                  items: Object.values(Priority).map(value => ({
                    key: value,
                    label: (
                      <div className="inline-flex items-center gap-1.5 py-0.5">
                        <span className={PRIORITY_TEXT_CLASSNAMES[value]}>
                          {getPriorityVisualLabel(value).icon}
                        </span>
                        <span className="text-xs font-semibold text-qa-text">
                          {getPriorityVisualLabel(value).label}
                        </span>
                      </div>
                    ),
                  })),
                  selectable: true,
                  selectedKeys: [priority],
                  onClick: ({ key }) => void saveRowUpdate(record, { priority: key as Priority }),
                }}
                classNames={{ root: '[&_.ant-dropdown-menu]:rounded-2xl [&_.ant-dropdown-menu]:p-1 [&_.ant-dropdown-menu-item]:rounded-xl [&_.ant-dropdown-menu-item]:px-3 [&_.ant-dropdown-menu-item]:py-2' }}
              >
                <button
                  type="button"
                  disabled={isViewer || isRowSaving(record.documentId || record.id)}
                  className={`inline-flex h-7 w-7 items-center justify-center rounded-full ${PRIORITY_TEXT_CLASSNAMES[priority]} ${
                    isViewer || isRowSaving(record.documentId || record.id)
                      ? 'cursor-not-allowed opacity-70'
                      : 'hover:bg-qa-bg hover:opacity-85'
                  }`}
                >
                  {getPriorityVisualLabel(priority).icon}
                </button>
              </Dropdown>
            </div>
          </Tooltip>
        ),
      },
      {
        title: (
          <span className="text-[11px] font-bold uppercase tracking-wider text-qa-secondary">
            Impacto
          </span>
        ),
        dataIndex: 'impactLevel',
        key: 'impactLevel',
        align: 'center',
        width: 110,
        render: (impact: ImpactLevel, record: Functionality) => (
          <Tooltip
            title={repairMojibakeText(getImpactLevelText(impact))}
            placement="topLeft"
            styles={{ root: INFO_TOOLTIP_OVERLAY_STYLE, container: INFO_TOOLTIP_INNER_STYLE }}
          >
            <div onClick={event => event.stopPropagation()}>
              <InlineChipSelect
                value={impact}
                disabled={isViewer || isRowSaving(record.documentId || record.id)}
                options={impactOptions}
                chipClassName={IMPACT_BADGE_CLASSNAMES[impact]}
                onSelect={value => void saveRowUpdate(record, { impactLevel: value })}
                getDescription={value => repairMojibakeText(getImpactLevelText(value))}
              />
            </div>
          </Tooltip>
        ),
      },
      {
        title: (
          <span className="text-[11px] font-bold uppercase tracking-wider text-qa-secondary">
            Probabilidad
          </span>
        ),
        dataIndex: 'probabilityLevel',
        key: 'probabilityLevel',
        align: 'center',
        width: 122,
        render: (probability: ProbabilityLevel, record: Functionality) => (
          <Tooltip
            title={repairMojibakeText(getProbabilityImpactText(probability))}
            placement="topLeft"
            styles={{ root: INFO_TOOLTIP_OVERLAY_STYLE, container: INFO_TOOLTIP_INNER_STYLE }}
          >
            <div onClick={event => event.stopPropagation()}>
              <InlineChipSelect
                value={probability}
                disabled={isViewer || isRowSaving(record.documentId || record.id)}
                options={probabilityOptions}
                chipClassName={PROBABILITY_BADGE_CLASSNAMES[probability]}
                onSelect={value => void saveRowUpdate(record, { probabilityLevel: value })}
                getDescription={value => repairMojibakeText(getProbabilityImpactText(value))}
              />
            </div>
          </Tooltip>
        ),
      },
      {
        title: (
          <span className="whitespace-nowrap text-[11px] font-bold uppercase tracking-wider text-qa-secondary">
            Riesgo
          </span>
        ),
        dataIndex: 'riskLevel',
        key: 'riskLevel',
        align: 'center',
        width: 88,
        filters: riskOptions.map(option => ({ text: option.label, value: option.value })),
        filteredValue: tableFilters.riskLevel,
        onFilter: (value: boolean | React.Key, record: Functionality) => record.riskLevel === value,
        render: (risk: RiskLevel) => (
          <Tooltip title={`${labelRisk(risk, t)}: medir impacto`} placement="top">
            <span
              className={`inline-flex h-3 w-3 rounded-full shadow-sm ring-1 ring-black/5 ${RISK_DOT_CLASSNAMES[risk]}`}
            />
          </Tooltip>
        ),
      },
      {
        title: (
          <span className="whitespace-nowrap text-[11px] font-bold uppercase tracking-wider text-qa-secondary">
            Estado
          </span>
        ),
        dataIndex: 'status',
        key: 'status',
        align: 'center',
        width: 120,
        filters: statusFilters,
        filteredValue: tableFilters.status,
        onFilter: (value: boolean | React.Key, record: Functionality) => record.status === value,
        render: (status: TestStatus) => {
          const config = STATUS_BADGE_CONFIG[status] || FALLBACK_STATUS_BADGE_CONFIG;
          const statusChipClassName =
            STATUS_CHIP_CLASSNAMES[status] || 'border-qa-border bg-qa-bg text-qa-secondary';

          return (
            <div
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-1 text-[11px] font-semibold leading-none ${statusChipClassName}`}
            >
              <span className={`h-2 w-2 rounded-full ${config.dot}`} />
              {labelTestStatus(status, t)}
            </div>
          );
        },
      },
    ],
    [
      coverageFilters,
      impactOptions,
      automatedCaseCountByFunctionality,
      automatedToolsByFunctionality,
      isRowSaving,
      isViewer,
      moduleFilters,
      priorityOptions,
      probabilityOptions,
      riskOptions,
      saveRowUpdate,
      statusFilters,
      t,
      tableFilters,
      testCaseCountByFunctionality,
      openTestCaseDrawer,
    ],
  );

  const orderedColumns = React.useMemo<ColumnsType<Functionality>>(() => {
    return PLANNING_TABLE_COLUMN_ORDER.map(columnKey =>
      columns.find(column => String(column.key) === columnKey),
    )
      .filter((column): column is ColumnsType<Functionality>[number] => Boolean(column))
      .filter(column => visibleColumnKeys.includes(String(column.key) as PlanningColumnKey));
  }, [columns, visibleColumnKeys]);

  const visibleColumnCount = visibleColumnKeys.length;

  const handleVisibleColumnToggle = React.useCallback((columnKey: PlanningColumnKey) => {
    setVisibleColumnKeys(previous => {
      if (previous.includes(columnKey)) {
        if (previous.length === 1) return previous;
        return previous.filter(key => key !== columnKey);
      }

      return PLANNING_TABLE_COLUMN_ORDER.filter(key => key === columnKey || previous.includes(key));
    });
  }, []);

  const restoreAllColumns = React.useCallback(() => {
    setVisibleColumnKeys([...DEFAULT_VISIBLE_COLUMN_KEYS]);
  }, []);

  const columnSettingsContent = React.useMemo(
    () => (
      <div className="w-[min(260px,calc(100vw-4rem))] space-y-3">
        <div className="border-b border-qa-border pb-2">
          <div className="text-sm font-semibold text-qa-text">Columnas visibles</div>
          <div className="mt-1 text-xs leading-5 text-qa-secondary">
            Elige qué columnas quieres ver en la tabla. Esta preferencia se guarda automáticamente.
          </div>
        </div>
        <div className="grid gap-2">
          {PLANNING_TABLE_COLUMN_OPTIONS.map(option => {
            const checked = visibleColumnKeys.includes(option.key);
            const disableToggle = checked && visibleColumnCount === 1;

            return (
              <label
                key={option.key}
                className={`flex cursor-pointer items-center gap-3 rounded-xl px-2 py-1.5 transition ${
                  disableToggle ? 'cursor-not-allowed opacity-60' : 'hover:bg-qa-bg'
                }`}
              >
                <Checkbox
                  checked={checked}
                  disabled={disableToggle}
                  onChange={() => handleVisibleColumnToggle(option.key)}
                />
                <span className="text-sm text-qa-text">{option.label}</span>
              </label>
            );
          })}
        </div>
        <div className="flex items-center justify-between border-t border-qa-border pt-2">
          <span className="text-xs text-qa-secondary">{visibleColumnCount} columnas activas</span>
          <Button type="link" size="small" className="px-0" onClick={restoreAllColumns}>
            Mostrar todas
          </Button>
        </div>
      </div>
    ),
    [handleVisibleColumnToggle, restoreAllColumns, visibleColumnCount, visibleColumnKeys],
  );

  const tableColumns = React.useMemo<ColumnsType<Functionality>>(
    () => [
      ...orderedColumns,
      {
        title: (
          <Popover
            trigger="click"
            placement="bottomRight"
            content={columnSettingsContent}
            classNames={{ root: '[&_.ant-popover-inner]:rounded-2xl [&_.ant-popover-inner]:p-4' }}
          >
            <Button
              type="text"
              size="small"
              icon={<Settings2 size={16} />}
              aria-label="Columnas visibles"
              title="Columnas visibles"
            />
          </Popover>
        ),
        key: 'actions',
        width: 44,
        fixed: 'right',
        align: 'center',
        render: (_: unknown, record: Functionality) => (
          <div
            className="flex items-center justify-center"
            onClick={event => event.stopPropagation()}
          >
            <Button
              size="small"
              aria-label={`Ver detalle de ${record.name}`}
              className="rounded-full border-qa-border px-1.5 text-xs font-medium text-qa-text"
              onClick={() => setSelectedFunctionality(record)}
            >
              ...
            </Button>
          </div>
        ),
      },
    ],
    [orderedColumns, columnSettingsContent],
  );

  const tableScrollWidth = tableColumns.reduce(
    (total, column) => total + (typeof column.width === 'number' ? column.width : 120),
    isViewer ? 0 : 36,
  );

  const expandable = React.useMemo<ExpandableConfig<Functionality>>(
    () => ({
      columnWidth: 56,
      expandIcon: ({ expanded, onExpand, record }) => (
        <button
          type="button"
          aria-label={
            expanded ? 'Ocultar detalle de la funcionalidad' : 'Ver detalle de la funcionalidad'
          }
          className="flex h-7 w-7 items-center justify-center rounded-full border border-qa-border bg-white text-qa-secondary transition-colors hover:border-qa-accent/30 hover:text-qa-primary"
          onClick={event => onExpand(record, event)}
        >
          {expanded ? (
            <MinusOutlined className="text-[10px]" />
          ) : (
            <PlusOutlined className="text-[10px]" />
          )}
        </button>
      ),
      expandedRowRender: record => (
        <div className="rounded-2xl bg-qa-bg p-5">
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            <div>
              <Text strong>Funcionalidad</Text>
              <Paragraph className="!mb-0 !mt-2 text-sm text-qa-text">{record.name}</Paragraph>
            </div>
            <div>
              <Text strong>Módulo</Text>
              <Paragraph className="!mb-0 !mt-2 text-sm text-qa-text">
                {record.module || 'N/A'}
              </Paragraph>
            </div>
            <div>
              <Text strong>Sprint</Text>
              <Paragraph className="!mb-0 !mt-2 text-sm text-qa-text">
                {record.sprint || 'N/A'}
              </Paragraph>
            </div>
            <div>
              <Text strong>Roles autorizados</Text>
              <Paragraph className="!mb-0 !mt-2 whitespace-pre-wrap text-sm text-qa-text">
                {record.roles.length > 0 ? record.roles.join(', ') : 'Sin roles registrados.'}
              </Paragraph>
            </div>
            <div>
              <Text strong>Jira</Text>
              <Paragraph className="!mb-0 !mt-2 text-sm text-qa-text">
                {record.jiraIssueKey || record.jiraTaskUrl || 'Sin vínculo Jira.'}
              </Paragraph>
            </div>
            <div>
              <Text strong>Último cambio funcional</Text>
              <Paragraph className="!mb-0 !mt-2 text-sm text-qa-text">
                {record.lastFunctionalChangeAt || 'No marcado.'}
              </Paragraph>
            </div>
            <div>
              <Text strong>Fecha de entrega</Text>
              <Paragraph className="!mb-0 !mt-2 text-sm text-qa-text">
                {record.deliveryDate || 'N/A'}
              </Paragraph>
            </div>
            <div>
              <Text strong>Unidad de entrega</Text>
              <Paragraph className="!mb-0 !mt-2 text-sm text-qa-text">
                {record.deliveryUnitName || 'N/A'}
              </Paragraph>
            </div>
          </div>
        </div>
      ),
    }),
    [],
  );

  const sidePanelContent =
    isBulkDrawerOpen ? (
      <div className="space-y-5">
        <div
          data-testid="qa-bulk-drawer-header"
          className="relative rounded-[24px] border border-qa-border bg-white p-4 shadow-sm"
        >
            <Button type="text" className="!absolute right-3 top-3" onClick={() => setIsBulkDrawerOpen(false)}>
              Cerrar
            </Button>

          <div className="grid grid-cols-1 items-start gap-5 pt-1 lg:grid-cols-[minmax(0,0.7fr)_minmax(0,1fr)]">
            <div className="min-w-0 space-y-2">
            <div className="flex items-center gap-2">
              <Title level={5} className="!mb-1 !mt-0 text-qa-text">
                Alcance de la evaluación
              </Title>
              <Tooltip title="Selecciona las funcionalidades para evaluar su cobertura, riesgo y prioridad.">
                <button type="button" aria-label="Información sobre el alcance de la evaluación" className="inline-flex text-qa-muted hover:text-qa-primary focus-visible:outline-2 focus-visible:outline-qa-primary">
                  <InfoCircleOutlined aria-hidden="true" />
                </button>
              </Tooltip>
            </div>

              <label htmlFor="qa-bulk-module-filter" className="block text-sm font-medium text-qa-text">
                Filtrar por módulos
              </label>
              <Select
                id="qa-bulk-module-filter"
                aria-label="Filtrar por módulos en edición masiva"
                mode="multiple"
                allowClear
                showSearch
                optionFilterProp="label"
                maxTagCount="responsive"
                className="w-full"
                placeholder="Seleccionar módulos del proyecto"
                options={bulkModuleOptions}
                value={bulkModuleFilter}
                onChange={modules => {
                  const addedModules = modules.filter(module => !bulkModuleFilter.includes(module));
                  const removedModules = bulkModuleFilter.filter(module => !modules.includes(module));
                  setBulkModuleFilter(modules);
                  setSelectedRowKeys(current => functionalities
                    .filter(item => {
                      const module = item.module || '';
                      if (removedModules.includes(module)) return false;
                      if (modules.length > 0 && !modules.includes(module)) return false;
                      return addedModules.includes(module) || current.includes(item.documentId || item.id);
                    })
                    .map(item => item.documentId || item.id),
                  );
                  if (addedModules.length > 0) {
                    setActiveBulkTab(`module:${addedModules[addedModules.length - 1]}`);
                  } else if (!modules.some(module => `module:${module}` === resolvedBulkTab)) {
                    setActiveBulkTab(modules.length > 0 ? `module:${modules[0]}` : 'all');
                  }
                }}
                disabled={isBulkSaving}
              />
              <Text type="secondary" className="block text-xs">
                Al elegir módulos se seleccionan todas sus funcionalidades del proyecto. Puedes quitar las que no quieras editar en la lista.
              </Text>
            </div>
            <div
              data-testid="qa-bulk-edit-fields"
              className="min-w-0"
            >
              <div className="grid grid-cols-1 items-start gap-3 pt-8 sm:pt-0 xl:grid-cols-[minmax(0,3fr)_minmax(180px,1fr)]">
                <div className="min-w-0 space-y-2">
                  <div className="flex items-center gap-2">
                    <Text strong className="block">Clasificación de cobertura</Text>
                    <Tooltip title="Define qué categorías aplican a las funcionalidades seleccionadas. Una funcionalidad puede pertenecer a varias. Sin selección se conserva la clasificación actual. Pulsa de nuevo una opción para deshacerla; excluir solo quita esa categoría.">
                      <button type="button" aria-label="Información sobre la clasificación de cobertura" className="inline-flex text-qa-muted hover:text-qa-primary focus-visible:outline-2 focus-visible:outline-qa-primary">
                        <InfoCircleOutlined aria-hidden="true" />
                      </button>
                    </Tooltip>
                  </div>
                  {filteredBulkFunctionalities.length === 0 ? (
                    <Text type="secondary" className="block text-sm">
                      Selecciona funcionalidades para evaluar su cobertura
                    </Text>
                  ) : null}
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {[
                      {
                        key: 'isCore' as const, label: 'Core business', icon: Building2,
                        description: 'Funcionalidades esenciales del negocio.',
                        iconClassName: 'text-qa-primary',
                      },
                      {
                        key: 'isSmoke' as const, label: 'Smoke', icon: Flame,
                        description: 'Validaciones básicas para comprobar que lo principal funciona.',
                        iconClassName: 'text-orange-600',
                      },
                      {
                        key: 'isRegression' as const, label: 'Regresión', icon: RefreshCw,
                        description: 'Validaciones para comprobar que los cambios no afectan lo existente.',
                        iconClassName: 'text-violet-600',
                      },
                    ].map(item => (
                      <div
                        key={item.key}
                        className="min-w-0 rounded-xl border border-qa-border bg-white px-3 py-2"
                      >
                        <div className="flex flex-col items-start gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2" title={item.description}>
                              <item.icon size={15} aria-hidden="true" className={`shrink-0 ${item.iconClassName}`} />
                              <span id={`bulk-coverage-${item.key}`} className="text-sm font-medium text-qa-text">{item.label}</span>
                            </div>
                            <span className="mt-1 block text-xs font-normal text-qa-secondary">
                              {filteredBulkFunctionalities.filter(functionality => functionality[item.key]).length} de{' '}
                              {filteredBulkFunctionalities.length} incluidas
                            </span>
                          </div>
                          <div
                            role="group"
                            aria-labelledby={`bulk-coverage-${item.key}`}
                            className="flex w-full min-w-0 flex-wrap gap-1"
                          >
                            {[
                              {
                                label: 'Incluir', value: true, icon: <Check size={12} aria-hidden="true" />,
                                tooltip: `Añade ${item.label} a las funcionalidades seleccionadas.`,
                                activeClassName: '!border-emerald-600 !bg-emerald-600 !font-semibold !text-white hover:!border-emerald-600 hover:!bg-emerald-700 hover:!text-white',
                                idleClassName: '!border-emerald-100 !text-emerald-700 hover:!bg-emerald-50',
                              },
                              {
                                label: 'Excluir', value: false, icon: <MinusOutlined aria-hidden="true" />,
                                tooltip: `Quita ${item.label} de las funcionalidades seleccionadas.`,
                                activeClassName: '!border-rose-600 !bg-rose-600 !font-semibold !text-white hover:!border-rose-600 hover:!bg-rose-700 hover:!text-white',
                                idleClassName: '!border-rose-100 !text-rose-600 hover:!bg-rose-50',
                              },
                            ].map(option => (
                              <Tooltip key={option.label} title={option.tooltip}>
                                <Button
                                  size="small"
                                  icon={option.icon}
                                  aria-pressed={bulkEditDraft[item.key] === option.value}
                                  className={`flex-1 ${bulkEditDraft[item.key] === option.value ? option.activeClassName : option.idleClassName}`}
                                  disabled={isBulkSaving || filteredBulkFunctionalities.length === 0}
                                  onClick={() => setBulkEditDraft(current => ({
                                    ...current,
                                    [item.key]: current[item.key] === option.value ? undefined : option.value,
                                  }))}
                                >
                                  {option.label}
                                </Button>
                              </Tooltip>
                            ))}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div
                    data-testid="qa-bulk-summary"
                    className="px-4 py-3 text-sm text-qa-secondary"
                  >
                    Se aplicarán {bulkChangesCount} cambios configurados a {filteredBulkFunctionalities.length} funcionalidades.
                    {bulkEditDraft.markAutomationCandidates && <div className="mt-1">
                      {selectedManualCandidateCases.length} de {manualCandidateCases.length} casos manuales seleccionados pasarán a Candidata.
                    </div>}
                  </div>

                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-1 xl:pt-7">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <Text strong>Prioridad</Text>
                      <Tooltip title="Indica qué funcionalidades deben atenderse primero al planificar las pruebas. Una prioridad más alta ayuda a dar preferencia a su validación; no cambia su estado de desarrollo.">
                        <button type="button" aria-label="Qué significa la prioridad" className="inline-flex items-center text-qa-muted hover:text-qa-primary focus-visible:outline-2 focus-visible:outline-qa-primary">
                          <InfoCircleOutlined aria-hidden="true" />
                        </button>
                      </Tooltip>
                    </div>
                    <Select
                      aria-label="Prioridad"
                      className="w-full"
                      value={bulkEditDraft.priority}
                      allowClear
                      placeholder="Sin cambio"
                      options={priorityOptions}
                      onChange={value =>
                        setBulkEditDraft(current => ({ ...current, priority: value }))
                      }
                    />
                  </div>
                  <div className="space-y-2">
                    <div>
                      <Text strong>Estado de desarrollo</Text>
                    </div>
                    <Select
                      aria-label="Estado de desarrollo"
                      className="w-full"
                      value={bulkEditDraft.status}
                      allowClear
                      placeholder="Sin cambio"
                      options={FUNCTIONALITY_DEVELOPMENT_STATUSES.map(status => ({
                        label: labelTestStatus(status, t),
                        value: status,
                      }))
                      }
                      onChange={value =>
                        setBulkEditDraft(current => ({
                          ...current,
                          status: value,
                        }))
                      }
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div data-testid="qa-candidate-section" className="mt-4 min-w-0 rounded-xl border border-qa-border p-3">
            <Checkbox checked={Boolean(bulkEditDraft.markAutomationCandidates)}
              disabled={isBulkSaving || areTestCasesPending || hasTestCasesError || !filteredBulkFunctionalities.length}
              onChange={event => { setCandidateSaveError(''); setBulkEditDraft(current => ({ ...current, markAutomationCandidates: event.target.checked })); }}>
              Candidatas a automatización
            </Checkbox>
            <Text type="secondary" className="mt-1 block text-xs">
              Elige los casos manuales que quieras marcar como candidatos.
            </Text>
            {bulkEditDraft.markAutomationCandidates && !areTestCasesPending && !hasTestCasesError &&
              <AutomationCandidatePicker functionalities={filteredBulkFunctionalities}
                cases={testCases.filter(item => item.projectId === projectId)} selectedIds={selectedCandidateIds}
                disabled={isBulkSaving} onChange={setSelectedCandidateIds} />}
            {hasTestCasesError && <Alert type="error" title="No se pudieron cargar los casos."
              action={<Button size="small" onClick={() => void refetchTestCases()}>Reintentar</Button>} />}
            {candidateSaveError && <Alert className="mt-2" type="warning" title={candidateSaveError} />}
          </div>
          {isBulkNoticeVisible && (
            <Alert
              type="info"
              title="Los cambios solo se aplicarán a los campos que modifiques aquí."
              closable
              onClose={() => setIsBulkNoticeVisible(false)}
              className="mt-4 rounded-2xl"
            />
          )}
        </div>

        <div
          data-testid="qa-bulk-selected-list"
          className="rounded-[24px] border border-qa-border bg-white p-4 shadow-sm"
        >
          <div className="flex items-center justify-between gap-3">
            <Text strong>Selecciona las funcionalidades candidatas</Text>
            <Text type="secondary" className="text-xs">
              {filteredBulkFunctionalities.length} de {bulkAvailableFunctionalities.length}
            </Text>
          </div>
          <Input
            aria-label="Buscar funcionalidades en edición masiva"
            placeholder="Buscar funcionalidades"
            allowClear
            className="mt-3"
            value={bulkFunctionalitySearch}
            onChange={event => setBulkFunctionalitySearch(event.target.value)}
          />
          <Tabs
            activeKey={resolvedBulkTab}
            onChange={setActiveBulkTab}
            className="mt-3 min-w-0"
            items={bulkTabs.map(tab => {
              const available = bulkAvailableFunctionalities.filter(item =>
                tab.module === null || (item.module || '') === tab.module,
              );
              const rows = searchedBulkFunctionalities.filter(item =>
                tab.module === null || (item.module || '') === tab.module,
              );
              const selectedCount = available.filter(item => selectedRowKeys.includes(item.documentId || item.id)).length;
              const rowKeys: React.Key[] = rows.map(item => item.documentId || item.id);
              const selectedRowsCount = rowKeys.filter(key => selectedRowKeys.includes(key)).length;
              const allRowsSelected = rowKeys.length > 0 && selectedRowsCount === rowKeys.length;
              return {
                key: tab.key,
                label: `${tab.label} (${selectedCount}/${available.length})`,
                children: (
                  <div className="grid max-h-[45vh] grid-cols-1 gap-2 overflow-y-auto rounded-2xl border border-qa-border bg-qa-bg p-3 md:grid-cols-2">
                    <div className="col-span-full pb-1">
                      <Checkbox
                        checked={allRowsSelected}
                        indeterminate={selectedRowsCount > 0 && !allRowsSelected}
                        disabled={isBulkSaving || rowKeys.length === 0}
                        onChange={event => {
                          const checked = event.target.checked;
                          setSelectedRowKeys(current => checked
                            ? Array.from(new Set([...current, ...rowKeys]))
                            : current.filter(key => !rowKeys.includes(key)),
                          );
                        }}
                      >
                        {allRowsSelected ? 'Quitar las selecciones' : 'Seleccionar todo'}
                      </Checkbox>
                      <Text type="secondary" className="ml-2 text-xs">
                        {bulkFunctionalitySearch.trim() ? 'Resultados de esta pestaña' : 'Funcionalidades de esta pestaña'}
                      </Text>
                    </div>
                    {rows.length === 0 && (
                      <Text type="secondary" className="col-span-full">No hay funcionalidades que coincidan con los filtros.</Text>
                    )}
                    {rows.map(item => (
                      <div
                        key={item.documentId || item.id}
                        className="flex min-w-0 items-start gap-3 rounded-xl border border-qa-border bg-white px-3 py-2"
                      >
                        <Checkbox
                          checked={selectedRowKeys.includes(item.documentId || item.id)}
                          aria-label={`Seleccionar ${item.name}`}
                          disabled={isBulkSaving}
                          className="mt-1"
                          onChange={event => {
                            const key = item.documentId || item.id;
                            setSelectedRowKeys(current => event.target.checked
                              ? [...current, key]
                              : current.filter(selectedKey => selectedKey !== key),
                            );
                          }}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="break-words text-sm font-semibold text-qa-text">{item.name}</div>
                          <div className="mt-1 text-xs text-qa-secondary">
                            {item.id} · {item.module || 'Sin módulo'}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-qa-secondary">
                            {areTestCasesPending ? 'Cargando casos…' : hasTestCasesError ? (
                              <span>No se pudieron consultar los casos</span>
                            ) : (testCaseCountByFunctionality.get(item.id) || 0) > 0 ? (
                              <span>
                                {testCaseCountByFunctionality.get(item.id)}{' '}
                                {testCaseCountByFunctionality.get(item.id) === 1 ? 'caso' : 'casos'} de prueba
                              </span>
                            ) : (
                              <>
                                <span>Sin casos</span>
                                <span aria-hidden="true">·</span>
                                <a
                                  href={`${location.pathname}?${new URLSearchParams({ testCasesFor: item.id })}`}
                                  target="_blank"
                                  // This same-origin tab inherits the app's sessionStorage login.
                                  rel="opener"
                                  aria-label={`Crear caso para ${item.name} (abre otra pestaña)`}
                                  className="font-medium text-qa-primary underline-offset-2 hover:underline focus-visible:underline"
                                >
                                  Crear caso ↗
                                </a>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ),
              };
            })}
          />
        </div>

        <div
          data-testid="qa-bulk-actions"
          className="sticky bottom-0 z-10 rounded-[24px] border border-qa-border bg-white/95 p-4 shadow-[0_-8px_24px_rgba(15,23,42,0.05)] backdrop-blur"
        >
          <div className="flex flex-wrap justify-start gap-3">
            <Button
              className="px-5"
              onClick={() => {
                setIsBulkDrawerOpen(false);
                setBulkModuleFilter([]);
                setBulkFunctionalitySearch('');
                setSelectedRowKeys([]);
              }}
            >
              Cancelar
            </Button>
            <Button
              type="primary"
              className="px-5"
              loading={isBulkSaving}
              disabled={bulkChangesCount === 0 || filteredBulkFunctionalities.length === 0 || (Boolean(bulkEditDraft.markAutomationCandidates) && (areTestCasesPending || hasTestCasesError || (!selectedManualCandidateCases.length && bulkChangesCount === 1)))}
              onClick={() => void applyBulkDraft()}
            >
              Aplicar cambios
            </Button>
          </div>
        </div>
      </div>
    ) : selectedFunctionality ? (
      <div className="space-y-3">
        <div
          data-testid="qa-detail-header"
          className="rounded-[24px] border border-qa-border bg-white p-3"
        >
          <div className="flex items-start justify-between gap-4">
            <div className="flex min-w-0 items-start gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-qa-bg text-qa-secondary">
                <Building2 className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <Title level={4} className="!mb-1 !mt-0 text-qa-text">
                  {selectedFunctionality.name}
                </Title>
                <Text type="secondary">
                  {selectedFunctionality.id} · {selectedFunctionality.module || 'Sin módulo'}
                </Text>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span
                className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold ${
                  (
                    STATUS_BADGE_CONFIG[selectedFunctionality.status] ||
                    FALLBACK_STATUS_BADGE_CONFIG
                  ).bg
                } ${(STATUS_BADGE_CONFIG[selectedFunctionality.status] || FALLBACK_STATUS_BADGE_CONFIG).text}`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    (
                      STATUS_BADGE_CONFIG[selectedFunctionality.status] ||
                      FALLBACK_STATUS_BADGE_CONFIG
                    ).dot
                  }`}
                />
                {labelTestStatus(selectedFunctionality.status, t)}
              </span>
              <Button type="text" onClick={() => setSelectedFunctionality(null)}>
                Cerrar
              </Button>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="min-h-[68px] rounded-xl bg-qa-bg/80 px-2.5 py-2">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-qa-secondary">
                Casos
              </div>
              <div className="mt-1.5 flex items-center gap-1.5">
                <span className="text-base font-bold leading-none text-qa-text">
                  {selectedFunctionalityCasesCount}
                </span>
                <span className="text-[11px] text-qa-secondary">registrados</span>
              </div>
            </div>
            <div className="min-h-[68px] rounded-xl bg-qa-bg/80 px-2.5 py-2">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-qa-secondary">
                Prioridad
              </div>
              <div
                className={`mt-1.5 flex items-center gap-1.5 text-xs font-semibold ${PRIORITY_TEXT_CLASSNAMES[selectedFunctionality.priority]}`}
              >
                {getPriorityVisualLabel(selectedFunctionality.priority).icon}
                <span className="text-qa-text">
                  {labelPriority(selectedFunctionality.priority, t)}
                </span>
              </div>
            </div>
            <div className="min-h-[68px] rounded-xl bg-qa-bg/80 px-2.5 py-2">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-qa-secondary">
                Riesgo
              </div>
              <div className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-qa-text">
                <span
                  className={`h-2.5 w-2.5 shrink-0 rounded-full shadow-sm ${RISK_DOT_CLASSNAMES[selectedFunctionality.riskLevel]}`}
                />
                {labelRisk(selectedFunctionality.riskLevel, t)}
              </div>
            </div>
            <div className="min-h-[68px] rounded-xl bg-qa-bg/80 px-2.5 py-2">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-qa-secondary">
                Score QA
              </div>
              <div
                className="mt-1 flex items-center gap-2"
                title="Basado en cobertura y casos"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-[3px] border-qa-accent/30 text-sm font-bold text-qa-primary">
                  {selectedFunctionalityQaScore.value}
                </div>
                <div className="min-w-0">
                  <div className="whitespace-nowrap text-xs font-semibold text-qa-text">
                    {selectedFunctionalityQaScore.label}
                  </div>
                </div>
              </div>
            </div>
          </div>



        </div>

        <Tabs
          key={selectedFunctionality.id}
          defaultActiveKey="coverage"
          destroyOnHidden={false}
          items={[
            {
              key: 'coverage',
              label: 'Cobertura QA',
              children: (
                <div className="space-y-5">
                  <div
                    data-testid="qa-detail-coverage"
                    className="rounded-[20px] border border-qa-border bg-white p-3"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <Text strong>Cobertura QA</Text>
                      {detailEditDraft ? (
                        <Button
                          type="text"
                          size="small"
                          icon={isClassificationExpanded ? <ChevronUp size={16} /> : <EditOutlined />}
                          aria-label={isClassificationExpanded ? 'Contraer clasificación QA' : 'Ver y editar clasificación QA'}
                          title={isClassificationExpanded ? 'Contraer clasificación QA' : 'Ver y editar clasificación QA'}
                          aria-expanded={isClassificationExpanded}
                          aria-controls="qa-detail-classification"
                          onClick={() => setIsClassificationExpanded(expanded => !expanded)}
                        />
                      ) : null}
                    </div>
                    {!isClassificationExpanded ? (
                      <div className="mt-3 flex flex-wrap gap-3">
                        {getCoverageSummary(selectedFunctionality).length > 0 ? (
                          getCoverageSummary(selectedFunctionality).map(item => (
                            <span
                              key={item.key}
                              className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-qa-text"
                            >
                              {getCoverageChipIcon(item.key)}
                              {item.label}
                            </span>
                          ))
                        ) : (
                          <span className="text-sm text-amber-700">Sin cobertura</span>
                        )}
                      </div>
                    ) : null}
                    {detailEditDraft ? (
                      <div
                        id="qa-detail-classification"
                        hidden={!isClassificationExpanded}
                        data-testid="qa-detail-classification"
                        className="mt-4 border-t border-qa-border pt-4"
                      >
                        <div className="text-sm font-semibold text-qa-text">Clasificación QA</div>

                        <div className="mt-4 space-y-4">
                          <div className="grid gap-3 md:grid-cols-2">
                            <div className="rounded-2xl border border-qa-border bg-qa-bg/70 p-4">
                              <div className="flex flex-col gap-3">
                                <Text strong className="block">
                                  Prioridad
                                </Text>

                                <Select
                                  value={detailEditDraft.priority}
                                  disabled={
                                    isViewer ||
                                    isRowSaving(
                                      selectedFunctionality.documentId || selectedFunctionality.id,
                                    )
                                  }
                                  options={Object.values(Priority).map(priority => ({
                                    label: (
                                      <span className="inline-flex items-center gap-2">
                                        <span className={PRIORITY_TEXT_CLASSNAMES[priority]}>
                                          {getPriorityVisualLabel(priority).icon}
                                        </span>
                                        <span>{labelPriority(priority, t)}</span>
                                      </span>
                                    ),
                                    value: priority,
                                  }))}
                                  onChange={value =>
                                    setDetailEditDraft(current =>
                                      current ? { ...current, priority: value } : current,
                                    )
                                  }
                                />

                                <div className="text-xs text-qa-secondary">
                                  {getPriorityImpactText(detailEditDraft.priority)}
                                </div>
                              </div>
                            </div>

                            <div
                              className={`rounded-2xl border p-3 ${RISK_BADGE_CLASSNAMES[detailCalculatedRisk]}`}
                            >
                              <Text strong className="!text-current">
                                Riesgo calculado
                              </Text>
                              <div className="mt-2 flex items-center gap-2 text-sm font-semibold">
                                <span
                                  className={`h-3.5 w-3.5 rounded-full ${RISK_DOT_CLASSNAMES[detailCalculatedRisk]}`}
                                />
                                {labelRisk(detailCalculatedRisk, t)}
                              </div>
                              <div className="mt-2 text-xs opacity-80">
                                {getRiskImpactText(detailCalculatedRisk)}
                              </div>
                            </div>
                          </div>

                          <div className="grid gap-3 md:grid-cols-2">
                            <div className="rounded-2xl border border-qa-border bg-white p-4">
                              <div className="flex flex-col gap-3">
                                <Text strong className="block">
                                  Impacto
                                </Text>

                                <Select
                                  value={detailEditDraft.impactLevel}
                                  disabled={
                                    isViewer ||
                                    isRowSaving(
                                      selectedFunctionality.documentId || selectedFunctionality.id,
                                    )
                                  }
                                  options={impactOptions}
                                  onChange={value =>
                                    setDetailEditDraft(current =>
                                      current ? { ...current, impactLevel: value } : current,
                                    )
                                  }
                                />

                                <div className="text-xs text-qa-secondary">
                                  {getImpactLevelText(detailEditDraft.impactLevel)}
                                </div>
                              </div>
                            </div>
                            <div className="rounded-2xl border border-qa-border bg-white p-4">
                              <div className="flex flex-col gap-3">
                                <Text strong>Probabilidad</Text>

                                <Select
                                  value={detailEditDraft.probabilityLevel}
                                  disabled={
                                    isViewer ||
                                    isRowSaving(
                                      selectedFunctionality.documentId || selectedFunctionality.id,
                                    )
                                  }
                                  options={probabilityOptions}
                                  onChange={value =>
                                    setDetailEditDraft(current =>
                                      current ? { ...current, probabilityLevel: value } : current,
                                    )
                                  }
                                />

                                <div className="text-xs text-qa-secondary">
                                  {getProbabilityImpactText(detailEditDraft.probabilityLevel)}
                                </div>
                              </div>
                            </div>
                          </div>

                          <div className="rounded-2xl border border-qa-border bg-white p-3">
                            <Text strong>Cobertura (editar)</Text>
                            <div className="mt-3 grid gap-3 sm:grid-cols-2">
                              <Checkbox
                                checked={detailEditDraft.isCore}
                                disabled={
                                  isViewer ||
                                  isRowSaving(selectedFunctionality.documentId || selectedFunctionality.id)
                                }
                                onChange={event =>
                                  setDetailEditDraft(current =>
                                    current ? { ...current, isCore: event.target.checked } : current,
                                  )
                                }
                              >
                                Core business
                              </Checkbox>
                              <Checkbox
                                checked={detailEditDraft.isSmoke}
                                disabled={
                                  isViewer ||
                                  isRowSaving(selectedFunctionality.documentId || selectedFunctionality.id)
                                }
                                onChange={event =>
                                  setDetailEditDraft(current =>
                                    current ? { ...current, isSmoke: event.target.checked } : current,
                                  )
                                }
                              >
                                Smoke
                              </Checkbox>
                              <Checkbox
                                checked={detailEditDraft.isRegression}
                                disabled={
                                  isViewer ||
                                  isRowSaving(selectedFunctionality.documentId || selectedFunctionality.id)
                                }
                                onChange={event =>
                                  setDetailEditDraft(current =>
                                    current ? { ...current, isRegression: event.target.checked } : current,
                                  )
                                }
                              >
                                Regresión
                              </Checkbox>
                              <Checkbox
                                checked={detailEditDraft.markRecentChange}
                                disabled={
                                  isViewer ||
                                  isRowSaving(selectedFunctionality.documentId || selectedFunctionality.id)
                                }
                                onChange={event =>
                                  setDetailEditDraft(current =>
                                    current
                                      ? { ...current, markRecentChange: event.target.checked }
                                      : current,
                                  )
                                }
                              >
                                Marcar cambio reciente
                              </Checkbox>
                            </div>
                          </div>

                          <div className="grid gap-3 md:grid-cols-2">
                            <div className="rounded-2xl border border-qa-border bg-white p-4">
                              <div className="flex items-center gap-4">
                                <Text strong className="whitespace-nowrap">
                                  Estado
                                </Text>

                                <Select
                                  className="min-w-[150px]"
                                  value={detailEditDraft.status}
                                  disabled={
                                    isViewer ||
                                    isRowSaving(
                                      selectedFunctionality.documentId || selectedFunctionality.id,
                                    )
                                  }
                                  options={FUNCTIONALITY_DEVELOPMENT_STATUSES.map(status => ({
                                    label: labelTestStatus(status, t),
                                    value: status,
                                  }))}
                                  onChange={value =>
                                    setDetailEditDraft(current =>
                                      current ? { ...current, status: value } : current,
                                    )
                                  }
                                />
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    ) : null}
                  </div>

                  <div
                    data-testid="qa-detail-cases"
                    className="rounded-[20px] border border-qa-border bg-white p-3"
                  >
                    <Text strong>Casos de prueba</Text>
                    <div className="mt-2">
                      {selectedFunctionalityCasesCount > 0 ? (
                        <Text type="secondary" className="block text-sm">
                          {selectedFunctionalityCasesCount} casos registrados para esta funcionalidad.
                        </Text>
                      ) : (
                        <Text className="block text-sm text-amber-700">Sin casos asociados todavía.</Text>
                      )}
                    </div>
                    <div className="mt-4 flex flex-col gap-3 sm:flex-row">
                      <Button type="primary" onClick={() => openTestCaseDrawer(selectedFunctionality)}>
                        {selectedFunctionalityCasesCount > 0
                          ? `Ver casos (${selectedFunctionalityCasesCount})`
                          : 'Crear caso'}
                      </Button>
                    </div>
                  </div>

                  <div className="rounded-[20px] border border-qa-accent/30 bg-[linear-gradient(180deg,rgba(239,246,255,0.95),rgba(255,255,255,1))] p-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-sm font-semibold text-qa-text">Recomendación QA</div>
                        <div className="mt-1 text-sm text-qa-secondary">
                          Sugerencias basadas en cobertura, riesgo y cambios recientes.
                        </div>
                      </div>
                    </div>
                    <div className="mt-4 space-y-3">
                      {selectedFunctionalityGuidance.recommendations.map(item => (
                        <div key={item} className="flex items-start gap-2 text-sm text-qa-text">
                          <span className="mt-0.5 inline-flex h-5 w-5 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                            <Check className="h-3.5 w-3.5" />
                          </span>
                          <span>{item}</span>
                        </div>
                      ))}
                    </div>
                    <div className="mt-4">
                      <Button
                        onClick={applyDetailRecommendation}
                        disabled={
                          !detailEditDraft || isViewer || !selectedFunctionalityGuidance.actionable
                        }
                      >
                        Aplicar recomendación
                      </Button>
                    </div>
                  </div>

                  <div className="rounded-[20px] border border-qa-border bg-white p-3">
                    <div className="text-sm font-semibold text-qa-text">Motivo de clasificación</div>
                    <div className="mt-3 space-y-2">
                      {selectedFunctionalityGuidance.reasons.length > 0 ? (
                        selectedFunctionalityGuidance.reasons.map(reason => (
                          <div key={reason} className="flex items-start gap-2 text-sm text-qa-secondary">
                            <span className="mt-[7px] h-1.5 w-1.5 rounded-full bg-qa-secondary" />
                            <span>{reason}</span>
                          </div>
                        ))
                      ) : (
                        <div className="text-sm text-qa-secondary">
                          No hay observaciones adicionales para esta clasificación.
                        </div>
                      )}
                    </div>
                  </div>

                </div>
              ),
            },
            {
              key: 'automation',
              label: 'Automatización',
              children: selectedFunctionalityAutomationSummary ? (
                <div className="rounded-[20px] border border-qa-border bg-white p-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-qa-text">Automatización</div>
                      <div className="text-xs text-qa-secondary">
                        Resumen operativo de automatización para esta funcionalidad.
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-3">
                      <span className="inline-flex rounded-full border border-qa-border bg-qa-bg px-3 py-1 text-xs font-semibold text-qa-text">
                        {selectedFunctionalityAutomationSummary.automatedCoverage}% automatizada
                      </span>
                    </div>
                  </div>

                  <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    <div className="rounded-2xl border border-qa-border px-3 py-3">
                      <div className="text-[11px] font-semibold uppercase tracking-wide text-qa-secondary">
                        Automatizadas
                      </div>
                      <div className="mt-1 text-lg font-semibold text-qa-text">
                        {selectedFunctionalityAutomationSummary.byStatus.automated}
                      </div>
                    </div>
                    <div className="rounded-2xl border border-qa-border px-3 py-3">
                      <div className="text-[11px] font-semibold uppercase tracking-wide text-qa-secondary">
                        Candidatas
                      </div>
                      <div className="mt-1 text-lg font-semibold text-qa-text">
                        {selectedFunctionalityAutomationSummary.byStatus.candidate}
                      </div>
                    </div>
                    <div className="rounded-2xl border border-qa-border px-3 py-3">
                      <div className="text-[11px] font-semibold uppercase tracking-wide text-qa-secondary">
                        Herramienta líder
                      </div>
                      <div className="mt-1 text-sm font-medium text-qa-text">
                        {selectedFunctionalityAutomationSummary.leadingTool || 'Sin definir'}
                      </div>
                    </div>
                    <div className="rounded-2xl border border-qa-border px-3 py-3">
                      <div className="text-[11px] font-semibold uppercase tracking-wide text-qa-secondary">
                        Último estado
                      </div>
                      <div className="mt-1">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${getAutomationResultBadgeClassName(
                            selectedFunctionalityAutomationSummary.leadingResult as
                              | AutomationResultStatus
                              | undefined,
                          )}`}
                        >
                          {selectedFunctionalityAutomationSummary.leadingResult || 'Sin datos'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap gap-2">
                    <span
                      className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${getAutomationStatusBadgeClassName(
                        AutomationStatus.AUTOMATED,
                      )}`}
                    >
                      Automatizadas: {selectedFunctionalityAutomationSummary.byStatus.automated}
                    </span>
                    <span
                      className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${getAutomationStatusBadgeClassName(
                        AutomationStatus.CANDIDATE,
                      )}`}
                    >
                      Candidatas: {selectedFunctionalityAutomationSummary.byStatus.candidate}
                    </span>
                    <span
                      className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${getAutomationStatusBadgeClassName(
                        AutomationStatus.OBSOLETE,
                      )}`}
                    >
                      Obsoletas: {selectedFunctionalityAutomationSummary.byStatus.obsolete}
                    </span>
                    <span
                      className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${getAutomationStatusBadgeClassName(
                        AutomationStatus.NOT_AUTOMATED,
                      )}`}
                    >
                      Manuales: {selectedFunctionalityAutomationSummary.byStatus.manual}
                    </span>
                  </div>

                  {selectedFunctionalityAutomationSummary.highlightedCases.length > 0 ? (
                    <div className="mt-4 space-y-2">
                      {selectedFunctionalityAutomationSummary.highlightedCases.map(testCase => (
                        <div key={testCase.id} className="rounded-2xl border border-qa-border px-3 py-3">
                          <div className="text-sm font-medium text-qa-text">{testCase.title}</div>
                          <div className="mt-1 flex flex-wrap gap-2 text-xs">
                            <span
                              className={`inline-flex rounded-full border px-2 py-1 font-semibold ${getAutomationStatusBadgeClassName(
                                deriveAutomationStatus(testCase),
                              )}`}
                            >
                              {deriveAutomationStatus(testCase)}
                            </span>
                            {testCase.automationTool ? (
                              <span className="inline-flex rounded-full border border-qa-border bg-qa-bg px-2 py-1 font-medium text-qa-secondary">
                                {testCase.automationTool}
                              </span>
                            ) : null}
                            {testCase.lastAutomationStatus ? (
                              <span
                                className={`inline-flex rounded-full border px-2 py-1 font-semibold ${getAutomationResultBadgeClassName(
                                  testCase.lastAutomationStatus,
                                )}`}
                              >
                                {testCase.lastAutomationStatus}
                              </span>
                            ) : null}
                          </div>
                          <div className="mt-1 text-xs text-qa-secondary">
                            {testCase.automationReference || 'Sin referencia registrada'}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="mt-4 text-sm text-qa-secondary">
                      Aún no hay metadata de automatización destacada en los casos de esta funcionalidad.
                    </div>
                  )}
                </div>
              ) : null,
            },
            {
              key: 'additional',
              label: 'Información adicional',
              children: (
                <div>
                  <div className="rounded-[20px] border border-qa-border bg-white p-3">
                    <div className="text-sm font-semibold text-qa-text">Información adicional</div>
                    <div className="mt-4 grid gap-4 sm:grid-cols-2">
                      <div className="rounded-2xl border border-qa-border px-3 py-3">
                        <div className="text-[11px] font-semibold uppercase tracking-wide text-qa-secondary">
                          Sprint
                        </div>
                        <div className="mt-1 text-sm font-medium text-qa-text">
                          {selectedFunctionality.sprint || 'Sin sprint'}
                        </div>
                      </div>
                      <div className="rounded-2xl border border-qa-border px-3 py-3">
                        <div className="text-[11px] font-semibold uppercase tracking-wide text-qa-secondary">
                          Último cambio
                        </div>
                        <div className="mt-1 text-sm font-medium text-qa-text">
                          {selectedFunctionality.lastFunctionalChangeAt || 'No marcado'}
                        </div>
                      </div>
                      <div className="rounded-2xl border border-qa-border px-3 py-3">
                        <div className="text-[11px] font-semibold uppercase tracking-wide text-qa-secondary">
                          Roles
                        </div>
                        <div className="mt-1 text-sm font-medium text-qa-text">
                          {selectedFunctionality.roles.length > 0
                            ? selectedFunctionality.roles.join(', ')
                            : 'Sin roles'}
                        </div>
                      </div>
                      <div className="min-w-0 rounded-2xl border border-qa-border px-3 py-3">
                        <div className="text-[11px] font-semibold uppercase tracking-wide text-qa-secondary">
                          Jira
                        </div>
                        <div className="mt-1 min-w-0 text-sm font-medium text-qa-text">
                          {selectedFunctionality.jiraTaskUrl ? (
                            <a
                              href={selectedFunctionality.jiraTaskUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="block break-all text-qa-primary hover:text-qa-primary"
                            >
                              {selectedFunctionality.jiraTaskUrl}
                            </a>
                          ) : (
                            <span className="break-words">
                              {selectedFunctionality.jiraIssueKey || 'Sin vínculo'}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="rounded-2xl border border-qa-border px-3 py-3">
                        <div className="text-[11px] font-semibold uppercase tracking-wide text-qa-secondary">
                          Unidad de entrega
                        </div>
                        <div className="mt-1 text-sm font-medium text-qa-text">
                          {selectedFunctionality.deliveryUnitName || 'N/A'}
                        </div>
                      </div>
                      <div className="rounded-2xl border border-qa-border px-3 py-3">
                        <div className="text-[11px] font-semibold uppercase tracking-wide text-qa-secondary">
                          Fecha de entrega
                        </div>
                        <div className="mt-1 text-sm font-medium text-qa-text">
                          {selectedFunctionality.deliveryDate || 'N/A'}
                        </div>
                      </div>
                      <div className="rounded-2xl border border-qa-border px-3 py-3">
                        <div className="text-[11px] font-semibold uppercase tracking-wide text-qa-secondary">
                          Módulo
                        </div>
                        <div className="mt-1 text-sm font-medium text-qa-text">
                          {selectedFunctionality.module || 'Sin módulo'}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ),
            },
          ]}
        />

        {detailEditDraft && isClassificationExpanded && hasDetailChanges && !isViewer ? (
          <div
            data-testid="qa-detail-actions"
            className="sticky bottom-0 z-10 rounded-[20px] border border-qa-border bg-white/95 p-3 backdrop-blur"
          >
            <div className="flex flex-col gap-3 sm:flex-row">
              <div className="hidden flex-1 sm:block" />
              <Button className="sm:min-w-[140px]" onClick={() => setSelectedFunctionality(null)}>
                Cancelar
              </Button>
              <Button
                type="primary"
                className="sm:min-w-[160px]"
                loading={isRowSaving(selectedFunctionality.documentId || selectedFunctionality.id)}
                disabled={isViewer}
                onClick={() => void saveDetailChanges()}
              >
                Guardar cambios
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    ) : (
      <div className="flex min-h-[320px] flex-col items-center justify-center text-center">
        <FileSearchOutlined className="text-3xl text-qa-muted" />
        <div className="mt-3 text-base font-semibold text-qa-text">
          Selecciona una funcionalidad
        </div>
        <div className="mt-1 max-w-[240px] text-sm text-qa-secondary">
          Haz click en una fila para ver su resumen QA y acceder a los casos de prueba.
        </div>
      </div>
    );

  const aiRecommendationColumns = React.useMemo<ColumnsType<QaStrategyCandidateRecommendation>>(
    () => [
      {
        title: 'Funcionalidad',
        key: 'functionality',
        render: (_, record) => (
          <div className="min-w-[240px]">
            <div className="font-semibold text-qa-text">{record.functionalityName}</div>
            <div className="text-xs text-qa-secondary">{record.module}</div>
          </div>
        ),
      },
      {
        title: 'Cobertura actual',
        key: 'coverage',
        width: 180,
        render: (_, record) => (
          <div className="text-sm text-qa-text">
            <div>{record.currentCoverage.totalCases} casos</div>
            <div className="text-xs text-qa-secondary">
              {record.currentCoverage.automatedCases} auto · {record.currentCoverage.candidateCases}{' '}
              candidatas
            </div>
          </div>
        ),
      },
      {
        title: 'Recomendación',
        key: 'recommendation',
        width: 170,
        render: (_, record) => (
          <div className="flex flex-col gap-2">
            <span
              className={`inline-flex w-fit rounded-full border px-2.5 py-1 text-xs font-semibold ${getQaStrategyRecommendationBadgeClassName(
                record.recommendedCategory,
              )}`}
            >
              {getQaStrategyRecommendationLabel(record.recommendedCategory)}
            </span>
          </div>
        ),
      },
      {
        title: 'Herramienta',
        key: 'tool',
        width: 140,
        render: (_, record) => (
          <span className="text-sm font-medium text-qa-text">
            {getQaStrategyToolLabel(record.recommendedTool)}
          </span>
        ),
      },
      {
        title: 'Prioridad',
        key: 'priority',
        width: 120,
        render: (_, record) => (
          <span
            className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${getQaStrategyPriorityBadgeClassName(
              record.priority,
            )}`}
          >
            {getQaStrategyPriorityLabel(record.priority)}
          </span>
        ),
      },
      {
        title: (
          <span className="inline-flex items-center gap-1">
            Score
            <Tooltip
              title="Score IA de 0 a 100 que estima qué tan fuerte es la recomendación según riesgo, cobertura y contexto funcional."
            >
              <InfoCircleOutlined className="text-qa-muted" />
            </Tooltip>
          </span>
        ),
        dataIndex: 'score',
        key: 'score',
        width: 90,
        render: value => <span className="font-semibold text-qa-text">{value}</span>,
      },
    ],
    [],
  );

  return (
    <div className="mx-auto w-full min-w-0 max-w-[1520px] space-y-6 pb-12">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Title level={2} className="!m-0 text-qa-text">
            Estrategia QA
          </Title>
          <Text type="secondary">
            Clasifica cobertura, riesgo y prioridad para organizar el alcance de smoke y regresión.
          </Text>
        </div>
        {canUseAiByRole ? (
          <Button
            type="primary"
            icon={<ThunderboltOutlined />}
            loading={isAiAnalysisLoading}
            onClick={handleAnalyzeCandidatesClick}
            className="min-h-11 w-full sm:w-auto"
          >
            Analizar candidatos con IA
          </Button>
        ) : null}
      </div>

      <Modal
        title="Analizar candidatos con IA"
        open={isAiConfirmOpen}
        okText="Analizar"
        cancelText="Cancelar"
        centered
        onCancel={() => setIsAiConfirmOpen(false)}
        onOk={() => {
          setIsAiConfirmOpen(false);
          void runQaStrategyAiAnalysis();
        }}
      >
        <p className="m-0">{buildCandidateAnalysisConfirmation(qaStrategyAiInput.length)}</p>
      </Modal>

      <Row gutter={[20, 20]} wrap={!isMdUp} className="pb-1 md:overflow-x-auto">
        <MetricCard label="Total visibles" value={metrics.total} valueClassName="text-qa-text" />
        <MetricCard
          label="Sin cobertura"
          value={metrics.withoutCoverage}
          valueClassName="text-qa-text"
        />
        <MetricCard label="Smoke" value={metrics.smoke} valueClassName="text-orange-600" />
        <MetricCard label="Regresión" value={metrics.regression} valueClassName="text-violet-600" />
        <MetricCard label="Alto riesgo" value={metrics.highRisk} valueClassName="text-red-600" />
        <MetricCard
          label="Alta prioridad"
          value={metrics.highPriority}
          valueClassName="text-amber-600"
        />
      </Row>

      <Tabs
        activeKey={activePlanningTab}
        onChange={setActivePlanningTab}
        renderTabBar={(tabBarProps, DefaultTabBar) => (
          <div className="mb-4 min-w-0">
            <div className="flex min-w-0 flex-wrap items-center gap-x-6 gap-y-3 border-b border-qa-border pb-2">
              <DefaultTabBar {...tabBarProps} style={{ margin: 0, flex: '0 0 auto' }} />
              <div
                className="flex w-full min-w-0 flex-wrap items-center justify-start gap-2 md:ml-auto md:w-auto md:justify-end [&>*]:shrink-0"
              >
                  <Select
                    mode="multiple"
                    allowClear
                    placeholder="Filtrar por módulo"
                    value={tableFilters.module?.map(String) ?? []}
                    options={moduleFilters.map(option => ({
                      label: String(option.text),
                      value: String(option.value),
                    }))}
                    onChange={values =>
                      setTableFilters(current => ({
                        ...current,
                        module: values.length > 0 ? values : null,
                      }))
                    }
                    showSearch
                    optionFilterProp="label"
                    maxTagCount="responsive"
                    className="!w-full sm:!w-60"
                  />
                  <Input.Search
                    allowClear
                    placeholder="Buscar por funcionalidad"
                    value={searchTerm}
                    onChange={event => setSearchTerm(event.target.value)}
                    className="!w-full sm:!w-[220px]"
                  />
                  <Button
                    onClick={handleClearTableFilters}
                    disabled={!hasActiveTableFilters}
                    className="inline-flex h-10 items-center justify-center rounded-xl border-qa-border px-4 text-qa-secondary shadow-sm hover:!border-rose-300 hover:!text-rose-700 sm:w-auto"
                  >
                    Limpiar filtros
                  </Button>
                <Button
                  icon={isRecommendationsExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                  aria-expanded={isRecommendationsExpanded}
                  aria-controls="qa-recommendations-content"
                  onClick={() => setIsRecommendationsExpanded(expanded => !expanded)}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border-qa-border px-3 text-qa-secondary shadow-sm hover:!border-qa-accent/30 hover:!text-qa-primary sm:w-auto"
                >
                  Recomendaciones QA
                </Button>
                <Button
                  icon={<CommentOutlined />}
                  onClick={() => setIsProjectCommentsOpen(true)}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border-qa-border px-3 text-qa-secondary shadow-sm hover:!border-qa-accent/30 hover:!text-qa-primary sm:w-auto"
                  aria-label="Abrir comentarios del proyecto"
                >
                  Comentarios
                  {projectComments.length > 0 ? (
                    <span className="ml-0.5 inline-flex min-w-5 items-center justify-center rounded-full bg-qa-accent-soft px-1.5 text-[11px] font-bold text-qa-primary">
                      {projectComments.length}
                    </span>
                  ) : null}
                </Button>
                {activePlanningTab === 'table' && !isViewer && isModuleReorderAvailable ? (
                  <Tooltip
                    title={
                      isModuleReorderBlocked
                        ? 'Limpia los demás filtros para ordenar el módulo completo'
                        : undefined
                    }
                  >
                    <span>
                      <Button
                        icon={<MenuOutlined />}
                        disabled={isModuleReorderBlocked}
                        onClick={openFunctionalityReorderModal}
                        className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border-qa-border px-3 text-qa-secondary shadow-sm hover:!border-qa-accent/30 hover:!text-qa-primary sm:w-auto"
                      >
                        Ordenar funcionalidades
                      </Button>
                    </span>
                  </Tooltip>
                ) : null}
              </div>
            </div>
            <section id="qa-recommendations-content" hidden={!isRecommendationsExpanded} className="mt-4 rounded-2xl border border-qa-border bg-qa-bg/40 p-4">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <Title level={5} className="!mb-1 !mt-0 text-qa-text">
                    Recomendaciones QA
                  </Title>
                  <Text type="secondary" className="text-sm">
                    Presiona cualquier tarjeta para filtrar por estas métricas.
                  </Text>
                </div>
              </div>

              <div>
                <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-5">
                  {recommendationCards.map(card => (
                    <RecommendationCard
                      key={card.key}
                      active={activeRecommendation === card.key}
                      count={recommendationBuckets[card.key].length}
                      description={card.description}
                      icon={card.icon}
                      label={card.label}
                      toneClassName={card.toneClassName}
                      outlineClassName={card.outlineClassName}
                      onClick={() =>
                        setActiveRecommendation(current => (current === card.key ? null : card.key))
                      }
                    />
                  ))}
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  <div
                    className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                      activeRecommendation
                        ? 'border border-qa-accent/30 bg-qa-accent-soft text-qa-primary'
                        : 'border border-qa-border bg-qa-bg text-qa-secondary'
                    }`}
                  >
                    {activeRecommendation
                      ? `${visibleFunctionalities.length} funcionalidades filtradas por recomendación`
                      : 'Sin recomendación aplicada'}
                  </div>
                  <div className="rounded-full border border-qa-accent/30 bg-qa-accent-soft px-3 py-1.5 text-xs font-semibold text-qa-primary">
                    El filtro se aplica a la tabla y a las gráficas.
                  </div>
                </div>
              </div>
            </section>
          </div>
        )}
        className="min-w-0 [&_.ant-tabs-content-holder]:min-w-0 [&_.ant-tabs-tabpane]:min-w-0"
        items={[
          {
            key: 'table',
            label: 'Tabla de planificación',
            children: (
              <div className="min-w-0 space-y-4">
                {!isViewer && selectedRowKeys.length > 0 ? (
                  <Card className="mb-3 mt-4 rounded-2xl border border-qa-accent/30 shadow-sm shadow-qa-accent/30">
                    <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
                      <div className="flex min-w-0 flex-wrap items-center gap-3">
                        <div className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-qa-primary-hover text-white shadow-sm">
                          <Check size={14} strokeWidth={2.75} />
                        </div>
                        <div className="text-sm font-semibold text-qa-text">
                          {formatSelectionSummary(
                            `${selectedRowKeys.length} funcionalidades seleccionadas`,
                            selectedOutsideFilterCount,
                          )}
                        </div>
                        <Button
                          type="link"
                          className="px-0 text-sm font-medium text-qa-primary"
                          disabled={isBulkSaving}
                          onClick={() => setSelectedRowKeys([])}
                        >
                          Limpiar selección
                        </Button>
                        {isBulkSaving ? (
                          <div className="inline-flex items-center gap-2 rounded-full border border-qa-accent/30 bg-qa-accent-soft px-3 py-1 text-xs font-semibold text-qa-primary">
                            <span className="h-2 w-2 animate-pulse rounded-full bg-qa-primary" />
                            Guardando cambios...
                          </div>
                        ) : null}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Select
                          placeholder="Prioridad"
                          value={undefined}
                          disabled={isBulkSaving}
                          popupMatchSelectWidth={false}
                          className="min-w-[140px]"
                          onChange={value =>
                            void saveBulkUpdate(
                              { priority: value },
                              `Prioridad ${labelPriority(value, t).toLowerCase()} aplicada a la selección.`,
                            )
                          }
                          options={Object.values(Priority).map(priority => ({
                            label: getPriorityVisualLabel(priority).label,
                            value: priority,
                          }))}
                        />

                        <Dropdown
                          trigger={isBulkSaving ? [] : ['click']}
                          placement="bottomLeft"
                          menu={{
                            items: [
                              {
                                key: 'core',
                                label: 'Marcar Core business',
                              },
                              {
                                key: 'smoke',
                                label: 'Marcar Smoke',
                              },
                              {
                                key: 'regression',
                                label: 'Marcar Regresión',
                              },
                              {
                                type: 'divider',
                              },
                              {
                                key: 'clear',
                                label: 'Limpiar cobertura',
                              },
                            ],
                            onClick: ({ key }) => {
                              if (key === 'core') {
                                void saveBulkUpdate(
                                  { isCore: true },
                                  'Core business aplicado a la selección.',
                                );
                              }

                              if (key === 'smoke') {
                                void saveBulkUpdate({ isSmoke: true }, 'Smoke aplicado a la selección.');
                              }

                              if (key === 'regression') {
                                void saveBulkUpdate(
                                  { isRegression: true },
                                  'Regresión aplicada a la selección.',
                                );
                              }

                              if (key === 'clear') {
                                void saveBulkUpdate(
                                  { isCore: false, isRegression: false, isSmoke: false },
                                  'Cobertura limpiada para la selección.',
                                );
                              }
                            },
                          }}
                          classNames={{ root: '[&_.ant-dropdown-menu]:rounded-2xl [&_.ant-dropdown-menu]:p-1 [&_.ant-dropdown-menu-item]:rounded-xl [&_.ant-dropdown-menu-item]:px-3 [&_.ant-dropdown-menu-item]:py-2' }}
                        >
                          <Button
                            className="inline-flex h-10 items-center gap-2 rounded-xl border-qa-border px-4 text-sm font-medium text-qa-text"
                            disabled={isBulkSaving}
                          >
                            Cobertura
                            <ChevronDown size={14} strokeWidth={2} />
                          </Button>
                        </Dropdown>

                        <Select
                          placeholder="Estado"
                          value={undefined}
                          disabled={isBulkSaving}
                          popupMatchSelectWidth={false}
                          className="min-w-[140px]"
                          onChange={value =>
                            void saveBulkUpdate(
                              { status: value },
                              `Estado ${labelTestStatus(value, t).toLowerCase()} aplicado a la selección.`,
                            )
                          }
                          options={FUNCTIONALITY_DEVELOPMENT_STATUSES.map(status => ({
                            label: labelTestStatus(status, t),
                            value: status,
                          }))}
                        />

                        <Button
                          className="inline-flex h-10 items-center gap-2 rounded-xl border-qa-border px-4 text-sm font-medium text-qa-text"
                          disabled={isBulkSaving}
                          onClick={() =>
                            void saveBulkUpdate(
                              { lastFunctionalChangeAt: new Date().toISOString().split('T')[0] },
                              'Cambio reciente aplicado a la selección.',
                            )
                          }
                        >
                          Marcar cambio reciente
                        </Button>
                      </div>
                    </div>
                  </Card>
                ) : null}

                <div className="grid min-w-0 grid-cols-1 gap-6">
                  <Card className="w-full min-w-0 max-w-full rounded-2xl border-qa-border shadow-sm">
                    <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
                      <div className="min-w-0 flex-1">
                        <Title level={5} className="!mb-1 !mt-0 text-qa-text">
                          Tabla de cobertura
                        </Title>
                        <Text type="secondary" className="text-sm">
                          Clasifica cobertura, riesgo y prioridad directamente sobre cada funcionalidad.
                        </Text>
                      </div>
                      <div className="flex max-w-full flex-wrap self-start items-center gap-2">
                        {canCompareReferences && projectId && (
                          <Button icon={<FileSearchOutlined />} onClick={() => setIsCatalogComparisonOpen(true)}>
                            Comparar referencias
                          </Button>
                        )}
                        <ExportAutomationReferencesButton
                          projectId={projectId}
                          cases={testCasesData}
                          functionalities={functionalities}
                          scopeName={projectId || 'proyecto'}
                          disabled={areTestCasesPending || hasTestCasesError || isLoading}
                        />
                        {!isViewer ? (
                          <Tooltip title="Evalúa la cobertura, el riesgo y la prioridad de las funcionalidades para definir el alcance de la planificación de pruebas.">
                            <Button
                              icon={<FileSearchOutlined aria-hidden="true" />}
                              className="rounded-xl border-qa-accent/30 text-qa-primary"
                              disabled={isBulkSaving}
                              onClick={() => {
                                setSelectedFunctionality(null);
                                setBulkFunctionalitySearch('');
                                setIsBulkDrawerOpen(true);
                              }}
                            >
                              Evaluar candidatas
                            </Button>
                          </Tooltip>
                        ) : null}
                      </div>
                    </div>



                    {activeRecommendation ? (
                      <div className="mb-4 rounded-2xl border border-qa-accent/30 bg-qa-accent-soft px-4 py-3 text-sm text-qa-primary-deep shadow-sm">
                        <div className="font-semibold">Vista filtrada por recomendación QA</div>
                        <div className="mt-1 text-qa-primary">
                          Estás viendo solo funcionalidades priorizadas por la alerta activa.
                        </div>
                      </div>
                    ) : null}

                    <Table
                      rowSelection={
                        isViewer
                          ? undefined
                          : {
                              selectedRowKeys,
                              onChange: keys => {
                                setSelectedRowKeys(keys);
                                setBulkModuleFilter([]);
                                setBulkFunctionalitySearch('');
                                if (keys.length > 0) {
                                  setSelectedFunctionality(null);
                                  setIsBulkDrawerOpen(true);
                                }
                              },
                              columnWidth: 36,
                              preserveSelectedRowKeys: true,
                            }
                      }
                      columns={tableColumns}
                      tableLayout="fixed"
                      scroll={{ x: tableScrollWidth }}
                      dataSource={visibleFunctionalities}
                      rowKey={record => record.documentId || record.id}
                      loading={isLoading || (isFetching && visibleFunctionalities.length === 0)}
                      rowClassName={record => getRowClassName(record)}
                      size="small"
                      pagination={{
                        pageSize: 20,
                        showSizeChanger: true,
                      }}
                      sticky={{ offsetHeader: 0 }}
                      locale={{
                        emptyText: searchTerm.trim()
                          ? 'No encontramos funcionalidades con esa búsqueda.'
                          : activeRecommendation
                            ? 'No hay funcionalidades para esta recomendación en la vista actual. Prueba otra alerta o vuelve a mostrar todo.'
                            : 'No hay funcionalidades registradas para este proyecto.',
                      }}
                      onChange={(_, filters) => handleTableChange(filters)}
                      className="[&_.ant-table-container]:rounded-2xl [&_.ant-table]:text-qa-text [&_.ant-table-thead>tr>th]:sticky [&_.ant-table-thead>tr>th]:top-0 [&_.ant-table-thead>tr>th]:z-10 [&_.ant-table-thead>tr>th]:bg-qa-accent-soft [&_.ant-table-thead>tr>th]:px-2.5 [&_.ant-table-thead>tr>th]:py-3 [&_.ant-table-tbody>tr:hover>td]:bg-qa-accent-soft/40 [&_.ant-table-tbody>tr>td]:px-2.5 [&_.ant-table-tbody>tr>td]:py-1.5 [&_.ant-table-tbody>tr>td]:align-middle [&_.ant-table-tbody>tr>td]:border-b-qa-border"
                    />

                    <Modal
                      title={`Ordenar funcionalidades${selectedModuleForReorder ? ` - ${selectedModuleForReorder}` : ''}`}
                      open={isFunctionalityReorderModalOpen}
                      onCancel={() => {
                        if (!isFunctionalityReordering) {
                          setIsFunctionalityReorderModalOpen(false);
                          setDraggedFunctionalityId(null);
                        }
                      }}
                      closable={!isFunctionalityReordering}
                      mask={{ closable: !isFunctionalityReordering }}
                      keyboard={!isFunctionalityReordering}
                      width={720}
                      footer={[
                        <Button
                          key="cancel"
                          disabled={isFunctionalityReordering}
                          onClick={() => setIsFunctionalityReorderModalOpen(false)}
                        >
                          Cancelar
                        </Button>,
                        <Button
                          key="save"
                          type="primary"
                          loading={isFunctionalityReordering}
                          onClick={() => void handleSaveFunctionalityOrder()}
                        >
                          Guardar orden
                        </Button>,
                      ]}
                    >
                      <Text type="secondary" className="mb-4 block text-sm">
                        Arrastra las funcionalidades para definir la secuencia del módulo. El orden se aplicará al guardar.
                      </Text>
                      <List
                        className="max-h-[55vh] overflow-y-auto rounded-xl border border-qa-border"
                        dataSource={functionalityReorderDraft}
                        locale={{ emptyText: 'No hay funcionalidades para ordenar.' }}
                        renderItem={(functionality, index) => {
                          const isDragging = draggedFunctionalityId === functionality.id;

                          return (
                            <List.Item
                              key={functionality.id}
                              draggable={!isFunctionalityReordering}
                              className={`cursor-grab px-4 py-3 transition ${
                                isDragging ? 'bg-qa-accent-soft opacity-60' : 'bg-white hover:bg-qa-bg'
                              } ${
                                isFunctionalityReordering ? 'cursor-not-allowed' : 'active:cursor-grabbing'
                              }`}
                              onDragStart={event => {
                                setDraggedFunctionalityId(functionality.id);
                                event.dataTransfer.effectAllowed = 'move';
                              }}
                              onDragOver={event => event.preventDefault()}
                              onDrop={event => {
                                event.preventDefault();
                                if (draggedFunctionalityId) {
                                  moveFunctionalityReorderDraftItem(
                                    draggedFunctionalityId,
                                    functionality.id,
                                  );
                                }
                                setDraggedFunctionalityId(null);
                              }}
                              onDragEnd={() => setDraggedFunctionalityId(null)}
                            >
                              <div className="flex min-w-0 items-center gap-3">
                                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-qa-accent-soft text-xs font-bold text-qa-primary">
                                  {index + 1}
                                </span>
                                <MenuOutlined className="shrink-0 text-qa-muted" />
                                <div className="min-w-0">
                                  <Text strong className="block truncate text-qa-text">
                                    {functionality.name || 'Funcionalidad'}
                                  </Text>
                                  <Text type="secondary" className="block truncate text-xs">
                                    {functionality.id}
                                  </Text>
                                </div>
                              </div>
                            </List.Item>
                          );
                        }}
                      />
                    </Modal>
                  </Card>
                  {false ? (
                    <Card className="hidden rounded-2xl border-qa-border shadow-sm xl:sticky xl:top-6 xl:block">
                      {sidePanelContent}
                    </Card>
                  ) : null}
                  <Drawer
                    title={isBulkDrawerOpen ? 'Cobertura de QA' : 'Detalle QA'}
                    placement="right"
                    size={
                      isBulkDrawerOpen
                        ? screens.lg
                          ? '80vw'
                          : screens.md
                            ? '90vw'
                            : '100%'
                        : screens.xl
                          ? 760
                          : screens.lg
                            ? 720
                            : screens.md
                              ? 640
                              : '100%'
                    }
                    open={Boolean(selectedFunctionality) || isBulkDrawerOpen}
                    onClose={() => {
                      setIsTestCaseDrawerOpen(false);

                      if (isBulkDrawerOpen) {
                        setIsBulkDrawerOpen(false);
                        return;
                      }

                      setSelectedFunctionality(null);
                    }}
                    destroyOnHidden={false}
                    rootClassName="[&_.ant-drawer-content-wrapper]:max-w-full"
                    push={{ distance: screens.md ? 180 : 0 }}
                    styles={{ body: { padding: screens.md ? 12 : 10 } }}
                  >
                    {sidePanelContent}
                    <Drawer
                      title={null}
                      placement="right"
                      size={screens.lg ? 1000 : '100%'}
                      open={isTestCaseDrawerOpen && Boolean(selectedFunctionality)}
                      onClose={() => setIsTestCaseDrawerOpen(false)}
                      closable={false}
                      destroyOnHidden
                      rootClassName="qa-test-case-drawer [&_.ant-drawer-content-wrapper]:max-w-full"
                      styles={{ body: { padding: screens.md ? 12 : 10 } }}
                    >
                      {selectedFunctionality ? (
                        <React.Suspense
                          fallback={
                            <div className="py-6 text-center text-sm text-qa-secondary">
                              Cargando casos de prueba...
                            </div>
                          }
                        >
                          <TestCaseManagement
                            key={selectedFunctionality.id}
                            projectId={projectId || ''}
                            functionalityId={selectedFunctionality.id}
                            functionalityName={selectedFunctionality.name}
                            moduleName={selectedFunctionality.module}
                            functionalityNavigation={{
                              position: currentModuleFunctionalityIndex + 1,
                              total: moduleFunctionalities.length,
                              previousName: previousModuleFunctionality?.name,
                              nextName: nextModuleFunctionality?.name,
                              onPrevious: previousModuleFunctionality
                                ? () => setSelectedFunctionality(previousModuleFunctionality)
                                : undefined,
                              onNext: nextModuleFunctionality
                                ? () => setSelectedFunctionality(nextModuleFunctionality)
                                : undefined,
                            }}
                            onClose={() => setIsTestCaseDrawerOpen(false)}
                          />
                        </React.Suspense>
                      ) : null}
                    </Drawer>
                  </Drawer>
                </div>

                {selectedRowKeys.length > 0 ? (
                  <div className="flex justify-end">
                    <Button
                      onClick={() => {
                        setSelectedRowKeys([]);
                        setTableFilters(INITIAL_TABLE_FILTERS);
                      }}
                      className="rounded-lg"
                    >
                      Limpiar selección
                    </Button>
                  </div>
                ) : null}
              </div>
            ),
          },
          {
            key: 'charts',
            label: 'Gráficas QA',
            children: (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-end justify-between gap-3">
                    <div>
                      <Title level={5} className="!mb-1 !mt-0 text-qa-text">
                        Visión analítica QA
                      </Title>
                      <Text type="secondary" className="text-sm">
                        Resumen ejecutivo de la vista actual. Sirve para validar panorama, no para reemplazar
                        la tabla.
                      </Text>
                    </div>
                    <div className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700">
                      Cobertura visible: {analytics.coveragePercent}% sobre {analytics.totalVisible}{' '}
                      funcionalidades
                    </div>
                  </div>

                  <div className="grid gap-4 xl:grid-cols-2">
                    <Card className="rounded-2xl border-qa-border shadow-sm">
                      <div className="mb-4 flex items-start justify-between gap-3">
                        <div>
                          <div className="text-sm font-semibold text-qa-text">Cobertura por tipo</div>
                          <div className="mt-1 text-sm text-qa-secondary">
                            Distribución visible entre Core business, Regresión, Smoke y sin cobertura.
                          </div>
                        </div>
                      </div>
                      <div className="grid gap-4 md:grid-cols-[220px_1fr]">
                        <div className="mx-auto h-[220px] w-full max-w-[220px]">
                          <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                              <Pie
                                data={analytics.coverageByType}
                                dataKey="value"
                                nameKey="name"
                                innerRadius={54}
                                outerRadius={82}
                                paddingAngle={3}
                              >
                                {analytics.coverageByType.map((entry, index) => (
                                  <Cell
                                    key={entry.name}
                                    fill={COVERAGE_CHART_COLORS[index % COVERAGE_CHART_COLORS.length]}
                                  />
                                ))}
                              </Pie>
                              <RechartsTooltip />
                            </PieChart>
                          </ResponsiveContainer>
                        </div>
                        <div className="space-y-3">
                          {analytics.coverageByType.map((entry, index) => (
                            <div
                              key={entry.name}
                              className="flex items-center justify-between rounded-2xl border border-qa-border bg-qa-bg px-3 py-2"
                            >
                              <div className="flex items-center gap-2">
                                <span
                                  className="h-3 w-3 rounded-full"
                                  style={{
                                    backgroundColor:
                                      COVERAGE_CHART_COLORS[index % COVERAGE_CHART_COLORS.length],
                                  }}
                                />
                                <span className="text-sm font-medium text-qa-text">{entry.name}</span>
                              </div>
                              <span className="text-sm font-semibold text-qa-text">{entry.value}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </Card>

                    <Card className="rounded-2xl border-qa-border shadow-sm">
                      <div className="mb-4">
                        <div className="text-sm font-semibold text-qa-text">Distribución de prioridad</div>
                        <div className="mt-1 text-sm text-qa-secondary">
                          Balance actual de prioridades dentro del alcance visible.
                        </div>
                      </div>
                      <div className="h-[220px]">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart
                            data={analytics.priorityDistribution}
                            margin={{ top: 8, right: 8, left: -24, bottom: 0 }}
                          >
                            <CartesianGrid vertical={false} stroke="#e2e8f0" strokeDasharray="3 3" />
                            <XAxis dataKey="name" tickLine={false} axisLine={false} fontSize={12} />
                            <YAxis allowDecimals={false} tickLine={false} axisLine={false} fontSize={12} />
                            <RechartsTooltip />
                            <Bar dataKey="value" radius={[10, 10, 0, 0]}>
                              {analytics.priorityDistribution.map((entry, index) => (
                                <Cell
                                  key={entry.name}
                                  fill={PRIORITY_CHART_COLORS[index % PRIORITY_CHART_COLORS.length]}
                                />
                              ))}
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </Card>

                    <Card className="rounded-2xl border-qa-border shadow-sm">
                      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div>
                          <div className="text-sm font-semibold text-qa-text">Pruebas y automatización por módulo</div>
                          <div className="mt-1 text-sm text-qa-secondary">
                            Funcionalidades del alcance visible · Estado actual. Distingue funcionalidades con casos, clasificación QA y casos automatizados.
                          </div>
                        </div>
                        <Select
                          mode="multiple"
                          allowClear
                          placeholder="Filtrar módulos"
                          value={moduleCoverageFilter}
                          onChange={values => setModuleCoverageFilter(values)}
                          options={analytics.moduleCoverage.map(item => ({
                            label: item.module,
                            value: item.module,
                          }))}
                          className="w-full sm:w-[260px]"
                          maxTagCount="responsive"
                        />
                      </div>
                      <div className="max-h-[440px] space-y-4 overflow-y-auto pr-1">
                        {visibleModuleCoverage.map(item => (
                          <div
                            key={item.module}
                            className="rounded-2xl border border-qa-border bg-qa-bg/60 px-4 py-3"
                          >
                            <div className="mb-3 flex items-center justify-between gap-3">
                              <span className="truncate text-sm font-medium text-qa-text">
                                {item.module}
                              </span>
                              <span className="text-xs font-semibold text-qa-secondary">
                                {item.total} funcionalidades
                              </span>
                            </div>
                            <div className="mb-2 flex items-center justify-between gap-3 text-[11px]">
                              <span className="font-semibold text-qa-secondary">Funcionalidades con casos</span>
                              <span className="font-semibold text-qa-text">
                                {item.testedPercent}% ({item.tested}/{item.total})
                              </span>
                            </div>
                            <div className="h-2.5 rounded-full bg-qa-bg">
                              <div
                                className="h-2.5 rounded-full bg-gradient-to-r from-qa-primary to-cyan-400"
                                style={{ width: `${item.testedPercent}%` }}
                              />
                            </div>
                            <div className="mb-2 mt-3 flex items-center justify-between gap-3 text-[11px]">
                              <span className="font-semibold text-qa-secondary">
                                Funcionalidades con clasificación QA y casos
                              </span>
                              <span className="font-semibold text-qa-text">
                                {item.classifiedAndTestedPercent}% ({item.classifiedAndTested}/{item.total})
                              </span>
                            </div>
                            <div className="h-2.5 rounded-full bg-qa-bg">
                              <div
                                className="h-2.5 rounded-full bg-gradient-to-r from-violet-500 to-emerald-400"
                                style={{ width: `${item.classifiedAndTestedPercent}%` }}
                              />
                            </div>
                            <div className="mb-2 mt-3 flex items-center justify-between gap-3 text-[11px]">
                              <span className="font-semibold text-qa-secondary">Casos automatizados</span>
                              <span className="shrink-0 font-semibold text-qa-text">
                                {item.totalCases === 0 ? 'Sin casos' : `${item.automatedPercent}% (${item.automatedCases}/${item.totalCases})`}
                              </span>
                            </div>
                            <Progress
                              aria-label={`Casos automatizados de ${item.module}: ${item.automatedCases} de ${item.totalCases}`}
                              percent={item.automatedPercent}
                              showInfo={false}
                              strokeColor={{ from: '#10b981', to: '#14b8a6' }}
                              railColor="#f1f5f9"
                              size={{ height: 10 }}
                              className="!mb-0 !block"
                            />
                            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-[11px] text-qa-secondary">
                              <span>
                                Clasificadas QA: {item.qaCovered} de {item.total}
                              </span>
                              <span>Sin casos: {item.withoutCoverage}</span>
                            </div>
                          </div>
                        ))}
                        {visibleModuleCoverage.length === 0 ? (
                          <div className="rounded-2xl border border-dashed border-qa-border bg-qa-bg px-4 py-6 text-center text-sm text-qa-secondary">
                            No hay módulos para el filtro seleccionado.
                          </div>
                        ) : null}
                      </div>
                    </Card>

                    <Card className="rounded-2xl border-qa-border shadow-sm">
                      <div className="mb-4">
                        <div className="text-sm font-semibold text-qa-text">
                          Mapa de riesgo vs. cobertura
                        </div>
                        <div className="mt-1 text-sm text-qa-secondary">
                          Identifica rápido dónde siguen las mayores brechas QA.
                        </div>
                      </div>
                      <div className="overflow-hidden rounded-2xl border border-qa-border">
                        <div className="grid grid-cols-[64px_repeat(3,minmax(0,1fr))] sm:grid-cols-[92px_repeat(3,1fr)] bg-qa-bg text-[11px] font-semibold text-qa-secondary">
                          <div className="px-3 py-2">Riesgo</div>
                          <div className="px-3 py-2 text-center">Sin cobertura</div>
                          <div className="px-3 py-2 text-center">Cobertura simple</div>
                          <div className="px-3 py-2 text-center">Cobertura amplia</div>
                        </div>
                        {analytics.riskCoverageMatrix.map(row => (
                          <div
                            key={row.risk}
                            className="grid grid-cols-[64px_repeat(3,minmax(0,1fr))] sm:grid-cols-[92px_repeat(3,1fr)] border-t border-qa-border"
                          >
                            <div className="flex items-center px-3 py-3 text-sm font-semibold text-qa-text">
                              {row.risk}
                            </div>
                            {row.cells.map((value, index) => {
                              const toneClassName =
                                index === 0
                                  ? 'bg-red-50 text-red-700'
                                  : index === 1
                                    ? 'bg-amber-50 text-amber-700'
                                    : 'bg-emerald-50 text-emerald-700';

                              return (
                                <div key={`${row.risk}-${index}`} className="px-2 py-2">
                                  <div
                                    className={`rounded-xl px-3 py-3 text-center text-sm font-bold ${toneClassName}`}
                                  >
                                    {value}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        ))}
                      </div>
                    </Card>
                  </div>
                </div>
            ),
          },
        ]}
      />

      <Modal
        title={null}
        open={isAiAnalysisModalOpen}
        onCancel={() => setIsAiAnalysisModalOpen(false)}
        footer={null}
        width={1180}
        centered
        destroyOnHidden={false}
      >
        <div className="space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="mb-2 inline-flex rounded-full border border-qa-accent/30 bg-qa-accent-soft px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-qa-primary">
                IA aplicada a estrategia QA
              </div>
              <Title level={4} className="!mb-1 !mt-0 text-qa-text">
                Análisis de candidatos
              </Title>
              <Text type="secondary">
                Basado en funcionalidades, cobertura QA y casos de prueba visibles en la estrategia
                actual.
              </Text>
            </div>
            <div className="flex items-center gap-2">
              <Button onClick={() => setIsAiAnalysisModalOpen(false)}>Cerrar</Button>
              {canExport ? (
                <Button
                  icon={<DownloadOutlined />}
                  disabled={!aiAnalysisResult || isAiAnalysisLoading}
                  onClick={() => void handleExportAiAnalysisPdf()}
                >
                  Exportar PDF
                </Button>
              ) : null}
              {canUseAiByRole ? <Button
                type="primary"
                icon={<ThunderboltOutlined />}
                loading={isAiAnalysisLoading}
                onClick={() => void runQaStrategyAiAnalysis()}
              >
                Reanalizar
              </Button> : null}
            </div>
          </div>

          {isAiAnalysisLoading ? (
            <div className="flex min-h-[280px] flex-col items-center justify-center gap-3 rounded-3xl border border-qa-border bg-qa-bg">
              <Spin size="large" />
              <div className="text-sm font-medium text-qa-text">
                Analizando funcionalidades candidatas...
              </div>
              <div className="max-w-[420px] text-center text-sm text-qa-secondary">
                La IA está revisando la cobertura actual para sugerir qué conviene llevar a UI,
                Postman o k6.
              </div>
            </div>
          ) : aiAnalysisResult ? (
            <>
              <Row gutter={[16, 16]}>
                {[
                  {
                    key: 'actionable' as AiMetricFilter,
                    label: 'Candidatas accionables',
                    value: aiRecommendationMetrics.actionableCount,
                    badge: 'border-qa-accent/30 bg-qa-accent-soft text-qa-primary',
                    helper: `${aiRecommendationMetrics.uiCount} UI · ${aiRecommendationMetrics.postmanCount} Postman · ${aiRecommendationMetrics.k6Count} k6`,
                  },
                  {
                    key: 'high_priority' as AiMetricFilter,
                    label: 'Alta prioridad',
                    value: aiRecommendationMetrics.highPriorityCount,
                    badge: 'border-red-200 bg-red-50 text-red-700',
                    helper: 'requieren atención temprana',
                  },
                  {
                    key: 'covered' as AiMetricFilter,
                    label: 'Ya cubiertas',
                    value: aiRecommendationMetrics.coveredCount,
                    badge: 'border-qa-border bg-qa-bg text-qa-text',
                    helper: 'sin acción inmediata',
                  },
                  {
                    key: 'coverage_suggested' as AiMetricFilter,
                    label: 'Cobertura sugerida',
                    value: `${aiRecommendationMetrics.suggestedCoveragePercent}%`,
                    badge: 'border-amber-200 bg-amber-50 text-amber-700',
                    helper: `${aiRecommendationMetrics.actionableCount} de ${aiRecommendationMetrics.total} requieren automatización`,
                  },
                ].map(item => (
                  <Col xs={24} sm={12} lg={12} xl={6} key={item.label}>
                    <button
                      type="button"
                      onClick={() =>
                        setAiMetricFilter(current => (current === item.key ? 'all' : item.key))
                      }
                      className={`w-full rounded-2xl border bg-white p-4 text-left shadow-sm transition ${
                        aiMetricFilter === item.key
                          ? 'border-qa-accent ring-2 ring-qa-accent/30'
                          : 'border-qa-border hover:border-qa-border'
                      }`}
                    >
                      <div
                        className={`inline-flex rounded-full border px-2.5 py-1 text-[11px] font-semibold ${item.badge}`}
                      >
                        {item.label}
                      </div>
                      <div className="mt-3 text-2xl font-bold text-qa-text">{item.value}</div>
                      <div className="mt-2 text-xs text-qa-secondary">{item.helper}</div>
                    </button>
                  </Col>
                ))}
              </Row>

              {aiMetricFilter !== 'all' ? (
                <div className="mt-3">
                  <button
                    type="button"
                    onClick={() => setAiMetricFilter('all')}
                    className="rounded-full border border-qa-border bg-white px-3 py-1.5 text-xs font-medium text-qa-secondary hover:border-qa-border"
                  >
                    Mostrar todo
                  </button>
                </div>
              ) : null}

              <div className="flex flex-wrap gap-3">
                <Input
                  placeholder="Buscar funcionalidad o motivo"
                  value={aiSearchTerm}
                  onChange={event => setAiSearchTerm(event.target.value)}
                  className="min-w-[240px] flex-1"
                />
                <Select<AiRecommendationFilter>
                  value={aiRecommendationFilter}
                  onChange={value => setAiRecommendationFilter(value)}
                  className="min-w-[220px]"
                  options={[
                    { label: 'Todas las recomendaciones', value: 'all' },
                    { label: 'UI', value: 'ui_automation' },
                    { label: 'Postman', value: 'api_postman' },
                    { label: 'k6', value: 'performance_k6' },
                    { label: 'Ya cubiertas', value: 'already_covered' },
                    { label: 'No prioritarias', value: 'not_recommended' },
                  ]}
                />
                <Select
                  value={aiModuleFilter}
                  onChange={value => setAiModuleFilter(value)}
                  className="min-w-[220px]"
                  options={[
                    { label: 'Todos los módulos', value: 'all' },
                    ...aiRecommendationModuleOptions,
                  ]}
                />
              </div>

              <div className="rounded-2xl border border-qa-border">
                <Table<QaStrategyCandidateRecommendation>
                  rowKey={record => record.functionalityId}
                  columns={aiRecommendationColumns}
                  dataSource={aiRecommendationRows}
                  pagination={{ pageSize: 8, showSizeChanger: true }}
                  rowClassName={record =>
                    record.recommendedCategory === 'already_covered'
                      ? ''
                      : record.recommendedCategory === 'not_recommended'
                        ? ''
                        : 'bg-qa-accent-soft/50'
                  }
                  expandable={{
                    expandIcon: ({ expanded, onExpand, record }) => (
                      <button
                        type="button"
                        className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-qa-border bg-white text-qa-secondary transition hover:border-qa-accent/30 hover:text-qa-primary"
                        onClick={event => onExpand(record, event)}
                        aria-label={expanded ? 'Ocultar detalle' : 'Ver detalle'}
                      >
                        {expanded ? <MinusOutlined /> : <PlusOutlined />}
                      </button>
                    ),
                    expandedRowRender: record => (
                      <div className="space-y-3">
                        <div>
                          <div className="text-sm font-semibold text-qa-text">
                            Razones de la recomendación
                          </div>
                          <div className="mt-2 space-y-2">
                            {record.reasons.length > 0 ? (
                              record.reasons.map(reason => (
                                <div
                                  key={reason}
                                  className="rounded-2xl border border-qa-border bg-qa-bg px-3 py-2 text-sm text-qa-text"
                                >
                                  {reason}
                                </div>
                              ))
                            ) : (
                              <span className="text-xs text-qa-secondary">
                                Sin explicación adicional.
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="text-sm font-semibold text-qa-text">
                          Casos relacionados
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {record.relatedTestCases.length > 0 ? (
                            record.relatedTestCases.map(testCase => (
                              <span
                                key={testCase.id}
                                className="rounded-2xl border border-qa-border bg-qa-bg px-3 py-2 text-xs text-qa-secondary"
                              >
                                <span className="font-semibold text-qa-text">{testCase.title}</span>
                                {testCase.automationStatus
                                  ? ` · ${testCase.automationStatus}`
                                  : ''}
                              </span>
                            ))
                          ) : (
                            <span className="text-xs text-qa-secondary">
                              No se asociaron casos específicos en esta recomendación.
                            </span>
                          )}
                        </div>
                      </div>
                    ),
                  }}
                  locale={{
                    emptyText:
                      'No hay resultados para los filtros actuales del análisis IA.',
                  }}
                  scroll={{ x: 980 }}
                />
              </div>
            </>
          ) : (
            <div className="rounded-3xl border border-dashed border-qa-border bg-qa-bg px-6 py-12 text-center">
              <div className="text-base font-semibold text-qa-text">
                Aún no hay resultados de IA para mostrar.
              </div>
              <div className="mt-2 text-sm text-qa-secondary">
                Ejecuta el análisis para clasificar funcionalidades candidatas a UI, Postman o
                k6 según la cobertura actual.
              </div>
            </div>
          )}
        </div>
      </Modal>

      <ProjectCommentsDrawer
        projectId={projectId}
        open={isProjectCommentsOpen}
        onClose={() => setIsProjectCommentsOpen(false)}
      />
      {isCatalogComparisonOpen && projectId && canCompareReferences && (
        <React.Suspense fallback={<Spin />}>
          <CatalogComparisonDrawer key={projectId} projectId={projectId} onClose={() => setIsCatalogComparisonOpen(false)} />
        </React.Suspense>
      )}

    </div>
  );
}
