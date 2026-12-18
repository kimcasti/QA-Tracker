import { ProjectExternalContactsDisclosure } from './about/ProjectExternalContactsDisclosure';
import { BugitoEmpty } from './bugito/BugitoEmpty';
import { AiGeneratingBugito } from './about/AiGeneratingBugito';
import { ProjectExternalContacts } from './about/ProjectExternalContacts';
import { ProjectAccessMemberList } from './about/ProjectAccessMemberList';
import { baseParticipantsLabel } from './about/projectAccessText';
import ProjectEditModal from './about/ProjectEditModal';
import DesignSystemModal from './about/DesignSystemModal';
import type { DesignSystem } from '../services/designSystem';
import { ProjectAccountsPanel } from './about/ProjectAccountsPanel';
import { useEnvironmentAccounts } from '../modules/projects/hooks/useEnvironmentAccounts';
import { ProjectEnvironmentBadges } from './about/ProjectEnvironmentBadges';
import { ProjectHeaderMetrics } from './about/ProjectHeaderMetrics';
import { ProjectProgressHealth } from './about/ProjectProgressHealth';
import { MeetingNotesDrawer, type MeetingPanelTab } from './about/MeetingNotesDrawer';
import { MeetingNotesList } from './about/MeetingNotesList';
import { MeetingNoteDeleteButton } from './about/MeetingNoteDeleteButton';
import { parseAiDetailBlocks, renderAiInlineContent, stripAiInlineMarkdown } from './about/aiMarkdown';
import { getDefaultMeetingNoteTitle, getMeetingNoteDisplayTitle } from './about/meetingNoteHelpers';
import { ConfirmDeleteButton } from './about/ConfirmDeleteButton';
import { buildClearedAiOutput, type AiOutputKind } from './about/aiOutputDeletion';
import {
  getInitials,
  normalizeProjectServiceBillingPhases,
  splitBusinessRules,
} from './about/projectEditHelpers';
import { useProjectLogoUpload } from './about/useProjectLogoUpload';
import { ProjectContextSummary, type ContextSection } from './about/ProjectContextSummary';
import {
  isAiOutputStale,
  isApplicationType,
  projectContextFingerprint,
} from './about/projectAiContext';
import { ProjectWireframes } from './about/ProjectWireframes';
import { SectionToggleButton } from './about/SectionToggleButton';
import { loadIaSections, saveIaSections, type IaSectionKey } from './about/iaSections';
import { WireframesGuide } from './about/guide/WireframesGuide';
import {
  ABOUT_TAB_PARAM,
  countEnvironmentAccounts,
  DEFAULT_ABOUT_TAB,
  getAvailableAboutTabs,
  getIaTabLabel,
  resolveAboutTab,
  type AboutTabKey,
} from './about/aboutTabs';
import { useSearchParams } from 'react-router-dom';
import React, { Suspense, lazy, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Avatar,
  Button,
  Card,
  Col,
  Empty,
  Form,
  Input,
  InputNumber,
  Modal,
  Row,
  Space,
  Tabs,
  Tag,
  Tooltip,
  Typography,
  Upload,
  message,
} from 'antd';
import {
  BulbOutlined,
  CalendarOutlined,
  CopyOutlined,
  CrownOutlined,
  EditOutlined,
  FileTextOutlined,
  MessageOutlined,
  ProfileOutlined,
  RobotOutlined,
  TagOutlined,
  TeamOutlined,
  UploadOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { useBugs } from '../modules/bugs/hooks/useBugs';
import { useFunctionalities } from '../modules/functionalities/hooks/useFunctionalities';
import { useMeetingNotes } from '../modules/meeting-notes/hooks/useMeetingNotes';
import { ParticipantSelect } from '../modules/participant-directory/components/ParticipantSelect';
import { canonicalizeParticipantValues } from '../modules/participant-directory/utils/participantOptions';
import { useParticipantDirectoryMembers, useProjectDirectoryMembers } from '../modules/participant-directory/hooks/useParticipantDirectoryMembers';
import {
  createExternalParticipant,
  getParticipantDirectoryMembers,
} from '../modules/participant-directory/services/participantDirectoryService';
import { UpgradeModal } from '../modules/plans/components/UpgradeModal';
import { getOrganizationTeam } from '../modules/organization-team/services/organizationTeamService';
import {
  buildProjectUpgradeWhatsAppUrl,
  normalizeOrganizationPlan,
} from '../modules/projects/utils/projectUpgrade';
import { useGrowthPricing } from '../modules/plans/hooks/useGrowthPricing';
import { DEFAULT_CURRENCY, normalizeCurrencyCode } from '../modules/project-proposals/utils/currency';
import { formatCurrency as formatMoney } from '../modules/project-proposals/utils/billingPhases';
import { useProjects } from '../modules/projects/hooks/useProjects';
import { projectDateLabel } from '../modules/projects/utils/projectDateLabel';
import { useTestCases } from '../modules/test-cases/hooks/useTestCases';
import { toApiError } from '../config/http';
import { useWorkspaceAccess } from '../modules/workspace/hooks/useWorkspaceAccess';
import { memberHasProjectAccess } from '../modules/organization-team/utils/teamRoles';
import { getWireframeAccess } from '../modules/workspace/utils/wireframeAccess';
import {
  BugStatus,
  ProjectStatus,
  type MeetingNote,
  type Project,
  type ProjectServiceBillingMode,
} from '../types';
import { qaPalette, softSurface } from '../theme/palette';
import {
  hasMeaningfulEvidenceContent,
  normalizeEvidenceHtml,
  stripHtmlToText,
} from '../utils/evidenceRichText';

const { Title, Text, Paragraph } = Typography;
const BasicRichTextEditor = lazy(() => import('./BasicRichTextEditor'));
const ProjectSketchWireframes = lazy(() => import('./about/ProjectSketchWireframes'));

type AboutViewProps = {
  project: Project;
};

const STATUS_META: Record<ProjectStatus, { label: string; color: string }> = {
  [ProjectStatus.ACTIVE]: { label: 'Activo', color: qaPalette.functionalityStatus.completed },
  [ProjectStatus.PAUSED]: { label: 'Pausado', color: qaPalette.functionalityStatus.inProgress },
  [ProjectStatus.COMPLETED]: { label: 'Completado', color: qaPalette.primary },
};

function BasicRichTextEditorField(props: React.ComponentProps<typeof BasicRichTextEditor>) {
  return (
    <Suspense fallback={<div className="py-3 text-sm text-slate-400">Cargando editor...</div>}>
      <BasicRichTextEditor {...props} />
    </Suspense>
  );
}

const BILLING_MODE_OPTIONS: Array<{ label: string; value: ProjectServiceBillingMode }> = [
  { label: 'Mensual', value: 'monthly' },
  { label: 'Total fase', value: 'phase_total' },
  { label: 'Pago unico', value: 'one_time' },
];

function getBillingModeLabel(value: ProjectServiceBillingMode) {
  return BILLING_MODE_OPTIONS.find(option => option.value === value)?.label || 'Mensual';
}

function splitAiBullets(value?: string) {
  return String(value || '')
    .split('\n')
    .map(item => item.replace(/^[\-\u2022]\s*/, '').trim())
    .filter(Boolean);
}

type AiPreviewData = {
  heading?: string;
  summary?: string;
  highlights: string[];
};

const AI_HEADING_NORMALIZATION: Record<string, string> = {
  'resumen ejecutivo': 'Resumen ejecutivo',
  'desafios probables': 'Desafíos probables',
  'riesgos y dependencias': 'Riesgos y dependencias',
  'vacios de definicion': 'Vacíos de definición',
  'recomendaciones de gestion': 'Recomendaciones de gestión',
  'sugerencias qa': 'Sugerencias QA',
  'preguntas para validar con el cliente': 'Preguntas para validar con el cliente',
};

function getAiPreviewData(value?: string, maxHighlights = 3): AiPreviewData {
  const blocks = parseAiDetailBlocks(value);
  const heading = blocks.find(block => block.type === 'heading');
  const summaryBlock = blocks.find(block => block.type === 'paragraph');
  const listBlock = blocks.find(block => block.type === 'list');

  const highlights =
    listBlock?.items.slice(0, maxHighlights).map(item => stripAiInlineMarkdown(item)) || [];

  return {
    heading: heading?.content,
    summary: summaryBlock ? stripAiInlineMarkdown(summaryBlock.content) : '',
    highlights,
  };
}

function renderAiDetailContent(value?: string) {
  const blocks = parseAiDetailBlocks(value);

  if (!blocks.length) {
    return (
      <Paragraph className="!mb-0 text-base leading-8 text-slate-500">
        No hay contenido disponible todav\u00eda.
      </Paragraph>
    );
  }

  return (
    <div>
      {blocks.map((block, index) => {
        if (block.type === 'heading') {
          return (
            <div
              key={`heading-${index}`}
              className={`${index === 0 ? '' : 'mt-8'} border-b border-slate-200 pb-3`}
            >
              <h3 className="m-0 text-[22px] font-semibold leading-7 tracking-[-0.01em] text-slate-900">
                {stripAiInlineMarkdown(block.content)}
              </h3>
            </div>
          );
        }

        if (block.type === 'list') {
          return (
            <ul
              key={`list-${index}`}
              className={`m-0 pl-5 text-[15px] leading-8 text-slate-700 ${
                blocks[index - 1]?.type === 'heading' ? 'mt-5 space-y-4' : 'mt-4 space-y-4'
              }`}
            >
              {block.items.map((item, itemIndex) => (
                <li key={`list-${index}-item-${itemIndex}`}>
                  {renderAiInlineContent(item, `list-${index}-item-${itemIndex}`)}
                </li>
              ))}
            </ul>
          );
        }

        return (
          <p
            key={`paragraph-${index}`}
            className={`m-0 text-[15px] leading-8 text-slate-700 ${
              blocks[index - 1]?.type === 'heading' ? 'mt-5' : 'mt-4'
            }`}
          >
            {renderAiInlineContent(block.content, `paragraph-${index}`)}
          </p>
        );
      })}
    </div>
  );
}

function buildMeetingAiPreviewText(input: {
  summary?: string;
  decisions?: string;
  actions?: string;
  nextSteps?: string;
}) {
  const sections = [
    input.summary?.trim() ? input.summary.trim() : null,
    splitAiBullets(input.decisions).length
      ? `Decisiones:\n${splitAiBullets(input.decisions)
          .map(item => `- ${item}`)
          .join('\n')}`
      : null,
    splitAiBullets(input.actions).length
      ? `Acciones:\n${splitAiBullets(input.actions)
          .map(item => `- ${item}`)
          .join('\n')}`
      : null,
    splitAiBullets(input.nextSteps).length
      ? `Próximos pasos\n${splitAiBullets(input.nextSteps)
          .map(item => `- ${item}`)
          .join('\n')}`
      : null,
  ].filter(Boolean);

  return sections.join('\n\n');
}

function getMeetingNoteSortValue(note: Pick<MeetingNote, 'date' | 'time'>) {
  const date = String(note.date || '').trim();
  const time = String(note.time || '').trim() || '00:00';
  const normalizedTime = /^\d{2}:\d{2}$/.test(time) ? `${time}:00` : time;
  const parsed = dayjs(`${date}T${normalizedTime}`);

  if (parsed.isValid()) {
    return parsed.valueOf();
  }

  const parsedDateOnly = dayjs(date);
  return parsedDateOnly.isValid() ? parsedDateOnly.valueOf() : 0;
}

function SurfaceCard({
  title,
  icon,
  accent,
  children,
  extra,
  extraBelow,
  stackHeader = false,
  collapsed = false,
  className = '',
}: {
  title: string;
  icon: React.ReactNode;
  accent: string;
  children: React.ReactNode;
  extra?: React.ReactNode;
  extraBelow?: React.ReactNode;
  stackHeader?: boolean;
  collapsed?: boolean;
  className?: string;
}) {
  return (
    <Card
      variant="borderless"
      className={`rounded-[28px] qa-surface-card ${className}`.trim()}
      styles={{ body: { padding: 24 } }}
    >
      <div className={collapsed ? '' : 'mb-5'}>
        <div
          className={`gap-3 ${
            stackHeader ? 'flex flex-col items-stretch' : 'flex items-start justify-between'
          }`}
        >
          <div className="flex min-w-0 items-center gap-3">
            <IconBadge accent={accent} className="!h-10 !w-10 sm:!h-12 sm:!w-12">{icon}</IconBadge>
            <div className="min-w-0 flex-1">
              <Title level={4} className="!mb-0 !break-normal !text-base !text-slate-900 sm:!text-xl">
                {title}
              </Title>
            </div>
          </div>
          {!stackHeader ? extra : null}
        </div>
        {stackHeader ? <div className="mt-3 flex justify-end">{extraBelow || extra}</div> : null}
      </div>
      {children}
    </Card>
  );
}

function IconBadge({
  accent,
  children,
  className = '',
}: {
  accent: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`flex h-12 w-12 items-center justify-center rounded-2xl border bg-white shadow-sm ${className}`.trim()}
      style={{
        color: accent,
        borderColor: softSurface(accent),
        boxShadow: `0 14px 30px ${softSurface(accent)}`,
      }}
    >
      {children}
    </div>
  );
}

