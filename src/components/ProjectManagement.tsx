import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import {
  App as AntdApp,
  Avatar,
  Button,
  Card,
  Dropdown,
  Empty,
  Form,
  Input,
  Modal,
  Select,
  Skeleton,
  Space,
  Tag,
  Tooltip,
  Typography,
  message,
} from 'antd';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CalendarOutlined,
  CheckCircleFilled,
  CommentOutlined,
  EditOutlined,
  InboxOutlined,
  MoreOutlined,
  PauseCircleFilled,
  PlusOutlined,
  SearchOutlined,
  TeamOutlined,
  TrophyFilled,
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { Trans, useTranslation } from 'react-i18next';
import { labelProjectStatus } from '../i18n/labels';
import { appBranding } from '../assets/branding';
import { getOrganizationTeam } from '../modules/organization-team/services/organizationTeamService';
import { LimitGuardNotice } from '../modules/plans/components/LimitGuardNotice';
import { PlanBillingBanner } from '../modules/plans/components/PlanBillingBanner';
import { PlanCenterSection } from '../modules/plans/components/PlanCenterSection';
import { UpgradeModal } from '../modules/plans/components/UpgradeModal';
import { startUpgradeRequestFlow } from '../modules/plans/services/billingService';
import { ProjectUpgradeBox } from '../modules/projects/components/ProjectUpgradeBox';
import { useProjects } from '../modules/projects/hooks/useProjects';
import { useUnarchiveProject } from '../modules/projects/hooks/useUnarchiveProject';
import {
  ALL_PROJECTS_FILTER,
  ARCHIVED_PROJECTS_FILTER,
  ARCHIVE_COPY,
  filterProjectList,
  formatArchivedDate,
  getActiveProjects,
  getPortfolioMetrics,
  isProjectArchived,
  type ProjectListFilter,
} from '../modules/projects/utils/projectArchive';
import { buildProjectCardMenuItems } from '../modules/projects/utils/projectCardMenu';
import { projectDateLabel } from '../modules/projects/utils/projectDateLabel';
import {
  projectCreationRoleMessage,
  buildProjectUpgradeWhatsAppUrl,
  getEffectiveProjectCount,
  hasReachedProjectLimit,
  normalizeOrganizationPlan,
} from '../modules/projects/utils/projectUpgrade';
import type { ObservationSummary } from '../modules/observations/types/model';
import { getPendingCountForProject } from '../modules/observations/utils/observationSummary';
import { useGrowthPricing } from '../modules/plans/hooks/useGrowthPricing';
import { getRoleLimitNote } from '../modules/projects/utils/roleLimitNote';
import { countActiveMembers } from '../modules/organization-team/utils/teamCapacity';
import { memberHasProjectAccess } from '../modules/organization-team/utils/teamRoles';
import { OrganizationTeamModal } from '../modules/organization-team/components/OrganizationTeamModal';
import { useWorkspaceAccess } from '../modules/workspace/hooks/useWorkspaceAccess';
import { useOrganizationUsage } from '../modules/workspace/hooks/useOrganizationUsage';
import { toApiError } from '../config/http';
import { renameActiveOrganization } from '../modules/workspace/services/workspaceService';
import { Project, ProjectStatus } from '../types';
import { BugitoEmpty } from './bugito/BugitoEmpty';
import { qaPalette, softSurface } from '../theme/palette';

const { Title, Text, Paragraph } = Typography;
const ProjectEditModal = lazy(() => import('./about/ProjectEditModal'));

interface ProjectManagementProps {
  onViewDetails: (project: Project) => void;
  onViewAbout?: (project: Project) => void;
  onOpenCreateModal: () => void;
  /** Sin resumen (rol sin lectura o petición fallida) no se muestra ningún contador. */
  observationSummary?: ObservationSummary;
  onOpenObservations?: (projectKey: string, projectDocumentId?: string) => void;
}

const SELECTED_PROJECT_STORAGE_KEY = 'qa_tracker_selected_project_id';

type ProjectFilter = ProjectListFilter;

const PROJECT_STATUS_META: Record<ProjectStatus, { color: string; icon: React.ReactNode }> = {
  [ProjectStatus.ACTIVE]: {
    color: qaPalette.functionalityStatus.completed,
    icon: <CheckCircleFilled />,
  },
  [ProjectStatus.PAUSED]: {
    color: qaPalette.functionalityStatus.inProgress,
    icon: <PauseCircleFilled />,
  },
  [ProjectStatus.COMPLETED]: {
    color: qaPalette.primary,
    icon: <TrophyFilled />,
  },
};

