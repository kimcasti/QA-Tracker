import VoiceTextArea from './VoiceTextArea';
import { useEffect, useMemo, useState } from 'react';
import { HttpStatusCode } from 'axios';
import { Alert, Button, Col, DatePicker, Form, Input, Modal, Row, Select, message } from 'antd';
import { useQueryClient } from '@tanstack/react-query';
import dayjs, { type Dayjs } from 'dayjs';
import { toApiError } from '../config/http';
import { UpgradeModal } from '../modules/plans/components/UpgradeModal';
import { startUpgradeRequestFlow } from '../modules/plans/services/billingService';
import { ProjectUpgradeBox } from '../modules/projects/components/ProjectUpgradeBox';
import { useProjects } from '../modules/projects/hooks/useProjects';
import {
  PROJECT_CREATION_ROLE_MESSAGE,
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

export default function CreateProjectModal({ open, onCancel }: CreateProjectModalProps) {
  const { data: allProjects = [], save: saveProject, isSaving } = useProjects();
  // Los archivados liberan su cupo: no cuentan para el límite del plan (su clave, en cambio, sigue ocupada).
  const projects = useMemo(() => getActiveProjects(allProjects), [allProjects]);
  const queryClient = useQueryClient();
  const {
    activeMembership,
    canCreateProjectsByRole,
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

  const activeOrganizationName = activeMembership?.organization?.name || 'tu organización';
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
  const showUpgradeBox =
    canCreateProjectsByRole &&
    limitReached &&
    projectLimit !== null;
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
  const creationBlockedMessage = !canCreateProjectsByRole
    ? PROJECT_CREATION_ROLE_MESSAGE
    : showUpgradeBox
      ? wasDowngradedToStarter
        ? 'Tu organización volvió a Starter. Tus datos siguen seguros, pero para seguir creando proyectos sin interrupciones necesitas reactivar Growth.'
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
      form.resetFields();
    }
  }, [form, open]);

  const handleClose = () => {
    setServerProjectLimitReached(false);
    setIsUpgradeModalOpen(false);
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
        error instanceof Error ? error.message : 'No pudimos iniciar la solicitud de upgrade.',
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
        error instanceof Error ? error.message : 'No pudimos iniciar la solicitud de upgrade.',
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
        creationBlockedMessage || 'No tienes permisos para crear proyectos en esta organización.',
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
      await saveProject(newProject);
      message.success('Proyecto creado con exito');
      handleClose();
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
          getProjectLimitReachedMessage({
            organizationName: activeOrganizationName,
            currentCount: upgradeCurrentCount,
            limit: projectLimit,
            upgradePriceMonthlyUsd,
          }),
        );
        return;
      }

      message.error(apiError.message || 'Error al crear el proyecto');
    }
  };

  return (
    <Modal
      open={open}
      title="Crear nuevo proyecto"
      onCancel={handleClose}
      footer={null}
      destroyOnHidden
      width={720}
    >
      <div className="pb-2 text-slate-500">
        Registra un nuevo proyecto QA dentro de tu organización actual.
      </div>

      {!canCreateProjectsInUi ? (
        <div className="mt-6 space-y-4">
          <Alert
            type={showUpgradeBox ? 'warning' : 'info'}
            showIcon
            className="rounded-2xl"
            title={
              showUpgradeBox
                ? wasDowngradedToStarter
                  ? 'Tu plan volvió a Starter'
                  : 'Límite del plan Starter alcanzado'
                : 'No tienes permisos para crear proyectos'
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
              Cerrar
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
                label="Nombre del proyecto"
                rules={[{ required: true, message: 'Ingresa el nombre del proyecto' }]}
              >
                <Input size="large" placeholder="Ej. Nexus Core Platform" />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item
            name="description"
            label="Descripción"
            rules={[{ required: true, message: 'Ingresa una descripción breve' }]}
          >
            <VoiceTextArea voiceSessionKey={String(open)}
              rows={4}
              placeholder="Describe el alcance, objetivos y el contexto del proyecto."
            />
          </Form.Item>

          <Row gutter={16}>
            <Col xs={24} md={12}>
              <Form.Item
                name="version"
                label="Versión del sistema"
                rules={[{ required: true, message: 'Ingresa la versión' }]}
              >
                <Input size="large" placeholder="v2.4.0" />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="status" label="Estado inicial">
                <Select
                  size="large"
                  options={[
                    { label: 'Activo', value: ProjectStatus.ACTIVE },
                    { label: 'Pausado', value: ProjectStatus.PAUSED },
                    { label: 'Completado', value: ProjectStatus.COMPLETED },
                  ]}
                />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col xs={24} sm={12}>
              <Form.Item
                name="applicationCreatedAt"
                label="Inicio de desarrollo"
                extra="Opcional. Es la fecha en que empezó el desarrollo de la aplicación que vas a probar."
              >
                <DatePicker
                  size="large"
                  format="DD/MM/YYYY"
                  allowClear
                  className="w-full"
                  placeholder="Selecciona la fecha"
                  disabledDate={current => !!current && current.isAfter(dayjs(), 'day')}
                />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item name="teamMembers" label="Participantes base del proyecto">
            <ParticipantSelect
              members={participantDirectoryMembers}
              size="large"
              valueField="fullName"
              loading={isParticipantDirectoryLoading}
              placeholder="Selecciona participantes base del workspace"
            />
          </Form.Item>

          {participantDirectoryError ? (
            <Alert
              type="warning"
              showIcon
              className="mb-6 rounded-2xl"
              title="No se pudieron cargar los participantes del workspace"
              description="Cuando se recupere la lista podras seleccionarlos desde aqui."
            />
          ) : null}

          <div className="mt-8 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button
              onClick={handleClose}
              className="h-11 rounded-2xl border-slate-200 px-6 font-semibold"
            >
              Cancelar
            </Button>
            <Button
              type="primary"
              htmlType="submit"
              loading={isSaving}
              className="h-11 rounded-2xl px-6 font-semibold"
            >
              Crear proyecto
            </Button>
          </div>
        </Form>
      )}

      <UpgradeModal
        open={isUpgradeModalOpen}
        onClose={() => setIsUpgradeModalOpen(false)}
        organizationName={activeOrganizationName}
        currentPlan={activeOrganizationPlan}
        title="Compara planes antes de seguir creciendo"
        description="Revisa que desbloquea cada plan y elige la ruta que mejor acompana el momento actual de tu equipo QA."
        onUpgradeGrowth={() => void handleUpgradeClick()}
        onContactEnterprise={() => void handleEnterpriseClick()}
      />
    </Modal>
  );
}