function MetricPill({
  label,
  value,
  accent,
  className = '',
}: {
  label: string;
  value: number | string;
  accent: string;
  className?: string;
}) {
  const compactLabelLength = label.replace(/\s+/g, '').length;

  const labelStyle: React.CSSProperties =
    compactLabelLength >= 15
      ? { fontSize: 9, letterSpacing: '0.08em', lineHeight: 1.25 }
      : compactLabelLength >= 12
        ? { fontSize: 10, letterSpacing: '0.12em', lineHeight: 1.25 }
        : { fontSize: 11, letterSpacing: '0.18em', lineHeight: 1.25 };

  return (
    <div
      className={`rounded-[22px] border px-4 py-3 ${className}`.trim()}
      style={{
        minWidth: 0,
        borderColor: softSurface(accent),
        background: `linear-gradient(135deg, ${softSurface(accent)} 0%, rgba(255,255,255,0.96) 100%)`,
      }}
    >
      <Text
        className="block min-h-[2.4em] font-bold uppercase text-slate-400"
        style={{ ...labelStyle, whiteSpace: 'normal', overflowWrap: 'anywhere' }}
      >
        {label}
      </Text>
      <div className="mt-1 text-2xl font-bold" style={{ color: accent }}>
        {value}
      </div>
    </div>
  );
}

function HeaderActionButton({
  icon,
  label,
  accent,
  onClick,
  loading = false,
  disabled = false,
  tour,
}: {
  icon: React.ReactNode;
  label: string;
  accent: string;
  tour?: string;
  onClick?: () => void;
  loading?: boolean;
  disabled?: boolean;
}) {
  return (
    <Button
      onClick={onClick}
      loading={loading}
      disabled={disabled}
      icon={!loading ? icon : undefined}
      {...(tour ? { 'data-tour': tour } : {})}
      className="h-11 rounded-2xl border px-4 font-semibold shadow-none"
      style={{
        color: accent,
        borderColor: softSurface(accent),
        background: `linear-gradient(135deg, ${softSurface(accent)} 0%, rgba(255,255,255,0.96) 100%)`,
      }}
    >
      {label}
    </Button>
  );
}