function formatPlanLabel(plan: 'starter' | 'growth' | 'enterprise') {
  if (plan === 'growth') return 'Growth';
  if (plan === 'enterprise') return 'Enterprise';
  return 'Starter';
}

function getInitials(name: string) {
  return name
    .split(' ')
    .map(word => word[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

function openProjectFromKeyboard(event: React.KeyboardEvent<HTMLDivElement>, onOpen: () => void) {
  if (event.key !== 'Enter' && event.key !== ' ') return;
  event.preventDefault();
  onOpen();
}

export default function ProjectManagement({
  onViewDetails,
  onViewAbout,
  onOpenCreateModal,
  observationSummary,
  onOpenObservations,
}: ProjectManagementProps) {
  const { t } = useTranslation();
  const { data: allProjects = [], isLoading: isProjectsLoading, archive } = useProjects();
  // Los archivados no cuentan para el cupo, ni para los contadores, ni salen salvo en su filtro.
  const projects = useMemo(() => getActiveProjects(allProjects), [allProjects]);
  const { modal } = AntdApp.useApp();
  const {
    activeMembership,
    isViewer,
    isCollaborator,
    activeRoleCode,
    activeRoleName,
    canEditProject,
    canArchiveProject,
    canManageCycleConfig,
    canCreateProjectsByRole,
    projectQuota,
  } = useWorkspaceAccess();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<ProjectFilter>(ALL_PROJECTS_FILTER);
  const [isTeamModalOpen, setIsTeamModalOpen] = useState(false);
  const [isEditOrganizationModalOpen, setIsEditOrganizationModalOpen] = useState(false);
  const [isUpgradeModalOpen, setIsUpgradeModalOpen] = useState(false);
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);
  const [organizationForm] = Form.useForm<{ name: string }>();

  const editingProject = useMemo(
    () => (canEditProject ? projects.find(project => project.id === editingProjectId) || null : null),
    [canEditProject, editingProjectId, projects],
  );
  // Quien puede abrir proyectos pero no editarlos (Viewer, Manager, QA Engineer) ve una nota
  // con lo que sí puede hacer. Mientras el rol carga no se muestra nada.
  const roleLimitNote = getRoleLimitNote({
    isCollaborator,
    isViewer,
    activeRoleCode,
    activeRoleName,
    canEditProject,
  });

  const activeOrganization = activeMembership?.organization;
  const canEditOrganization = canManageCycleConfig;
  const activeOrganizationPlan = normalizeOrganizationPlan(
    projectQuota?.plan || activeOrganization?.plan,
  );
  const effectiveOrganizationPlan = normalizeOrganizationPlan(
    projectQuota?.effectivePlan || projectQuota?.plan || activeOrganization?.plan,
  );
  const activeBillingState = useMemo(
    () => ({
      planStatus: projectQuota?.billing?.planStatus || activeOrganization?.planStatus || 'active',
      planExpiresAt:
        projectQuota?.billing?.planExpiresAt || activeOrganization?.planExpiresAt || null,
      gracePeriodEndsAt:
        projectQuota?.billing?.gracePeriodEndsAt || activeOrganization?.gracePeriodEndsAt || null,
      inGracePeriod: projectQuota?.billing?.inGracePeriod ?? false,
      downgradedToStarter: projectQuota?.billing?.downgradedToStarter ?? false,
    }),
    [
      activeOrganization?.gracePeriodEndsAt,
      activeOrganization?.planExpiresAt,
      activeOrganization?.planStatus,
      projectQuota?.billing?.downgradedToStarter,
      projectQuota?.billing?.gracePeriodEndsAt,
      projectQuota?.billing?.inGracePeriod,
      projectQuota?.billing?.planExpiresAt,
      projectQuota?.billing?.planStatus,
    ],
  );
  const hasActiveOrganization = Boolean(activeOrganization?.documentId);
  const organizationTeamQuery = useQuery({
    queryKey: ['organization-team', 'plan-usage'],
    queryFn: getOrganizationTeam,
    // Developer y Designer no consultan equipo ni uso de la organización (403).
    enabled: hasActiveOrganization && !isCollaborator,
    staleTime: 60_000,
    refetchOnWindowFocus: true,
  });
  const organizationUsageQuery = useOrganizationUsage(hasActiveOrganization && !isCollaborator);
  const projectLimitValue = projectQuota?.limits?.projects ?? projectQuota?.limit ?? null;
  const projectUsageCount = projectQuota?.usage?.projects ?? projectQuota?.currentCount ?? 0;
  const { usd: upgradePriceMonthlyUsd } = useGrowthPricing();
  const effectiveProjectCount = useMemo(
    () =>
      getEffectiveProjectCount({
        currentCount: projectUsageCount,
        visibleProjectsCount: projects.length,
      }),
    [projectUsageCount, projects.length],
  );
  const projectLimitReached = hasReachedProjectLimit({
    limit: projectLimitValue,
    currentCount: projectUsageCount,
    visibleProjectsCount: projects.length,
  });
  const canCreateProjectsInUi =
    canCreateProjectsByRole &&
    (projectQuota?.canCreate ?? canCreateProjectsByRole) &&
    !projectLimitReached;
  const showProjectUpgradeBox =
    canCreateProjectsByRole &&
    projectLimitReached &&
    projectLimitValue !== null;
  // Developer y Designer no ven planes ni facturación; el Designer sí crea proyectos.
  const showNewProjectButton = !isCollaborator || canCreateProjectsByRole;
  const showEmptyCreateButton = !isViewer || canCreateProjectsByRole;
  const projectUsagePercent =
    projectLimitValue && projectLimitValue > 0
      ? Math.min((effectiveProjectCount / projectLimitValue) * 100, 100)
      : 0;
  const isNearProjectLimit =
    Boolean(projectLimitValue) && !projectLimitReached && projectUsagePercent >= 80;
  const projectUpgradeUrl =
    projectLimitValue !== null
      ? buildProjectUpgradeWhatsAppUrl({
          organizationName: activeOrganization?.name,
          currentCount: Math.max(effectiveProjectCount, projectLimitValue),
          limit: projectLimitValue,
          upgradePriceMonthlyUsd,
        })
      : undefined;
  const reportUpgradeError = (error: unknown) => {
    message.error(
      error instanceof Error ? toApiError(error).message : t('admin.projects.upgradeStartFailed'),
    );
  };

  const handleUpgradeClick = async (source: string) => {
    if (!projectUpgradeUrl || projectLimitValue === null) {
      message.error(t('admin.projects.upgradePrepareFailed'));
      return;
    }

    try {
      await startUpgradeRequestFlow({
        requestedPlan: 'growth',
        source,
        currentCount: Math.max(effectiveProjectCount, projectLimitValue),
        limitValue: projectLimitValue,
        contactUrl: projectUpgradeUrl,
      });
    } catch (error) {
      reportUpgradeError(error);
    }
  };

  const handleEnterpriseClick = async () => {
    if (!projectUpgradeUrl) {
      message.error(t('admin.projects.upgradePrepareFailed'));
      return;
    }

    try {
      await startUpgradeRequestFlow({
        requestedPlan: 'enterprise',
        source: 'project-management-upgrade-modal-enterprise',
        currentCount: effectiveProjectCount,
        limitValue: projectLimitValue,
        contactUrl: projectUpgradeUrl,
      });
    } catch (error) {
      reportUpgradeError(error);
    }
  };

  const { restore: restoreProject } = useUnarchiveProject({
    quotaLooksFull: projectLimitReached,
    onViewPlans: () => setIsUpgradeModalOpen(true),
  });

  const confirmArchiveProject = (project: Project) => {
    modal.confirm({
      title: ARCHIVE_COPY.archiveConfirmTitle(project.name),
      content: ARCHIVE_COPY.archiveConfirmBody,
      okText: ARCHIVE_COPY.archiveOk,
      cancelText: t('common.cancel'),
      onOk: async () => {
        try {
          await archive(project.id);
          message.success(ARCHIVE_COPY.archivedSuccess);
        } catch (error) {
          const apiError = toApiError(error);
          // Si ya estaba archivado, el aviso común del cliente ya lo explica y refresca la lista.
          if (apiError.code !== 'PROJECT_ARCHIVED') {
            message.error(apiError.message || t('admin.projects.archiveFailed'));
          }
        }
      },
    });
  };

  const renameOrganizationMutation = useMutation({
    mutationFn: renameActiveOrganization,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['workspace'] });
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      message.success(t('admin.projects.orgRenamed'));
      setIsEditOrganizationModalOpen(false);
    },
  });

  useEffect(() => {
    if (!isEditOrganizationModalOpen) return;
    organizationForm.setFieldValue('name', activeOrganization?.name || '');
  }, [activeOrganization?.name, isEditOrganizationModalOpen, organizationForm]);

  const projectAccessCounts = useMemo(() => {
    const counts = new Map<string, number>();
    const activeMembers = organizationTeamQuery.data?.members?.filter(
      member => member.status === 'active',
    ) || [];

    for (const project of allProjects) {
      if (!project.documentId) {
        continue;
      }

      const activeMemberCount = activeMembers.filter(member =>
        memberHasProjectAccess(member, project.documentId as string),
      ).length;

      counts.set(project.documentId, activeMemberCount);
    }

    return counts;
  }, [organizationTeamQuery.data?.members, allProjects]);

  // Los contadores de la cabecera no incluyen los archivados.
  const projectMetrics = useMemo(() => getPortfolioMetrics(allProjects), [allProjects]);

  const activeTeamMembersCount = countActiveMembers(organizationTeamQuery.data?.members);

  const planUsageMetrics = useMemo(() => {
    const usageSnapshot =
      organizationUsageQuery.data || projectQuota?.organizationUsage || null;
    const usageFallback = projectQuota?.usage;
    const activeMembersCount =
      usageSnapshot?.usersCount ??
      usageFallback?.users ??
      activeTeamMembersCount ??
      0;
    const functionalitiesCount =
      usageSnapshot?.functionalitiesCount ?? usageFallback?.features ?? 0;
    const testCasesCount = usageSnapshot?.testCasesCount ?? usageFallback?.testCases ?? 0;

    return [
      {
        key: 'projects',
        label: t('admin.projects.metricProjects'),
        current: projectQuota?.usage?.projects ?? effectiveProjectCount,
        limit: projectQuota?.limits?.projects ?? projectLimitValue,
      },
      {
        key: 'users',
        label: t('admin.projects.metricUsers'),
        current: activeMembersCount,
        limit: projectQuota?.limits?.users ?? null,
      },
      {
        key: 'features',
        label: t('admin.projects.metricFeatures'),
        current: functionalitiesCount,
        limit: projectQuota?.limits?.features ?? null,
      },
      {
        key: 'testCases',
        label: t('admin.projects.metricTestCases'),
        current: testCasesCount,
        limit: projectQuota?.limits?.testCases ?? null,
      },
    ];
  }, [
    effectiveProjectCount,
    organizationUsageQuery.data,
    activeTeamMembersCount,
    projectQuota?.organizationUsage,
    projectQuota?.usage?.features,
    projectQuota?.usage?.projects,
    projectQuota?.usage?.testCases,
    projectQuota?.usage?.users,
    projectQuota?.limits?.features,
    projectQuota?.limits?.projects,
    projectQuota?.limits?.testCases,
    projectQuota?.limits?.users,
    projectLimitValue,
    t,
  ]);
  const isPlanUsageLoading =
    organizationTeamQuery.isLoading ||
    organizationUsageQuery.isLoading;

  const filteredProjects = useMemo(
    () => filterProjectList(allProjects, { search: searchTerm, filter: statusFilter }),
    [allProjects, searchTerm, statusFilter],
  );

  const visibleProjectsCount = filteredProjects.length;

  const isArchivedFilter = statusFilter === ARCHIVED_PROJECTS_FILTER;
  const archivedProjectsCount = allProjects.length - projects.length;
  const isPortfolioFiltered = Boolean(searchTerm) || statusFilter !== ALL_PROJECTS_FILTER;
  const summaryComponents = { b: <span className="font-semibold text-qa-text" /> };

  const handleSaveOrganizationName = async () => {
    try {
      const values = await organizationForm.validateFields();
      await renameOrganizationMutation.mutateAsync(values.name);
    } catch (error) {
      if (error && typeof error === 'object' && 'errorFields' in error) {
        return;
      }

      message.error(t('admin.projects.orgRenameFailed'));
    }
  };

  const filterOptions = [
    { label: t('admin.projects.filterAll'), value: ALL_PROJECTS_FILTER },
    { label: t('admin.projects.filterActive'), value: ProjectStatus.ACTIVE },
    { label: t('admin.projects.filterPaused'), value: ProjectStatus.PAUSED },
    { label: t('admin.projects.filterCompleted'), value: ProjectStatus.COMPLETED },
    { label: ARCHIVE_COPY.filterLabel, value: ARCHIVED_PROJECTS_FILTER },
  ];

  const upgradeCurrentCount = Math.max(
    effectiveProjectCount,
    projectLimitValue ?? effectiveProjectCount,
  );

  return (
    <div className="relative min-h-full overflow-hidden p-4 sm:p-7">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-80"
        style={{
          background: `
            radial-gradient(circle at 15% 15%, ${softSurface(qaPalette.accent)} 0%, transparent 34%),
            radial-gradient(circle at 85% 8%, ${softSurface(qaPalette.primary)} 0%, transparent 26%)
          `,
        }}
      />

      <div className="relative flex w-full flex-col gap-4 pb-8">
        <Card
          variant="borderless"
          className="qa-surface-card rounded-[28px]"
          styles={{ body: { padding: 16 } }}
        >
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-3">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Title level={3} className="!mb-0 !text-qa-text">
                      {activeOrganization?.name || t('admin.app.currentOrganization')}
                    </Title>
                    {!isCollaborator ? (
                      <Button
                        type="text"
                        icon={<EditOutlined />}
                        onClick={() => setIsEditOrganizationModalOpen(true)}
                        disabled={!canEditOrganization}
                        className="flex !h-11 !w-11 shrink-0 items-center justify-center rounded-xl text-qa-secondary sm:!h-9 sm:!w-9"
                        aria-label={t('admin.projects.editOrganization')}
                      />
                    ) : null}
                  </div>
                  <p className="m-0 text-sm text-qa-secondary">
                    {isArchivedFilter ? (
                      <Trans
                        i18nKey="admin.projects.archivedSummary"
                        count={archivedProjectsCount}
                        values={{ shown: visibleProjectsCount }}
                        components={summaryComponents}
                      />
                    ) : isPortfolioFiltered ? (
                      <Trans
                        i18nKey="admin.projects.filteredSummary"
                        count={projectMetrics.totalProjects}
                        values={{ shown: visibleProjectsCount }}
                        components={summaryComponents}
                      />
                    ) : (
                      <>
                        <Trans
                          i18nKey="admin.projects.countProjects"
                          count={projectMetrics.totalProjects}
                          components={summaryComponents}
                        />
                        {' · '}
                        <Trans
                          i18nKey="admin.projects.countActive"
                          count={projectMetrics.activeProjects}
                          components={summaryComponents}
                        />
                      </>
                    )}
                    {isArchivedFilter || isCollaborator || activeTeamMembersCount === null ? null : (
                      <>
                        {' · '}
                        <Trans
                          i18nKey="admin.projects.countMembers"
                          count={activeTeamMembersCount}
                          components={summaryComponents}
                        />
                      </>
                    )}
                  </p>
                </div>

                <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:justify-end">
                  {showNewProjectButton ? (
                    <Button
                      type="primary"
                      icon={<PlusOutlined />}
                      onClick={onOpenCreateModal}
                      disabled={!canCreateProjectsInUi}
                      className="!h-11 w-full rounded-2xl px-5 text-[15px] font-semibold sm:!h-10 sm:w-auto"
                    >
                      {t('admin.projects.newProject')}
                    </Button>
                  ) : null}
                  <Button
                    icon={<CalendarOutlined />}
                    onClick={() => navigate('/calendar')}
                    className="!h-11 w-full rounded-2xl px-5 text-[15px] font-semibold sm:!h-10 sm:w-auto"
                  >
                    {t('admin.app.globalCalendar')}
                  </Button>
                  {!isViewer ? (
                    <Button
                      icon={<TeamOutlined />}
                      onClick={() => setIsTeamModalOpen(true)}
                      className="!h-11 w-full rounded-2xl px-5 text-[15px] font-semibold sm:!h-10 sm:w-auto"
                    >
                      {t('admin.projects.manageTeam')}
                    </Button>
                  ) : null}
                </div>
              </div>

              <div className="flex flex-col gap-2.5 sm:flex-row">
                <Input
                  allowClear
                  size="large"
                  placeholder={t('admin.projects.searchPlaceholder')}
                  aria-label={t('admin.projects.searchAria')}
                  prefix={<SearchOutlined className="text-qa-muted" />}
                  value={searchTerm}
                  onChange={event => setSearchTerm(event.target.value)}
                  className="w-full min-w-0 rounded-2xl max-sm:!h-11 sm:flex-1"
                />
                <Select
                  size="large"
                  value={statusFilter}
                  onChange={value => setStatusFilter(value)}
                  options={filterOptions}
                  aria-label={t('admin.projects.filterAria')}
                  className="w-full rounded-2xl max-sm:[--ant-select-height:44px]! sm:w-52 sm:shrink-0"
                />
              </div>
            </div>

            {roleLimitNote ? (
              <div className="rounded-2xl border border-qa-border/80 bg-qa-bg/80 px-4 py-3">
                <Space size={[8, 8]} wrap>
                  <Tag color="default" className="rounded-full px-3 py-1 font-semibold">
                    {roleLimitNote.tag}
                  </Tag>
                  <Text className="text-qa-secondary">{roleLimitNote.text}</Text>
                </Space>
              </div>
            ) : null}

            {!canCreateProjectsByRole && !isCollaborator ? (
              <Text className="block text-sm text-qa-secondary">{projectCreationRoleMessage()}</Text>
            ) : null}

            {isCollaborator &&
            canCreateProjectsByRole &&
            projectLimitReached &&
            projectLimitValue !== null ? (
              <LimitGuardNotice
                blocked
                title={t('admin.projects.limitReachedTitle')}
                description={t('admin.projects.limitReachedInfo', {
                  current: effectiveProjectCount,
                  limit: projectLimitValue,
                })}
              />
            ) : null}

            {!isCollaborator &&
            canCreateProjectsByRole &&
            projectLimitReached &&
            projectLimitValue !== null &&
            !showProjectUpgradeBox ? (
              <LimitGuardNotice
                blocked
                title={t('admin.projects.limitReachedTitle')}
                description={t('admin.projects.limitReachedBody', {
                  current: effectiveProjectCount,
                  limit: projectLimitValue,
                })}
                ctaHref={projectUpgradeUrl}
              />
            ) : null}

            {!isCollaborator &&
            canCreateProjectsByRole &&
            !projectLimitReached &&
            isNearProjectLimit &&
            projectLimitValue !== null ? (
              <LimitGuardNotice
                title={t('admin.projects.nearLimitTitle')}
                description={t('admin.projects.nearLimitBody', {
                  count: Math.max(projectLimitValue - effectiveProjectCount, 0),
                })}
                ctaHref={projectUpgradeUrl}
              />
            ) : null}
          </div>
        </Card>

        {!isCollaborator ? (
          <PlanBillingBanner
            organizationName={activeOrganization?.name}
            contractedPlan={activeOrganizationPlan}
            effectivePlan={effectiveOrganizationPlan}
            billing={activeBillingState}
            onRenewClick={() => void handleUpgradeClick('project-management-billing-banner')}
          />
        ) : null}

        {filteredProjects.length > 0 ? (
          <div className="mt-3 grid gap-4 sm:mt-4 grid-cols-1 sm:grid-cols-2 xl:grid-cols-4">
        {filteredProjects.map(project => {
              const statusMeta = PROJECT_STATUS_META[project.status];
              const cardText = project.purpose || project.description;
              const cardDate = projectDateLabel(project);
              const projectAccessMemberCount = project.documentId
                ? projectAccessCounts.get(project.documentId) || 0
                : 0;
              const isArchived = isProjectArchived(project);
              const archivedDate = formatArchivedDate(project.archivedAt);
              const pendingCount =
                isArchived || !onOpenObservations
                  ? 0
                  : getPendingCountForProject(observationSummary, project.id);
              const menuItems = buildProjectCardMenuItems({
                t,
                canViewAbout: Boolean(onViewAbout),
                canEditProject,
                canArchiveProject,
                isArchived,
              });

              return (
                <div key={project.id} className="flex min-w-0">
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => onViewDetails(project)}
                    onKeyDown={event =>
                      openProjectFromKeyboard(event, () => onViewDetails(project))
                    }
                    className="h-full w-full min-w-0 rounded-[24px] outline-none focus-visible:ring-2 focus-visible:ring-qa-accent focus-visible:ring-offset-2"
                    aria-label={t('admin.projects.openAria', { name: project.name })}
                  >
                    <Card
                      hoverable
                      variant="borderless"
                      className="qa-surface-card h-full w-full cursor-pointer rounded-[24px] border border-qa-border transition-all duration-300 hover:-translate-y-0.5 hover:border-qa-accent/40 hover:shadow-[0_28px_48px_rgba(16,42,67,0.12)] motion-reduce:transform-none motion-reduce:transition-none"
                      styles={{
                        body: {
                          padding: 14,
                          height: '100%',
                          display: 'flex',
                          flexDirection: 'column',
                        },
                      }}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-start gap-3">
                          {project.logo ? (
                            <Avatar
                              size={44}
                              shape="square"
                              src={project.logo}
                              className="shrink-0 border border-qa-border"
                            />
                          ) : (
                            <Avatar
                              size={44}
                              shape="square"
                              src={appBranding.logoUrl}
                              className="shrink-0 border border-qa-border"
                              style={{ borderRadius: 18 }}
                            >
                              {getInitials(project.name)}
                            </Avatar>
                          )}

                          <div className="flex min-w-0 flex-col gap-1">
                            <Paragraph
                              ellipsis={{ rows: 2, tooltip: project.name }}
                              className="!mb-0 !text-base !font-semibold !leading-6 !text-qa-text"
                            >
                              {project.name}
                            </Paragraph>
                            {project.version || project.status !== ProjectStatus.ACTIVE || isArchived ? (
                              <div className="flex flex-wrap items-center gap-1.5">
                                {project.version ? (
                                  <Tag
                                    variant="filled"
                                    className="m-0 w-fit rounded-full px-3 py-0.5 font-semibold !text-qa-secondary"
                                    style={{ backgroundColor: softSurface(qaPalette.border) }}
                                  >
                                    {project.version}
                                  </Tag>
                                ) : null}
                                {project.status !== ProjectStatus.ACTIVE ? (
                                  <Tag
                                    variant="filled"
                                    className="m-0 w-fit rounded-full px-3 py-0.5 font-semibold"
                                    style={{
                                      color: statusMeta.color,
                                      backgroundColor: softSurface(statusMeta.color),
                                    }}
                                  >
                                    <span className="mr-2">{statusMeta.icon}</span>
                                    {labelProjectStatus(project.status, t)}
                                  </Tag>
                                ) : null}
                                {isArchived ? (
                                  <Tooltip
                                    title={ARCHIVE_COPY.tagTooltip(archivedDate, project.archivedByName)}
                                  >
                                    <Tag
                                      variant="filled"
                                      className="m-0 w-fit rounded-full px-3 py-0.5 font-semibold"
                                      style={{
                                        color: qaPalette.secondary,
                                        backgroundColor: softSurface(qaPalette.secondary),
                                      }}
                                    >
                                      <InboxOutlined className="mr-2" />
                                      {ARCHIVE_COPY.tag}
                                      {archivedDate ? ` · ${archivedDate}` : ''}
                                    </Tag>
                                  </Tooltip>
                                ) : null}
                              </div>
                            ) : null}
                          </div>
                        </div>

                        <Dropdown
                          trigger={['click']}
                          placement="bottomRight"
                          menu={{
                            items: menuItems,
                            onClick: info => {
                              info.domEvent.stopPropagation();
                              if (info.key === 'about' && onViewAbout) {
                                onViewAbout(project);
                                return;
                              }
                              if (info.key === 'edit' && canEditProject && !isArchived) {
                                setEditingProjectId(project.id);
                                return;
                              }
                              if (info.key === 'archive' && canArchiveProject && !isArchived) {
                                confirmArchiveProject(project);
                                return;
                              }
                              if (info.key === 'unarchive' && canArchiveProject && isArchived) {
                                void restoreProject(project);
                                return;
                              }
                              onViewDetails(project);
                            },
                          }}
                        >
                          <Button
                            type="text"
                            icon={<MoreOutlined />}
                            onClick={event => event.stopPropagation()}
                            aria-label={t('admin.projects.actionsAria', { name: project.name })}
                            className="!h-11 !w-11 shrink-0 rounded-full !text-qa-secondary sm:!h-10 sm:!w-10"
                          />
                        </Dropdown>
                      </div>

                      <div className="flex-1 pb-3">
                        {cardText ? (
                          <Paragraph
                            ellipsis={{ rows: 2, tooltip: cardText }}
                            className="!mb-0 !mt-3 !text-sm !leading-6 !text-qa-secondary"
                          >
                            {cardText}
                          </Paragraph>
                        ) : null}
                      </div>

                      <div className="mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-qa-border pt-3 text-xs text-qa-secondary">
                        {cardDate ? (
                          <span
                            className="inline-flex items-center gap-1.5"
                            title={cardDate.title}
                          >
                            <CalendarOutlined className="text-qa-muted" />
                            <span>{cardDate.label}</span>
                          </span>
                        ) : null}
                        {/* El conteo sale del equipo de la organización, que Developer y Designer no consultan. */}
                        {!isCollaborator ? (
                          <span className="inline-flex items-center gap-1.5">
                            <TeamOutlined className="text-qa-muted" />
                            <span>{t('admin.projects.members', { count: projectAccessMemberCount })}</span>
                          </span>
                        ) : null}
                        {pendingCount > 0 ? (
                          // Zona táctil de 44 px sin agrandar el pie; no abre la tarjeta.
                          <button
                            type="button"
                            onClick={event => {
                              event.stopPropagation();
                              onOpenObservations?.(project.id, project.documentId);
                            }}
                            onKeyDown={event => event.stopPropagation()}
                            aria-label={t('observations.notifications.cardPillAria', { count: pendingCount })}
                            className="group -my-3 ml-auto inline-flex min-h-11 cursor-pointer items-center border-0 bg-transparent p-0 outline-none"
                          >
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-qa-border bg-qa-accent-soft px-2.5 py-1 font-semibold text-qa-primary group-hover:border-qa-primary group-focus-visible:ring-2 group-focus-visible:ring-qa-accent">
                              <CommentOutlined />
                              {t('observations.notifications.cardPill', { count: pendingCount })}
                            </span>
                          </button>
                        ) : null}
                      </div>
                    </Card>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <Card
            variant="borderless"
            className="qa-surface-card rounded-[28px]"
            styles={{ body: { padding: 32 } }}
          >
            {isProjectsLoading ? (
              <Skeleton active title paragraph={{ rows: 3 }} />
            ) : isArchivedFilter ? (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={
                  archivedProjectsCount === 0
                    ? ARCHIVE_COPY.emptyArchived
                    : t('admin.projects.emptyArchivedSearch')
                }
              />
            ) : projects.length === 0 ? (
              <BugitoEmpty
                pose="bienvenida"
                size={140}
                description={
                  <div className="space-y-1">
                    <div className="text-base font-semibold text-qa-text">
                      {t('admin.projects.emptyTitle')}
                    </div>
                    <div className="text-qa-secondary">
                      {!showEmptyCreateButton
                        ? t('admin.projects.emptyViewer')
                        : t('admin.projects.emptyOwner')}
                    </div>
                  </div>
                }
              >
              {showEmptyCreateButton ? (
                <Button
                  type="primary"
                  icon={<PlusOutlined />}
                  onClick={onOpenCreateModal}
                  disabled={!canCreateProjectsInUi}
                  className="rounded-2xl px-5 font-semibold"
                >
                  {t('admin.projects.createProject')}
                </Button>
              ) : null}
              </BugitoEmpty>
            ) : (
              <BugitoEmpty
                pose="explorando"
                description={t('admin.projects.emptyFilters')}
              >
              {showEmptyCreateButton ? (
                <Button
                  type="primary"
                  icon={<PlusOutlined />}
                  onClick={onOpenCreateModal}
                  disabled={!canCreateProjectsInUi}
                  className="rounded-2xl px-5 font-semibold"
                >
                  {t('admin.projects.createProject')}
                </Button>
              ) : null}
              </BugitoEmpty>
            )}
          </Card>
        )}

        {!isCollaborator ? (
          <PlanCenterSection
            variant="compact"
            title={t('admin.projects.planUsage')}
            planLabel={formatPlanLabel(activeOrganizationPlan)}
            metrics={planUsageMetrics}
            metricsLoading={isPlanUsageLoading}
            organizationName={activeOrganization?.name}
            contractedPlan={activeOrganizationPlan}
            effectivePlan={effectiveOrganizationPlan}
            billing={activeBillingState}
            showBillingBanner={false}
            aiUsage={projectQuota?.aiUsage}
            exportUsage={projectQuota?.exportUsage}
            onViewPlans={() => setIsUpgradeModalOpen(true)}
            onUpgradeAi={() => void handleUpgradeClick('project-management-ai-card')}
            onUpgradeExport={() => void handleUpgradeClick('project-management-export-card')}
            onRenewPlan={() => void handleUpgradeClick('project-management-billing-banner')}
          />
        ) : null}

        {showProjectUpgradeBox && !isCollaborator ? (
          <ProjectUpgradeBox
            organizationName={activeOrganization?.name}
            currentCount={upgradeCurrentCount}
            limit={projectLimitValue}
            onUpgradeClick={() => void handleUpgradeClick('project-management-upgrade-box')}
            onViewPlans={() => setIsUpgradeModalOpen(true)}
          />
        ) : null}

        {!isCollaborator ? (
          <UpgradeModal
            open={isUpgradeModalOpen}
            onClose={() => setIsUpgradeModalOpen(false)}
            organizationName={activeOrganization?.name}
            currentPlan={effectiveOrganizationPlan}
            title={t('admin.projects.compareTitle')}
            description={t('admin.projects.compareDescription')}
            onUpgradeGrowth={() => void handleUpgradeClick('project-management-upgrade-modal-growth')}
            onContactEnterprise={() => void handleEnterpriseClick()}
          />
        ) : null}
      </div>

      {editingProject ? (
        <Suspense fallback={null}>
          <ProjectEditModal
            project={editingProject}
            open
            onClose={() => setEditingProjectId(null)}
          />
        </Suspense>
      ) : null}

      {!isCollaborator ? (
        <OrganizationTeamModal
          open={isTeamModalOpen}
          onCancel={() => setIsTeamModalOpen(false)}
          projects={allProjects}
        />
      ) : null}

      <Modal
        open={isEditOrganizationModalOpen}
        title={t('admin.projects.editOrganization')}
        onOk={handleSaveOrganizationName}
        onCancel={() => setIsEditOrganizationModalOpen(false)}
        okText={t('admin.projects.saveChanges')}
        cancelText={t('common.cancel')}
        confirmLoading={renameOrganizationMutation.isPending}
        destroyOnHidden
      >
        <Form form={organizationForm} layout="vertical" className="mt-4">
          <Form.Item
            name="name"
            label={t('admin.projects.orgNameLabel')}
            rules={[{ required: true, message: t('admin.projects.orgNameRequired') }]}
          >
            <Input size="large" placeholder={t('admin.projects.orgNamePlaceholder')} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
