import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  labelAutomationResultStatus,
  labelAutomationTool,
  labelTestStatus,
  labelTestType,
} from '../i18n/labels';
import {
  Button,
  Card,
  Col,
  DatePicker,
  Empty,
  Progress,
  Row,
  Statistic,
  Table,
  Tag,
  Typography,
  message,
} from 'antd';
import {
  BarChartOutlined,
  BugOutlined,
  CheckCircleFilled,
  CloudFilled,
  DatabaseFilled,
  DownloadOutlined,
  FileSearchOutlined,
  HistoryOutlined,
  SafetyCertificateOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons';
import { PieChart, Pie, Cell, Tooltip as RechartsTooltip } from 'recharts';
import dayjs, { type Dayjs } from 'dayjs';
import { datePattern } from '../i18n/format';
import { useBugs } from '../modules/bugs/hooks/useBugs';
import { useFunctionalities } from '../modules/functionalities/hooks/useFunctionalities';
import { normalizeDateOnly } from '../modules/functionalities/services/functionalitiesService';
import { PlanBillingBanner } from '../modules/plans/components/PlanBillingBanner';
import { toApiError } from '../config/http';
import { runTrackedExport } from '../modules/plans/services/planAccessService';
import { startUpgradeRequestFlow } from '../modules/plans/services/billingService';
import {
  buildProjectUpgradeWhatsAppUrl,
  normalizeOrganizationPlan,
} from '../modules/projects/utils/projectUpgrade';
import { useGrowthPricing } from '../modules/plans/hooks/useGrowthPricing';
import { useSprints } from '../modules/settings/hooks/useSprints';
import { useTestCases } from '../modules/test-cases/hooks/useTestCases';
import { useRegressionCycleSummaries } from '../modules/test-cycles/hooks/useRegressionCycleSummaries';
import { useSmokeCycleSummaries } from '../modules/test-cycles/hooks/useSmokeCycleSummaries';
import { useExecutions } from '../modules/test-runs/hooks/useExecutions';
import { useTestRuns } from '../modules/test-runs/hooks/useTestRuns';
import { useWorkspaceAccess } from '../modules/workspace/hooks/useWorkspaceAccess';
import {
  AutomationResultStatus,
  AutomationStatus,
  BugStatus,
  ExecutionStatus,
  Severity,
  TestResult,
  TestStatus,
  TestType,
  isAutomatedCoverageStatus,
  deriveAutomationStatus,
} from '../types';
import { qaPalette, softSurface } from '../theme/palette';
import { functionalityStatusColors, softTagStyle } from '../theme/statusStyles';
import { AutomationModuleCoverage } from './AutomationModuleCoverage';
import { buildModuleAutomationCoverage } from '../utils/moduleAutomationCoverage';

const { Title, Text } = Typography;

const CHART_COLORS = {
  passed: qaPalette.functionalityStatus.completed,
  failed: qaPalette.functionalityStatus.failed,
  remaining: qaPalette.border,
  smoke: qaPalette.functionalityStatus.inProgress,
  regression: qaPalette.primary,
  automation: qaPalette.functionalityStatus.postMvp,
} as const;

const TEST_TYPE_COLORS: Record<TestType, string> = {
  [TestType.INTEGRATION]: qaPalette.secondary,
  [TestType.FUNCTIONAL]: qaPalette.functionalityStatus.completed,
  [TestType.SANITY]: '#E78A8A',
  [TestType.REGRESSION]: qaPalette.primary,
  [TestType.SMOKE]: qaPalette.functionalityStatus.inProgress,
  [TestType.EXPLORATORY]: '#F89A44',
  [TestType.UAT]: qaPalette.functionalityStatus.postMvp,
};

function parseDeliveryDate(value?: string | null) {
  const normalizedValue = normalizeDateOnly(value);
  if (!normalizedValue) return null;

  const parsedDate = dayjs(normalizedValue);
  return parsedDate.isValid() ? parsedDate : null;
}

function FixedPie({
  data,
  innerRadius,
  outerRadius,
}: {
  data: Array<{ name: string; value: number; color: string }>;
  innerRadius: number;
  outerRadius: number;
}) {
  return (
    <PieChart width={160} height={160}>
      <Pie
        data={data}
        dataKey="value"
        innerRadius={innerRadius}
        outerRadius={outerRadius}
        cx={80}
        cy={80}
        stroke="none"
      >
        {data.map((entry, index) => (
          <Cell key={`${entry.name}-${index}`} fill={entry.color} />
        ))}
      </Pie>
    </PieChart>
  );
}

function AutomationPieLegend({
  data,
  colors,
}: {
  data: Array<{ name: string; value: number }>;
  colors: string[];
}) {
  const { t } = useTranslation();
  return (
    <ul className="m-0 w-full min-w-0 list-none space-y-2 p-0" aria-label={t('reports.dashboard.chartPercentages')}>
      {data.map((entry, index) => (
        <li key={entry.name} className="flex items-start gap-2 text-sm leading-5">
          <span
            aria-hidden="true"
            className="mt-1 h-3 w-3 shrink-0 rounded-full"
            style={{ backgroundColor: colors[index % colors.length] }}
          />
          <span className="min-w-0 flex-1 break-words text-slate-600">{entry.name}</span>
          <span className="shrink-0 whitespace-nowrap font-semibold tabular-nums text-slate-800">
            {entry.value}%
          </span>
        </li>
      ))}
    </ul>
  );
}

function KpiCard({
  title,
  value,
  hint,
  accent,
  icon,
}: {
  title: string;
  value: string | number;
  hint: string;
  accent: string;
  icon: React.ReactNode;
}) {
  return (
    <Card
      variant="borderless"
      className="h-full rounded-2xl qa-surface-card hover:shadow-md transition-shadow"
      classNames={{ body: 'h-full !p-3 sm:!p-6' }}
      style={{
        background: `linear-gradient(135deg, ${qaPalette.card} 0%, ${softSurface(accent)} 100%)`,
      }}
    >
      <div className="flex items-start justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-qa-secondary">
            {title}
          </div>
          <div className="mt-1 text-3xl font-bold" style={{ color: accent }}>
            {value}
          </div>
          <div className="mt-1 text-[11px] leading-4 text-qa-secondary">{hint}</div>
        </div>
        <div
          className="hidden shrink-0 rounded-xl p-2 sm:block"
          style={{ backgroundColor: softSurface(accent) }}
        >
          {icon}
        </div>
      </div>
    </Card>
  );
}

function MetricCard({
  title,
  value,
  percent,
  accent,
  icon,
}: {
  title: string;
  value: number;
  percent: number;
  accent: string;
  icon: React.ReactNode;
}) {
  return (
    <Card
      variant="borderless"
      className="h-full rounded-2xl qa-surface-card hover:shadow-md transition-shadow"
    >
      <Statistic
        title={
          <span className="text-[11px] font-semibold uppercase tracking-wide text-qa-secondary">
            {title}
          </span>
        }
        value={value}
        prefix={icon}
        styles={{ content: { color: accent, fontWeight: 'bold' } }}
      />
      <Progress percent={percent} showInfo={false} strokeColor={accent} size="small" />
    </Card>
  );
}

function getAutomationTagColor(status?: string | null) {
  if (status === AutomationStatus.AUTOMATED || status === AutomationResultStatus.PASSED) {
    return 'green';
  }

  if (status === AutomationStatus.CANDIDATE || status === AutomationResultStatus.SKIPPED) {
    return 'gold';
  }

  if (status === AutomationStatus.OBSOLETE || status === AutomationResultStatus.FAILED) {
    return 'red';
  }

  return 'default';
}

function summarizeRunResults(results: Array<{ result: TestResult }>) {
  const passed = results.filter(item => item.result === TestResult.PASSED).length;
  const failed = results.filter(item => item.result === TestResult.FAILED).length;
  const blocked = results.filter(item => item.result === TestResult.BLOCKED).length;
  const pending = results.filter(item => item.result === TestResult.NOT_EXECUTED).length;
  const total = results.length;
  const executed = total - pending;

  return {
    passed,
    failed,
    blocked,
    pending,
    total,
    executed,
    passRate: executed > 0 ? Math.round((passed / executed) * 100) : 0,
  };
}

function mapExecutionResultToAutomationResult(
  result?: TestResult,
): AutomationResultStatus | null {
  switch (result) {
    case TestResult.PASSED:
      return AutomationResultStatus.PASSED;
    case TestResult.FAILED:
    case TestResult.BLOCKED:
      return AutomationResultStatus.FAILED;
    case TestResult.NOT_EXECUTED:
      return AutomationResultStatus.UNKNOWN;
    default:
      return null;
  }
}

export default function Dashboard({ projectId }: { projectId?: string }) {
  const { t } = useTranslation();
  const dateFormat = datePattern('short');
  const [deliveryDateRange, setDeliveryDateRange] = useState<[Dayjs | null, Dayjs | null] | null>(
    null,
  );
  const { activeMembership, projectQuota, canExport } = useWorkspaceAccess();
  const { data: functionalitiesData } = useFunctionalities(projectId);
  const { data: executionsData } = useExecutions(projectId);
  const { data: regressionCyclesData } = useRegressionCycleSummaries(projectId);
  const { data: smokeCyclesData } = useSmokeCycleSummaries(projectId);
  const { data: testCasesData } = useTestCases(projectId);
  const { data: testRunsData = [] } = useTestRuns(projectId);
  const { data: sprintsData = [] } = useSprints(projectId);
  const { data: bugsData = [] } = useBugs(projectId);

  const functionalities = Array.isArray(functionalitiesData) ? functionalitiesData : [];
  const executions = (Array.isArray(executionsData) ? executionsData : []).filter(
    execution => execution.status === ExecutionStatus.FINAL,
  );
  const regressionCycles = Array.isArray(regressionCyclesData) ? regressionCyclesData : [];
  const smokeCycles = Array.isArray(smokeCyclesData) ? smokeCyclesData : [];
  const testCases = Array.isArray(testCasesData) ? testCasesData : [];
  const testRuns = Array.isArray(testRunsData) ? testRunsData : [];
  const sprints = Array.isArray(sprintsData) ? sprintsData : [];
  const bugs = Array.isArray(bugsData) ? bugsData : [];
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
  const upgradeUrl = buildProjectUpgradeWhatsAppUrl({
    organizationName: activeMembership?.organization?.name,
    currentCount: projectUsageCount,
    limit: projectLimit,
    upgradePriceMonthlyUsd,
  });

  const handleUpgradeClick = async () => {
    try {
      await startUpgradeRequestFlow({
        requestedPlan: 'growth',
        source: 'dashboard-billing-banner',
        currentCount: projectUsageCount,
        limitValue: projectLimit,
        contactUrl: upgradeUrl,
      });
    } catch (error) {
      message.error(
        error instanceof Error ? toApiError(error).message : t('reports.common.upgradeRequestError'),
      );
    }
  };

  const totalFunctionalities = functionalities.length;
  const completedFuncs = functionalities.filter(
    item => item.status === TestStatus.COMPLETED,
  ).length;
  const inProgressFuncs = functionalities.filter(
    item => item.status === TestStatus.IN_PROGRESS,
  ).length;
  const backlogFuncs = functionalities.filter(item => item.status === TestStatus.BACKLOG).length;
  const mvpFuncs = functionalities.filter(item => item.status === TestStatus.MVP).length;

  const activeBugs = bugs.filter(item => item.status !== BugStatus.RESOLVED);
  const totalBugs = activeBugs.length;
  const criticalBugs = activeBugs.filter(item => item.severity === Severity.CRITICAL).length;
  const functionalityIds = new Set(functionalities.map(item => item.id));
  const funcsWithTestCases = new Set(
    testCases
      .map(item => item.functionalityId)
      .filter((functionalityId): functionalityId is string => Boolean(functionalityId))
      .filter(functionalityId => functionalityIds.has(functionalityId)),
  ).size;
  const testCaseCoverage =
    totalFunctionalities > 0
      ? Math.min((funcsWithTestCases / totalFunctionalities) * 100, 100)
      : 0;

  const finalizedRegressionRuns = testRuns.filter(
    testRun => testRun.status === ExecutionStatus.FINAL && testRun.testType === TestType.REGRESSION,
  );
  const finalizedSmokeRuns = testRuns.filter(
    testRun => testRun.status === ExecutionStatus.FINAL && testRun.testType === TestType.SMOKE,
  );

  const regressionRunAggregate = finalizedRegressionRuns.reduce(
    (acc, testRun) => {
      const summary = summarizeRunResults(testRun.results || []);
      acc.passed += summary.passed;
      acc.executed += summary.executed;
      return acc;
    },
    { passed: 0, executed: 0 },
  );
  const legacyRegressionAggregate = regressionCycles.reduce(
    (acc, cycle) => {
      const executed = Math.max((cycle.totalTests || 0) - (cycle.pending || 0) - (cycle.blocked || 0), 0);
      acc.passed += cycle.passed || 0;
      acc.executed += executed;
      return acc;
    },
    { passed: 0, executed: 0 },
  );
  const regressionStabilitySource = finalizedRegressionRuns.length > 0 ? 'execution' : 'legacy';
  const regressionStability =
    regressionStabilitySource === 'execution'
      ? regressionRunAggregate.executed > 0
        ? (regressionRunAggregate.passed / regressionRunAggregate.executed) * 100
        : 0
      : legacyRegressionAggregate.executed > 0
        ? (legacyRegressionAggregate.passed / legacyRegressionAggregate.executed) * 100
        : 0;

  const automatedTests = testCases.filter(item =>
    isAutomatedCoverageStatus(deriveAutomationStatus(item)),
  ).length;
  const automationCoverage =
    testCases.length > 0 ? Math.round((automatedTests / testCases.length) * 100) : 0;
  const automationCandidatesCount = testCases.filter(
    item => deriveAutomationStatus(item) === AutomationStatus.CANDIDATE,
  ).length;
  const obsoleteAutomationCount = testCases.filter(
    item => deriveAutomationStatus(item) === AutomationStatus.OBSOLETE,
  ).length;
  const automatedTestCaseIds = new Set(
    testCases
      .filter(item => isAutomatedCoverageStatus(deriveAutomationStatus(item)))
      .map(item => item.id),
  );
  const latestAutomatedExecution =
    [...executions]
      .filter(execution => execution.testCaseId && automatedTestCaseIds.has(execution.testCaseId))
      .sort(
        (left, right) => dayjs(right.executionDate).valueOf() - dayjs(left.executionDate).valueOf(),
      )[0] || null;
  const latestAutomationMetadataCase =
    [
      ...testCases
        .filter(item => item.lastAutomationStatus)
        .sort(
          (left, right) =>
            new Date(right.lastAutomationRunAt || 0).getTime() -
            new Date(left.lastAutomationRunAt || 0).getTime(),
        ),
    ][0] || null;
  const latestAutomatedExecutionAt = latestAutomatedExecution?.executionDate
    ? new Date(latestAutomatedExecution.executionDate).getTime()
    : Number.NEGATIVE_INFINITY;
  const latestAutomationMetadataAt = latestAutomationMetadataCase?.lastAutomationRunAt
    ? new Date(latestAutomationMetadataCase.lastAutomationRunAt).getTime()
    : Number.NEGATIVE_INFINITY;
  const latestAutomationFromExecution = latestAutomatedExecutionAt >= latestAutomationMetadataAt;
  const latestAutomationResult = latestAutomationFromExecution
    ? mapExecutionResultToAutomationResult(latestAutomatedExecution?.result) ||
      latestAutomationMetadataCase?.lastAutomationStatus ||
      null
    : latestAutomationMetadataCase?.lastAutomationStatus ||
      mapExecutionResultToAutomationResult(latestAutomatedExecution?.result) ||
      null;
  const latestAutomationRunAt = latestAutomationFromExecution
    ? latestAutomatedExecution?.executionDate || latestAutomationMetadataCase?.lastAutomationRunAt || null
    : latestAutomationMetadataCase?.lastAutomationRunAt || latestAutomatedExecution?.executionDate || null;
  const { portfolio: automationPortfolio } = useMemo(
    () => buildModuleAutomationCoverage(functionalities, testCases),
    [functionalities, testCases],
  );
  const automatedFunctionalitiesCount = automationPortfolio.functionalityCoverage.filter(
    item => item.automatedCases > 0,
  ).length;
  const functionalityAutomationCoverage = {
    total: functionalities.length,
    automated: automatedFunctionalitiesCount,
    coverage: functionalities.length > 0
      ? Math.round(automatedFunctionalitiesCount / functionalities.length * 100)
      : 0,
  };
  // Global case metadata only: no inference from manual executions or finalized runs.
  const automationSuccessByTool = automationPortfolio.successByTool;
  const functionalityAutomationCoveragePieData =
    functionalityAutomationCoverage.total > 0
      ? [
          {
            name: t('reports.dashboard.withAutomatedCase'),
            value: functionalityAutomationCoverage.coverage,
          },
          {
            name: t('reports.dashboard.noAutomatedCoverage'),
            value: Math.max(100 - functionalityAutomationCoverage.coverage, 0),
          },
        ].filter(item => item.value > 0)
      : [];
  const hasAutomationData =
    automatedTests > 0 ||
    automationCandidatesCount > 0 ||
    obsoleteAutomationCount > 0 ||
    Boolean(latestAutomationResult) ||
    automationSuccessByTool.length > 0;
  const hasFunctionalityAutomationCoverage = functionalityAutomationCoverage.automated > 0;
  const automationPieColors = ['#2563eb', '#14b8a6', '#f59e0b', '#8b5cf6', '#ef4444'];
  const coreFunctionalities = functionalities.filter(item => item.isCore).length;
  const regressionFunctionalities = functionalities.filter(item => item.isRegression).length;
  const smokeFunctionalities = functionalities.filter(item => item.isSmoke).length;

  const latestExecutionByTestCase = executions
    .filter(execution => execution.testCaseId)
    .sort(
      (left, right) => dayjs(right.executionDate).valueOf() - dayjs(left.executionDate).valueOf(),
    )
    .reduce<Record<string, (typeof executions)[number]>>((acc, execution) => {
      const testCaseId = execution.testCaseId;
      if (!testCaseId || acc[testCaseId]) return acc;
      acc[testCaseId] = execution;
      return acc;
    }, {});

  const executedTestCasesCount = testCases.filter(testCase => {
    const latestExecution = latestExecutionByTestCase[testCase.id];
    return latestExecution && latestExecution.result !== TestResult.NOT_EXECUTED;
  }).length;
  const executionCoveragePercent =
    testCases.length > 0 ? Math.round((executedTestCasesCount / testCases.length) * 100) : 0;

  const notExecutedTestCasesCount = Math.max(testCases.length - executedTestCasesCount, 0);
  const passedTestCasesCount = Object.values(latestExecutionByTestCase).filter(
    execution => execution.result === TestResult.PASSED,
  ).length;
  const failedTestCasesCount = Object.values(latestExecutionByTestCase).filter(
    execution => execution.result === TestResult.FAILED,
  ).length;
  const blockedTestCasesCount = Object.values(latestExecutionByTestCase).filter(
    execution => execution.result === TestResult.BLOCKED,
  ).length;
  const executionOutcomeTotal =
    passedTestCasesCount + failedTestCasesCount + blockedTestCasesCount;
  const executionOutcomeChartData = [
    {
      name: t('reports.common.passedPl'),
      value: passedTestCasesCount,
      color: qaPalette.functionalityStatus.completed,
    },
    { name: t('reports.common.failedPl'), value: failedTestCasesCount, color: qaPalette.functionalityStatus.failed },
    {
      name: t('reports.common.blockedPl'),
      value: blockedTestCasesCount,
      color: qaPalette.functionalityStatus.inProgress,
    },
  ].filter(item => item.value > 0);
  const passedPercent =
    executionOutcomeTotal > 0 ? Math.round((passedTestCasesCount / executionOutcomeTotal) * 100) : 0;
  const failedPercent =
    executionOutcomeTotal > 0 ? Math.round((failedTestCasesCount / executionOutcomeTotal) * 100) : 0;
  const blockedPercent =
    executionOutcomeTotal > 0 ? Math.round((blockedTestCasesCount / executionOutcomeTotal) * 100) : 0;

  const latestFinalRegressionCycle = regressionCycles.find(cycle => cycle.status === 'FINALIZADA');
  const latestFinalSmokeCycle = smokeCycles.find(cycle => cycle.status === 'FINALIZADA');

  const latestFinalRegressionRun =
    [...finalizedRegressionRuns].sort(
      (left, right) => dayjs(right.executionDate).valueOf() - dayjs(left.executionDate).valueOf(),
    )[0] || null;
  const latestFinalSmokeRun =
    [...finalizedSmokeRuns].sort(
      (left, right) => dayjs(right.executionDate).valueOf() - dayjs(left.executionDate).valueOf(),
    )[0] || null;

  const regressionRunSummary = summarizeRunResults(latestFinalRegressionRun?.results || []);
  const smokeRunSummary = summarizeRunResults(latestFinalSmokeRun?.results || []);

  const regressionSource = latestFinalRegressionRun
    ? 'execution'
    : latestFinalRegressionCycle
      ? 'legacy'
      : 'empty';
  const smokeSource = latestFinalSmokeRun ? 'execution' : latestFinalSmokeCycle ? 'legacy' : 'empty';

  const regressionPassed =
    regressionSource === 'execution' ? regressionRunSummary.passed : latestFinalRegressionCycle?.passed || 0;
  const regressionFailed =
    regressionSource === 'execution' ? regressionRunSummary.failed : latestFinalRegressionCycle?.failed || 0;
  const regressionRemaining =
    regressionSource === 'execution'
      ? regressionRunSummary.blocked + regressionRunSummary.pending
      : (latestFinalRegressionCycle?.blocked || 0) + (latestFinalRegressionCycle?.pending || 0);
  const regressionTotal =
    regressionSource === 'execution'
      ? regressionRunSummary.total
      : latestFinalRegressionCycle?.totalTests || regressionPassed + regressionFailed + regressionRemaining;
  const regressionPercent =
    regressionSource === 'execution'
      ? regressionRunSummary.passRate
      : regressionPassed + regressionFailed > 0
        ? Math.round((regressionPassed / (regressionPassed + regressionFailed)) * 100)
        : 0;

  const smokePassed =
    smokeSource === 'execution' ? smokeRunSummary.passed : latestFinalSmokeCycle?.passed || 0;
  const smokeFailed =
    smokeSource === 'execution' ? smokeRunSummary.failed : latestFinalSmokeCycle?.failed || 0;
  const smokeRemaining =
    smokeSource === 'execution'
      ? smokeRunSummary.blocked + smokeRunSummary.pending
      : (latestFinalSmokeCycle?.blocked || 0) + (latestFinalSmokeCycle?.pending || 0);
  const smokeTotal =
    smokeSource === 'execution'
      ? smokeRunSummary.total
      : latestFinalSmokeCycle?.totalTests || smokePassed + smokeFailed + smokeRemaining;
  const smokePercent =
    smokeSource === 'execution'
      ? smokeRunSummary.passRate
      : smokePassed + smokeFailed > 0
        ? Math.round((smokePassed / (smokePassed + smokeFailed)) * 100)
        : 0;

  const regressionPieData = [
    { name: t('reports.common.passedPl'), value: regressionPassed, color: CHART_COLORS.passed },
    { name: t('reports.common.failedPl'), value: regressionFailed, color: CHART_COLORS.failed },
    { name: t('reports.dashboard.remaining'), value: regressionRemaining, color: CHART_COLORS.remaining },
  ];

  const smokePieData = [
    { name: t('reports.dashboard.smokeSuccessful'), value: smokePassed, color: CHART_COLORS.smoke },
    { name: t('reports.dashboard.smokeBlocking'), value: smokeFailed, color: CHART_COLORS.failed },
    { name: t('reports.dashboard.smokePending'), value: smokeRemaining, color: CHART_COLORS.remaining },
  ];

  const executionMixData = [
    {
      name: t('reports.dashboard.executed'),
      value: executedTestCasesCount,
      color: qaPalette.primary,
    },
    {
      name: t('reports.common.notExecutedPl'),
      value: notExecutedTestCasesCount,
      color: qaPalette.border,
    },
  ];

  const testTypeUsageCounts = executions.reduce<Record<string, number>>((acc, execution) => {
    const testType = execution.testType;
    if (!testType) {
      return acc;
    }

    acc[testType] = (acc[testType] || 0) + 1;
    return acc;
  }, {});

  const appliedTestTypesData = Object.values(TestType)
    .map(testType => ({
      name: labelTestType(testType, t),
      value: testTypeUsageCounts[testType] || 0,
      color: TEST_TYPE_COLORS[testType],
    }))
    .filter(item => item.value > 0)
    .sort((left, right) => right.value - left.value);

  const totalAppliedTestTypes = appliedTestTypesData.reduce((sum, item) => sum + item.value, 0);

  const moduleData = Object.entries(
    functionalities.reduce<
      Record<
        string,
        {
          totalCount: number;
          completedCount: number;
        }
      >
    >((acc, item) => {
      const current = acc[item.module] || { totalCount: 0, completedCount: 0 };
      current.totalCount += 1;
      if (item.status === TestStatus.COMPLETED) {
        current.completedCount += 1;
      }
      acc[item.module] = current;
      return acc;
    }, {}),
  )
    .map(([name, summary]) => ({
      name,
      totalCount: summary.totalCount,
      completedCount: summary.completedCount,
      percent:
        summary.totalCount > 0
          ? Math.round((summary.completedCount / summary.totalCount) * 100)
          : 0,
    }))
    .sort(
      (left, right) =>
        right.totalCount - left.totalCount ||
        right.completedCount - left.completedCount ||
        left.name.localeCompare(right.name),
    );

  const totalCompletedByModules = moduleData.reduce((sum, item) => sum + item.completedCount, 0);
  const globalModuleProgress =
    totalFunctionalities > 0
      ? Math.round((totalCompletedByModules / totalFunctionalities) * 100)
      : 0;

  const getModuleAccent = (name: string) => {
    const lower = name.toLowerCase();
    if (lower.includes('paciente')) return qaPalette.functionalityStatus.completed;
    if (lower.includes('seguimiento')) return qaPalette.primary;
    if (lower.includes('intervencion')) return qaPalette.functionalityStatus.inProgress;
    return qaPalette.secondary;
  };

  const getModuleIcon = (name: string) => {
    const accent = getModuleAccent(name);
    const lower = name.toLowerCase();
    if (lower.includes('paciente')) {
      return <CheckCircleFilled className="text-xl" style={{ color: accent }} />;
    }
    if (lower.includes('seguimiento')) {
      return <DatabaseFilled className="text-xl" style={{ color: accent }} />;
    }
    if (lower.includes('intervencion')) {
      return <CloudFilled className="text-xl" style={{ color: accent }} />;
    }
    return <BarChartOutlined className="text-xl" style={{ color: accent }} />;
  };

  const sprintByName = new Map(sprints.map(sprint => [sprint.name, sprint]));

  /*

        sprint && dayjs(sprint.startDate).isValid() && dayjs(sprint.endDate).isValid()
          ? `${deliveryLabel} · ${sprint.name}`
          : deliveryLabel;

  */
  const normalizedBaseTableData = useMemo(
    () =>
      functionalities
        .map(item => {
          const parsedDeliveryDate = parseDeliveryDate(item.deliveryDate);
          if (!parsedDeliveryDate) return null;

          const sprint = item.sprint ? sprintByName.get(item.sprint) : undefined;
          const deliveryLabel = parsedDeliveryDate.format(dateFormat);
          const period =
            sprint && dayjs(sprint.startDate).isValid() && dayjs(sprint.endDate).isValid()
              ? `${deliveryLabel} · ${sprint.name}`
              : deliveryLabel;

          return {
            key: item.id,
            deliveryDate: parsedDeliveryDate.format('YYYY-MM-DD'),
            period,
            name: item.name,
            status: item.status,
            quality: (() => {
              const relatedCases = testCases.filter(testCase => testCase.functionalityId === item.id);
              if (!relatedCases.length) return null;

              const latestResults = relatedCases
                .map(testCase => latestExecutionByTestCase[testCase.id]?.result)
                .filter((result): result is TestResult => Boolean(result));
              const executedResults = latestResults.filter(
                result => result !== TestResult.NOT_EXECUTED,
              );
              if (!executedResults.length) return null;

              const passedResults = executedResults.filter(
                result => result === TestResult.PASSED,
              ).length;
              return Math.round((passedResults / executedResults.length) * 100);
            })(),
          };
        })
        .filter((item): item is NonNullable<typeof item> => Boolean(item))
        .sort(
          (left, right) => dayjs(right.deliveryDate).valueOf() - dayjs(left.deliveryDate).valueOf(),
        ),
    [functionalities, sprintByName],
  );

  const tableData = useMemo(() => {
    const [startDate, endDate] = deliveryDateRange || [];

    return normalizedBaseTableData.filter(item => {
      if (!startDate && !endDate) return true;

      const deliveryDate = dayjs(item.deliveryDate).startOf('day').valueOf();
      const startsAt = startDate ? startDate.startOf('day').valueOf() : Number.NEGATIVE_INFINITY;
      const endsAt = endDate ? endDate.endOf('day').valueOf() : Number.POSITIVE_INFINITY;

      return deliveryDate >= startsAt && deliveryDate <= endsAt;
    });
  }, [deliveryDateRange, normalizedBaseTableData]);

  const tableColumns = [
    {
      title: (
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
          {t('reports.dashboard.colDatePeriod')}
        </span>
      ),
      dataIndex: 'period',
      key: 'period',
    },
    {
      title: (
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
          {t('reports.dashboard.colFunctionality')}
        </span>
      ),
      dataIndex: 'name',
      key: 'name',
    },
    {
      title: (
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
          {t('reports.dashboard.colStatus')}
        </span>
      ),
      dataIndex: 'status',
      key: 'status',
      render: (status: TestStatus) => (
        <Tag className="rounded-full px-3" style={softTagStyle(functionalityStatusColors[status])}>
          {labelTestStatus(status, t)}
        </Tag>
      ),
    },
    {
      title: (
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
          {t('reports.dashboard.colQuality')}
        </span>
      ),
      key: 'quality',
      render: (_: unknown, record: { status: TestStatus; quality: number | null }) => (
        <div className="flex items-center gap-2">
          {record.quality !== null && record.status === TestStatus.COMPLETED ? (
            <CheckCircleFilled style={{ color: qaPalette.functionalityStatus.completed }} />
          ) : record.quality !== null ? (
            <ThunderboltOutlined style={{ color: qaPalette.primary }} />
          ) : (
            <HistoryOutlined style={{ color: qaPalette.border }} />
          )}
          <span className="font-medium">
            {record.quality !== null ? `${record.quality}%` : t('reports.common.noData')}
          </span>
        </div>
      ),
    },
  ];

  const exportTableData = async () => {
    if (!tableData.length) {
      message.info(t('reports.dashboard.exportNone'));
      return;
    }

    if (!projectId) {
      message.warning(t('reports.dashboard.exportNoProject'));
      return;
    }

    const exportRows = tableData.map(item => ({
      [t('reports.dashboard.colDatePeriod')]: item.period,
      [t('reports.dashboard.colFunctionality')]: item.name,
      [t('reports.dashboard.colStatus')]: labelTestStatus(item.status, t),
      [t('reports.dashboard.colQuality')]: item.quality !== null ? `${item.quality}%` : t('reports.common.noData'),
    }));

    try {
      await runTrackedExport({
        projectId,
        action: async () => {
          const XLSX = await import('xlsx');
          const worksheet = XLSX.utils.json_to_sheet(exportRows);
          const [startDate, endDate] = deliveryDateRange || [];
          const rangeLabel =
            startDate || endDate
              ? `${startDate?.format('YYYYMMDD') || t('reports.dashboard.fileStart')}_${endDate?.format('YYYYMMDD') || t('reports.dashboard.fileToday')}`
              : t('reports.dashboard.fileAll');
          const fileName = `${t('reports.dashboard.fileName')}_${rangeLabel}_${dayjs().format('YYYYMMDD')}`;
          const csv = XLSX.utils.sheet_to_csv(worksheet);
          const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
          const link = document.createElement('a');
          const url = URL.createObjectURL(blob);
          link.setAttribute('href', url);
          link.setAttribute('download', `${fileName}.csv`);
          link.style.visibility = 'hidden';
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          URL.revokeObjectURL(url);
        },
      });

      message.success(t('reports.dashboard.exportSuccess'));
    } catch (error) {
      console.error('Dashboard export error:', error);
      message.error(t('reports.dashboard.exportError'));
    }
  };

  return (
    <div className="space-y-8 pb-10">
      <PlanBillingBanner
        organizationName={activeMembership?.organization?.name}
        contractedPlan={activeOrganizationPlan}
        effectivePlan={effectiveOrganizationPlan}
        billing={activeBillingState}
        onRenewClick={handleUpgradeClick}
      />

      <div className="flex flex-col gap-1">
        <Title level={2} className="!m-0 !font-bold !text-slate-800">
          Dashboard
        </Title>
        <Text type="secondary">
          {t('reports.dashboard.subtitle')}
        </Text>
      </div>

      <div className="space-y-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-lg font-bold text-slate-800">
            <SafetyCertificateOutlined style={{ color: qaPalette.functionalityStatus.completed }} />
            <span>{t('reports.dashboard.healthTitle')}</span>
          </div>
          <Text type="secondary">
            {t('reports.dashboard.healthSubtitle')}
          </Text>
        </div>

        <Row gutter={[20, 20]}>
          <Col xs={12} lg={6}>
            <KpiCard
              title={t('reports.dashboard.casesWithExecution')}
              value={`${executionCoveragePercent}%`}
              hint={t('reports.dashboard.casesWithExecutionHint', { executed: executedTestCasesCount, total: testCases.length })}
              accent={qaPalette.primary}
              icon={<FileSearchOutlined className="text-lg" style={{ color: qaPalette.primary }} />}
            />
          </Col>
          <Col xs={12} lg={6}>
            <KpiCard
              title={t('reports.dashboard.functionalitiesWithCases')}
              value={`${testCaseCoverage.toFixed(1)}%`}
              hint={t('reports.dashboard.functionalitiesWithCasesHint', { withCases: funcsWithTestCases, total: totalFunctionalities })}
              accent={qaPalette.functionalityStatus.completed}
              icon={
                <FileSearchOutlined
                  className="text-lg"
                  style={{ color: qaPalette.functionalityStatus.completed }}
                />
              }
            />
          </Col>
          <Col xs={12} lg={6}>
            <KpiCard
              title={t('reports.dashboard.activeBugs')}
              value={totalBugs}
              hint={t('reports.dashboard.criticalBugs', { count: criticalBugs })}
              accent={qaPalette.functionalityStatus.failed}
              icon={
                <BugOutlined
                  className="text-lg"
                  style={{ color: qaPalette.functionalityStatus.failed }}
                />
              }
            />
          </Col>
          <Col xs={12} lg={6}>
            <KpiCard
              title={t('reports.dashboard.automation')}
              value={`${automationCoverage}%`}
              hint={t('reports.dashboard.automatedCasesHint', { automated: automatedTests, total: testCases.length })}
              accent={qaPalette.functionalityStatus.postMvp}
              icon={
                <ThunderboltOutlined
                  className="text-lg"
                  style={{ color: qaPalette.functionalityStatus.postMvp }}
                />
              }
            />
          </Col>
        </Row>
      </div>

      <Card
        variant="borderless"
        className="rounded-2xl qa-surface-card"
        title={
          <div className="flex items-center gap-2 text-slate-800">
            <ThunderboltOutlined style={{ color: qaPalette.functionalityStatus.postMvp }} />
            <span>{t('reports.dashboard.radarTitle')}</span>
          </div>
        }
      >
        <Row gutter={[20, 20]}>
          <Col xs={24} md={12} lg={6}>
            <div className="rounded-2xl border border-slate-200 p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-qa-secondary">
                {t('reports.dashboard.radarAutomated')}
              </div>
              <div className="mt-2 text-2xl font-bold text-slate-800">{automatedTests}</div>
              <div className="text-xs text-qa-secondary">{t('reports.dashboard.percentOfTotal', { percent: automationCoverage })}</div>
            </div>
          </Col>
          <Col xs={24} md={12} lg={6}>
            <div className="rounded-2xl border border-slate-200 p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-qa-secondary">
                {t('reports.dashboard.radarCandidates')}
              </div>
              <div className="mt-2 text-2xl font-bold text-slate-800">
                {automationCandidatesCount}
              </div>
              <div className="text-xs text-qa-secondary">{t('reports.dashboard.radarCandidatesHint')}</div>
            </div>
          </Col>
          <Col xs={24} md={12} lg={6}>
            <div className="rounded-2xl border border-slate-200 p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-qa-secondary">
                {t('reports.dashboard.radarObsolete')}
              </div>
              <div className="mt-2 text-2xl font-bold text-slate-800">{obsoleteAutomationCount}</div>
              <div className="text-xs text-qa-secondary">
                {t('reports.dashboard.radarObsoleteHint')}
              </div>
            </div>
          </Col>
          <Col xs={24} md={12} lg={6}>
            <div className="rounded-2xl border border-slate-200 p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-qa-secondary">
                {t('reports.dashboard.radarLastResult')}
              </div>
              <div className="mt-2">
                <Tag color={getAutomationTagColor(latestAutomationResult)}>
                  {latestAutomationResult ? labelAutomationResultStatus(latestAutomationResult, t) : t('reports.common.noData')}
                </Tag>
              </div>
              <div className="text-xs text-qa-secondary">
                {latestAutomationRunAt
                  ? t('reports.dashboard.updatedOn', { date: dayjs(latestAutomationRunAt).format(dateFormat) })
                  : t('reports.dashboard.lastStatusFromCases')}
              </div>
            </div>
          </Col>
        </Row>

        {!hasAutomationData ? (
          <div className="mt-5 rounded-3xl border border-dashed border-sky-200 bg-[radial-gradient(circle_at_top,_rgba(186,230,253,0.45),_transparent_60%),linear-gradient(180deg,_rgba(240,249,255,0.9),_rgba(248,250,252,0.95))] px-6 py-8">
            <Empty
              image={
                <div className="flex justify-center">
                  <div className="flex h-20 w-20 items-center justify-center rounded-[28px] border border-sky-200 bg-white shadow-sm">
                    <ThunderboltOutlined
                      style={{
                        fontSize: 28,
                        color: qaPalette.functionalityStatus.postMvp,
                      }}
                    />
                  </div>
                </div>
              }
              description={
                <div className="space-y-2 text-center">
                  <div className="text-base font-semibold text-slate-800">
                    {t('reports.dashboard.noAutomationTitle')}
                  </div>
                  <div className="mx-auto max-w-xl text-sm text-slate-600">
                    {t('reports.dashboard.noAutomationBody')}
                  </div>
                </div>
              }
            />
          </div>
        ) : null}

        <Row gutter={[20, 20]} className="mt-5">
            <Col xs={24} lg={12}>
              <div className="h-full rounded-2xl border border-qa-border p-4">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-qa-secondary">
                  {t('reports.dashboard.functionalitiesWithAutomation')}
                </div>
                <div className="mt-3">
                  {hasFunctionalityAutomationCoverage ? (
                    <>
                      <div className="flex min-w-0 flex-col items-center gap-2">
                        <PieChart width={220} height={220}>
                          <Pie
                            data={functionalityAutomationCoveragePieData}
                            cx="50%"
                            cy="50%"
                            innerRadius={48}
                            outerRadius={78}
                            dataKey="value"
                            labelLine={false}
                            label={false}
                            isAnimationActive={false}
                          >
                            {functionalityAutomationCoveragePieData.map((entry, index) => (
                              <Cell
                                key={entry.name}
                                fill={automationPieColors[index % automationPieColors.length]}
                              />
                            ))}
                          </Pie>
                          <RechartsTooltip
                            formatter={(value, _name, item: any) => [
                              `${value}%`,
                              item?.payload?.name || t('reports.dashboard.functionalCoverage'),
                            ]}
                          />
                        </PieChart>
                        <AutomationPieLegend data={functionalityAutomationCoveragePieData} colors={automationPieColors} />
                      </div>
                      <div className="mt-3 text-center text-sm text-qa-secondary">
                        {t('reports.dashboard.functionalitiesAutomatedSummary', { automated: functionalityAutomationCoverage.automated, total: functionalityAutomationCoverage.total })}
                      </div>
                    </>
                  ) : (
                    <Empty
                      image={Empty.PRESENTED_IMAGE_SIMPLE}
                      description={
                        functionalityAutomationCoverage.total > 0
                          ? t('reports.dashboard.noAutomatedYet')
                          : t('reports.dashboard.noFunctionalities')
                      }
                    />
                  )}
                </div>
              </div>
            </Col>
            <Col xs={24} lg={12}>
              <div className="h-full rounded-2xl border border-qa-border p-4">
                <h3 className="m-0 text-base font-semibold text-qa-text">{t('reports.dashboard.toolApprovalTitle')}</h3>
                <p className="mt-2 text-xs text-qa-secondary">{t('reports.dashboard.toolApprovalScope')}</p>
                <p className="text-sm text-qa-secondary">{t('reports.dashboard.toolApprovalHint')}</p>
                <div className="mt-3 space-y-4">
                  {automationSuccessByTool.length > 0 ? automationSuccessByTool.map(item => (
                    <div key={item.tool} className="min-w-0">
                      <div className="flex flex-wrap justify-between gap-2 text-sm">
                        <span className="break-words font-medium text-qa-text">{labelAutomationTool(item.tool, t)}</span>
                        <span className="tabular-nums text-qa-secondary">{t('reports.moduleCoverage.ratio', { automated: item.passed, total: item.total })} · {item.successRate === null ? t('reports.dashboard.noResults') : `${item.successRate}%`}</span>
                      </div>
                      {item.successRate !== null ? (
                        <Progress percent={item.successRate} aria-label={t('reports.dashboard.toolApprovalOf', { tool: labelAutomationTool(item.tool, t) })} showInfo={false} size="small" />
                      ) : null}
                    </div>
                  )) : (
                    <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('reports.dashboard.noToolResults')} />
                  )}
                </div>
              </div>
            </Col>
          </Row>
        <div className="mt-5 rounded-2xl border border-qa-border p-4">
          <AutomationModuleCoverage
            functionalities={functionalities}
            testCases={testCases}
            scopeLabel={t('reports.dashboard.wholeProjectCurrent')}
          />
        </div>
      </Card>

      <div className="mt-8 space-y-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-lg font-bold text-slate-800">
            <HistoryOutlined style={{ color: qaPalette.primary }} />
            <span>{t('reports.dashboard.functionalReadingTitle')}</span>
          </div>
          <Text type="secondary">
            {t('reports.dashboard.functionalReadingSubtitle')}
          </Text>
        </div>

        <Row gutter={[20, 20]}>
          <Col xs={12} lg={6}>
            <KpiCard
              title={t('reports.dashboard.regressionStability')}
              value={`${regressionStability.toFixed(1)}%`}
              hint={
                regressionStabilitySource === 'execution'
                  ? t('reports.dashboard.stabilityHintExecution')
                  : t('reports.dashboard.stabilityHintLegacy')
              }
              accent={qaPalette.primary}
              icon={<HistoryOutlined className="text-lg" style={{ color: qaPalette.primary }} />}
            />
          </Col>
          <Col xs={12} lg={6}>
            <KpiCard
              title={t('reports.dashboard.regressionScope')}
              value={regressionFunctionalities}
              hint={t('reports.dashboard.regressionScopeHint')}
              accent={qaPalette.primary}
              icon={<HistoryOutlined className="text-lg" style={{ color: qaPalette.primary }} />}
            />
          </Col>
          <Col xs={12} lg={6}>
            <KpiCard
              title={t('reports.dashboard.smokeScope')}
              value={smokeFunctionalities}
              hint={t('reports.dashboard.smokeScopeHint')}
              accent={qaPalette.functionalityStatus.inProgress}
              icon={
                <ThunderboltOutlined
                  className="text-lg"
                  style={{ color: qaPalette.functionalityStatus.inProgress }}
                />
              }
            />
          </Col>
          <Col xs={12} lg={6}>
            <KpiCard
              title={t('reports.dashboard.systemCore')}
              value={coreFunctionalities}
              hint={t('reports.dashboard.systemCoreHint')}
              accent={qaPalette.functionalityStatus.completed}
              icon={
                <SafetyCertificateOutlined
                  className="text-lg"
                  style={{ color: qaPalette.functionalityStatus.completed }}
                />
              }
            />
          </Col>
        </Row>
      </div>

      <div className="space-y-4">
        <div className="flex items-center gap-2 text-lg font-bold text-slate-800">
          <BarChartOutlined style={{ color: qaPalette.primary }} />
          <span>{t('reports.dashboard.inventoryTitle')}</span>
        </div>

        <Row gutter={[20, 20]}>
          <Col xs={24} sm={12} lg={6}>
            <MetricCard
              title={t('reports.dashboard.backlog')}
              value={backlogFuncs}
              percent={totalFunctionalities > 0 ? (backlogFuncs / totalFunctionalities) * 100 : 0}
              accent={qaPalette.functionalityStatus.backlog}
              icon={<DatabaseFilled className="mr-2 text-slate-400" />}
            />
          </Col>
          <Col xs={24} sm={12} lg={6}>
            <MetricCard
              title={t('reports.dashboard.inDevelopment')}
              value={inProgressFuncs}
              percent={
                totalFunctionalities > 0 ? (inProgressFuncs / totalFunctionalities) * 100 : 0
              }
              accent={qaPalette.functionalityStatus.inProgress}
              icon={
                <ThunderboltOutlined
                  className="mr-2"
                  style={{ color: qaPalette.functionalityStatus.inProgress }}
                />
              }
            />
          </Col>
          <Col xs={24} sm={12} lg={6}>
            <MetricCard
              title={t('reports.dashboard.completed')}
              value={completedFuncs}
              percent={totalFunctionalities > 0 ? (completedFuncs / totalFunctionalities) * 100 : 0}
              accent={qaPalette.functionalityStatus.completed}
              icon={
                <CheckCircleFilled
                  className="mr-2"
                  style={{ color: qaPalette.functionalityStatus.completed }}
                />
              }
            />
          </Col>
          <Col xs={24} sm={12} lg={6}>
            <MetricCard
              title="MVP"
              value={mvpFuncs}
              percent={totalFunctionalities > 0 ? (mvpFuncs / totalFunctionalities) * 100 : 0}
              accent={qaPalette.functionalityStatus.inProgress}
              icon={
                <SafetyCertificateOutlined
                  className="mr-2"
                  style={{ color: qaPalette.functionalityStatus.inProgress }}
                />
              }
            />
          </Col>
        </Row>
      </div>

      <Row gutter={[24, 24]}>
        <Col xs={24} lg={12}>
          <Card variant="borderless" className="h-full rounded-2xl qa-surface-card">
            <div className="mb-6 flex items-center gap-2 font-semibold text-slate-800">
              <HistoryOutlined style={{ color: qaPalette.primary }} />
              <span>{t('reports.dashboard.functionalRegression')}</span>
              <Tag
                color={
                  regressionSource === 'execution'
                    ? 'blue'
                    : regressionSource === 'legacy'
                      ? 'default'
                      : 'gold'
                }
                className="ml-2 rounded-full px-3 py-1"
              >
                {regressionSource === 'execution'
                  ? t('reports.dashboard.sourceExecution')
                  : regressionSource === 'legacy'
                    ? t('reports.dashboard.sourceLegacy')
                    : t('reports.common.noData')}
              </Tag>
            </div>
            <div className="flex flex-col items-center justify-between gap-6 py-4 sm:flex-row">
              <div className="relative flex h-40 w-40 items-center justify-center">
                <FixedPie data={regressionPieData} innerRadius={55} outerRadius={75} />
                <div className="absolute inset-0 flex items-center justify-center flex-col">
                  <span className="text-3xl font-bold">{regressionPercent}%</span>
                </div>
              </div>
              <div className="space-y-3">
                <div className="text-xs text-qa-secondary">
                  {regressionSource === 'execution'
                    ? latestFinalRegressionRun?.title || t('reports.dashboard.latestOfficialRun')
                    : regressionSource === 'legacy'
                      ? latestFinalRegressionCycle?.cycleId || t('reports.dashboard.noFinishedCycles')
                      : t('reports.dashboard.noRunsNoLegacy')}
                </div>
                {regressionPieData.map(item => (
                  <div key={item.name} className="flex items-center gap-3">
                    <div className="h-3 w-3 rounded-full" style={{ backgroundColor: item.color }} />
                    <span className="text-sm text-slate-600">
                      {item.name}: <span className="font-bold text-slate-800">{item.value}</span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </Card>
        </Col>

        <Col xs={24} lg={12}>
          <Card variant="borderless" className="h-full rounded-2xl qa-surface-card">
            <div className="mb-6 flex items-center gap-2 font-semibold text-slate-800">
              <ThunderboltOutlined style={{ color: qaPalette.functionalityStatus.inProgress }} />
              <span>{t('reports.dashboard.functionalSmoke')}</span>
              <Tag
                color={
                  smokeSource === 'execution'
                    ? 'blue'
                    : smokeSource === 'legacy'
                      ? 'default'
                      : 'gold'
                }
                className="ml-2 rounded-full px-3 py-1"
              >
                {smokeSource === 'execution'
                  ? t('reports.dashboard.sourceExecution')
                  : smokeSource === 'legacy'
                    ? t('reports.dashboard.sourceLegacy')
                    : t('reports.common.noData')}
              </Tag>
            </div>
            <div className="flex flex-col items-center justify-between gap-6 py-4 sm:flex-row">
              <div className="relative flex h-40 w-40 items-center justify-center">
                <FixedPie data={smokePieData} innerRadius={55} outerRadius={75} />
                <div className="absolute inset-0 flex items-center justify-center flex-col">
                  <span className="text-3xl font-bold">{smokePercent}%</span>
                </div>
              </div>
              <div className="space-y-3">
                <div className="text-xs text-qa-secondary">
                  {smokeSource === 'execution'
                    ? latestFinalSmokeRun?.title || t('reports.dashboard.latestOfficialRun')
                    : smokeSource === 'legacy'
                      ? latestFinalSmokeCycle?.cycleId || t('reports.dashboard.noFinishedCycles')
                      : t('reports.dashboard.noRunsNoLegacy')}
                </div>
                {smokePieData.map(item => (
                  <div key={item.name} className="flex items-center gap-3">
                    <div className="h-3 w-3 rounded-full" style={{ backgroundColor: item.color }} />
                    <span className="text-sm text-slate-600">
                      {item.name}: <span className="font-bold text-slate-800">{item.value}</span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </Card>
        </Col>
      </Row>

      <Row gutter={[24, 24]}>
        <Col xs={24} md={8}>
          <Card variant="borderless" className="h-full rounded-2xl qa-surface-card text-center">
            <div className="mb-4 font-semibold text-slate-800">{t('reports.dashboard.casesWithFinalExecution')}</div>
            <div className="relative flex h-48 items-center justify-center">
              <FixedPie data={executionMixData} innerRadius={50} outerRadius={70} />
              <div className="absolute inset-0 flex items-center justify-center flex-col">
                <span className="text-2xl font-bold">{executionCoveragePercent}%</span>
                <span className="text-[11px] font-semibold uppercase text-qa-secondary">{t('reports.dashboard.coverage')}</span>
              </div>
            </div>
          </Card>
        </Col>

        <Col xs={24} md={8}>
          <Card variant="borderless" className="h-full rounded-2xl qa-surface-card text-center">
            <div className="mb-4 font-semibold text-slate-800">{t('reports.dashboard.finalResultsPerCase')}</div>
            {executionOutcomeTotal > 0 ? (
              <div className="space-y-4">
                <div className="relative flex h-48 items-center justify-center">
                  <FixedPie data={executionOutcomeChartData} innerRadius={52} outerRadius={72} />
                  <div className="absolute inset-0 flex items-center justify-center flex-col">
                    <span className="text-2xl font-bold text-slate-800">{executionOutcomeTotal}</span>
                    <span className="text-[11px] font-semibold uppercase text-qa-secondary">
                      {t('reports.dashboard.withResult')}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 text-left sm:grid-cols-3">
                  <div className="rounded-xl border border-slate-100 px-4 py-3">
                    <div className="mb-2 flex items-center gap-2">
                      <div
                        className="h-3 w-3 rounded-full"
                        style={{ backgroundColor: qaPalette.functionalityStatus.completed }}
                      />
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-qa-secondary">
                        {t('reports.common.passedPl')}
                      </span>
                    </div>
                    <div className="text-xl font-bold text-slate-800">{passedTestCasesCount}</div>
                    <div className="text-xs text-slate-500">{t('reports.dashboard.percentOfTotal', { percent: passedPercent })}</div>
                  </div>

                  <div className="rounded-xl border border-slate-100 px-4 py-3">
                    <div className="mb-2 flex items-center gap-2">
                      <div
                        className="h-3 w-3 rounded-full"
                        style={{ backgroundColor: qaPalette.functionalityStatus.failed }}
                      />
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-qa-secondary">
                        {t('reports.common.failedPl')}
                      </span>
                    </div>
                    <div className="text-xl font-bold text-slate-800">{failedTestCasesCount}</div>
                    <div className="text-xs text-slate-500">{t('reports.dashboard.percentOfTotal', { percent: failedPercent })}</div>
                  </div>

                  <div className="rounded-xl border border-slate-100 px-4 py-3">
                    <div className="mb-2 flex items-center gap-2">
                      <div
                        className="h-3 w-3 rounded-full"
                        style={{ backgroundColor: qaPalette.functionalityStatus.inProgress }}
                      />
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-qa-secondary">
                        {t('reports.common.blockedPl')}
                      </span>
                    </div>
                    <div className="text-xl font-bold text-slate-800">{blockedTestCasesCount}</div>
                    <div className="text-xs text-slate-500">{t('reports.dashboard.percentOfTotal', { percent: blockedPercent })}</div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex h-48 items-center justify-center text-sm text-qa-secondary">
                {t('reports.dashboard.noExecutedResults')}
              </div>
            )}
          </Card>
        </Col>

        <Col xs={24} md={8}>
          <Card variant="borderless" className="h-full rounded-2xl qa-surface-card text-center">
            <div className="mb-4 font-semibold text-slate-800">{t('reports.dashboard.runTypesTitle')}</div>
            {appliedTestTypesData.length > 0 ? (
              <div className="space-y-4">
                <div className="relative flex h-48 items-center justify-center">
                  <FixedPie data={appliedTestTypesData} innerRadius={50} outerRadius={70} />
                  <div className="absolute inset-0 flex items-center justify-center flex-col">
                    <span className="text-2xl font-bold">{totalAppliedTestTypes}</span>
                    <span className="text-[11px] font-semibold uppercase text-qa-secondary">
                      {t('reports.dashboard.runs')}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2 text-left sm:grid-cols-2">
                  {appliedTestTypesData.map(item => {
                    const percent =
                      totalAppliedTestTypes > 0
                        ? Math.round((item.value / totalAppliedTestTypes) * 100)
                        : 0;

                    return (
                      <div
                        key={item.name}
                        className="flex items-center justify-between rounded-xl border border-slate-100 px-3 py-2"
                      >
                        <div className="flex items-center gap-2">
                          <div
                            className="h-3 w-3 rounded-full"
                            style={{ backgroundColor: item.color }}
                          />
                          <span className="text-xs font-medium text-slate-600">{item.name}</span>
                        </div>
                        <span className="text-xs font-bold text-slate-800">
                          {percent}% ({item.value})
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="flex h-48 items-center justify-center text-sm text-qa-secondary">
                {t('reports.dashboard.noRunTypes')}
              </div>
            )}
          </Card>
        </Col>
      </Row>

      <Row gutter={[24, 24]}>
        <Col xs={24} lg={16}>
          <Card
            title={t('reports.dashboard.byDeliveryDate')}
            extra={
              <div className="flex flex-wrap items-center gap-2">
                <DatePicker.RangePicker
                  value={deliveryDateRange}
                  allowClear
                  format={dateFormat}
                  placeholder={[t('reports.dashboard.from'), t('reports.dashboard.to')]}
                  onChange={dates =>
                    setDeliveryDateRange((dates as [Dayjs | null, Dayjs | null]) || null)
                  }
                />
                {canExport ? (
                  <Button
                    icon={<DownloadOutlined />}
                    disabled={!tableData.length}
                    onClick={exportTableData}
                  >
                    {t('reports.dashboard.exportList')}
                  </Button>
                ) : null}
              </div>
            }
            variant="borderless"
            className="rounded-2xl qa-surface-card"
          >
            <Table
              columns={tableColumns}
              dataSource={tableData}
              pagination={false}
              className="executive-table"
              scroll={{ x: 'max-content', y: 360 }}
            />
          </Card>
        </Col>

        <Col xs={24} lg={8}>
          <Card
            title={<span className="font-bold text-slate-800">{t('reports.dashboard.byModule')}</span>}
            variant="borderless"
            className="h-full rounded-2xl qa-surface-card"
          >
            <div className="space-y-4">
              {moduleData.length > 0 ? (
                <div className="max-h-[420px] space-y-3 overflow-y-auto pr-1 custom-scrollbar">
                  {moduleData.map(item => {
                    const accent = getModuleAccent(item.name);
                    return (
                      <div
                        key={item.name}
                        className="rounded-xl border p-4"
                        style={{
                          backgroundColor: softSurface(accent),
                          borderColor: softSurface(accent),
                        }}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white shadow-sm">
                              {getModuleIcon(item.name)}
                            </div>
                            <div className="min-w-0">
                              <div className="font-bold text-slate-800">{item.name}</div>
                              <div className="text-xs" style={{ color: accent }}>
                                {t('reports.dashboard.completedOf', { completed: item.completedCount, total: item.totalCount })}
                              </div>
                            </div>
                          </div>
                          <div
                            className="shrink-0 rounded-lg px-3 py-1 text-sm font-bold text-slate-800"
                            style={{ backgroundColor: 'rgba(255,255,255,0.7)' }}
                          >
                            {item.percent}%
                          </div>
                        </div>
                        <Progress
                          percent={item.percent}
                          showInfo={false}
                          strokeColor={accent}
                          railColor="rgba(148, 163, 184, 0.18)"
                          size={{ height: 8 }}
                          className="mt-4"
                        />
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="py-10 text-center italic text-qa-secondary">
                  {t('reports.dashboard.noModuleData')}
                </div>
              )}

              <div className="mt-6 border-t border-slate-100 pt-4">
                <div className="mb-2 flex justify-between text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <span>{t('reports.dashboard.globalProgress')}</span>
                  <span className="text-slate-800">
                    {totalCompletedByModules}/{totalFunctionalities}
                  </span>
                </div>
                <div className="mb-3 text-sm font-medium text-slate-700">
                  {t('reports.dashboard.globalProgressHint', { percent: globalModuleProgress })}
                </div>
                <Progress
                  percent={globalModuleProgress}
                  showInfo={false}
                  strokeColor={qaPalette.functionalityStatus.completed}
                  railColor={qaPalette.border}
                  size={{ height: 8 }}
                />
              </div>
            </div>
          </Card>
        </Col>
      </Row>

      <div className="py-4 text-center text-xs text-qa-secondary">QA Enterprise Division 2024</div>
    </div>
  );
}
