import VoiceTextArea from './VoiceTextArea';
import { useEffect, useMemo, useState } from 'react';
import { HttpStatusCode } from 'axios';
import { Alert, Button, Col, DatePicker, Form, Input, Modal, Row, Select, message } from 'antd';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import dayjs, { type Dayjs } from 'dayjs';
import { toApiError } from '../config/http';
import { datePattern } from '../i18n/format';
import { labelProjectStatus } from '../i18n/labels';
import { BugitoFigure } from './bugito/BugitoFigure';
import { UpgradeModal } from '../modules/plans/components/UpgradeModal';
import { startUpgradeRequestFlow } from '../modules/plans/services/billingService';
import { ProjectUpgradeBox } from '../modules/projects/components/ProjectUpgradeBox';
import { useProjects } from '../modules/projects/hooks/useProjects';
import {
  projectCreationRoleMessage,
  buildProjectUpgradeWhatsAppUrl,
  getEffectiveProjectCount,
  getProjectLimitReachedMessage,
  hasReachedProjectLimit,
  normalizeOrganizationPlan,
} from '../modules/projects/utils/projectUpgrade';
import { getActiveProjects } from '../modules/projects/utils/projectArchive';
import { useGrowthPricing } from '../modules/plans/hooks/useGrowthPricing';
import { ParticipantSelect } from '../modules/participant-directory/components/ParticipantSelect';
import { useParticipantDirectoryMembers } from '../modules/participant-directory/hooks/useParticipantDirectoryMembers';
import { useWorkspaceAccess } from '../modules/workspace/hooks/useWorkspaceAccess';
import {
  invalidateWorkspaceCache,
} from '../modules/workspace/services/workspaceService';
import { Project, ProjectStatus } from '../types';

interface CreateProjectModalProps {
  open: boolean;
  onCancel: () => void;
  /**
   * Abre el proyecto recién creado. `destination` es la pantalla a la que ir: Configuración
   * para quien puede usarla y, si no, «Acerca de» (Contexto).
   */
  onOpenCreatedProject?: (project: Project, destination: 'config' | 'about') => void | Promise<void>;
}

const PROJECT_KEY_FALLBACK_PREFIX = 'PROJ';

function buildProjectKeyPrefix(name: string) {
  const normalized = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .trim()
    .toUpperCase();

  if (!normalized) {
    return PROJECT_KEY_FALLBACK_PREFIX;
  }

  const words = normalized.split(/\s+/).filter(Boolean);

  if (words.length > 1) {
    return words
      .slice(0, 4)
      .map(word => word[0])
      .join('')
      .slice(0, 6);
  }

  return words[0].slice(0, 6) || PROJECT_KEY_FALLBACK_PREFIX;
}

function buildProjectKey(name: string, existingKeys: string[]) {
  const prefix = buildProjectKeyPrefix(name);
  const existing = new Set(existingKeys.map(key => key.toUpperCase()));

  let nextKey = '';

  do {
    const timeChunk = Date.now().toString(36).toUpperCase();
    const randomChunk = Math.random().toString(36).slice(2, 6).toUpperCase();
    nextKey = `${prefix}-${timeChunk}-${randomChunk}`;
  } while (existing.has(nextKey));

  return nextKey;
}

