import type { TFunction } from 'i18next';
import {
  AutomationResultStatus,
  AutomationStatus,
  AutomationTool,
  AutomationType,
  BugOrigin,
  BugStatus,
  CalendarEventType,
  DeliveryUnitStatus,
  DeliveryUnitType,
  DeviceType,
  Environment,
  ExecutionMode,
  ExecutionStatus,
  FunctionalityScope,
  ImpactLevel,
  Priority,
  ProbabilityLevel,
  ProjectProposalStatus,
  ProjectStatus,
  ProposalType,
  RiskLevel,
  Severity,
  TestResult,
  TestStatus,
  TestType,
} from '../types';
import { tr } from './format';

/** `t` de react-i18next o `tr` de format.ts (fuera de componentes). */
type LabelT = TFunction | typeof tr;

export function labelTestStatus(value: TestStatus | string | undefined, t: LabelT) {
  switch (value) {
    case TestStatus.BACKLOG:
      return t('status.backlog');
    case TestStatus.POST_MVP:
      return t('status.post_mvp');
    case TestStatus.IN_PROGRESS:
      return t('status.in_progress');
    case TestStatus.COMPLETED:
      return t('status.completed');
    case TestStatus.FAILED:
      return t('status.in_progress');
    case TestStatus.MVP:
      return t('status.mvp');
    default:
      return value || '';
  }
}

export function labelPriority(value: Priority | string | undefined, t: LabelT) {
  switch (value) {
    case Priority.CRITICAL:
      return t('priority.critical');
    case Priority.HIGH:
      return t('priority.high');
    case Priority.MEDIUM:
      return t('priority.medium');
    case Priority.LOW:
      return t('priority.low');
    default:
      return value || '';
  }
}

export function labelRisk(value: RiskLevel | string | undefined, t: LabelT) {
  switch (value) {
    case RiskLevel.HIGH:
      return t('risk.high');
    case RiskLevel.MEDIUM:
      return t('risk.medium');
    case RiskLevel.LOW:
      return t('risk.low');
    default:
      return value || '';
  }
}

export function labelTestResult(value: TestResult | string | undefined, t: LabelT) {
  switch (value) {
    case TestResult.PASSED:
      return t('test_result.passed');
    case TestResult.FAILED:
      return t('test_result.failed');
    case TestResult.BLOCKED:
      return t('test_result.blocked');
    case TestResult.NOT_EXECUTED:
      return t('test_result.not_executed');
    default:
      return value || '';
  }
}

export function labelExecutionStatus(value: ExecutionStatus | string | undefined, t: LabelT) {
  switch (value) {
    case ExecutionStatus.DRAFT:
      return t('execution_status.draft');
    case ExecutionStatus.FINAL:
      return t('execution_status.final');
    default:
      return value || '';
  }
}

export function labelEnvironment(value: Environment | string | undefined, t: LabelT) {
  switch (value) {
    case Environment.TEST:
      return t('environment.test');
    case Environment.LOCAL:
      return t('environment.local');
    case Environment.PRODUCTION:
      return t('environment.production');
    default:
      return value || '';
  }
}

/**
 * Etiquetas del resto de enumeraciones de `types.ts`. Los valores guardados NO cambian:
 * solo su texto visible. `t` es opcional; sin él se usa el idioma activo (`tr`).
 */
function labelFromKeys(
  keys: Record<string, string>,
  value: string | undefined,
  t?: LabelT,
): string {
  const key = value ? keys[value] : undefined;
  if (!key) return value || '';
  return t ? String(t(key)) : tr(key);
}

export const TEST_TYPE_LABEL_KEYS: Record<string, string> = {
  [TestType.INTEGRATION]: 'test_type.integration',
  [TestType.FUNCTIONAL]: 'test_type.functional',
  [TestType.SANITY]: 'test_type.sanity',
  [TestType.REGRESSION]: 'test_type.regression',
  [TestType.SMOKE]: 'test_type.smoke',
  [TestType.EXPLORATORY]: 'test_type.exploratory',
  [TestType.UAT]: 'test_type.uat',
};

export function labelTestType(value: TestType | string | undefined, t?: LabelT) {
  return labelFromKeys(TEST_TYPE_LABEL_KEYS, value, t);
}

