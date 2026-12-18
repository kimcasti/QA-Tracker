import type { DesignSystem } from './services/designSystem';

export enum TestType {
  INTEGRATION = 'Integración',
  FUNCTIONAL = 'Funcional',
  SANITY = 'Sanity',
  REGRESSION = 'Regresión',
  SMOKE = 'Smoke',
  EXPLORATORY = 'Exploratoria',
  UAT = 'UAT',
}

export enum TestStatus {
  COMPLETED = 'Completado',
  FAILED = 'Fallido',
  IN_PROGRESS = 'En desarrollo',
  BACKLOG = 'Backlog',
  MVP = 'MVP',
  POST_MVP = 'Post MVP',
}

export const FUNCTIONALITY_DEVELOPMENT_STATUSES = [
  TestStatus.BACKLOG,
  TestStatus.IN_PROGRESS,
  TestStatus.MVP,
  TestStatus.POST_MVP,
  TestStatus.COMPLETED,
] as const;

export enum TestResult {
  PASSED = 'Aprobado',
  FAILED = 'Fallido',
  BLOCKED = 'Bloqueado',
  NOT_EXECUTED = 'No Ejecutado',
}

export enum ExecutionMode {
  MANUAL = 'Manual',
  AUTOMATED = 'Automatizada',
}

export enum AutomationStatus {
  NOT_AUTOMATED = 'No automatizado',
  CANDIDATE = 'Candidata',
  AUTOMATED = 'Automatizada',
  OBSOLETE = 'Obsoleta',
}

export enum AutomationType {
  UI = 'UI',
  API = 'API',
  INTEGRATION = 'Integracion',
  PERFORMANCE = 'Performance',
}

export enum AutomationTool {
  PLAYWRIGHT = 'Playwright',
  CYPRESS = 'Cypress',
  POSTMAN = 'Postman',
  K6 = 'k6',
  WEBDRIVER_IO = 'WebdriverIO',
  OTHER = 'Otra',
}

export const ACTIVE_AUTOMATION_TOOLS = [
  AutomationTool.PLAYWRIGHT,
  AutomationTool.CYPRESS,
  AutomationTool.POSTMAN,
  AutomationTool.K6,
] as const;

export enum AutomationResultStatus {
  PASSED = 'Aprobada',
  FAILED = 'Fallida',
  SKIPPED = 'Omitida',
  UNKNOWN = 'Sin datos',
}

export enum ProjectStatus {
  ACTIVE = 'Active',
  PAUSED = 'Paused',
  COMPLETED = 'Completed',
}

export enum ProposalType {
  PHASES = 'phases',
  SERVICES = 'services',
  MIXED = 'mixed',
}

export enum ProjectProposalStatus {
  DRAFT = 'draft',
  SENT = 'sent',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  ARCHIVED = 'archived',
}

export enum DeliveryUnitType {
  PHASE = 'phase',
  SERVICE = 'service',
  MAINTENANCE = 'maintenance',
  SUPPORT = 'support',
  MILESTONE = 'milestone',
  OTHER = 'other',
}

export enum DeliveryUnitStatus {
  PLANNED = 'planned',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  PAUSED = 'paused',
  CANCELLED = 'cancelled',
}

export interface ProjectProposalSettings {
  proposalType?: ProposalType;
  proposalSentAt?: string;
  projectStartAt?: string;
  contractNumber?: string;
  proposalNumber?: string;
  currency?: string;
  paymentTermsDays?: number;
  proposalOwner?: string;
}

export interface ProjectProposal extends ProjectProposalSettings {
  documentId?: string;
  id: string;
  projectId: string;
  name: string;
  status: ProjectProposalStatus;
  isPrimary: boolean;
  serviceBillingPhases?: ProjectServiceBillingPhase[];
}

export interface DeliveryUnit {
  documentId?: string;
  id: string;
  projectId: string;
  name: string;
  proposalDocumentId?: string;
  proposalName?: string;
  proposalOwner?: string;
  type: DeliveryUnitType;
  baseDescription?: string;
  startDate?: string;
  estimatedEndDate?: string;
  periodLabel?: string;
  amount?: number;
  status: DeliveryUnitStatus;
  sortOrder?: number;
  activities?: DeliveryActivityTemplate[];
  activityIds?: string[];
}

export interface DeliveryActivityTemplate {
  documentId?: string;
  id: string;
  projectId: string;
  name: string;
  category?: string;
  isActive: boolean;
}

export type ProjectServiceBillingMode = 'monthly' | 'phase_total' | 'one_time';

export interface ProjectServiceBillingSupportReport {
  title?: string;
  summary?: string;
  referenceUrl?: string;
}