export default function CreateProjectModal({ open, onCancel, onOpenCreatedProject }: CreateProjectModalProps) {
  const { t } = useTranslation();
  const { data: allProjects = [], save: saveProject, isSaving } = useProjects();
  // Los archivados liberan su cupo: no cuentan para el límite del plan (su clave, en cambio, sigue ocupada).
  const projects = useMemo(() => getActiveProjects(allProjects), [allProjects]);
  const queryClient = useQueryClient();
  const {
    activeMembership,
    canCreateProjectsByRole,
    canAccessSettings,
    isCollaborator,
    projectQuota,
  } = useWorkspaceAccess();
  const {
    data: participantDirectoryMembers = [],
    isLoading: isParticipantDirectoryLoading,
    error: participantDirectoryError,
  } = useParticipantDirectoryMembers(open);
  const [form] = Form.useForm();
  const [serverProjectLimitReached, setServerProjectLimitReached] = useState(false);
  const [isUpgradeModalOpen, setIsUpgradeModalOpen] = useState(false);
  const [createdProject, setCreatedProject] = useState<Project | null>(null);
  const [isOpeningCreated, setIsOpeningCreated] = useState(false);

  const activeOrganizationName = activeMembership?.organization?.name || t('admin.createProject.orgFallback');
  const activeOrganizationPlan = normalizeOrganizationPlan(
    projectQuota?.plan || activeMembership?.organization?.plan,
  );
  const projectLimit = projectQuota?.limits?.projects ?? projectQuota?.limit ?? null;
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
  const limitReached =
    serverProjectLimitReached ||
    hasReachedProjectLimit({
      limit: projectLimit,
      currentCount: projectUsageCount,
      visibleProjectsCount: projects.length,
    });
  const quotaAllowsProjectCreation = projectQuota?.canCreate ?? canCreateProjectsByRole;
  const canCreateProjectsInUi = canCreateProjectsByRole && quotaAllowsProjectCreation && !limitReached;
  const isPlanLimitBlocked =
    canCreateProjectsByRole &&
    limitReached &&
    projectLimit !== null;
  // Contratar o mejorar el plan es cosa de Owner y QA Lead: el Designer solo ve el aviso del límite.
  const showUpgradeBox = isPlanLimitBlocked && !isCollaborator;
  const wasDowngradedToStarter = Boolean(projectQuota?.billing?.downgradedToStarter);
  const projectUpgradeUrl = buildProjectUpgradeWhatsAppUrl({
    organizationName: activeOrganizationName,
    currentCount: projectUsageCount,
    limit: projectLimit,
    upgradePriceMonthlyUsd,
  });
  const upgradeCurrentCount = Math.max(
    effectiveProjectCount,
    projectLimit ?? effectiveProjectCount,
  );
  const limitInfoMessage = () =>
    t('admin.projects.limitReachedInfo', { current: upgradeCurrentCount, limit: projectLimit });
  const creationBlockedMessage = !canCreateProjectsByRole
    ? projectCreationRoleMessage()
    : isPlanLimitBlocked && isCollaborator
      ? limitInfoMessage()
      : showUpgradeBox
      ? wasDowngradedToStarter
        ? t('admin.createProject.downgradedMessage')
        : getProjectLimitReachedMessage({
            organizationName: activeOrganizationName,
            currentCount: upgradeCurrentCount,
            limit: projectLimit,
            upgradePriceMonthlyUsd,
          })
      : null;

  useEffect(() => {
    if (!open) {
      setServerProjectLimitReached(false);
      setIsUpgradeModalOpen(false);
      setCreatedProject(null);
      setIsOpeningCreated(false);
      form.resetFields();
    }
  }, [form, open]);

  const handleClose = () => {
    setServerProjectLimitReached(false);
    setIsUpgradeModalOpen(false);
    setCreatedProject(null);
    setIsOpeningCreated(false);
    onCancel();
    form.resetFields();
  };

  const handleUpgradeClick = async () => {
    try {
      await startUpgradeRequestFlow({
        requestedPlan: 'growth',
        source: 'create-project-modal-limit',
        currentCount: upgradeCurrentCount,
        limitValue: projectLimit,
        contactUrl: projectUpgradeUrl,
      });
    } catch (error) {
      message.error(
        error instanceof Error ? error.message : t('admin.projects.upgradeStartFailed'),
      );
    }
  };

  const handleEnterpriseClick = async () => {
    try {
      await startUpgradeRequestFlow({
        requestedPlan: 'enterprise',
        source: 'create-project-modal-enterprise',
        currentCount: upgradeCurrentCount,
        limitValue: projectLimit,
        contactUrl: projectUpgradeUrl,
      });
    } catch (error) {
      message.error(
        error instanceof Error ? error.message : t('admin.projects.upgradeStartFailed'),
      );
    }
  };

  const handleCreateProject = async (values: {
    name: string;
    description: string;
    version: string;
    status: ProjectStatus;
    applicationCreatedAt?: Dayjs | null;
    teamMembers?: string[];
  }) => {
    if (!canCreateProjectsInUi) {
      message.warning(
        creationBlockedMessage || t('admin.createProject.noPermissionCreate'),
      );
      return;
    }

    const normalizedName = values.name.trim();
    const normalizedMembers = (values.teamMembers || [])
      .map(member => member.trim())
      .filter(Boolean);
    const projectKey = buildProjectKey(
      normalizedName,
      allProjects.map(project => project.id),
    );

    const newProject: Project = {
      id: projectKey,
      name: normalizedName,
      description: values.description.trim(),
      version: values.version.trim(),
      status: values.status,
      createdAt: dayjs().format('YYYY-MM-DD'),
      applicationCreatedAt: values.applicationCreatedAt
        ? values.applicationCreatedAt.format('YYYY-MM-DD')
        : '',
      teamMembers: normalizedMembers,
      icon: 'ProjectOutlined',
      purpose: '',
      coreRequirements: [],
      businessRules: '',
    };

    try {
      const saved = await saveProject(newProject);
      message.success(t('admin.createProject.createdOk'));
      // En vez de cerrar, se invita a preparar el proyecto (contexto, sprints y módulos).
      setCreatedProject(saved ?? newProject);
    } catch (error) {
      const apiError = toApiError(error);
      const blockedByStarterPlanLimit =
        apiError.status === HttpStatusCode.Forbidden &&
        canCreateProjectsByRole &&
        activeOrganizationPlan === 'starter' &&
        projectLimit !== null &&
        effectiveProjectCount >= projectLimit;

      if (blockedByStarterPlanLimit) {
        setServerProjectLimitReached(true);
        invalidateWorkspaceCache();
        void queryClient.invalidateQueries({ queryKey: ['workspace'] });
        void queryClient.invalidateQueries({ queryKey: ['projects'] });

        message.warning(
          isCollaborator
            ? limitInfoMessage()
            : getProjectLimitReachedMessage({
                organizationName: activeOrganizationName,
                currentCount: upgradeCurrentCount,
                limit: projectLimit,
                upgradePriceMonthlyUsd,
              }),
        );
        return;
      }

      message.error(apiError.message || t('admin.createProject.createFailed'));
    }
  };

  const handleOpenCreatedProject = async () => {
    if (!createdProject || !onOpenCreatedProject) return;
    setIsOpeningCreated(true);
    try {
      // La lista de proyectos se está refrescando: se espera para que la ruta nueva encuentre el proyecto.
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['projects'] }),
        queryClient.invalidateQueries({ queryKey: ['workspace'] }),
      ]);
      await onOpenCreatedProject(createdProject, canAccessSettings ? 'config' : 'about');
      handleClose();
    } catch {
      message.error(t('admin.createProject.openFailed'));
      setIsOpeningCreated(false);
    }
  };

  return (
    <Modal
      open={open}
      title={createdProject ? t('admin.createProject.createdTitle') : t('admin.createProject.title')}
      onCancel={handleClose}
      footer={null}
      destroyOnHidden
      width="min(720px, calc(100vw - 32px))"
    >
      {createdProject ? (
        <div className="flex flex-col items-center gap-4 pt-2 text-center sm:flex-row sm:text-left">
          <BugitoFigure pose="celebrando" size={150} className="shrink-0" />
          <div className="min-w-0 flex-1">
            <h3 className="m-0 text-lg font-bold text-qa-text">{t('admin.createProject.readyTitle', { name: createdProject.name })}</h3>
            <p className="m-0 mt-2 text-base text-qa-text">
              {t('admin.createProject.readyIntro')}
            </p>
            <ul className="m-0 mt-2 list-disc pl-5 text-left text-sm text-qa-text">
              <li>{t('admin.createProject.bulletContext')}</li>
              <li>{t('admin.createProject.bulletSprints')}</li>
              <li>{t('admin.createProject.bulletModules')}</li>
            </ul>
            <p className="m-0 mt-2 text-sm text-qa-secondary">
              {canAccessSettings
                ? t('admin.createProject.hintSettings')
                : t('admin.createProject.hintCollaborator')}
            </p>
            <div className="mt-5 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <Button onClick={handleClose} className="!h-11 rounded-2xl px-6 font-semibold">
                {t('admin.createProject.later')}
              </Button>
              {onOpenCreatedProject ? (
                <Button
                  type="primary"
                  loading={isOpeningCreated}
                  onClick={() => void handleOpenCreatedProject()}
                  className="!h-11 rounded-2xl px-6 font-semibold"
                >
                  {canAccessSettings ? t('admin.createProject.configure') : t('admin.createProject.completeContext')}
                </Button>
              ) : null}
            </div>
          </div>
        </div>
      ) : (
      <>
      <div className="pb-2 text-slate-500">
        {t('admin.createProject.subtitle')}
      </div>

      {!canCreateProjectsInUi ? (
        <div className="mt-6 space-y-4">
          <Alert
            type={isPlanLimitBlocked ? 'warning' : 'info'}
            showIcon
            className="rounded-2xl"
            title={
              showUpgradeBox
                ? wasDowngradedToStarter
                  ? t('admin.createProject.downgradedTitle')
                  : t('admin.createProject.limitTitle')
                : isPlanLimitBlocked
                  ? t('admin.createProject.limitTitle')
                  : t('admin.createProject.noPermissionTitle')
            }
            description={creationBlockedMessage || undefined}
          />

          {showUpgradeBox ? (
            <ProjectUpgradeBox
              organizationName={activeOrganizationName}
              currentCount={upgradeCurrentCount}
              limit={projectLimit}
              onUpgradeClick={handleUpgradeClick}
              onViewPlans={() => setIsUpgradeModalOpen(true)}
            />
          ) : null}

          <div className="mt-8 flex justify-end">
            <Button
              onClick={handleClose}
              className="h-11 rounded-2xl border-slate-200 px-6 font-semibold"
            >
              {t('admin.common.close')}
            </Button>
          </div>
        </div>
      ) : (
        <Form
          form={form}
          layout="vertical"
          onFinish={handleCreateProject}
          initialValues={{
            status: ProjectStatus.ACTIVE,
            version: 'v1.0.0',
            teamMembers: [],
          }}
          className="mt-6"
        >
          <Row gutter={16}>
            <Col xs={24}>
              <Form.Item
                name="name"
                label={t('admin.createProject.nameLabel')}
                rules={[{ required: true, message: t('admin.createProject.nameRequired') }]}
              >
                <Input size="large" placeholder={t('admin.createProject.namePlaceholder')} />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item
            name="description"
            label={t('admin.createProject.descriptionLabel')}
            rules={[{ required: true, message: t('admin.createProject.descriptionRequired') }]}
          >
            <VoiceTextArea voiceSessionKey={String(open)}
              rows={4}
              placeholder={t('admin.createProject.descriptionPlaceholder')}
            />
          </Form.Item>

          <Row gutter={16}>
            <Col xs={24} md={12}>
              <Form.Item
                name="version"
                label={t('admin.createProject.versionLabel')}
                rules={[{ required: true, message: t('admin.createProject.versionRequired') }]}
              >
                <Input size="large" placeholder="v2.4.0" />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="status" label={t('admin.createProject.statusLabel')}>
                <Select
                  size="large"
                  options={[
                    { label: labelProjectStatus(ProjectStatus.ACTIVE, t), value: ProjectStatus.ACTIVE },
                    { label: labelProjectStatus(ProjectStatus.PAUSED, t), value: ProjectStatus.PAUSED },
                    { label: labelProjectStatus(ProjectStatus.COMPLETED, t), value: ProjectStatus.COMPLETED },
                  ]}
                />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col xs={24} sm={12}>
              <Form.Item
                name="applicationCreatedAt"
                label={t('admin.createProject.devStartLabel')}
                extra={t('admin.createProject.devStartExtra')}
              >
                <DatePicker
                  size="large"
                  format={datePattern('short')}
                  allowClear
                  className="w-full"
                  placeholder={t('admin.createProject.devStartPlaceholder')}
                  disabledDate={current => !!current && current.isAfter(dayjs(), 'day')}
                />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item name="teamMembers" label={t('admin.createProject.participantsLabel')}>
            <ParticipantSelect
              members={participantDirectoryMembers}
              size="large"
              valueField="fullName"
              loading={isParticipantDirectoryLoading}
              placeholder={t('admin.createProject.participantsPlaceholder')}
            />
          </Form.Item>

          {participantDirectoryError ? (
            <Alert
              type="warning"
              showIcon
              className="mb-6 rounded-2xl"
              title={t('admin.createProject.participantsErrorTitle')}
              description={t('admin.createProject.participantsErrorBody')}
            />
          ) : null}

          <div className="mt-8 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button
              onClick={handleClose}
              className="h-11 rounded-2xl border-slate-200 px-6 font-semibold"
            >
              {t('common.cancel')}
            </Button>
            <Button
              type="primary"
              htmlType="submit"
              loading={isSaving}
              className="h-11 rounded-2xl px-6 font-semibold"
            >
              {t('admin.createProject.submit')}
            </Button>
          </div>
        </Form>
      )}
      </>
      )}

      <UpgradeModal
        open={isUpgradeModalOpen}
        onClose={() => setIsUpgradeModalOpen(false)}
        organizationName={activeOrganizationName}
        currentPlan={activeOrganizationPlan}
        title={t('admin.createProject.compareTitle')}
        description={t('admin.createProject.compareDescription')}
        onUpgradeGrowth={() => void handleUpgradeClick()}
        onContactEnterprise={() => void handleEnterpriseClick()}
      />
    </Modal>
  );
}