function AiUpgradeBanner({
  title = 'Funciones IA disponibles en Growth',
  description = 'Desbloquea análisis del proyecto y briefs de wireframe para trabajar más rápido y con más claridad.',
  ctaLabel = 'Actualizar a Growth',
  compact = false,
  onViewPlans,
  onUpgradeGrowth,
}: {
  title?: string;
  description?: string;
  ctaLabel?: string;
  compact?: boolean;
  onViewPlans: () => void;
  onUpgradeGrowth: () => void;
}) {
  return (
    <div className="@container rounded-[28px] border border-[rgba(245,158,11,0.45)] bg-[linear-gradient(135deg,rgba(255,248,230,0.92)_0%,rgba(255,255,255,0.98)_38%,rgba(255,251,235,0.92)_100%)] px-5 py-4 shadow-[0_18px_40px_rgba(245,158,11,0.08)]">
      <div className="flex flex-col gap-4 @2xl:flex-row @2xl:items-center @2xl:justify-between">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[rgba(251,191,36,0.10)] text-amber-500">
            <span className="text-[28px] leading-none">⚡</span>
          </div>

          <div className="min-w-0 flex-1">
            <Title
              level={4}
              className={`!text-slate-900 ${compact ? '!mb-0 !text-[13px] !font-normal !leading-5' : '!mb-1'}`}
            >
              {title}
            </Title>
            {!compact ? (
              <Paragraph className="!mb-0 max-w-3xl text-base leading-7 text-slate-600">
                {description}
              </Paragraph>
            ) : null}
          </div>
        </div>

        <div className="flex shrink-0 flex-col gap-3 @sm:flex-row @sm:items-center">
          <Button
            onClick={onViewPlans}
            className="h-12 rounded-[20px] border-slate-200 bg-white px-6 font-semibold text-slate-700 shadow-sm"
          >
            Ver planes
          </Button>
          <Button
            type="primary"
            onClick={onUpgradeGrowth}
            className="h-12 rounded-[20px] border-0 px-6 font-semibold !text-white shadow-[0_12px_28px_rgba(59,130,246,0.20)]"
            style={{
              background: 'linear-gradient(135deg, #1E5FAF 0%, #1DA9CF 100%)',
              color: '#FFFFFF',
              border: '1px solid rgba(29,169,207,0.9)',
            }}
          >
            {ctaLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}

function HeaderSquareButton({
  label,
  tooltip,
  onClick,
  expanded,
  children,
}: {
  label: string;
  tooltip: string;
  onClick: () => void;
  expanded?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Tooltip title={tooltip}>
      <button
        type="button"
        onClick={onClick}
        aria-label={label}
        aria-expanded={expanded}
        aria-haspopup={expanded === undefined ? undefined : 'dialog'}
        className="flex h-11 w-11 items-center justify-center rounded-xl border border-qa-border bg-white p-0 text-lg text-qa-primary transition-colors hover:bg-qa-accent-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-qa-accent"
      >
        {children}
      </button>
    </Tooltip>
  );
}

export default function AboutView({ project }: AboutViewProps) {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const showServiceBillingSection = false;
  const {
    activeMembership,
    projectQuota,
    canUseAi,
    canUseAiByRole,
    canUseAiByPlan,
    canEditProject,
    canEditMeetingNotes,
    canCreateMeetingNotes,
    isCollaborator,
    activeRoleCode,
    canGenerateWireframes,
    canUpdateWireframes,
    canDeleteWireframes,
    canGenerateWireframeBrief,
    canSaveDesignSystem,
    isArchivedProject,
  } = useWorkspaceAccess();
  const { save: saveProject, saveBrief: saveWireframeBrief, saveDesignSystem } = useProjects();
  // Developer y Designer no consultan funcionalidades, casos ni bugs aquí (403): sin proyecto no hay consulta.
  // Las minutas sí las ven.
  const dataProjectId = isCollaborator ? undefined : project.id;
  const { data: functionalities = [], isLoading: isLoadingFunctionalities } = useFunctionalities(
    dataProjectId,
  );
  const { data: testCases = [], isLoading: isLoadingTestCases } = useTestCases(dataProjectId);
  const { data: bugs = [], isLoading: isLoadingBugs } = useBugs(dataProjectId);
  const {
    data: meetingNotes = [],
    isLoading: isLoadingNotes,
    save: saveMeetingNote,
    delete: deleteMeetingNote,
  } = useMeetingNotes(project.id);
  const { data: participantDirectoryMembers = [], isLoading: isParticipantDirectoryLoading } =
    useParticipantDirectoryMembers();
  // Developer y Designer no pueden listar el equipo: «Acceso» usa los nombres del directorio del proyecto.
  const { data: projectDirectoryMembers = [] } = useProjectDirectoryMembers(project.documentId, isCollaborator);
  const wireframeAccess = getWireframeAccess({
    canGenerateWireframes,
    canUpdateWireframes,
    canDeleteWireframes,
    canGenerateWireframeBrief,
    canUseAiByPlan,
    isArchivedProject,
  });
  const isDesigner = activeRoleCode === 'designer';
  const { logoPreview, handleLogoUpload } = useProjectLogoUpload(project);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  // Panel lateral de minutas: abierto/cerrado, pestaña activa y sesión del formulario.
  const [isMeetingDrawerOpen, setIsMeetingDrawerOpen] = useState(false);
  const [meetingPanelTab, setMeetingPanelTab] = useState<MeetingPanelTab>('listado');
  // Hay un borrador (nuevo o de una minuta existente) en el formulario; sobrevive a cambiar de pestaña.
  const [isMeetingFormStarted, setIsMeetingFormStarted] = useState(false);
  // Cambia al empezar y al terminar una sesión de formulario (reinicia la sesión de voz del editor).
  const [meetingFormSession, setMeetingFormSession] = useState(0);
  const [isUpgradeModalOpen, setIsUpgradeModalOpen] = useState(false);
  const [isSavingMeetingNote, setIsSavingMeetingNote] = useState(false);
  const [isImprovingMeetingNotes, setIsImprovingMeetingNotes] = useState(false);
  const [editingMeetingNote, setEditingMeetingNote] = useState<MeetingNote | null>(null);
  const [meetingSearchTerm, setMeetingSearchTerm] = useState('');
  const [meetingFilterDate, setMeetingFilterDate] = useState<string | null>(null);
  const [activeAiAction, setActiveAiAction] = useState<'analysis' | 'brief' | null>(null);
  const [openAiDetail, setOpenAiDetail] = useState<'analysis' | 'brief' | null>(null);
  // Eliminar salidas de IA exige poder editar el proyecto y el rol de IA, pero no que el plan incluya IA.
  const canManageAiOutputs = canEditProject && canUseAiByRole;
  const [meetingNoteForm] = Form.useForm();
  const watchedMeetingParticipants = Form.useWatch('participants', meetingNoteForm) as
    | string[]
    | undefined;
  const watchedMeetingAiSummary = Form.useWatch('aiSummary', meetingNoteForm) as string | undefined;
  const watchedMeetingAiDecisions = Form.useWatch('aiDecisions', meetingNoteForm) as
    | string
    | undefined;
  const watchedMeetingAiActions = Form.useWatch('aiActions', meetingNoteForm) as string | undefined;
  const watchedMeetingAiNextSteps = Form.useWatch('aiNextSteps', meetingNoteForm) as
    | string
    | undefined;

  const businessRules = useMemo(
    () => splitBusinessRules(project.businessRules),
    [project.businessRules],
  );
  const serviceBillingPhases = useMemo(
    () => normalizeProjectServiceBillingPhases(project.serviceBillingPhases),
    [project.serviceBillingPhases],
  );
  const billingCurrency = normalizeCurrencyCode(project.currency) ?? DEFAULT_CURRENCY;
  const formatCurrency = (value?: number) => formatMoney(value, billingCurrency);
  const serviceBillingSummary = useMemo(() => {
    const phaseCount = serviceBillingPhases.length;
    const serviceCount = serviceBillingPhases.reduce(
      (total, phase) => total + phase.services.length,
      0,
    );
    const monthlyCost = serviceBillingPhases.reduce(
      (total, phase) =>
        total +
        phase.services.reduce((phaseTotal, service) => phaseTotal + (service.monthlyCost || 0), 0),
      0,
    );
    const totalCost = serviceBillingPhases.reduce(
      (total, phase) =>
        total +
        phase.services.reduce((phaseTotal, service) => phaseTotal + (service.totalCost || 0), 0),
      0,
    );

    return { phaseCount, serviceCount, monthlyCost, totalCost };
  }, [serviceBillingPhases]);
  const meetingParticipantExtraOptions = useMemo(
    () => (watchedMeetingParticipants || []).map(value => ({ label: value, value })),
    [watchedMeetingParticipants],
  );
  const meetingAiPreview = useMemo(
    () => ({
      summary: watchedMeetingAiSummary,
      decisions: splitAiBullets(watchedMeetingAiDecisions),
      actions: splitAiBullets(watchedMeetingAiActions),
      nextSteps: splitAiBullets(watchedMeetingAiNextSteps),
    }),
    [
      watchedMeetingAiActions,
      watchedMeetingAiDecisions,
      watchedMeetingAiNextSteps,
      watchedMeetingAiSummary,
    ],
  );
  const meetingAiPreviewText = useMemo(
    () =>
      buildMeetingAiPreviewText({
        summary: watchedMeetingAiSummary,
        decisions: watchedMeetingAiDecisions,
        actions: watchedMeetingAiActions,
        nextSteps: watchedMeetingAiNextSteps,
      }),
    [
      watchedMeetingAiActions,
      watchedMeetingAiDecisions,
      watchedMeetingAiNextSteps,
      watchedMeetingAiSummary,
    ],
  );
  const sortedMeetingNotes = useMemo(
    () =>
      [...meetingNotes].sort(
        (left, right) => getMeetingNoteSortValue(right) - getMeetingNoteSortValue(left),
      ),
    [meetingNotes],
  );
  const filteredMeetingNotes = useMemo(() => {
    const normalizedSearch = meetingSearchTerm.trim().toLocaleLowerCase();

    return sortedMeetingNotes.filter(note => {
      const matchesDate = !meetingFilterDate || note.date === meetingFilterDate;
      if (!matchesDate) return false;

      if (!normalizedSearch) return true;

      const searchableText = [note.title, stripHtmlToText(normalizeEvidenceHtml(note.notes))]
        .map(value => String(value || '').toLocaleLowerCase())
        .join(' ');

      return searchableText.includes(normalizedSearch);
    });
  }, [meetingFilterDate, meetingSearchTerm, sortedMeetingNotes]);
  const statusMeta = STATUS_META[project.status] || STATUS_META[ProjectStatus.ACTIVE];
  const activeOrganizationPlan = normalizeOrganizationPlan(
    projectQuota?.plan || activeMembership?.organization?.plan,
  );
  const effectiveOrganizationPlan = normalizeOrganizationPlan(
    projectQuota?.effectivePlan || projectQuota?.plan || activeMembership?.organization?.plan,
  );
  const activeOrganizationName = activeMembership?.organization?.name;
  const organizationTeamQuery = useQuery({
    queryKey: ['organization-team', 'about-view'],
    queryFn: getOrganizationTeam,
    // Developer y Designer no pueden listar el equipo (expone correos): ven los nombres del directorio.
    enabled: Boolean(activeMembership?.organization?.documentId) && !isCollaborator,
    staleTime: 60_000,
  });
  const projectUsageCount = projectQuota?.usage?.projects ?? projectQuota?.currentCount ?? 0;
  const projectLimit = projectQuota?.limits?.projects ?? projectQuota?.limit ?? 3;
  const { usd: upgradePriceMonthlyUsd } = useGrowthPricing();
  const aiUpgradeUrl = buildProjectUpgradeWhatsAppUrl({
    organizationName: activeOrganizationName,
    currentCount: projectUsageCount,
    limit: projectLimit,
    upgradePriceMonthlyUsd,
  });

  const projectAccessMembers = useMemo(() => {
    if (!project.documentId) {
      return [];
    }

    // Colaboradores: solo nombres de los miembros con acceso a este proyecto (sin correos; los externos tienen su panel).
    if (isCollaborator) {
      return projectDirectoryMembers
        .filter(member => !member.isExternal)
        .map(member => ({ documentId: member.id, name: member.fullName }));
    }

    return (organizationTeamQuery.data?.members || []).filter(member => {
      if (member.status !== 'active') {
        return false;
      }

      return memberHasProjectAccess(member, project.documentId as string);
    });
  }, [organizationTeamQuery.data?.members, projectDirectoryMembers, isCollaborator, project.documentId]);

  const headerDate = projectDateLabel(project);

  const stats = useMemo(() => {
    const activeBugs = bugs.filter(bug => bug.status !== BugStatus.RESOLVED).length;
    const latestMeetingDate =
      sortedMeetingNotes.length > 0
        ? [...sortedMeetingNotes]
            .map(note => note.date)
            .filter(Boolean)
            .sort((left, right) => right.localeCompare(left))[0]
        : null;

    const completedDocs = [
      Boolean(project.description?.trim()),
      Boolean(project.purpose?.trim()),
      Boolean(project.coreRequirements?.length),
      Boolean(businessRules.length),
      sortedMeetingNotes.length > 0,
      Boolean(project.aiProjectInsights?.trim()),
      Boolean(project.aiWireframeBrief?.trim()),
    ].filter(Boolean).length;

    const documentationScore = Math.round((completedDocs / 7) * 100);

    return {
      activeBugs,
      latestMeetingDate,
      documentationScore,
      participants: project.teamMembers?.length || 0,
      notes: sortedMeetingNotes.length,
      functionalities: functionalities.length,
      testCases: testCases.length,
    };
  }, [
    bugs,
    businessRules.length,
    functionalities.length,
    project.aiProjectInsights,
    project.aiWireframeBrief,
    project.coreRequirements,
    project.description,
    project.purpose,
    sortedMeetingNotes,
    project.teamMembers,
    testCases.length,
  ]);

  const isLoading =
    isLoadingFunctionalities || isLoadingTestCases || isLoadingBugs || isLoadingNotes;

  const [pendingEditSection, setPendingEditSection] = useState<ContextSection | null>(null);

  const handleOpenEdit = (section?: ContextSection) => {
    setPendingEditSection(section ?? null);
    setIsEditModalOpen(true);
  };

  const handleCloseEdit = () => setIsEditModalOpen(false);

  const openMeetingDrawer = () => {
    setMeetingPanelTab('listado');
    setIsMeetingDrawerOpen(true);
  };

  // Prepara el formulario (nueva minuta o edición) y abre su pestaña.
  const startMeetingForm = (note?: MeetingNote) => {
    // Quien solo puede crear nunca abre una minuta existente.
    if (note && !canEditMeetingNotes) return;
    const participants = note?.participants
      ? note.participants
          .split(',')
          .map(item => item.trim())
          .filter(Boolean)
      : project.teamMembers || [];

    // Limpia errores y estado de validación de una apertura anterior.
    meetingNoteForm.resetFields();
    meetingNoteForm.setFieldsValue({
      title: note?.title ? getMeetingNoteDisplayTitle(note) : '',
      date: note?.date || dayjs().format('YYYY-MM-DD'),
      time: note?.time || dayjs().format('HH:mm'),
      participants,
      notes: note?.notes || '',
      aiSummary: note?.aiSummary || '',
      aiDecisions: note?.aiDecisions || '',
      aiActions: note?.aiActions || '',
      aiNextSteps: note?.aiNextSteps || '',
    });
    setEditingMeetingNote(note || null);
    setIsMeetingFormStarted(true);
    setMeetingFormSession(previous => previous + 1);
    setMeetingPanelTab('formulario');
  };

  // Cambiar a «Minutas» no toca el borrador; entrar al formulario sin borrador prepara uno nuevo.
  const handleMeetingPanelTabChange = (tab: MeetingPanelTab) => {
    if (tab === 'formulario' && !isMeetingFormStarted) {
      startMeetingForm();
      return;
    }
    setMeetingPanelTab(tab);
  };

  // Guardado correcto o «Cancelar»: limpia el formulario y vuelve al listado.
  const closeMeetingForm = () => {
    setEditingMeetingNote(null);
    setIsMeetingFormStarted(false);
    setMeetingFormSession(previous => previous + 1);
    meetingNoteForm.resetFields();
    setMeetingPanelTab('listado');
  };

  // Si se elimina la minuta que está abierta en el formulario, se cierra el formulario.
  const handleDeleteMeetingNote = async (note: MeetingNote) => {
    await deleteMeetingNote(note.id);
    if (editingMeetingNote?.id === note.id) closeMeetingForm();
  };

  // `allowed` sustituye a `canUseAi` en acciones con su propio permiso (el brief del Designer).
  const ensureAiProvider = async (allowed = canUseAi) => {
    if (!allowed) {
      setIsUpgradeModalOpen(true);
      message.warning('Las funciones IA en esta vista están disponibles en el plan Growth.');
      return false;
    }

    const { hasAiProviderConfigured } = await import('../services/geminiService');
    if (!(await hasAiProviderConfigured())) {
      message.warning(
        'Configura GEMINI_API_KEY o GROQ_API_KEY en el backend para usar la generacion con IA.',
      );
      return false;
    }

    return true;
  };

  const handleUpgradeClick = async (source: string) => {
    try {
      const { startUpgradeRequestFlow } = await import('../modules/plans/services/billingService');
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
      const { startUpgradeRequestFlow } = await import('../modules/plans/services/billingService');
      await startUpgradeRequestFlow({
        requestedPlan: 'enterprise',
        source: 'about-view-upgrade-modal-enterprise',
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

  const buildProjectAiInput = () => ({
    name: project.name,
    description: project.description,
    purpose: project.purpose,
    coreRequirements: project.coreRequirements || [],
    businessRules: project.businessRules || '',
    ...(isApplicationType(project.applicationType) ? { applicationType: project.applicationType } : {}),
  });

  const handleGenerateProjectAnalysis = async () => {
    if (!(await ensureAiProvider())) return;

    setActiveAiAction('analysis');
    try {
      const { analyzeProjectWithAI } = await import('../services/geminiService');
      const aiProjectInsights = await analyzeProjectWithAI(buildProjectAiInput(), project.id);
      await saveProject({
        ...project,
        aiProjectInsights,
        aiProjectInsightsContextHash: projectContextFingerprint(project),
      });
      message.success('Análisis del proyecto generado con IA');
    } catch (error) {
      console.error('Failed to generate project analysis:', error);
      message.error(
        error instanceof Error ? toApiError(error).message : 'No pudimos generar el análisis del proyecto.',
      );
    } finally {
      setActiveAiAction(null);
    }
  };

  const handleGenerateWireframeBrief = async () => {
    if (!(await ensureAiProvider(wireframeAccess.canGenerateBrief))) return;

    setActiveAiAction('brief');
    try {
      const { generateProjectWireframeBrief } = await import('../services/geminiService');
      const aiWireframeBrief = await generateProjectWireframeBrief(
        buildProjectAiInput(),
        project.documentId || project.id,
      );
      const aiWireframeBriefContextHash = projectContextFingerprint(project);
      if (canEditProject) {
        await saveProject({ ...project, aiWireframeBrief, aiWireframeBriefContextHash });
      } else {
        // Sin permiso para editar el proyecto (Designer): se guarda solo el brief y su hash.
        if (!project.documentId) throw new Error('No se encontró el proyecto.');
        await saveWireframeBrief({ documentId: project.documentId, brief: aiWireframeBrief, hash: aiWireframeBriefContextHash });
      }
      message.success('Brief de wireframe generado con IA');
    } catch (error) {
      console.error('Failed to generate wireframe brief:', error);
      message.error(
        error instanceof Error ? toApiError(error).message : 'No pudimos generar el brief de wireframe.',
      );
    } finally {
      setActiveAiAction(null);
    }
  };

  // Vacía el análisis o el brief del proyecto; generar otro consumirá una nueva consulta de IA.
  const handleClearAiOutput = async (kind: AiOutputKind) => {
    await saveProject({ ...project, ...buildClearedAiOutput(kind) });
    if (openAiDetail === kind) setOpenAiDetail(null);
  };

  const activeAiDetailTitle =
    openAiDetail === 'analysis' ? 'Análisis del proyecto con IA' : 'Brief de wireframe con IA';
  const activeAiDetailContent =
    openAiDetail === 'analysis' ? project.aiProjectInsights : project.aiWireframeBrief;
  const analysisPreview = useMemo(
    () => getAiPreviewData(project.aiProjectInsights),
    [project.aiProjectInsights],
  );
  const briefPreview = useMemo(
    () => getAiPreviewData(project.aiWireframeBrief),
    [project.aiWireframeBrief],
  );

  const handleCopyAiDetail = async () => {
    if (!activeAiDetailContent?.trim()) return;

    try {
      await navigator.clipboard.writeText(activeAiDetailContent);
      message.success('Contenido copiado');
    } catch (error) {
      console.error('Failed to copy AI detail:', error);
      message.error('No pudimos copiar el contenido.');
    }
  };

  const handleImproveMeetingNotes = async () => {
    if (!(await ensureAiProvider())) return;

    try {
      const values = await meetingNoteForm.validateFields(['notes']);
      const rawNotes = String(values.notes || '').trim();

      if (!rawNotes) {
        message.warning('Escribe las notas base antes de pedir ayuda a la IA.');
        return;
      }

      setIsImprovingMeetingNotes(true);
      const { improveMeetingNotesWithAI } = await import('../services/geminiService');
      const aiResult = await improveMeetingNotesWithAI(rawNotes, project.id);

      meetingNoteForm.setFieldsValue({
        aiSummary: aiResult.summary || '',
        aiDecisions: aiResult.decisions || '',
        aiActions: aiResult.actions || '',
        aiNextSteps: aiResult.nextSteps || '',
      });

      message.success(
        'La IA generó el resumen, decisiones, acciones y próximos pasos de la minuta.',
      );
    } catch (error) {
      if (typeof error === 'object' && error !== null && 'errorFields' in error) return;
      console.error('Failed to improve meeting notes with AI:', error);
      message.error(
        error instanceof Error ? toApiError(error).message : 'No pudimos mejorar la minuta con IA.',
      );
    } finally {
      setIsImprovingMeetingNotes(false);
    }
  };

  const handleSaveMeetingNote = async () => {
    try {
      const values = await meetingNoteForm.validateFields();
      setIsSavingMeetingNote(true);
      const rawParticipants = Array.isArray(values.participants)
        ? (values.participants as unknown[]).map(item => String(item || '').trim()).filter(Boolean)
        : String(values.participants || '')
            .split(',')
            .map(item => item.trim())
            .filter(Boolean);
      const normalizedParticipants = canonicalizeParticipantValues(
        rawParticipants,
        participantDirectoryMembers.map(member => ({
          value: member.fullName,
          label: member.fullName,
          searchText: '',
        })),
      );

      const dedupeByName = (names: string[]) => {
        const seen = new Set<string>();
        return names.filter(name => {
          const key = name.trim().toLocaleLowerCase();
          if (!key || seen.has(key)) return false;
          seen.add(key);
          return true;
        });
      };
      const uniqueParticipants = dedupeByName(normalizedParticipants);

      let freshDirectoryMembers: typeof participantDirectoryMembers | null = null;
      try {
        freshDirectoryMembers = await queryClient.fetchQuery({
          queryKey: ['participant-directory-members'],
          queryFn: () => getParticipantDirectoryMembers(),
          staleTime: 0,
        });
      } catch (directoryError) {
        console.error('Failed to load participant directory; skipping external participants:', directoryError);
      }

      const manualParticipants = freshDirectoryMembers
        ? (() => {
            const existingParticipantNames = new Set(
              freshDirectoryMembers
                .map(member => member.fullName.trim().toLocaleLowerCase())
                .filter(Boolean),
            );
            return uniqueParticipants.filter(
              participant => !existingParticipantNames.has(participant.toLocaleLowerCase()),
            );
          })()
        : [];

      if (manualParticipants.length > 0) {
        await Promise.all(
          manualParticipants.map(name =>
            createExternalParticipant({
              name,
              organizationDocumentId: activeMembership?.organization?.documentId,
              sourceProjectDocumentId: project.documentId,
            }),
          ),
        );
        await queryClient.invalidateQueries({ queryKey: ['participant-directory-members'] });
      }

      await saveMeetingNote({
        id: editingMeetingNote?.id || `note-${Date.now()}`,
        projectId: project.id,
        title: String(values.title || '').trim() || getDefaultMeetingNoteTitle(values.date),
        date: values.date,
        time: String(values.time || '').trim(),
        participants: uniqueParticipants.join(', '),
        notes: String(values.notes || '').trim(),
        aiSummary: String(values.aiSummary || '').trim() || undefined,
        aiDecisions: String(values.aiDecisions || '').trim() || undefined,
        aiActions: String(values.aiActions || '').trim() || undefined,
        aiNextSteps: String(values.aiNextSteps || '').trim() || undefined,
      });
      message.success(
        editingMeetingNote ? 'Minuta actualizada correctamente' : 'Minuta creada correctamente',
      );
      closeMeetingForm();
    } catch (error) {
      if (typeof error === 'object' && error !== null && 'errorFields' in error) return;
      console.error('Failed to save meeting note:', error);
      message.error(error instanceof Error ? toApiError(error).message : 'No pudimos guardar la minuta.');
    } finally {
      setIsSavingMeetingNote(false);
    }
  };

  // «Cuentas de prueba» existe si el proyecto tiene documentId y entornos (condición síncrona, para
  // que la pestaña no aparezca ni desaparezca con la carga). El contador y el estado del panel salen
  // de la misma consulta que usa ProjectEnvironmentAccounts: misma clave de caché, sin petición extra.
  const showAccountsTab = Boolean(project.documentId) && (project.environments?.length ?? 0) > 0;
  const environmentAccountsQuery = useEnvironmentAccounts(project.documentId, showAccountsTab);
  const environmentAccountCount = countEnvironmentAccounts(
    environmentAccountsQuery.data,
    project.environments,
  );
  const availableAboutTabs = getAvailableAboutTabs({ showAccountsTab });
  const activeAboutTab = resolveAboutTab(searchParams.get(ABOUT_TAB_PARAM), availableAboutTabs);
  // Secciones plegables de «IA y wireframes»: se recuerdan en localStorage (lectura tolerante).
  const iaSectionsId = useId();
  const [iaSections, setIaSections] = useState(loadIaSections);
  // Secciones que la guía despliega solo en memoria: no entran en `iaSections`, que es lo que se guarda.
  const [guideOpenSections, setGuideOpenSections] = useState<readonly IaSectionKey[]>([]);
  const iaOpen: Record<IaSectionKey, boolean> = {
    insights: iaSections.insights || guideOpenSections.includes('insights'),
    sketches: iaSections.sketches || guideOpenSections.includes('sketches'),
    wireframes: iaSections.wireframes || guideOpenSections.includes('wireframes'),
  };
  const toggleIaSection = (key: IaSectionKey) => {
    setIaSections(previous => ({ ...previous, [key]: !(previous[key] || guideOpenSections.includes(key)) }));
    setGuideOpenSections(previous => previous.filter(item => item !== key));
  };
  const releaseGuideSections = useCallback(() => setGuideOpenSections([]), []);
  const iaSectionsLoaded = useRef(false);
  useEffect(() => {
    // La primera pasada solo refleja lo leído: se persiste a partir de la primera alternancia.
    if (!iaSectionsLoaded.current) {
      iaSectionsLoaded.current = true;
      return;
    }
    saveIaSections(iaSections);
  }, [iaSections]);
  const handleAboutTabChange = (key: AboutTabKey) => {
    setSearchParams(
      previous => {
        const next = new URLSearchParams(previous);
        if (key === DEFAULT_ABOUT_TAB) next.delete(ABOUT_TAB_PARAM);
        else next.set(ABOUT_TAB_PARAM, key);
        return next;
      },
      { replace: true },
    );
  };
  // «Cambiar en Contexto»: la librería de diseño se define en el contexto del proyecto, no al generar.
  const handleChangeDesignSystem = () => {
    handleAboutTabChange('contexto');
    handleOpenEdit('designSystem');
  };
  // Sin permiso para editar el proyecto (Designer): un modal solo con la librería, que se guarda por su ruta.
  const [isDesignSystemModalOpen, setIsDesignSystemModalOpen] = useState(false);
  const onChangeDesignSystem = canEditProject
    ? handleChangeDesignSystem
    : canSaveDesignSystem && project.documentId
      ? () => setIsDesignSystemModalOpen(true)
      : undefined;
  const handleSaveDesignSystem = async (designSystem: DesignSystem | null) => {
    try {
      await saveDesignSystem({ documentId: project.documentId as string, designSystem });
      setIsDesignSystemModalOpen(false);
      message.success('Librería de diseño guardada');
    } catch (error) {
      console.error('Failed to save design system:', error);
      message.error(error instanceof Error ? toApiError(error).message : 'No pudimos guardar la librería de diseño.');
      throw error;
    }
  };

  return (
    <>
      <div className="mx-auto w-full max-w-[1520px]">
        <div className="flex flex-col gap-8">
          <div className="flex flex-col gap-6">
            <div className="flex flex-col gap-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex min-w-0 flex-1 basis-64 items-center gap-4 sm:gap-5">
                  <div className="relative shrink-0 group">
                    <Avatar
                      size={96}
                      shape="square"
                      src={logoPreview}
                      className="border border-qa-border shadow-lg"
                      style={{
                        borderRadius: 26,
                        background: logoPreview
                          ? undefined
                          : `linear-gradient(135deg, ${qaPalette.primary} 0%, ${qaPalette.accent} 100%)`,
                        color: '#fff',
                        fontWeight: 700,
                        fontSize: 28,
                      }}
                    >
                      {!logoPreview ? getInitials(project.name) : null}
                    </Avatar>
                    {canEditProject ? (
                      <Upload
                        showUploadList={false}
                        beforeUpload={handleLogoUpload}
                        accept=".png,.jpg,.jpeg,.webp,.svg"
                        className="absolute inset-0 opacity-0 transition-opacity group-hover:opacity-100"
                      >
                        <div className="flex h-full w-full cursor-pointer items-center justify-center rounded-[26px] bg-slate-950/25 text-white">
                          <UploadOutlined className="text-xl" />
                        </div>
                      </Upload>
                    ) : null}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                      <Title
                        level={2}
                        className="!mb-0 !text-[length:clamp(1.5rem,6vw,1.875rem)] !font-bold !text-qa-text break-words"
                      >
                        {project.name}
                      </Title>
                      <span
                        className="inline-flex items-center gap-2 rounded-full px-3 py-1 text-sm font-semibold"
                        style={{
                          color: statusMeta.color,
                          backgroundColor: softSurface(statusMeta.color),
                        }}
                      >
                        <span
                          aria-hidden="true"
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: statusMeta.color }}
                        />
                        {statusMeta.label}
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-qa-secondary">
                      <span className="inline-flex items-center gap-2">
                        <TagOutlined aria-hidden="true" />
                        {project.version || 'Sin versión registrada'}
                      </span>
                      {headerDate ? (
                        <>
                          <span aria-hidden="true" className="h-4 w-px bg-qa-border" />
                          <span className="inline-flex items-center gap-2" title={headerDate.title}>
                            <CalendarOutlined aria-hidden="true" />
                            {headerDate.label}
                          </span>
                        </>
                      ) : null}
                    </div>
                  </div>
                </div>

                <div className="ml-auto flex shrink-0 items-center gap-2">
                  <HeaderSquareButton
                    label="Abrir minutas de reunión"
                    tooltip="Minutas de reunión"
                    expanded={isMeetingDrawerOpen}
                    onClick={openMeetingDrawer}
                  >
                    <MessageOutlined />
                  </HeaderSquareButton>
                  {canEditProject ? (
                    <HeaderSquareButton
                      label="Editar proyecto"
                      tooltip="Editar proyecto"
                      onClick={() => handleOpenEdit()}
                    >
                      <EditOutlined />
                    </HeaderSquareButton>
                  ) : null}
                </div>
              </div>

              <Paragraph className="!mb-0 text-base leading-7 !text-qa-text">
                {project.description ||
                  'Gestiona el contexto del proyecto, su narrativa de negocio y las minutas clave del equipo QA en un solo espacio.'}
              </Paragraph>

              {project.environments?.length ? (
                <ProjectEnvironmentBadges
                  environments={project.environments}
                  size="compact"
                  label="Entornos"
                  showLabelIcon
                  showExternalIcon
                />
              ) : null}
            </div>

            {!isCollaborator ? (
              <ProjectHeaderMetrics
                functionalities={stats.functionalities}
                testCases={stats.testCases}
                activeBugs={stats.activeBugs}
                notes={stats.notes}
              />
            ) : null}
          </div>

          {isLoading ? (
            <Alert
              type="info"
              showIcon
              className="rounded-2xl"
              title="Cargando contexto del proyecto"
              description="Estamos reuniendo funcionalidades, casos, bugs y minutas asociadas."
            />
          ) : null}

          <Tabs
            activeKey={activeAboutTab}
            onChange={key => handleAboutTabChange(key as AboutTabKey)}
            items={[
              {
                key: 'contexto',
                label: <span data-tour="about-context">Contexto</span>,
                children: (
                  <div className="flex flex-col gap-8">
                    {!isCollaborator ? (
                      <ProjectProgressHealth
                        documentationScore={stats.documentationScore}
                        notes={stats.notes}
                        functionalities={stats.functionalities}
                        testCases={stats.testCases}
                        activeBugs={stats.activeBugs}
                        coreRequirements={project.coreRequirements?.length || 0}
                        businessRules={businessRules.length}
                      />
                    ) : null}

                    <ProjectContextSummary
                      project={project}
                      canEdit={canEditProject}
                      onEdit={section => handleOpenEdit(section)}
                    />

                    {showServiceBillingSection ? (
                      <SurfaceCard
                        title="Servicios y Facturacion"
                        icon={<ProfileOutlined className="text-2xl" />}
                        accent={qaPalette.primary}
                      >
                        <div className="mb-6 flex flex-wrap gap-3">
                          <MetricPill
                            label="Fases"
                            value={serviceBillingSummary.phaseCount}
                            accent={qaPalette.primary}
                            className="w-full sm:w-[180px]"
                          />
                          <MetricPill
                            label="Servicios"
                            value={serviceBillingSummary.serviceCount}
                            accent={qaPalette.accent}
                            className="w-full sm:w-[180px]"
                          />
                          <MetricPill
                            label="Mensual"
                            value={formatCurrency(serviceBillingSummary.monthlyCost)}
                            accent={qaPalette.functionalityStatus.completed}
                            className="w-full sm:w-[180px]"
                          />
                          <MetricPill
                            label="Total"
                            value={formatCurrency(serviceBillingSummary.totalCost)}
                            accent={qaPalette.functionalityStatus.inProgress}
                            className="w-full sm:w-[180px]"
                          />
                        </div>

                        {serviceBillingPhases.length > 0 ? (
                          <div className="space-y-5">
                            {serviceBillingPhases.map(phase => {
                              const phaseMonthlyCost = phase.services.reduce(
                                (total, service) => total + (service.monthlyCost || 0),
                                0,
                              );
                              const phaseTotalCost = phase.services.reduce(
                                (total, service) => total + (service.totalCost || 0),
                                0,
                              );

                              return (
                                <Card
                                  key={phase.id}
                                  variant="borderless"
                                  className="rounded-[24px] border border-slate-100 bg-white/90"
                                  styles={{ body: { padding: 22 } }}
                                >
                                  <div className="mb-4 flex flex-wrap items-start justify-between gap-4">
                                    <div>
                                      <Title level={5} className="!mb-1 !text-slate-900">
                                        {phase.phaseName || 'Fase sin nombre'}
                                      </Title>
                                      <Paragraph className="!mb-0 text-sm leading-6 text-slate-500">
                                        {phase.description ||
                                          'Organiza aqu\u00ed los servicios, procesos y cobros de esta fase.'}
                                      </Paragraph>
                                    </div>
                                    <Space size={8} wrap>
                                      <Tag color="blue">{phase.services.length} servicios</Tag>
                                      <Tag color="green">Mensual {formatCurrency(phaseMonthlyCost)}</Tag>
                                      <Tag color="gold">Total {formatCurrency(phaseTotalCost)}</Tag>
                                    </Space>
                                  </div>

                                  <div className="space-y-3">
                                    {phase.services.map(service => (
                                      <div
                                        key={service.id}
                                        className="rounded-2xl border border-slate-100 bg-slate-50/80 p-4"
                                      >
                                        <div className="flex flex-wrap items-start justify-between gap-3">
                                          <div className="min-w-0 flex-1">
                                            <Text className="block text-base font-semibold text-slate-800">
                                              {service.serviceName || 'Servicio sin nombre'}
                                            </Text>
                                            <Text className="mt-1 block text-sm text-slate-500">
                                              {service.relatedProcesses.length > 0
                                                ? service.relatedProcesses.join(' | ')
                                                : 'Sin procesos relacionados definidos.'}
                                            </Text>
                                          </div>
                                          <Space size={8} wrap>
                                            <Tag variant="filled" color="cyan">
                                              {getBillingModeLabel(service.billingMode)}
                                            </Tag>
                                            <Tag variant="filled" color="green">
                                              Mensual {formatCurrency(service.monthlyCost)}
                                            </Tag>
                                            <Tag variant="filled" color="gold">
                                              Total {formatCurrency(service.totalCost)}
                                            </Tag>
                                          </Space>
                                        </div>
                                        {service.supportReport ? (
                                          <div className="mt-4 rounded-2xl border border-sky-100 bg-white px-4 py-3">
                                            <Text className="block text-xs font-bold uppercase tracking-[0.18em] text-sky-600">
                                              Informe de respaldo
                                            </Text>
                                            <Text className="mt-2 block text-sm font-semibold text-slate-800">
                                              {service.supportReport.title || 'Informe sin titulo'}
                                            </Text>
                                            <Text className="mt-1 block text-sm leading-6 text-slate-500">
                                              {service.supportReport.summary ||
                                                'Sin resumen del informe.'}
                                            </Text>
                                            {service.supportReport.referenceUrl ? (
                                              <a
                                                href={service.supportReport.referenceUrl}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="mt-2 inline-flex text-sm font-semibold text-sky-600 hover:text-sky-700"
                                              >
                                                Abrir referencia del informe
                                              </a>
                                            ) : null}
                                          </div>
                                        ) : null}
                                      </div>
                                    ))}
                                  </div>
                                </Card>
                              );
                            })}
                          </div>
                        ) : (
                          <Empty description="Aun no hay fases de servicios o facturacion configuradas para este proyecto." />
                        )}
                      </SurfaceCard>
                    ) : null}
                  </div>
                ),
              },
              {
                key: 'ia',
                label: getIaTabLabel(isCollaborator),
                children: (
                  <div className="flex flex-col gap-6">
                    {isDesigner && !canUseAiByPlan ? (
                      <Alert
                        type="info"
                        showIcon
                        className="rounded-2xl"
                        title="El plan de la organización no incluye IA, por eso no se pueden generar wireframes ni el brief. Puedes consultar los que ya existan."
                      />
                    ) : null}
                    <WireframesGuide
                      canUseAi={wireframeAccess.canGenerate}
                      onExpandSections={keys => setGuideOpenSections(keys)}
                      onReleaseSections={releaseGuideSections}
                    />
                    <SurfaceCard
                      className="qa-wireframe-insights"
                      title="Insights con IA y brief de wireframe"
                      icon={<RobotOutlined className="text-2xl" />}
                      accent="#6d28d9"
                      collapsed={!iaOpen.insights}
                      extra={
                        <Space size={12} wrap>
                          {iaOpen.insights && canEditProject && canUseAi ? (
                            <HeaderActionButton
                              icon={<RobotOutlined />}
                              label={
                                project.aiProjectInsights ? 'Regenerar análisis' : 'Generar análisis'
                              }
                              tour="ai-analysis"
                              accent="#7c3aed"
                              onClick={handleGenerateProjectAnalysis}
                              loading={activeAiAction === 'analysis'}
                              disabled={activeAiAction === 'brief'}
                            />
                          ) : null}
                          {iaOpen.insights && wireframeAccess.canGenerateBrief ? (
                            <HeaderActionButton
                              icon={<FileTextOutlined />}
                              label={project.aiWireframeBrief ? 'Regenerar brief' : 'Generar brief'}
                              tour="ai-brief"
                              accent={qaPalette.accent}
                              onClick={handleGenerateWireframeBrief}
                              loading={activeAiAction === 'brief'}
                              disabled={activeAiAction === 'analysis'}
                            />
                          ) : null}
                          <SectionToggleButton
                            title="Insights con IA y brief de wireframe"
                            open={iaOpen.insights}
                            controlsId={`${iaSectionsId}-insights`}
                            onToggle={() => toggleIaSection('insights')}
                          />
                        </Space>
                      }
                    >
                      <div id={`${iaSectionsId}-insights`} hidden={!iaOpen.insights}>
                        <div className="mb-6">
                          <Text className="text-qa-secondary">
                            {isDesigner
                              ? 'Consulta el análisis guardado y genera el brief del proyecto.'
                              : isCollaborator
                              ? 'Consulta el análisis y el brief guardados del proyecto.'
                              : 'Genera el brief desde el objetivo, los requisitos y las normas del proyecto, con el análisis de IA como apoyo.'}
                          </Text>
                        </div>

                        {canEditProject && !canUseAiByPlan ? (
                          <div className="mb-6">
                            <AiUpgradeBanner
                              onViewPlans={() => setIsUpgradeModalOpen(true)}
                              onUpgradeGrowth={() => void handleUpgradeClick('about-view-ai-banner')}
                            />
                          </div>
                        ) : null}

                        <div className="grid gap-6 lg:grid-cols-2 lg:gap-0">
                          <div className="min-w-0 lg:pr-8">
                            <div className="mb-4">
                              <Text className="text-[11px] font-bold uppercase tracking-[0.2em] text-qa-primary">
                                Análisis del proyecto
                              </Text>
                              <div className="mt-1 text-sm text-qa-secondary">
                                Riesgos, vacíos y recomendaciones accionables
                              </div>
                            </div>
                            {activeAiAction === 'analysis' ? (
                              <div className="flex min-h-64 items-center justify-center py-4" aria-busy="true">
                                <AiGeneratingBugito mode="analysis" size={110} />
                              </div>
                            ) : project.aiProjectInsights ? (
                              <div className="flex flex-col gap-4">
                                {project.aiProjectInsights.trim() &&
                                isAiOutputStale(project.aiProjectInsightsContextHash, project) ? (
                                  <Alert
                                    type="warning"
                                    showIcon
                                    title="El contexto del proyecto cambió desde que se generó este análisis."
                                    action={
                                      canEditProject && canUseAi ? (
                                        <Button
                                          size="small"
                                          className="!h-11 sm:!h-6"
                                          onClick={handleGenerateProjectAnalysis}
                                          disabled={activeAiAction === 'brief'}
                                        >
                                          Regenerar
                                        </Button>
                                      ) : undefined
                                    }
                                  />
                                ) : null}
                                <div className="flex items-start gap-3">
                                  <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-qa-accent-soft text-qa-primary">
                                    <BulbOutlined />
                                  </div>
                                  <div className="min-w-0">
                                    <Text className="block text-base font-semibold text-qa-text">
                                      {analysisPreview.heading || 'Resumen del análisis'}
                                    </Text>
                                    <p className="mt-2 line-clamp-5 text-[15px] leading-7 text-qa-secondary">
                                      {analysisPreview.summary ||
                                        'Ya generaste el análisis del proyecto. Abre el detalle para revisar todas las secciones.'}
                                    </p>
                                  </div>
                                </div>
                                <div className="flex flex-wrap items-center gap-3">
                                  <Button onClick={() => setOpenAiDetail('analysis')}>Ver detalle</Button>
                                  {canManageAiOutputs ? (
                                    <ConfirmDeleteButton
                                      variant="text"
                                      label="Eliminar análisis"
                                      compactFromSm
                                      title="¿Eliminar el análisis del proyecto?"
                                      content="Podrás generar otro, que consumirá una nueva consulta de IA. No se puede deshacer."
                                      successMessage="Análisis eliminado."
                                      errorMessage="No pudimos eliminar el análisis."
                                      disabled={activeAiAction !== null}
                                      onConfirm={() => handleClearAiOutput('analysis')}
                                    />
                                  ) : null}
                                </div>
                              </div>
                            ) : (
                              <BugitoEmpty
                                pose="pensando"
                                size={104}
                                description="Aún no has generado el análisis del proyecto."
                              />
                            )}
                          </div>

                          <div className="min-w-0 border-t border-qa-border pt-6 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
                            <div className="mb-4">
                              <Text className="text-[11px] font-bold uppercase tracking-[0.2em] text-qa-primary">
                                Brief de wireframe
                              </Text>
                              <div className="mt-1 text-sm text-qa-secondary">
                                Texto listo para copiar en Stitch u otra herramienta
                              </div>
                            </div>
                            {activeAiAction === 'brief' ? (
                              <div className="flex min-h-64 items-center justify-center py-4" aria-busy="true">
                                <AiGeneratingBugito mode="brief" size={110} hasDesignSystem={Boolean(project.designSystem)} />
                              </div>
                            ) : project.aiWireframeBrief ? (
                              <div className="flex flex-col gap-4">
                                {project.aiWireframeBrief.trim() &&
                                isAiOutputStale(project.aiWireframeBriefContextHash, project) ? (
                                  <Alert
                                    type="warning"
                                    showIcon
                                    title="El contexto del proyecto cambió desde que se generó este brief."
                                    action={
                                      wireframeAccess.canGenerateBrief ? (
                                        <Button
                                          size="small"
                                          className="!h-11 sm:!h-6"
                                          onClick={handleGenerateWireframeBrief}
                                          disabled={activeAiAction === 'analysis'}
                                        >
                                          Regenerar
                                        </Button>
                                      ) : undefined
                                    }
                                  />
                                ) : null}
                                <div className="flex items-start gap-3">
                                  <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-qa-accent-soft text-qa-primary">
                                    <FileTextOutlined />
                                  </div>
                                  <div className="min-w-0">
                                    <Text className="block text-base font-semibold text-qa-text">
                                      {briefPreview.heading || 'Brief listo para wireframing'}
                                    </Text>
                                    <p className="mt-2 line-clamp-5 text-[15px] leading-7 text-qa-secondary">
                                      {briefPreview.summary ||
                                        'Ya generaste el brief. Abre el detalle para copiar escenas, estructura y prompt final.'}
                                    </p>
                                  </div>
                                </div>
                                {briefPreview.highlights.length > 0 ? (
                                  <div className="border-t border-qa-border pt-4">
                                    <Text className="text-[11px] font-bold uppercase tracking-[0.18em] text-qa-secondary">
                                      Highlights
                                    </Text>
                                    <div className="mt-3 space-y-3">
                                      {briefPreview.highlights.map((item, index) => (
                                        <div
                                          key={`brief-highlight-${index}`}
                                          className="flex items-start gap-3"
                                        >
                                          <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-qa-accent" />
                                          <p className="m-0 text-[14px] leading-6 text-qa-secondary">
                                            {item}
                                          </p>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                ) : null}
                                <div className="flex flex-wrap items-center gap-3">
                                  <Button onClick={() => setOpenAiDetail('brief')}>
                                    Ver detalle completo
                                  </Button>
                                  {canManageAiOutputs ? (
                                    <ConfirmDeleteButton
                                      variant="text"
                                      label="Eliminar brief"
                                      compactFromSm
                                      title="¿Eliminar el brief de wireframe?"
                                      content={
                                        <>
                                          <p className="m-0">Podrás generar otro, que consumirá una nueva consulta de IA. No se puede deshacer.</p>
                                          <p className="m-0 mt-2">Los bocetos y versiones de Stitch ya generados se conservan.</p>
                                        </>
                                      }
                                      successMessage="Brief eliminado."
                                      errorMessage="No pudimos eliminar el brief."
                                      disabled={activeAiAction !== null}
                                      onConfirm={() => handleClearAiOutput('brief')}
                                    />
                                  ) : null}
                                </div>
                              </div>
                            ) : (
                              <Empty
                                image={Empty.PRESENTED_IMAGE_SIMPLE}
                                description="Aún no has generado el brief de wireframe."
                              />
                            )}
                          </div>
                        </div>
                      </div>
                    </SurfaceCard>

                    <Card
                      variant="borderless"
                      className="rounded-[28px] qa-surface-card qa-flat-surface"
                      styles={{ body: { padding: 24 } }}
                    >
                      <Suspense fallback={<div className="py-3 text-sm text-qa-secondary">Cargando bocetos...</div>}>
                        <ProjectSketchWireframes key={project.documentId || project.id}
                          projectId={project.documentId || project.id}
                          projectName={project.name}
                          hasBrief={Boolean(project.aiWireframeBrief?.trim())}
                          canGenerate={wireframeAccess.canGenerate}
                          canDelete={wireframeAccess.canDelete}
                          designSystem={project.designSystem}
                          onChangeDesignSystem={onChangeDesignSystem}
                          collapsible={{ open: iaOpen.sketches, onToggle: () => toggleIaSection('sketches') }} />
                      </Suspense>
                    </Card>

                    <Card
                      variant="borderless"
                      className="rounded-[28px] qa-surface-card qa-flat-surface"
                      styles={{ body: { padding: 24 } }}
                    >
                      <ProjectWireframes key={project.documentId || project.id}
                        projectId={project.documentId || project.id}
                        hasBrief={Boolean(project.aiWireframeBrief?.trim())}
                        canGenerate={wireframeAccess.canGenerate}
                        canUpdate={wireframeAccess.canUpdate}
                        canDelete={wireframeAccess.canDelete}
                        designSystem={project.designSystem}
                        onChangeDesignSystem={onChangeDesignSystem}
                        collapsible={{ open: iaOpen.wireframes, onToggle: () => toggleIaSection('wireframes') }} />
                    </Card>
                  </div>
                ),
              },
              ...(showAccountsTab
                ? [
                    {
                      key: 'cuentas',
                      label: (
                        <span className="inline-flex items-center gap-2">
                          Cuentas de prueba
                          {environmentAccountCount > 0 ? (
                            <>
                              <span
                                aria-hidden="true"
                                className="inline-flex min-w-5 items-center justify-center rounded-full bg-qa-accent-soft px-1.5 text-[11px] font-semibold leading-5 text-qa-primary"
                              >
                                {environmentAccountCount}
                              </span>
                              <span className="sr-only">
                                , {environmentAccountCount}{' '}
                                {environmentAccountCount === 1 ? 'cuenta' : 'cuentas'}
                              </span>
                            </>
                          ) : null}
                        </span>
                      ),
                      children: (
                        <ProjectAccountsPanel
                          project={project}
                          isLoading={environmentAccountsQuery.isLoading}
                          isError={environmentAccountsQuery.isError}
                          accountCount={environmentAccountCount}
                          onRetry={() => void environmentAccountsQuery.refetch()}
                          onEdit={canEditProject ? () => handleOpenEdit() : undefined}
                        />
                      ),
                    },
                  ]
                : []),
              {
                key: 'acceso',
                label: (
                  <span className="inline-flex items-center gap-2">
                    Acceso
                    <span
                      aria-hidden="true"
                      className="inline-flex min-w-5 items-center justify-center rounded-full bg-qa-accent-soft px-1.5 text-[11px] font-semibold leading-5 text-qa-primary"
                    >
                      {projectAccessMembers.length}
                    </span>
                    <span className="sr-only">
                      , {projectAccessMembers.length}{' '}
                      {projectAccessMembers.length === 1
                        ? 'miembro con cuenta'
                        : 'miembros con cuenta'}
                    </span>
                  </span>
                ),
                children: (
                  <Row gutter={[20, 20]}>
                    <Col xs={24}>
                      <SurfaceCard
                        className="qa-flat-surface"
                        title="Acceso al proyecto"
                        icon={<TeamOutlined className="text-2xl" />}
                        accent={qaPalette.functionalityStatus.completed}
                      >
                        <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-2 lg:gap-8">
                        <ProjectExternalContactsDisclosure key={project.documentId || project.id}
                          title="Miembros con cuenta" count={projectAccessMembers.length}
                          footer={baseParticipantsLabel(stats.participants)}>
                          <ProjectAccessMemberList members={projectAccessMembers} />
                        </ProjectExternalContactsDisclosure>
                        <ProjectExternalContacts
                          key={`${activeMembership?.organization?.documentId || ''}:${project.documentId || ''}`}
                          scope={{
                            organizationDocumentId: activeMembership?.organization?.documentId || '',
                            projectDocumentId: project.documentId || '',
                            roleCode: activeMembership?.role?.code || '',
                            // Workspace exposes only active memberships, not a status field.
                            membershipStatus: activeMembership?.documentId && activeMembership.organization?.status !== 'inactive'
                              ? 'active' : 'inactive',
                          }}
                        />
                        </div>
                      </SurfaceCard>
                    </Col>
                  </Row>
                ),
              },
            ]}
          />
        </div>
      </div>
      <Form form={meetingNoteForm} layout="vertical" component={false}>
        <MeetingNotesDrawer
          open={isMeetingDrawerOpen}
          onClose={() => setIsMeetingDrawerOpen(false)}
          activeTab={meetingPanelTab}
          onTabChange={handleMeetingPanelTabChange}
          canEdit={canEditMeetingNotes}
          canCreate={canCreateMeetingNotes}
          isEditing={Boolean(editingMeetingNote)}
          totalNotes={sortedMeetingNotes.length}
          listContent={
            <MeetingNotesList
              notes={filteredMeetingNotes}
              totalNotes={stats.notes}
              participants={stats.participants}
              latestDate={stats.latestMeetingDate}
              searchTerm={meetingSearchTerm}
              onSearchTermChange={setMeetingSearchTerm}
              filterDate={meetingFilterDate}
              onFilterDateChange={setMeetingFilterDate}
              onClearFilters={() => {
                setMeetingSearchTerm('');
                setMeetingFilterDate(null);
              }}
              canEdit={canEditMeetingNotes}
              onEdit={startMeetingForm}
              renderDeleteAction={note => (
                <MeetingNoteDeleteButton note={note} onDelete={handleDeleteMeetingNote} />
              )}
            />
          }
          formContent={
            <div className="@container flex flex-col">
              <Form.Item
                name="title"
                label="Título"
                rules={[{ required: true, message: 'Ingresa un título para la minuta.' }]}
              >
                <Input size="large" className="rounded-2xl" placeholder="Ej. Seguimiento sprint 12" />
              </Form.Item>

              <div className="grid grid-cols-1 gap-x-4 @md:grid-cols-2">
                <Form.Item
                  name="date"
                  label="Fecha"
                  rules={[{ required: true, message: 'Selecciona una fecha.' }]}
                >
                  <Input size="large" type="date" className="rounded-2xl" />
                </Form.Item>
                <Form.Item name="time" label="Hora">
                  <Input size="large" type="time" className="rounded-2xl" />
                </Form.Item>
              </div>

              <Form.Item
                name="participants"
                label="Participantes"
                extra="Puedes seleccionar participantes existentes o escribir un nombre externo y presionar Enter."
              >
                <ParticipantSelect
                  size="large"
                  members={participantDirectoryMembers}
                  valueField="fullName"
                  multiple
                  allowCustomOptions
                  extraOptions={meetingParticipantExtraOptions}
                  loading={isParticipantDirectoryLoading}
                  placeholder="Selecciona participantes base del workspace o escribe un participante externo"
                />
              </Form.Item>

              {canUseAiByRole && !canUseAiByPlan ? (
                <div className="mb-5">
                  <AiUpgradeBanner
                    title="✨ IA disponible en Growth — Escribe minutas más claras sin esfuerzo"
                    description="Activa sugerencias automáticas para este flujo y convierte notas rápidas en minutas más claras y accionables."
                    ctaLabel="Probar IA ✨"
                    compact
                    onViewPlans={() => setIsUpgradeModalOpen(true)}
                    onUpgradeGrowth={() =>
                      void handleUpgradeClick('about-view-meeting-notes-ai-banner')
                    }
                  />
                </div>
              ) : null}

              <Form.Item
                name="notes"
                label={
                  <div className="flex w-full items-center justify-between gap-3">
                    <span>Notas</span>
                    {canUseAi ? (
                      <Button
                        type="default"
                        icon={<RobotOutlined />}
                        onClick={() => void handleImproveMeetingNotes()}
                        loading={isImprovingMeetingNotes}
                        className="rounded-2xl border-qa-border px-4 font-semibold text-qa-primary"
                      >
                        Estructurar nota con IA
                      </Button>
                    ) : null}
                  </div>
                }
                extra="La IA no reemplaza las notas originales. Genera un resumen estructurado con decisiones, acciones y próximos pasos."
                rules={[
                  {
                    validator: async (_, value) => {
                      if (hasMeaningfulEvidenceContent(String(value || ''))) return;
                      throw new Error('Agrega el contenido principal de la minuta.');
                    },
                  },
                ]}
              >
                <BasicRichTextEditorField
                      voiceSessionKey={`${editingMeetingNote?.id || 'new-note'}:${meetingFormSession}:${isMeetingDrawerOpen && meetingPanelTab === 'formulario'}`}
                  minHeightClassName="min-h-[180px]"
                  className="rounded-2xl"
                  placeholder="Acuerdos, decisiones, bloqueos y próximos pasos"
                />
              </Form.Item>

              <Form.Item name="aiSummary" hidden>
                <Input />
              </Form.Item>
              <Form.Item name="aiDecisions" hidden>
                <Input />
              </Form.Item>
              <Form.Item name="aiActions" hidden>
                <Input />
              </Form.Item>
              <Form.Item name="aiNextSteps" hidden>
                <Input />
              </Form.Item>

              {canUseAi &&
              (meetingAiPreview.summary ||
                meetingAiPreview.decisions.length ||
                meetingAiPreview.actions.length ||
                meetingAiPreview.nextSteps.length) ? (
                <div className="rounded-2xl border border-qa-border bg-qa-accent-soft/60 p-5">
                  <div className="mb-4 flex items-center gap-3">
                    <IconBadge accent={qaPalette.primary} className="h-10 w-10 rounded-xl shadow-none">
                      <RobotOutlined className="text-base" />
                    </IconBadge>
                    <div>
                      <Text className="block text-[11px] font-bold uppercase tracking-[0.18em] text-qa-primary">
                        Mejora IA
                      </Text>
                      <Title level={5} className="!mb-0 !mt-1 !text-qa-text">
                        Nota resumida por IA
                      </Title>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-qa-border bg-white p-4">
                    <Text className="block text-xs font-bold uppercase tracking-[0.14em] text-qa-secondary">
                      Vista previa IA
                    </Text>
                    <Paragraph className="!mb-0 !mt-3 whitespace-pre-wrap text-sm leading-7 text-qa-text">
                      {meetingAiPreviewText}
                    </Paragraph>
                  </div>
                </div>
              ) : null}

              <div className="mt-2 flex flex-wrap justify-end gap-3 border-t border-qa-border pt-4">
                {editingMeetingNote && canEditMeetingNotes ? (
                  <div className="mr-auto">
                    <MeetingNoteDeleteButton
                      variant="text"
                      note={editingMeetingNote}
                      onDelete={handleDeleteMeetingNote}
                    />
                  </div>
                ) : null}
                <Button
                  onClick={closeMeetingForm}
                  className="!h-11 rounded-2xl px-5 font-semibold"
                >
                  Cancelar
                </Button>
                <Button
                  type="primary"
                  onClick={handleSaveMeetingNote}
                  loading={isSavingMeetingNote}
                  className="!h-11 rounded-2xl px-5 font-semibold"
                >
                  {editingMeetingNote ? 'Actualizar minuta' : 'Guardar minuta'}
                </Button>
              </div>
            </div>
          }
        />
      </Form>

      {/* El modal consulta el directorio de participantes al montarse: Developer y Designer no editan el proyecto. */}
      {isCollaborator ? null : <ProjectEditModal
        project={project}
        open={isEditModalOpen}
        onClose={handleCloseEdit}
        initialSection={pendingEditSection}
      />}

      {canSaveDesignSystem && !canEditProject ? <DesignSystemModal
        open={isDesignSystemModalOpen}
        designSystem={project.designSystem}
        onClose={() => setIsDesignSystemModalOpen(false)}
        onSave={handleSaveDesignSystem}
      /> : null}

      {isCollaborator ? null : <UpgradeModal
        open={isUpgradeModalOpen}
        onClose={() => setIsUpgradeModalOpen(false)}
        organizationName={activeOrganizationName}
        currentPlan={effectiveOrganizationPlan}
        title="Desbloquea IA para analizar y aterrizar el proyecto"
        description="Si quieres generar análisis del proyecto y briefs de wireframe directamente desde esta vista, aquí puedes comparar el siguiente paso con claridad."
        onUpgradeGrowth={() => void handleUpgradeClick('about-view-upgrade-modal-growth')}
        onContactEnterprise={() => void handleEnterpriseClick()}
      />}

      <Modal
        title={<span className="text-lg font-bold text-slate-800">{activeAiDetailTitle}</span>}
        open={Boolean(openAiDetail)}
        onCancel={() => setOpenAiDetail(null)}
        width={1020}
        centered
        destroyOnHidden
        footer={[
          ...(canManageAiOutputs && openAiDetail ? [
            <ConfirmDeleteButton
              key="delete"
              variant="text"
              label="Eliminar"
              compactFromSm
              title={openAiDetail === 'analysis' ? '¿Eliminar el análisis del proyecto?' : '¿Eliminar el brief de wireframe?'}
              content={
                <>
                  <p className="m-0">Podrás generar otro, que consumirá una nueva consulta de IA. No se puede deshacer.</p>
                  {openAiDetail === 'brief' ? (
                    <p className="m-0 mt-2">Los bocetos y versiones de Stitch ya generados se conservan.</p>
                  ) : null}
                </>
              }
              successMessage={openAiDetail === 'analysis' ? 'Análisis eliminado.' : 'Brief eliminado.'}
              errorMessage={openAiDetail === 'analysis' ? 'No pudimos eliminar el análisis.' : 'No pudimos eliminar el brief.'}
              disabled={activeAiAction !== null}
              onConfirm={() => handleClearAiOutput(openAiDetail)}
            />,
          ] : []),
          <Button key="copy" icon={<CopyOutlined />} onClick={() => void handleCopyAiDetail()}>
            Copiar
          </Button>,
          <Button key="close" type="primary" onClick={() => setOpenAiDetail(null)}>
            Cerrar
          </Button>,
        ]}
      >
        <div className="mt-4 space-y-5">
          <Alert
            type="info"
            showIcon
            className="rounded-2xl"
            title="Resultado reutilizable"
            description="Este contenido queda asociado al proyecto actual para que puedas reabrirlo y copiarlo cuando lo necesites."
          />

          <div className="max-h-[65vh] overflow-y-auto rounded-[24px] border border-slate-200 bg-white p-6">
            {renderAiDetailContent(activeAiDetailContent)}
          </div>
        </div>
      </Modal>
    </>
  );
}