export interface ProjectServiceBillingItem {
  id: string;
  serviceName: string;
  relatedProcesses: string[];
  billingMode: ProjectServiceBillingMode;
  monthlyCost?: number;
  totalCost?: number;
  supportReport?: ProjectServiceBillingSupportReport;
}

export interface ProjectServiceBillingPhase {
  id: string;
  phaseName: string;
  description?: string;
  services: ProjectServiceBillingItem[];
}

export type ApplicationType = 'web' | 'mobile' | 'web_mobile' | 'api' | 'desktop';

export interface ProjectEnvironment {
  id: string;
  name: string;
  url: string;
}

/** Cuenta de prueba de un entorno. La contraseña nunca viaja aquí: solo `hasPassword`. */
export interface ProjectEnvironmentAccount {
  documentId: string;
  environmentId: string;
  role: string;
  username: string;
  hasPassword: boolean;
}

export interface Project {
  documentId?: string;
  id: string;
  name: string;
  organizationName?: string;
  /** Organización a la que pertenece; la API de workspace mezcla las de todas las membresías. */
  organizationDocumentId?: string;
  description: string;
  version: string;
  status: ProjectStatus;
  createdAt: string;
  applicationCreatedAt?: string;
  environments?: ProjectEnvironment[];
  icon?: string;
  logo?: string; // Base64 image
  teamMembers?: string[];
  purpose?: string;
  coreRequirements?: string[];
  businessRules?: string;
  aiProjectInsights?: string;
  aiWireframeBrief?: string;
  /** `''` = «sin definir» explícito (se envía como null a la API). */
  applicationType?: ApplicationType | '';
  /** Librería de diseño del proyecto: `null` = sin librería. En la API se envía solo si se define. */
  designSystem?: DesignSystem | null;
  aiProjectInsightsContextHash?: string;
  aiWireframeBriefContextHash?: string;
  serviceBillingPhases?: ProjectServiceBillingPhase[];
  proposalType?: ProposalType;
  proposalSentAt?: string;
  projectStartAt?: string;
  contractNumber?: string;
  proposalNumber?: string;
  currency?: string;
  paymentTermsDays?: number;
  proposalOwner?: string;
  /** Fecha ISO en que se archivó; `null` si está activo (o la API es anterior al archivado). */
  archivedAt?: string | null;
  archivedByName?: string | null;
  storyMapData?: import('./modules/storymap/types').StoryMapSnapshot;
}

export interface Functionality {
  documentId?: string;
  id: string;
  projectId: string;
  module: string;
  name: string;
  jiraIssueKey?: string;
  jiraTaskUrl?: string;
  jiraIssueType?: string;
  roles: string[];
  testTypes: TestType[];
  isCore?: boolean;
  isRegression: boolean;
  isSmoke: boolean;
  lastFunctionalChangeAt?: string;
  deliveryDate: string;
  status: TestStatus;
  priority: Priority;
  impactLevel: ImpactLevel;
  probabilityLevel: ProbabilityLevel;
  riskLevel: RiskLevel;
  sprint?: string;
  storyId?: string;
  deliveryUnitId?: string;
  deliveryUnitName?: string;
  sortOrder?: number;
}

export interface TestCase {
  documentId?: string;
  id: string;
  projectId: string;
  functionalityId: string;
  title: string;
  description: string;
  preconditions: string;
  testSteps: string;
  expectedResult: string;
  testType: TestType;
  priority: Priority;
  isAutomated?: boolean;
  automationStatus?: AutomationStatus;
  automationType?: AutomationType;
  automationTool?: AutomationTool;
  automationReference?: string;
  automationOwner?: string;
  lastAutomationStatus?: AutomationResultStatus;
  lastAutomationRunAt?: string;
  sortOrder?: number;
}

export interface TestCaseTemplate {
  id: string;
  projectId: string;
  moduleId: string;
  moduleName: string;
  name: string;
  description: string;
  preconditions: string;
  testSteps: string;
  expectedResult: string;
  testType: TestType;
  priority: Priority;
  isAutomated?: boolean;
  automationStatus?: AutomationStatus;
  automationType?: AutomationType;
  automationTool?: AutomationTool;
  automationReference?: string;
  automationOwner?: string;
}

export enum ExecutionStatus {
  DRAFT = 'Borrador',
  FINAL = 'Final',
}

export enum Priority {
  CRITICAL = 'Crítico',
  HIGH = 'Alto',
  MEDIUM = 'Medio',
  LOW = 'Bajo',
}

export enum RiskLevel {
  HIGH = 'Alto Riesgo',
  MEDIUM = 'Riesgo Medio',
  LOW = 'Bajo Riesgo',
}

