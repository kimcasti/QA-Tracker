import {
  Alert,
  Button,
  Card,
  Empty,
  Form,
  Input,
  Modal,
  Popconfirm,
  Select,
  Space,
  Table,
  Tag,
  Typography,
  message,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  EditOutlined,
  MailOutlined,
  ReloadOutlined,
  StopOutlined,
  TeamOutlined,
  UserSwitchOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { BugitoFigure } from '../../../components/bugito/BugitoFigure';
import { toApiError } from '../../../config/http';
import { UpgradeModal } from '../../plans/components/UpgradeModal';
import { startUpgradeRequestFlow } from '../../plans/services/billingService';
import {
  buildProjectUpgradeWhatsAppUrl,
  normalizeOrganizationPlan,
} from '../../projects/utils/projectUpgrade';
import { useGrowthPricing } from '../../plans/hooks/useGrowthPricing';
import { invalidateWorkspaceCache } from '../../workspace/services/workspaceService';
import { useWorkspaceAccess } from '../../workspace/hooks/useWorkspaceAccess';
import { qaPalette, softSurface } from '../../../theme/palette';
import type { Project } from '../../../types';
import { isProjectArchived } from '../../projects/utils/projectArchive';
import { useOrganizationTeam } from '../hooks/useOrganizationTeam';
import type {
  InvitationStatus,
  MemberStatus,
  OrganizationTeamInvitation,
  OrganizationTeamMember,
  OrganizationTeamRole,
  OrganizationTeamRoleCode,
} from '../types/model';
import { computeTeamCapacity } from '../utils/teamCapacity';
import {
  ALL_PROJECTS_ACCESS_NOTE,
  ASSIGNED_PROJECTS_NOTE,
  getRoleDescription,
  roleRequiresProjectAssignment,
} from '../utils/teamRoles';

const { Paragraph, Text, Title } = Typography;

function formatPlanLabel(plan: 'starter' | 'growth' | 'enterprise') {
  if (plan === 'growth') return 'Growth';
  if (plan === 'enterprise') return 'Enterprise';
  return 'Starter';
}

interface OrganizationTeamModalProps {
  open: boolean;
  onCancel: () => void;
  projects: Project[];
}

const ROLE_META: Record<OrganizationTeamRoleCode, { label: string; color: string }> = {
  owner: { label: 'Owner', color: qaPalette.primary },
  'qa-lead': { label: 'QA Lead', color: qaPalette.accent },
  'qa-engineer': { label: 'QA Engineer', color: qaPalette.functionalityStatus.completed },
  viewer: { label: 'Viewer', color: qaPalette.secondary },
  manager: { label: 'Manager', color: qaPalette.textMuted },
  developer: { label: 'Developer', color: qaPalette.functionalityStatus.postMvp },
  designer: { label: 'Designer', color: qaPalette.functionalityStatus.backlog },
};

const MEMBER_STATUS_META: Record<MemberStatus, { label: string; color: string }> = {
  active: { label: 'Activo', color: qaPalette.functionalityStatus.completed },
  inactive: { label: 'Desactivado', color: qaPalette.functionalityStatus.failed },
};

const INVITATION_STATUS_META: Record<InvitationStatus, { label: string; color: string }> = {
  pending: { label: 'Pendiente', color: qaPalette.functionalityStatus.inProgress },
  accepted: { label: 'Aceptada', color: qaPalette.functionalityStatus.completed },
  expired: { label: 'Expirada', color: qaPalette.functionalityStatus.failed },
  cancelled: { label: 'Cancelada', color: qaPalette.secondary },
};

function RoleTag({ role }: { role: OrganizationTeamRole | null }) {
  if (!role) {
    return <Text type="secondary">Sin rol</Text>;
  }

  const roleMeta = ROLE_META[role.code] || {
    label: role.name,
    color: qaPalette.secondary,
  };

  return (
    <Tag
      variant="filled"
      className="m-0 rounded-full px-3 py-1 font-semibold"
      style={{
        color: roleMeta.color,
        backgroundColor: softSurface(roleMeta.color),
      }}
    >
      {roleMeta.label}
    </Tag>
  );
}

function StatusTag({
  status,
  meta,
}: {
  status: InvitationStatus | MemberStatus;
  meta: { label: string; color: string };
}) {
  return (
    <Tag
      variant="filled"
      className="m-0 rounded-full px-3 py-1 font-semibold"
      style={{
        color: meta.color,
        backgroundColor: softSurface(meta.color),
      }}
    >
      {meta.label}
    </Tag>
  );
}

export function OrganizationTeamModal({
  open,
  onCancel,
  projects,
}: OrganizationTeamModalProps) {
  const [form] = Form.useForm<{
    email: string;
    roleDocumentId: string;
    workspaceProjectDocumentIds?: string[];
  }>();
  const [projectAccessForm] = Form.useForm<{
    workspaceProjectDocumentIds: string[];
  }>();
  const [editingProjectsMember, setEditingProjectsMember] = useState<OrganizationTeamMember | null>(
    null,
  );
  const queryClient = useQueryClient();
  const { activeMembership, projectQuota } = useWorkspaceAccess();
  const [isUpgradeModalOpen, setIsUpgradeModalOpen] = useState(false);
  const {
    data,
    error,
    isLoading,
    isFetching,
    refetch,
    inviteMember,
    updateMemberRole,
    updateMemberProjects,
    deactivateMember,
    reactivateMember,
    resendInvitation,
    cancelInvitation,
    isInviting,
    isUpdatingRole,
    isUpdatingProjects,
    isDeactivatingMember,
    isReactivatingMember,
    isResendingInvitation,
    isCancellingInvitation,
  } = useOrganizationTeam(open);

  const canManage = data?.canManage ?? false;
  const isOwner = data?.currentMembership.roleCode === 'owner';
  const canManageOrganizationAccess = canManage && isOwner;
  const availableRoles = data?.availableRoles ?? [];
  const activeOrganization = activeMembership?.organization;
  const effectivePlan = normalizeOrganizationPlan(
    projectQuota?.effectivePlan || projectQuota?.plan || activeOrganization?.plan,
  );
  const teamCapacity = useMemo(
    () =>
      computeTeamCapacity({
        activeMembers: (data?.members ?? []).filter(member => member.status === 'active').length,
        pendingInvitations: (data?.invitations ?? []).filter(
          invitation => invitation.status === 'pending',
        ).length,
        limit: projectQuota?.limits?.users,
        plan: effectivePlan,
      }),
    [data?.invitations, data?.members, effectivePlan, projectQuota?.limits?.users],
  );
  const { usd: upgradePriceMonthlyUsd } = useGrowthPricing();
  const buildContactUrl = (requestedPlan: 'growth' | 'enterprise') =>
    buildProjectUpgradeWhatsAppUrl({
      organizationName: activeOrganization?.name,
      currentCount: teamCapacity.occupied,
      limit: teamCapacity.limit ?? teamCapacity.occupied,
      upgradePriceMonthlyUsd,
      messageVariant: 'user-capacity',
      currentPlan: effectivePlan,
      requestedPlan,
    });

  const handleUpgradeRequest = async (requestedPlan: 'growth' | 'enterprise') => {
    try {
      await startUpgradeRequestFlow({
        requestedPlan,
        source: `organization-team-users-${requestedPlan}`,
        currentCount: teamCapacity.occupied,
        limitValue: teamCapacity.limit,
        contactUrl: buildContactUrl(requestedPlan),
      });
    } catch (upgradeError) {
      message.error(toApiError(upgradeError).message);
    }
  };

  // Tras un rechazo del servidor se vuelve a leer el equipo (y la cuota) para que
  // la lista y el aviso de equipo completo reflejen lo que la API cuenta.
  const refreshTeamAfterFailure = () => {
    invalidateWorkspaceCache();
    void queryClient.invalidateQueries({ queryKey: ['workspace'] });
    void refetch();
  };
  const selectedRoleDocumentId = Form.useWatch('roleDocumentId', form);
  const primaryInviteRole =
    availableRoles.find(role => role.code === 'qa-engineer')?.documentId ||
    availableRoles[0]?.documentId;
  const selectedRole =
    availableRoles.find(role => role.documentId === selectedRoleDocumentId) || null;
  const requiresProjectAssignment = roleRequiresProjectAssignment(selectedRole?.code);
  // Developer y Designer explican qué pueden hacer al elegirlos (no piden proyectos).
  const selectedRoleDescription = getRoleDescription(selectedRole?.code);
  const buildProjectOption = (project: Project) => {
    const label = project.version?.trim() ? `${project.name} - ${project.version}` : project.name;
    return {
      label: isProjectArchived(project) ? `${label} (archivado)` : label,
      value: String(project.documentId),
    };
  };
  // Acceso nuevo (invitaciones): los proyectos archivados no se ofrecen.
  const projectOptions = projects
    .filter(project => project.documentId && !isProjectArchived(project))
    .map(buildProjectOption);
  // Al editar a un miembro se conservan los archivados que ya tenía asignados, para no perderlos al guardar.
  const assignedProjectIds = new Set(editingProjectsMember?.workspaceProjectDocumentIds || []);
  const editProjectOptions = projects
    .filter(
      project =>
        project.documentId &&
        (!isProjectArchived(project) || assignedProjectIds.has(String(project.documentId))),
    )
    .map(buildProjectOption);

  useEffect(() => {
    if (!open || !primaryInviteRole) return;
    form.setFieldsValue({
      roleDocumentId: form.getFieldValue('roleDocumentId') || primaryInviteRole,
      workspaceProjectDocumentIds: form.getFieldValue('workspaceProjectDocumentIds'),
    });
  }, [form, open, primaryInviteRole]);

  useEffect(() => {
    if (requiresProjectAssignment) return;
    const selectedProjectIds = form.getFieldValue('workspaceProjectDocumentIds');
    if (!selectedProjectIds?.length) return;
    form.setFieldValue('workspaceProjectDocumentIds', undefined);
  }, [form, requiresProjectAssignment]);

  useEffect(() => {
    if (open) return;
    setEditingProjectsMember(null);
    projectAccessForm.resetFields();
  }, [open, projectAccessForm]);

  const handleInvite = async (values: {
    email: string;
    roleDocumentId: string;
    workspaceProjectDocumentIds?: string[];
  }) => {
    try {
      await inviteMember({
        email: values.email.trim().toLowerCase(),
        roleDocumentId: values.roleDocumentId,
        workspaceProjectDocumentIds: values.workspaceProjectDocumentIds?.length
          ? values.workspaceProjectDocumentIds
          : undefined,
      });
      message.success('Invitación creada');
      form.setFieldsValue({
        email: '',
        workspaceProjectDocumentIds: requiresProjectAssignment
          ? values.workspaceProjectDocumentIds
          : undefined,
      });
    } catch (inviteError) {
      // El formulario conserva lo escrito: solo se avisa y se refresca la lista.
      message.error(toApiError(inviteError).message);
      refreshTeamAfterFailure();
    }
  };

  const handleRoleChange = async (member: OrganizationTeamMember, roleDocumentId: string) => {
    try {
      await updateMemberRole({
        membershipDocumentId: member.documentId,
        roleDocumentId,
      });
      message.success(`Rol actualizado para ${member.name}`);
    } catch (updateError) {
      message.error(toApiError(updateError).message);
    }
  };

  const openProjectAccessEditor = (member: OrganizationTeamMember) => {
    projectAccessForm.setFieldsValue({
      workspaceProjectDocumentIds: member.workspaceProjectDocumentIds || [],
    });
    setEditingProjectsMember(member);
  };

  const handleProjectAccessSave = async (values: {
    workspaceProjectDocumentIds: string[];
  }) => {
    if (!editingProjectsMember) {
      return;
    }

    try {
      await updateMemberProjects({
        membershipDocumentId: editingProjectsMember.documentId,
        workspaceProjectDocumentIds: values.workspaceProjectDocumentIds,
      });
      message.success(`Acceso por proyectos actualizado para ${editingProjectsMember.name}`);
      setEditingProjectsMember(null);
      projectAccessForm.resetFields();
    } catch (updateError) {
      message.error(toApiError(updateError).message);
    }
  };

  const handleDeactivate = async (member: OrganizationTeamMember) => {
    try {
      await deactivateMember(member.documentId);
      message.success(`Acceso desactivado para ${member.name}`);
    } catch (deactivateError) {
      message.error(toApiError(deactivateError).message);
    }
  };

  const handleReactivate = async (member: OrganizationTeamMember) => {
    try {
      await reactivateMember(member.documentId);
      message.success(`Acceso reactivado para ${member.name}`);
    } catch (reactivateError) {
      message.error(toApiError(reactivateError).message);
    }
  };

  const handleResend = async (invitation: OrganizationTeamInvitation) => {
    try {
      await resendInvitation(invitation.documentId);
      message.success(`Invitación reenviada a ${invitation.email}`);
    } catch (resendError) {
      message.error(toApiError(resendError).message);
      refreshTeamAfterFailure();
    }
  };

  const handleCancelInvitation = async (invitation: OrganizationTeamInvitation) => {
    try {
      await cancelInvitation(invitation.documentId);
      message.success(`Invitación cancelada para ${invitation.email}`);
    } catch (cancelError) {
      message.error(toApiError(cancelError).message);
    }
  };

  const canEditProjectAssignments = (member: OrganizationTeamMember) =>
    canManageOrganizationAccess &&
    member.status === 'active' &&
    (member.role?.code === 'manager' || member.role?.code === 'viewer');

  const memberColumns: ColumnsType<OrganizationTeamMember> = [
    {
      title: 'Nombre',
      dataIndex: 'name',
      key: 'name',
      render: (_, member) => (
        <div className="flex flex-col">
          <Text strong>{member.name}</Text>
          {member.isCurrentUser ? (
            <Text type="secondary" className="text-xs">
              Tu usuario actual
            </Text>
          ) : null}
        </div>
      ),
    },
    {
      title: 'Correo',
      dataIndex: 'email',
      key: 'email',
      render: value => value || <Text type="secondary">Sin correo</Text>,
    },
    {
      title: 'Rol',
      key: 'role',
      render: (_, member) =>
        canManageOrganizationAccess &&
        member.status === 'active' &&
        member.role?.code !== 'manager' &&
        member.role?.code !== 'viewer' ? (
          <div className="flex min-w-[180px] max-w-[280px] flex-col gap-1">
            <Select
              value={member.role?.documentId}
              options={availableRoles
                .filter(role => role.code !== 'manager' && role.code !== 'viewer')
                .map(role => ({
                label: role.name,
                value: role.documentId,
                code: role.code,
              }))}
              // Al elegir Developer o Designer, la lista explica qué puede hacer cada uno.
              optionRender={option => {
                const description = getRoleDescription((option.data as { code?: string }).code);
                return description ? (
                  <div className="whitespace-normal py-1">
                    <div className="font-medium">{option.label}</div>
                    <div className="text-xs leading-4 text-qa-secondary">{description}</div>
                  </div>
                ) : option.label;
              }}
              popupMatchSelectWidth={false}
              styles={{ popup: { root: { maxWidth: 'min(360px, 90vw)' } } }}
              onChange={value => handleRoleChange(member, value)}
              disabled={isUpdatingRole}
              className="min-w-[180px]"
            />
            {getRoleDescription(member.role?.code) ? (
              <Text type="secondary" className="text-xs leading-4">
                {getRoleDescription(member.role?.code)}
              </Text>
            ) : null}
          </div>
        ) : (
          <RoleTag role={member.role} />
        ),
    },
    {
      title: 'Proyecto(s)',
      key: 'assignedProjects',
      render: (_, member) =>
        member.role?.code === 'manager' || member.role?.code === 'viewer' ? (
          member.assignedProjects?.length ? (
            <Space size={[6, 6]} wrap>
              {member.assignedProjects.map(project => (
                <Tag key={project.documentId} className="m-0 rounded-full px-3 py-1">
                  {project.name}
                </Tag>
              ))}
            </Space>
          ) : (
            <Text type="secondary">Sin proyectos asignados</Text>
          )
        ) : (
          <Text type="secondary">No aplica</Text>
        ),
    },
    {
      title: 'Estado',
      key: 'status',
      render: (_, member) => (
        <StatusTag status={member.status} meta={MEMBER_STATUS_META[member.status]} />
      ),
    },
    {
      title: 'Acciones',
      key: 'actions',
      align: 'right',
      render: (_, member) => {
        if (member.isCurrentUser) {
          return <Text type="secondary">Sin acciones</Text>;
        }

        if (member.status === 'inactive') {
          if (!canManage) {
            return <Text type="secondary">Sin acciones</Text>;
          }

          return (
            <Popconfirm
              title="Reactivar acceso"
              description={`Se restaurara el acceso de ${member.name}.`}
              okText="Reactivar"
              cancelText="Cancelar"
              onConfirm={() => handleReactivate(member)}
            >
              <Button type="text" icon={<ReloadOutlined />} loading={isReactivatingMember}>
                Reactivar acceso
              </Button>
            </Popconfirm>
          );
        }

        if (!canManageOrganizationAccess) {
          return <Text type="secondary">Solo Owner</Text>;
        }

        return (
          <Space size="small" wrap className="justify-end">
            {canEditProjectAssignments(member) ? (
              <Button type="text" icon={<EditOutlined />} onClick={() => openProjectAccessEditor(member)}>
                Editar proyectos
              </Button>
            ) : null}
            <Popconfirm
              title="Desactivar acceso"
              description={`Se revocara el acceso actual de ${member.name}.`}
              okText="Desactivar"
              cancelText="Cancelar"
              onConfirm={() => handleDeactivate(member)}
            >
              <Button danger type="text" icon={<StopOutlined />} loading={isDeactivatingMember}>
                Desactivar acceso
              </Button>
            </Popconfirm>
          </Space>
        );
      },
    },
  ];

  const invitationColumns: ColumnsType<OrganizationTeamInvitation> = [
    {
      title: 'Correo',
      dataIndex: 'email',
      key: 'email',
    },
    {
      title: 'Rol',
      key: 'role',
      render: (_, invitation) => <RoleTag role={invitation.role} />,
    },
    {
      title: 'Proyecto(s)',
      key: 'workspaceName',
      render: (_, invitation) =>
        invitation.workspaceName || invitation.workspaceProjectDocumentIds?.length ? (
          <Text>
            {invitation.workspaceName ||
              `${invitation.workspaceProjectDocumentIds?.length || 0} proyectos asignados`}
          </Text>
        ) : (
          <Text type="secondary">Sin restriccion</Text>
        ),
    },
    {
      title: 'Fecha',
      dataIndex: 'invitedAt',
      key: 'invitedAt',
      render: value => dayjs(value).format('DD/MM/YYYY HH:mm'),
    },
    {
      title: 'Estado',
      key: 'status',
      render: (_, invitation) => (
        <StatusTag status={invitation.status} meta={INVITATION_STATUS_META[invitation.status]} />
      ),
    },
    {
      title: 'Acciones',
      key: 'actions',
      align: 'right',
      render: (_, invitation) => {
        // Una invitación cancelada ya no admite acciones.
        if (invitation.status === 'cancelled') {
          return <Text type="secondary">Sin mas acciones</Text>;
        }

        return (
          <Space size="small">
            <Text type="secondary">Enlace seguro solo por correo</Text>
            {!canManage ? <Text type="secondary">Sin mas acciones</Text> : null}
            {canManage ? (
              <Button
                type="text"
                icon={<ReloadOutlined />}
                onClick={() => handleResend(invitation)}
                loading={isResendingInvitation}
              >
                Reenviar
              </Button>
            ) : null}
            {canManage ? (
              <Popconfirm
                title="Cancelar invitacion"
                description={`Se cancelara la invitacion para ${invitation.email}.`}
                okText="Cancelar invitacion"
                cancelText="Volver"
                onConfirm={() => handleCancelInvitation(invitation)}
              >
                <Button danger type="text" icon={<StopOutlined />} loading={isCancellingInvitation}>
                  Cancelar
                </Button>
              </Popconfirm>
            ) : null}
          </Space>
        );
      },
    },
  ];

  return (
    <>
    <Modal
      open={open}
      onCancel={onCancel}
      footer={null}
      width={1120}
      destroyOnHidden
      title={
        <div className="flex items-center gap-3">
          <div
            className="flex h-11 w-11 items-center justify-center rounded-2xl"
            style={{ backgroundColor: softSurface(qaPalette.primary) }}
          >
            <TeamOutlined style={{ color: qaPalette.primary }} />
          </div>
          <div>
            <Title level={4} className="!mb-0">
              Crear equipo de trabajo
            </Title>
            <Text type="secondary">{data?.organization.name || 'Organización actual'}</Text>
          </div>
        </div>
      }
    >
      <div className="mt-6 flex flex-col gap-5">
        {error ? (
          <Alert
            type="error"
            showIcon
            title="No se pudo cargar el equipo"
            description={toApiError(error).message}
          />
        ) : null}

        <Card
          variant="borderless"
          className="rounded-[24px]"
          loading={isLoading}
          styles={{ body: { padding: 24 } }}
        >
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="max-w-2xl">
              <Title level={5} className="!mb-1">
                Equipo de la organización
              </Title>
              <Paragraph className="!mb-0 text-slate-500">
                Gestiona miembros activos e invitaciones pendientes sin salir de la escena principal
                del workspace.
              </Paragraph>
            </div>

            <Tag
              variant="filled"
              className="w-fit rounded-full px-3 py-1 font-semibold"
              style={{
                color: canManage ? qaPalette.functionalityStatus.completed : qaPalette.secondary,
                backgroundColor: softSurface(
                  canManage ? qaPalette.functionalityStatus.completed : qaPalette.secondary,
                ),
              }}
            >
              {isOwner ? 'Owner' : canManage ? 'QA Lead' : 'Solo lectura'}
            </Tag>
          </div>

          {!canManage ? (
            <Alert
              className="mt-5"
              type="info"
              showIcon
              title="Solo Owner y QA Lead pueden gestionar miembros e invitaciones."
            />
          ) : !canManageOrganizationAccess ? (
            <Alert
              className="mt-5"
              type="info"
              showIcon
              title="Solo el Owner puede invitar, cambiar roles y desactivar accesos."
            />
          ) : teamCapacity.isFull ? (
            <div className="mt-5 flex flex-col items-center gap-4 rounded-[20px] border border-qa-border bg-qa-accent-soft p-5 text-center sm:flex-row sm:text-left">
              <BugitoFigure pose="sorpresa" size={110} className="shrink-0" />
              <div className="min-w-0 flex-1">
                <Title level={5} className="!mb-1 !text-qa-text">
                  Tu equipo está completo
                </Title>
                <Paragraph className="!mb-0 text-qa-secondary">
                  {`Usas ${teamCapacity.occupied} de ${teamCapacity.limit} usuarios del plan ${formatPlanLabel(effectivePlan)}, contando las invitaciones pendientes. Amplía el plan o libera un lugar desactivando un acceso o cancelando una invitación.`}
                </Paragraph>
              </div>
              <Button
                type="primary"
                size="large"
                className="w-full min-h-11 sm:w-auto"
                onClick={() => setIsUpgradeModalOpen(true)}
              >
                Ver planes
              </Button>
            </div>
          ) : (
            <Card size="small" className="mt-5 rounded-[20px]" styles={{ body: { padding: 20 } }}>
              <div className="mb-4 flex items-center gap-3">
                <MailOutlined style={{ color: qaPalette.primary }} />
                  <div>
                    <Text strong>Invitar miembro</Text>
                    <div></div>
                  </div>
                </div>

              <Alert
                className="mb-4"
                type={requiresProjectAssignment ? 'warning' : 'info'}
                showIcon
                title={requiresProjectAssignment ? ASSIGNED_PROJECTS_NOTE : ALL_PROJECTS_ACCESS_NOTE}
                description={selectedRoleDescription ?? undefined}
              />

              <Form
                form={form}
                layout="vertical"
                onFinish={handleInvite}
                initialValues={{ roleDocumentId: primaryInviteRole }}
              >
                <div
                  className={`grid gap-4 lg:items-start ${
                    requiresProjectAssignment
                      ? 'lg:grid-cols-[minmax(0,1.1fr)_220px_minmax(0,1fr)_132px]'
                      : 'lg:grid-cols-[minmax(0,1.4fr)_220px_132px]'
                  }`}
                >
                  <Form.Item
                    name="email"
                    label="Correo"
                    rules={[
                      { required: true, message: 'Ingresa un correo.' },
                      { type: 'email', message: 'Ingresa un correo válido.' },
                    ]}
                    className="mb-0"
                  >
                    <Input size="large" placeholder="equipo@empresa.com" />
                  </Form.Item>

                  <Form.Item
                    name="roleDocumentId"
                    label="Rol"
                    rules={[{ required: true, message: 'Selecciona un rol.' }]}
                    className="mb-0"
                  >
                    <Select
                      size="large"
                      options={availableRoles.map(role => ({
                        label: role.name,
                        value: role.documentId,
                      }))}
                    />
                  </Form.Item>

                  {requiresProjectAssignment ? (
                    <Form.Item
                      name="workspaceProjectDocumentIds"
                      label="Proyectos asignados"
                      rules={[
                        {
                          required: true,
                          message: 'Selecciona al menos un proyecto para este perfil.',
                        },
                      ]}
                      className="mb-0"
                    >
                      <Select
                        mode="multiple"
                        size="large"
                        placeholder="Selecciona uno o varios proyectos"
                        options={projectOptions}
                        disabled={projectOptions.length === 0}
                      />
                    </Form.Item>
                  ) : null}

                  <Form.Item
                    label={<span className="opacity-0 select-none">Accion</span>}
                    className="mb-0"
                  >
                    <Button
                      type="primary"
                      size="large"
                      htmlType="submit"
                      icon={<UserSwitchOutlined />}
                      loading={isInviting}
                      disabled={requiresProjectAssignment && projectOptions.length === 0}
                      className="h-10 w-full rounded-2xl"
                    >
                      Invitar
                    </Button>
                  </Form.Item>
                </div>
              </Form>

              {requiresProjectAssignment && projectOptions.length === 0 ? (
                <Alert
                  className="mt-4"
                  type="error"
                  showIcon
                  title="No hay proyectos disponibles para asignar."
                  description="Crea o habilita al menos un proyecto antes de invitar managers o viewers."
                />
              ) : null}
            </Card>
          )}
        </Card>

        <Card variant="borderless" className="rounded-[24px]" styles={{ body: { padding: 24 } }}>
          <div className="mb-4 flex items-center justify-between gap-4">
            <div>
              <Title level={5} className="!mb-1">
                Miembros actuales
              </Title>
              <Text type="secondary">
                {data?.members.length || 0} miembros registrados en la organización.
              </Text>
            </div>
            {isFetching ? <Text type="secondary">Actualizando...</Text> : null}
          </div>

          <Table
            rowKey="documentId"
            columns={memberColumns}
            dataSource={data?.members || []}
            pagination={false}
            locale={{
              emptyText: (
                <Empty
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                  description="No hay miembros disponibles."
                />
              ),
            }}
            scroll={{ x: 1120 }}
          />
        </Card>

        <Card variant="borderless" className="rounded-[24px]" styles={{ body: { padding: 24 } }}>
          <div className="mb-4">
            <Title level={5} className="!mb-1">
              Invitaciones pendientes
            </Title>
            <Text type="secondary">
              Historial operativo de invitaciones abiertas, expiradas o canceladas.
            </Text>
            <div className="mt-2">
              <Text type="secondary">
                El enlace seguro se entrega solo por correo y vence en 48 horas. Si no llega, revisa la configuración de correo y reenvía la invitación.
              </Text>
            </div>
          </div>

          {data?.invitationEmailHealth?.summary ? (
            <Alert
              className="mb-4"
              type={data.invitationEmailHealth.manualShareRecommended ? 'warning' : 'info'}
              showIcon
              title="Estado del correo de invitaciones"
              description={data.invitationEmailHealth.summary}
            />
          ) : null}

          <Table
            rowKey="documentId"
            columns={invitationColumns}
            dataSource={data?.invitations || []}
            pagination={false}
            locale={{
              emptyText: (
                <Empty
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                  description="No hay invitaciones pendientes."
                />
              ),
            }}
            scroll={{ x: 840 }}
          />
        </Card>
      </div>
    </Modal>
      <UpgradeModal
        open={isUpgradeModalOpen}
        onClose={() => setIsUpgradeModalOpen(false)}
        organizationName={activeOrganization?.name}
        currentPlan={effectivePlan}
        hideGrowthRecommendation={effectivePlan !== 'starter'}
        title="Amplía tu equipo de trabajo"
        description="Compara planes y elige el que da lugar a más personas en tu organización."
        onUpgradeGrowth={() => void handleUpgradeRequest('growth')}
        onContactEnterprise={() => void handleUpgradeRequest('enterprise')}
      />
      <Modal
        open={Boolean(editingProjectsMember)}
        title={`Editar proyectos de ${editingProjectsMember?.name || ''}`}
        onCancel={() => {
          setEditingProjectsMember(null);
          projectAccessForm.resetFields();
        }}
        onOk={() => projectAccessForm.submit()}
        okText="Guardar cambios"
        cancelText="Cancelar"
        confirmLoading={isUpdatingProjects}
        destroyOnHidden
      >
        <Form form={projectAccessForm} layout="vertical" onFinish={handleProjectAccessSave}>
          <Form.Item
            name="workspaceProjectDocumentIds"
            label="Proyectos asignados"
            rules={[
              {
                required: true,
                message: 'Selecciona al menos un proyecto para este miembro.',
              },
            ]}
          >
            <Select
              mode="multiple"
              size="large"
              placeholder="Selecciona uno o varios proyectos"
              options={editProjectOptions}
              disabled={editProjectOptions.length === 0}
            />
          </Form.Item>

          {!editProjectOptions.length ? (
            <Alert
              type="warning"
              showIcon
              title="No hay proyectos disponibles para asignar."
            />
          ) : null}
        </Form>
      </Modal>
    </>
  );
}