export const EXECUTION_MODE_LABEL_KEYS: Record<string, string> = {
  [ExecutionMode.MANUAL]: 'execution_mode.manual',
  [ExecutionMode.AUTOMATED]: 'execution_mode.automated',
};

export function labelExecutionMode(value: ExecutionMode | string | undefined, t?: LabelT) {
  return labelFromKeys(EXECUTION_MODE_LABEL_KEYS, value, t);
}

export const AUTOMATION_STATUS_LABEL_KEYS: Record<string, string> = {
  [AutomationStatus.NOT_AUTOMATED]: 'automation_status.not_automated',
  [AutomationStatus.CANDIDATE]: 'automation_status.candidate',
  [AutomationStatus.AUTOMATED]: 'automation_status.automated',
  [AutomationStatus.OBSOLETE]: 'automation_status.obsolete',
};

export function labelAutomationStatus(value: AutomationStatus | string | undefined, t?: LabelT) {
  return labelFromKeys(AUTOMATION_STATUS_LABEL_KEYS, value, t);
}

export const AUTOMATION_TYPE_LABEL_KEYS: Record<string, string> = {
  [AutomationType.UI]: 'automation_type.ui',
  [AutomationType.API]: 'automation_type.api',
  [AutomationType.INTEGRATION]: 'automation_type.integration',
  [AutomationType.PERFORMANCE]: 'automation_type.performance',
};

export function labelAutomationType(value: AutomationType | string | undefined, t?: LabelT) {
  return labelFromKeys(AUTOMATION_TYPE_LABEL_KEYS, value, t);
}

export const AUTOMATION_TOOL_LABEL_KEYS: Record<string, string> = {
  [AutomationTool.PLAYWRIGHT]: 'automation_tool.playwright',
  [AutomationTool.CYPRESS]: 'automation_tool.cypress',
  [AutomationTool.POSTMAN]: 'automation_tool.postman',
  [AutomationTool.K6]: 'automation_tool.k6',
  [AutomationTool.WEBDRIVER_IO]: 'automation_tool.webdriver_io',
  [AutomationTool.OTHER]: 'automation_tool.other',
};

export function labelAutomationTool(value: AutomationTool | string | undefined, t?: LabelT) {
  return labelFromKeys(AUTOMATION_TOOL_LABEL_KEYS, value, t);
}

export const AUTOMATION_RESULT_LABEL_KEYS: Record<string, string> = {
  [AutomationResultStatus.PASSED]: 'automation_result.passed',
  [AutomationResultStatus.FAILED]: 'automation_result.failed',
  [AutomationResultStatus.SKIPPED]: 'automation_result.skipped',
  [AutomationResultStatus.UNKNOWN]: 'automation_result.unknown',
};

export function labelAutomationResultStatus(value: AutomationResultStatus | string | undefined, t?: LabelT) {
  return labelFromKeys(AUTOMATION_RESULT_LABEL_KEYS, value, t);
}

export const PROJECT_STATUS_LABEL_KEYS: Record<string, string> = {
  [ProjectStatus.ACTIVE]: 'project_status.active',
  [ProjectStatus.PAUSED]: 'project_status.paused',
  [ProjectStatus.COMPLETED]: 'project_status.completed',
};

export function labelProjectStatus(value: ProjectStatus | string | undefined, t?: LabelT) {
  return labelFromKeys(PROJECT_STATUS_LABEL_KEYS, value, t);
}

export const PROPOSAL_TYPE_LABEL_KEYS: Record<string, string> = {
  [ProposalType.PHASES]: 'proposal_type.phases',
  [ProposalType.SERVICES]: 'proposal_type.services',
  [ProposalType.MIXED]: 'proposal_type.mixed',
};

export function labelProposalType(value: ProposalType | string | undefined, t?: LabelT) {
  return labelFromKeys(PROPOSAL_TYPE_LABEL_KEYS, value, t);
}

export const PROPOSAL_STATUS_LABEL_KEYS: Record<string, string> = {
  [ProjectProposalStatus.DRAFT]: 'proposal_status.draft',
  [ProjectProposalStatus.SENT]: 'proposal_status.sent',
  [ProjectProposalStatus.APPROVED]: 'proposal_status.approved',
  [ProjectProposalStatus.REJECTED]: 'proposal_status.rejected',
  [ProjectProposalStatus.ARCHIVED]: 'proposal_status.archived',
};