export enum ImpactLevel {
  HIGH = 'Alto',
  MEDIUM = 'Medio',
  LOW = 'Bajo',
}

export enum ProbabilityLevel {
  HIGH = 'Alta',
  MEDIUM = 'Media',
  LOW = 'Baja',
}

export enum Severity {
  CRITICAL = 'Crítico',
  HIGH = 'Alto',
  MEDIUM = 'Medio',
  LOW = 'Bajo',
}

export enum FunctionalityScope {
  TOTAL = 'Total',
  PARTIAL = 'Parcial',
}

export enum CalendarEventType {
  TEST = 'Prueba',
  CLIENT_MEETING = 'Reunión con cliente',
  DEMO = 'Demo',
  ONBOARDING = 'Inducción',
  FOLLOW_UP = 'Seguimiento',
  REMINDER = 'Recordatorio',
}

export enum BugOrigin {
  GENERAL_EXECUTION = 'General Execution',
  REGRESSION_CYCLE = 'Regression Cycle',
  SMOKE_CYCLE = 'Smoke Cycle',
}

export enum BugStatus {
  PENDING = 'Pendiente',
  IN_PROGRESS = 'En curso',
  QA = 'QA',
  RESOLVED = 'Resuelto',
}

export enum Environment {
  TEST = 'Test',
  LOCAL = 'Local',
  PRODUCTION = 'Producción',
}

export enum Browser {
  CHROME = 'Chrome',
  FIREFOX = 'Firefox',
  EDGE = 'Edge',
  SAFARI = 'Safari',
}

export enum DeviceType {
  DESKTOP = 'Desktop',
  MOBILE = 'Mobile',
  TABLET = 'Tablet',
}

export enum OperatingSystem {
  WINDOWS = 'Windows',
  MACOS = 'macOS',
  LINUX = 'Linux',
  ANDROID = 'Android',
  IOS = 'iOS',
}

export interface TestPlan {
  id: string;
  projectId: string;
  eventType: CalendarEventType;
  title: string;
  scope?: FunctionalityScope;
  impactModules?: string[];
  sprint?: string;
  testType?: TestType;
  priority?: Priority;
  jiraId?: string;
  description: string;
  date: string;
  time?: string;
  endTime?: string;
  timezone?: string;
  attendees?: string;
  owner?: string;
  ownerId?: string | null;
  attendeeIds?: string[] | null;
}

export interface TestExecution {
  id: string;
  projectId: string;
  functionalityId: string;
  testCaseId?: string;
  testType: TestType;
  executed: boolean;
  result: TestResult;
  executionDate: string;
  tester: string;
  notes?: string;
  evidenceImage?: string;
  status: ExecutionStatus;
  scope?: FunctionalityScope;
  impactModules?: string[];
  sprint?: string;
  priority?: Priority;
  jiraId?: string;
  description?: string;
  bugId?: string;
  bugTitle?: string;
  bugLink?: string;
  severity?: Severity;
  linkedBugId?: string;
}

export interface TestRunResult {
  id: string;
  orderIndex?: number;
  functionalityId: string;
  testCaseId: string;
  functionalityName?: string;
  moduleName?: string;
  testCaseTitle?: string;
  testCaseDescription?: string;
  preconditions?: string;
  testSteps?: string;
  expectedResult?: string;
  result: TestResult;
  notes?: string;
  evidenceImage?: string;
  bugId?: string;
  bugTitle?: string;
  bugLink?: string;
  severity?: Severity;
  linkedBugId?: string;
  /** Solo lectura: los pone el servidor al registrar el resultado. Nunca se envían al guardar. */
  executedAt?: string | null;
  executedByName?: string | null;
}

export type PublicUatSessionStatus =
  | 'draft'
  | 'active'
  | 'completed'
  | 'expired'
  | 'revoked';

export interface PublicUatParticipantSnapshot {
  documentId?: string | null;
  name: string;
  email?: string | null;
  role?: string;
}

export interface PublicUatSessionSummary {
  documentId: string;
  status: PublicUatSessionStatus;
  expiresAt?: string | null;
  activatedAt?: string | null;
  completedAt?: string | null;
  revokedAt?: string | null;
  lastAccessedAt?: string | null;
  allowResultEditing?: boolean;
  allowEvidenceUpload?: boolean;
  allowCommentEditing?: boolean;
  completionLocked?: boolean;
  publicUrl?: string | null;
  participant?: PublicUatParticipantSnapshot | null;
}

export interface AutomationImportHistoryMatch {
  testCaseId: string;
  testCaseTitle: string;
  reference: string;
  status: AutomationResultStatus;
  bugId?: string;
}