export function labelProposalStatus(value: ProjectProposalStatus | string | undefined, t?: LabelT) {
  return labelFromKeys(PROPOSAL_STATUS_LABEL_KEYS, value, t);
}

export const DELIVERY_UNIT_TYPE_LABEL_KEYS: Record<string, string> = {
  [DeliveryUnitType.PHASE]: 'delivery_unit_type.phase',
  [DeliveryUnitType.SERVICE]: 'delivery_unit_type.service',
  [DeliveryUnitType.MAINTENANCE]: 'delivery_unit_type.maintenance',
  [DeliveryUnitType.SUPPORT]: 'delivery_unit_type.support',
  [DeliveryUnitType.MILESTONE]: 'delivery_unit_type.milestone',
  [DeliveryUnitType.OTHER]: 'delivery_unit_type.other',
};

export function labelDeliveryUnitType(value: DeliveryUnitType | string | undefined, t?: LabelT) {
  return labelFromKeys(DELIVERY_UNIT_TYPE_LABEL_KEYS, value, t);
}

export const DELIVERY_UNIT_STATUS_LABEL_KEYS: Record<string, string> = {
  [DeliveryUnitStatus.PLANNED]: 'delivery_unit_status.planned',
  [DeliveryUnitStatus.IN_PROGRESS]: 'delivery_unit_status.in_progress',
  [DeliveryUnitStatus.COMPLETED]: 'delivery_unit_status.completed',
  [DeliveryUnitStatus.PAUSED]: 'delivery_unit_status.paused',
  [DeliveryUnitStatus.CANCELLED]: 'delivery_unit_status.cancelled',
};

export function labelDeliveryUnitStatus(value: DeliveryUnitStatus | string | undefined, t?: LabelT) {
  return labelFromKeys(DELIVERY_UNIT_STATUS_LABEL_KEYS, value, t);
}

export const IMPACT_LABEL_KEYS: Record<string, string> = {
  [ImpactLevel.HIGH]: 'impact.high',
  [ImpactLevel.MEDIUM]: 'impact.medium',
  [ImpactLevel.LOW]: 'impact.low',
};

export function labelImpact(value: ImpactLevel | string | undefined, t?: LabelT) {
  return labelFromKeys(IMPACT_LABEL_KEYS, value, t);
}

export const PROBABILITY_LABEL_KEYS: Record<string, string> = {
  [ProbabilityLevel.HIGH]: 'probability.high',
  [ProbabilityLevel.MEDIUM]: 'probability.medium',
  [ProbabilityLevel.LOW]: 'probability.low',
};

export function labelProbability(value: ProbabilityLevel | string | undefined, t?: LabelT) {
  return labelFromKeys(PROBABILITY_LABEL_KEYS, value, t);
}

export const SEVERITY_LABEL_KEYS: Record<string, string> = {
  [Severity.CRITICAL]: 'severity.critical',
  [Severity.HIGH]: 'severity.high',
  [Severity.MEDIUM]: 'severity.medium',
  [Severity.LOW]: 'severity.low',
};

export function labelSeverity(value: Severity | string | undefined, t?: LabelT) {
  return labelFromKeys(SEVERITY_LABEL_KEYS, value, t);
}

export const FUNCTIONALITY_SCOPE_LABEL_KEYS: Record<string, string> = {
  [FunctionalityScope.TOTAL]: 'functionality_scope.total',
  [FunctionalityScope.PARTIAL]: 'functionality_scope.partial',
};

export function labelFunctionalityScope(value: FunctionalityScope | string | undefined, t?: LabelT) {
  return labelFromKeys(FUNCTIONALITY_SCOPE_LABEL_KEYS, value, t);
}

export const CALENDAR_EVENT_TYPE_LABEL_KEYS: Record<string, string> = {
  [CalendarEventType.TEST]: 'calendar_event_type.test',
  [CalendarEventType.CLIENT_MEETING]: 'calendar_event_type.client_meeting',
  [CalendarEventType.DEMO]: 'calendar_event_type.demo',
  [CalendarEventType.ONBOARDING]: 'calendar_event_type.onboarding',
  [CalendarEventType.FOLLOW_UP]: 'calendar_event_type.follow_up',
  [CalendarEventType.REMINDER]: 'calendar_event_type.reminder',
};

export function labelCalendarEventType(value: CalendarEventType | string | undefined, t?: LabelT) {
  return labelFromKeys(CALENDAR_EVENT_TYPE_LABEL_KEYS, value, t);
}