export interface AutomationImportHistoryEntry {
  id: string;
  tool: AutomationTool;
  importedAt: string;
  matchedCount: number;
  missingReferenceCount: number;
  unmatchedExecutionCount: number;
  unmatchedReportReferenceCount: number;
  duplicateReferenceCount: number;
  matchedCases: AutomationImportHistoryMatch[];
}

export interface TestRun {
  exploratoryNotebook?: import('./modules/test-runs/types/exploratory').ExploratoryNotebookData | null;
  createdAt?: string;
  id: string;
  projectId: string;
  title: string;
  description: string;
  executionDate: string;
  status: ExecutionStatus;
  testType: TestType;
  sprint: string;
  priority: Priority;
  tester: string;
  buildVersion?: string;
  environment?: Environment;
  browser?: Browser;
  deviceType?: DeviceType;
  operatingSystem?: OperatingSystem;
  browserVersion?: string;
  osVersion?: string;
  resolution?: string;
  identifiedRisks?: string[];
  exitCriteria?: string[];
  selectedModules: string[];
  selectedFunctionalities: string[]; // IDs
  results: TestRunResult[];
  totalResults?: number;
  executedResults?: number;
  publicUatSession?: PublicUatSessionSummary | null;
}

export interface DashboardMetrics {
  totalFunctionalities: number;
  executedCount: number;
  notExecutedCount: number;
  passedCount: number;
  failedCount: number;
  byStatus: Record<TestStatus, number>;
  byType: Record<TestType, number>;
}

export interface RegressionExecution {
  id: string;
  functionalityId: string;
  testCaseId?: string; // New: Link to test case
  module: string;
  functionalityName: string;
  testCaseTitle?: string; // New: For display
  executionMode?: ExecutionMode;
  executed: boolean;
  date?: string;
  result: TestResult;
  evidence?: string; // Note
  evidenceImage?: string; // Base64 image
  bugId?: string;
  bugTitle?: string;
  bugLink?: string;
  severity?: Severity;
  linkedBugId?: string;
  assignedTesterName?: string;
  assignedTesterEmail?: string;
  updatedAt?: string;
}

export interface RegressionCycle {
  id: string;
  projectId: string;
  cycleId: string;
  date: string;
  totalTests: number;
  passed: number;
  failed: number;
  blocked: number;
  pending: number;
  passRate: number;
  note: string;
  status: 'FINALIZADA' | 'EN_PROGRESO';
  sprint?: string;
  type?: 'REGRESSION' | 'SMOKE';
  tester?: string;
  buildVersion?: string;
  environment?: Environment;
  browser?: Browser;
  deviceType?: DeviceType;
  operatingSystem?: OperatingSystem;
  browserVersion?: string;
  osVersion?: string;
  resolution?: string;
  identifiedRisks?: string[];
  exitCriteria?: string[];
  executions: RegressionExecution[];
}

export interface Sprint {
  id: string;
  projectId: string;
  name: string;
  startDate: string;
  endDate: string;
  status: 'Planeado' | 'En Progreso' | 'Completado';
  objective: string;
}

export interface Role {
  id: string;
  projectId: string;
  name: string;
  description: string;
}

export interface Module {
  id: string;
  projectId: string;
  name: string;
  description: string;
}

export interface MeetingNote {
  id: string;
  projectId: string;
  title: string;
  date: string;
  time: string;
  participants: string;
  notes: string;
  aiSummary?: string;
  aiDecisions?: string;
  aiActions?: string;
  aiNextSteps?: string;
}

export function isAutomatedCoverageStatus(status?: AutomationStatus | null) {
  return status === AutomationStatus.AUTOMATED;
}

export function deriveAutomationStatus(input?: {
  automationStatus?: AutomationStatus | null;
  isAutomated?: boolean | null;
}) {
  if (input?.automationStatus) {
    return input.automationStatus;
  }

  return input?.isAutomated ? AutomationStatus.AUTOMATED : AutomationStatus.NOT_AUTOMATED;
}

export interface PersonalNote {
  documentId?: string;
  activityDate: string;
  title: string;
  description: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface QABug {
  internalBugId: string;
  externalBugId?: string;
  title: string;
  description?: string;
  severity?: Severity;
  bugLink?: string;
  evidenceImage?: string;
  origin: BugOrigin;
  projectId: string;
  functionalityId: string;
  functionalityName: string;
  module: string;
  sprint?: string;
  cycleId?: string;
  detectedAt: string;
  reportedBy?: string;
  status: BugStatus;
  testCaseId?: string;
  testCaseTitle?: string;
  testRunId?: string;
  executionId?: string;
  linkedSourceId?: string;
  updatedAt?: string;
}