export const BUG_ORIGIN_LABEL_KEYS: Record<string, string> = {
  [BugOrigin.GENERAL_EXECUTION]: 'bug_origin.general_execution',
  [BugOrigin.REGRESSION_CYCLE]: 'bug_origin.regression_cycle',
  [BugOrigin.SMOKE_CYCLE]: 'bug_origin.smoke_cycle',
};

export function labelBugOrigin(value: BugOrigin | string | undefined, t?: LabelT) {
  return labelFromKeys(BUG_ORIGIN_LABEL_KEYS, value, t);
}

export const BUG_STATUS_LABEL_KEYS: Record<string, string> = {
  [BugStatus.PENDING]: 'bug_status.pending',
  [BugStatus.IN_PROGRESS]: 'bug_status.in_progress',
  [BugStatus.QA]: 'bug_status.qa',
  [BugStatus.RESOLVED]: 'bug_status.resolved',
};

export function labelBugStatus(value: BugStatus | string | undefined, t?: LabelT) {
  return labelFromKeys(BUG_STATUS_LABEL_KEYS, value, t);
}

export const DEVICE_TYPE_LABEL_KEYS: Record<string, string> = {
  [DeviceType.DESKTOP]: 'device_type.desktop',
  [DeviceType.MOBILE]: 'device_type.mobile',
  [DeviceType.TABLET]: 'device_type.tablet',
};

export function labelDeviceType(value: DeviceType | string | undefined, t?: LabelT) {
  return labelFromKeys(DEVICE_TYPE_LABEL_KEYS, value, t);
}

/** Enumeraciones con etiqueta propia, para la prueba de cobertura de idiomas. */
export const ENUM_LABEL_KEYS: Array<{ name: string; enumObject: Record<string, string>; keys: Record<string, string> }> = [
  { name: 'TestType', enumObject: TestType, keys: TEST_TYPE_LABEL_KEYS },
  { name: 'ExecutionMode', enumObject: ExecutionMode, keys: EXECUTION_MODE_LABEL_KEYS },
  { name: 'AutomationStatus', enumObject: AutomationStatus, keys: AUTOMATION_STATUS_LABEL_KEYS },
  { name: 'AutomationType', enumObject: AutomationType, keys: AUTOMATION_TYPE_LABEL_KEYS },
  { name: 'AutomationTool', enumObject: AutomationTool, keys: AUTOMATION_TOOL_LABEL_KEYS },
  { name: 'AutomationResultStatus', enumObject: AutomationResultStatus, keys: AUTOMATION_RESULT_LABEL_KEYS },
  { name: 'ProjectStatus', enumObject: ProjectStatus, keys: PROJECT_STATUS_LABEL_KEYS },
  { name: 'ProposalType', enumObject: ProposalType, keys: PROPOSAL_TYPE_LABEL_KEYS },
  { name: 'ProjectProposalStatus', enumObject: ProjectProposalStatus, keys: PROPOSAL_STATUS_LABEL_KEYS },
  { name: 'DeliveryUnitType', enumObject: DeliveryUnitType, keys: DELIVERY_UNIT_TYPE_LABEL_KEYS },
  { name: 'DeliveryUnitStatus', enumObject: DeliveryUnitStatus, keys: DELIVERY_UNIT_STATUS_LABEL_KEYS },
  { name: 'ImpactLevel', enumObject: ImpactLevel, keys: IMPACT_LABEL_KEYS },
  { name: 'ProbabilityLevel', enumObject: ProbabilityLevel, keys: PROBABILITY_LABEL_KEYS },
  { name: 'Severity', enumObject: Severity, keys: SEVERITY_LABEL_KEYS },
  { name: 'FunctionalityScope', enumObject: FunctionalityScope, keys: FUNCTIONALITY_SCOPE_LABEL_KEYS },
  { name: 'CalendarEventType', enumObject: CalendarEventType, keys: CALENDAR_EVENT_TYPE_LABEL_KEYS },
  { name: 'BugOrigin', enumObject: BugOrigin, keys: BUG_ORIGIN_LABEL_KEYS },
  { name: 'BugStatus', enumObject: BugStatus, keys: BUG_STATUS_LABEL_KEYS },
  { name: 'DeviceType', enumObject: DeviceType, keys: DEVICE_TYPE_LABEL_KEYS },
];
