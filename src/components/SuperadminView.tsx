import VoiceTextArea from './VoiceTextArea';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Button,
  Card,
  DatePicker,
  Drawer,
  Empty,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Select,
  Space,
  Spin,
  Table,
  Tag,
  Typography,
  message,
} from 'antd';
import {
  ArrowLeftOutlined,
  DeleteOutlined,
  EyeOutlined,
  MailOutlined,
  SearchOutlined,
  SafetyCertificateOutlined,
  StopOutlined,
} from '@ant-design/icons';
import dayjs, { type Dayjs } from 'dayjs';
import { useTranslation } from 'react-i18next';
import { datePattern, tr } from '../i18n/format';
import { useSuperadminBillingRequests } from '../modules/superadmin/hooks/useSuperadminBillingRequests';
import { useSuperadminBillingRequestActions } from '../modules/superadmin/hooks/useSuperadminBillingRequestActions';
import { useSuperadminOrganizations } from '../modules/superadmin/hooks/useSuperadminOrganizations';
import { useSuperadminOrganizationMemberships } from '../modules/superadmin/hooks/useSuperadminOrganizationMemberships';
import { useSuperadminOrganizationInvitations } from '../modules/superadmin/hooks/useSuperadminOrganizationInvitations';
import { useSuperadminOrganizationAuditLogs } from '../modules/superadmin/hooks/useSuperadminOrganizationAuditLogs';
import { useSuperadminOrganizationActions } from '../modules/superadmin/hooks/useSuperadminOrganizationActions';
import { useSuperadminMembershipActions } from '../modules/superadmin/hooks/useSuperadminMembershipActions';
import { useSuperadminInvitationActions } from '../modules/superadmin/hooks/useSuperadminInvitationActions';
import type {
  SuperadminAuditLog,
  SuperadminBillingRequest,
  SuperadminInvitation,
  SuperadminMembership,
  SuperadminOrganizationSummary,
} from '../modules/superadmin/types/model';
import {
  buildOrganizationFormValues,
  planSatisfiesRequest,
  type OrganizationFormOverrides,
} from '../modules/superadmin/utils/organizationForm';
import { formatBillingRequestPrice } from '../modules/plans/utils/growthPrice';
import {
  formatPlanExpiryDate,
  formatPlanExpiryTag,
  getPlanExpiryDaysLeft,
  resolvePlanExpiryNotice,
} from '../modules/plans/utils/planExpiry';

const { Title, Paragraph, Text } = Typography;

function formatPlanLabel(plan?: string) {
  if (plan === 'growth') return 'Growth';
  if (plan === 'enterprise') return 'Enterprise';
  return 'Starter';
}

function buildPendingRequestWarning(savedPlan?: string, requestedPlan?: string) {
  return tr('admin.superadmin.pendingRequestWarning', {
    saved: formatPlanLabel(savedPlan),
    requested: formatPlanLabel(requestedPlan),
  });
}

function formatOperationalStatusLabel(status?: string) {
  return status === 'inactive' ? tr('admin.superadmin.opInactive') : tr('admin.superadmin.opActive');
}

function formatPlanStatusLabel(planStatus?: string) {
  if (planStatus === 'past_due') return tr('admin.superadmin.planPastDue');
  if (planStatus === 'canceled') return tr('admin.superadmin.planCanceled');
  return tr('admin.superadmin.planActive');
}

function getPlanStatusTagColor(planStatus?: string) {
  if (planStatus === 'past_due') return 'gold';
  if (planStatus === 'canceled') return 'red';
  return 'green';
}

type ExpiryFilter = 'all' | 'expiring' | 'expired';

/** Aviso de vencimiento de una organización con la misma regla que ve el Owner. */
function getOrganizationExpiry(organization: SuperadminOrganizationSummary) {
  const notice = resolvePlanExpiryNotice({
    plan: organization.plan,
    planStatus: organization.planStatus,
    planExpiresAt: organization.planExpiresAt,
  });
  const daysLeft = getPlanExpiryDaysLeft(organization.planExpiresAt);
  return { notice, daysLeft };
}

function PlanExpiryTag({ organization }: { organization: SuperadminOrganizationSummary }) {
  const { notice, daysLeft } = getOrganizationExpiry(organization);
  if (notice === 'none' || daysLeft === null) return null;

  return (
    <Tag color={notice === 'expired' ? 'red' : 'gold'} className="m-0">
      {formatPlanExpiryTag(daysLeft, formatPlanExpiryDate(organization.planExpiresAt))}
    </Tag>
  );
}

function formatBillingRequestStatusLabel(status?: string) {
  if (status === 'contacted') return tr('admin.superadmin.reqContacted');
  if (status === 'approved') return tr('admin.superadmin.reqApproved');
  if (status === 'rejected') return tr('admin.superadmin.reqRejected');
  if (status === 'fulfilled') return tr('admin.superadmin.reqFulfilled');
  return tr('admin.superadmin.reqPending');
}

function getBillingRequestStatusTagColor(status?: string) {
  if (status === 'contacted') return 'blue';
  if (status === 'approved') return 'green';
  if (status === 'rejected') return 'red';
  if (status === 'fulfilled') return 'purple';
  return 'gold';
}

function formatPaymentMethodLabel(value?: string | null) {
  if (value === 'manual_transfer') return tr('admin.superadmin.payTransfer');
  if (value === 'nequi') return 'Nequi';
  if (value === 'whatsapp') return 'WhatsApp';
  if (value === 'wompi') return 'Wompi';
  if (value === 'mercadopago') return 'Mercado Pago';
  if (value === 'other') return tr('admin.superadmin.payOther');
  return '-';
}

function formatAuditActionLabel(action?: string) {
  switch (action) {
    case 'organization.updated':
      return tr('admin.superadmin.auditOrgUpdated');
    case 'invitation.created':
      return tr('admin.superadmin.auditInvCreated');
    case 'invitation.resent':
      return tr('admin.superadmin.auditInvResent');
    case 'invitation.cancelled':
      return tr('admin.superadmin.auditInvCancelled');
    case 'membership.role-updated':
      return tr('admin.superadmin.auditRoleUpdated');
    case 'membership.deactivated':
      return tr('admin.superadmin.auditMemDeactivated');
    case 'membership.reactivated':
      return tr('admin.superadmin.auditMemReactivated');
    case 'membership.deleted':
      return tr('admin.superadmin.auditMemDeleted');
    case 'billing-request.updated':
      return tr('admin.superadmin.auditBillingUpdated');
    default:
      return action || tr('admin.superadmin.auditDefault');
  }
}

function formatAuditSummary(record: SuperadminAuditLog) {
  const details = (record.details || {}) as Record<string, unknown>;

  if (record.action === 'organization.updated') {
    const changes: string[] = [];

    if (details.previousPlan !== details.nextPlan && details.nextPlan) {
      changes.push(tr('admin.superadmin.summaryPlan', { plan: formatPlanLabel(String(details.nextPlan)) }));
    }

    if (details.previousStatus !== details.nextStatus && details.nextStatus) {
      changes.push(
        tr('admin.superadmin.summaryOpStatus', {
          status: formatOperationalStatusLabel(String(details.nextStatus)),
        }),
      );
    }

    if (details.previousPlanStatus !== details.nextPlanStatus && details.nextPlanStatus) {
      changes.push(
        tr('admin.superadmin.summaryPlanStatus', {
          status: formatPlanStatusLabel(String(details.nextPlanStatus)),
        }),
      );
    }

    return changes.length > 0
      ? changes.join(' · ')
      : tr('admin.superadmin.summaryOrgGeneral');
  }

  if (record.action === 'membership.role-updated') {
    if (details.previousRoleName && details.nextRoleName) {
      return `${String(details.previousRoleName)} -> ${String(details.nextRoleName)}`;
    }
    if (details.nextRoleName) {
      return tr('admin.superadmin.summaryNewRole', { role: String(details.nextRoleName) });
    }
  }

  if (
    record.action === 'membership.deactivated' ||
    record.action === 'membership.reactivated' ||
    record.action === 'membership.deleted'
  ) {
    if (details.roleName) {
      return tr('admin.superadmin.summaryAssociatedRole', { role: String(details.roleName) });
    }
  }

  if (
    record.action === 'invitation.created' ||
    record.action === 'invitation.resent' ||
    record.action === 'invitation.cancelled'
  ) {
    if (details.roleName) {
      return tr('admin.superadmin.summarySuggestedRole', { role: String(details.roleName) });
    }
  }

  if (record.action === 'billing-request.updated') {
    if (details.previousStatus && details.nextStatus) {
      return `${formatBillingRequestStatusLabel(String(details.previousStatus))} -> ${formatBillingRequestStatusLabel(String(details.nextStatus))}`;
    }
  }

  return null;
}

/** Formato de fecha y hora según el idioma activo. */
function dateTimeFormat() {
  return datePattern('shortTime');
}

function formatDate(value?: string) {
  return value ? dayjs(value).format(dateTimeFormat()) : '-';
}

const AUDIT_DETAIL_KEYS = new Set([
  'previousPlan',
  'nextPlan',
  'previousStatus',
  'nextStatus',
  'previousPlanStatus',
  'nextPlanStatus',
  'previousRoleName',
  'nextRoleName',
  'roleName',
  'previousStatusNotes',
  'nextStatusNotes',
  'previousPaymentMethod',
  'nextPaymentMethod',
  'previousExternalReference',
  'nextExternalReference',
  'previousBillingNotes',
  'nextBillingNotes',
  'previousStatusLabel',
  'nextStatusLabel',
  'nextPlanExpiresAt',
  'nextGracePeriodEndsAt',
  'nextAiLimit',
  'nextExportLimitMonthly',
  'paymentMethod',
  'externalReference',
  'billingNotes',
]);

function formatAuditDetailLabel(key: string) {
  return AUDIT_DETAIL_KEYS.has(key) ? tr(`admin.superadmin.detail.${key}`) : key;
}

function formatAuditDetailValue(key: string, value: unknown) {
  if (value === null || typeof value === 'undefined' || value === '') {
    return '-';
  }

  if (key.toLowerCase().includes('date') || key.toLowerCase().includes('at')) {
    if (typeof value === 'string' && dayjs(value).isValid()) {
      return formatDate(value);
    }
  }

  if (key.toLowerCase().includes('paymentmethod')) {
    return formatPaymentMethodLabel(String(value));
  }

  if (key === 'previousPlan' || key === 'nextPlan') {
    return formatPlanLabel(String(value));
  }

  if (key === 'previousStatus' || key === 'nextStatus') {
    return formatOperationalStatusLabel(String(value));
  }

  if (key === 'previousPlanStatus' || key === 'nextPlanStatus') {
    return formatPlanStatusLabel(String(value));
  }

  if (key === 'previousStatusLabel' || key === 'nextStatusLabel') {
    return formatBillingRequestStatusLabel(String(value));
  }

  if (typeof value === 'object') {
    return JSON.stringify(value, null, 2);
  }

  return String(value);
}

function getAuditChangeGroups(details: Record<string, unknown> | null) {
  if (!details) return [];

  const entries = Object.entries(details);
  const handledKeys = new Set<string>();
  const groups: Array<{
    label: string;
    previousKey?: string;
    previousValue?: unknown;
    nextKey?: string;
    nextValue?: unknown;
    singleKey?: string;
    singleValue?: unknown;
  }> = [];

  for (const [key, value] of entries) {
    if (handledKeys.has(key)) continue;

    if (key.startsWith('previous')) {
      const suffix = key.slice('previous'.length);
      const nextKey = `next${suffix}`;
      handledKeys.add(key);
      handledKeys.add(nextKey);
      groups.push({
        label: formatAuditDetailLabel(nextKey),
        previousKey: key,
        previousValue: value,
        nextKey,
        nextValue: details[nextKey],
      });
      continue;
    }

    if (key.startsWith('next')) {
      const suffix = key.slice('next'.length);
      const previousKey = `previous${suffix}`;
      if (details[previousKey] !== undefined) {
        handledKeys.add(key);
        handledKeys.add(previousKey);
        groups.push({
          label: formatAuditDetailLabel(key),
          previousKey,
          previousValue: details[previousKey],
          nextKey: key,
          nextValue: value,
        });
        continue;
      }
    }

    handledKeys.add(key);
    groups.push({
      label: formatAuditDetailLabel(key),
      singleKey: key,
      singleValue: value,
    });
  }

  return groups;
}

function getOrganizationAccessNotice(status?: string) {
  if (status === 'inactive') {
    return {
      type: 'warning' as const,
      message: tr('admin.superadmin.noticeInactiveTitle'),
      description: tr('admin.superadmin.noticeInactiveBody'),
    };
  }

  return {
    type: 'info' as const,
    message: tr('admin.superadmin.noticeActiveTitle'),
    description: tr('admin.superadmin.noticeActiveBody'),
  };
}

export default function SuperadminView({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation();
  const { data: organizations = [], isLoading, isFetching } = useSuperadminOrganizations(true);
  const [inviteForm] = Form.useForm<{ email: string; roleDocumentId: string }>();
  const [organizationForm] = Form.useForm<{
    plan: 'starter' | 'growth' | 'enterprise';
    status: 'active' | 'inactive';
    planStatus: 'active' | 'past_due' | 'canceled';
    planExpiresAt: Dayjs | null;
    gracePeriodEndsAt: Dayjs | null;
    aiLimit: number | null;
    exportLimitMonthly: number | null;
    contactNumber: string;
    billingNotes: string;
    paymentMethod: 'manual_transfer' | 'nequi' | 'whatsapp' | 'wompi' | 'mercadopago' | 'other' | null;
    externalReference: string;
  }>();
  const watchedOrganizationPlan = Form.useWatch('plan', organizationForm);
  const [billingRequestForm] = Form.useForm<{
    status: 'pending' | 'contacted' | 'approved' | 'rejected' | 'fulfilled';
    paymentMethod:
      | 'manual_transfer'
      | 'nequi'
      | 'whatsapp'
      | 'wompi'
      | 'mercadopago'
      | 'other'
      | null;
    externalReference: string;
    statusNotes: string;
  }>();
  const [searchTerm, setSearchTerm] = useState('');
  const [expiryFilter, setExpiryFilter] = useState<ExpiryFilter>('all');
  const [selectedOrganization, setSelectedOrganization] = useState<SuperadminOrganizationSummary | null>(
    null,
  );
  const [selectedBillingRequest, setSelectedBillingRequest] = useState<SuperadminBillingRequest | null>(
    null,
  );
  const [selectedAuditLog, setSelectedAuditLog] = useState<SuperadminAuditLog | null>(null);
  const [billingRequestActivationContext, setBillingRequestActivationContext] =
    useState<SuperadminBillingRequest | null>(null);
  const [organizationFormOverrides, setOrganizationFormOverrides] =
    useState<OrganizationFormOverrides | null>(null);
  const [organizationModalOpen, setOrganizationModalOpen] = useState(false);
  const [billingRequestModalOpen, setBillingRequestModalOpen] = useState(false);

  const billingRequestsQuery = useSuperadminBillingRequests(true);
  const billingRequestActions = useSuperadminBillingRequestActions();
  const membershipsQuery = useSuperadminOrganizationMemberships(selectedOrganization?.documentId);
  const invitationsQuery = useSuperadminOrganizationInvitations(selectedOrganization?.documentId);
  const auditLogsQuery = useSuperadminOrganizationAuditLogs(selectedOrganization?.documentId);
  const organizationActions = useSuperadminOrganizationActions(selectedOrganization?.documentId);
  const membershipActions = useSuperadminMembershipActions(selectedOrganization?.documentId);
  const invitationActions = useSuperadminInvitationActions(selectedOrganization?.documentId);

  useEffect(() => {
    const firstRole = membershipsQuery.data?.availableRoles?.[0]?.documentId;
    if (selectedOrganization && firstRole && !inviteForm.getFieldValue('roleDocumentId')) {
      inviteForm.setFieldValue('roleDocumentId', firstRole);
    }
  }, [inviteForm, membershipsQuery.data?.availableRoles, selectedOrganization]);

  useEffect(() => {
    if (!selectedOrganization || !organizationModalOpen) return;
    organizationForm.setFieldsValue(
      buildOrganizationFormValues(selectedOrganization, organizationFormOverrides),
    );
  }, [organizationForm, organizationFormOverrides, organizationModalOpen, selectedOrganization]);

  useEffect(() => {
    if (!selectedBillingRequest || !billingRequestModalOpen) return;

    billingRequestForm.setFieldsValue({
      status: selectedBillingRequest.status || 'pending',
      paymentMethod: selectedBillingRequest.paymentMethod || null,
      externalReference: selectedBillingRequest.externalReference || '',
      statusNotes: selectedBillingRequest.statusNotes || '',
    });
  }, [billingRequestForm, billingRequestModalOpen, selectedBillingRequest]);

  const filteredOrganizations = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    const matchesTerm = (organization: SuperadminOrganizationSummary) =>
      !term ||
      [organization.name, organization.slug].some((value) =>
        String(value || '')
          .toLowerCase()
          .includes(term),
      );

    if (expiryFilter === 'all') return organizations.filter(matchesTerm);

    // Con el filtro de vencimiento activo, las más urgentes (o más atrasadas) van primero.
    return organizations
      .filter(matchesTerm)
      .filter((organization) => getOrganizationExpiry(organization).notice === expiryFilter)
      .sort(
        (a, b) =>
          (getOrganizationExpiry(a).daysLeft ?? 0) - (getOrganizationExpiry(b).daysLeft ?? 0),
      );
  }, [expiryFilter, organizations, searchTerm]);

  const openOrganizationEditor = (
    organization: SuperadminOrganizationSummary,
    overrides?: OrganizationFormOverrides,
  ) => {
    setSelectedOrganization(organization);
    setOrganizationFormOverrides(overrides ?? null);
    organizationForm.setFieldsValue(buildOrganizationFormValues(organization, overrides));
    setOrganizationModalOpen(true);
  };

  const closeOrganizationModal = () => {
    setOrganizationModalOpen(false);
    setBillingRequestActivationContext(null);
    setOrganizationFormOverrides(null);
  };

  const openOrganizationEditorFromBillingRequest = (request: SuperadminBillingRequest) => {
    const organization = organizations.find(
      item => item.documentId === request.organization?.documentId,
    );

    if (!organization) {
      message.warning(t('admin.superadmin.orgNotFound'));
      return;
    }

    const planExpiresAt = dayjs().add(1, 'month');
    const gracePeriodEndsAt = planExpiresAt.add(7, 'day');

    setBillingRequestActivationContext(request);
    setBillingRequestModalOpen(false);
    openOrganizationEditor(organization, {
      plan: request.requestedPlan,
      status: 'active',
      planStatus: 'active',
      planExpiresAt,
      gracePeriodEndsAt,
      paymentMethod: request.paymentMethod || null,
      externalReference: request.externalReference || '',
    });
  };

  const organizationColumns = [
    {
      title: t('admin.upgradeModal.organization'),
      dataIndex: 'name',
      key: 'name',
      render: (_: unknown, record: SuperadminOrganizationSummary) => (
        <div className="flex flex-col">
          <Text strong>{record.name}</Text>
          <Text type="secondary" className="text-xs">
            {record.slug}
          </Text>
        </div>
      ),
    },
    {
      title: t('admin.superadmin.colPlan'),
      dataIndex: 'plan',
      key: 'plan',
      render: (value: string | undefined) => <Tag color="blue">{formatPlanLabel(value)}</Tag>,
    },
    {
      title: t('admin.superadmin.colOpStatus'),
      dataIndex: 'status',
      key: 'status',
      render: (value: string | undefined) => (
        <Tag color={value === 'inactive' ? 'default' : 'green'}>
          {formatOperationalStatusLabel(value)}
        </Tag>
      ),
    },
    {
      title: t('admin.superadmin.colPlanStatus'),
      dataIndex: 'planStatus',
      key: 'planStatus',
      render: (value: string | undefined, record: SuperadminOrganizationSummary) => (
        <div className="flex flex-wrap items-center gap-1">
          <Tag color={getPlanStatusTagColor(value)} className="m-0">
            {formatPlanStatusLabel(value)}
          </Tag>
          <PlanExpiryTag organization={record} />
        </div>
      ),
    },
    {
      title: t('admin.superadmin.colMembers'),
      key: 'memberCount',
      render: (_: unknown, record: SuperadminOrganizationSummary) =>
        `${record.activeMemberCount}/${record.memberCount}`,
    },
    {
      title: t('admin.superadmin.colInvitations'),
      dataIndex: 'pendingInvitationCount',
      key: 'pendingInvitationCount',
    },
    {
      title: t('admin.projects.metricProjects'),
      dataIndex: 'projectCount',
      key: 'projectCount',
    },
    {
      title: t('admin.team.colActions'),
      key: 'actions',
      render: (_: unknown, record: SuperadminOrganizationSummary) => (
        <Button icon={<EyeOutlined />} onClick={() => setSelectedOrganization(record)}>
          {t('admin.superadmin.viewDetail')}
        </Button>
      ),
    },
  ];

  const billingRequestColumns = [
    {
      title: t('admin.superadmin.colOrganization'),
      key: 'organization',
      render: (_: unknown, record: SuperadminBillingRequest) => (
        <div className="flex flex-col">
          <Text strong>{record.organization?.name || t('admin.superadmin.noOrganization')}</Text>
          <Text type="secondary" className="text-xs">
            {record.organization?.slug || record.source || '-'}
          </Text>
        </div>
      ),
    },
    {
      title: t('admin.superadmin.colRequestedPlan'),
      dataIndex: 'requestedPlan',
      key: 'requestedPlan',
      render: (value: string | undefined) => <Tag color="blue">{formatPlanLabel(value)}</Tag>,
    },
    {
      title: t('admin.team.colStatus'),
      dataIndex: 'status',
      key: 'status',
      render: (value: string | undefined) => (
        <Tag color={getBillingRequestStatusTagColor(value)}>
          {formatBillingRequestStatusLabel(value)}
        </Tag>
      ),
    },
    {
      title: t('admin.superadmin.colContext'),
      key: 'context',
      render: (_: unknown, record: SuperadminBillingRequest) => {
        if (
          typeof record.currentCount === 'number' &&
          typeof record.limitValue === 'number' &&
          record.limitValue > 0
        ) {
          return `${record.currentCount}/${record.limitValue}`;
        }

        return '-';
      },
    },
    {
      title: t('admin.superadmin.colRequestedBy'),
      key: 'requestedBy',
      render: (_: unknown, record: SuperadminBillingRequest) =>
        record.requestedBy?.email || record.requestedBy?.username || '-',
    },
    {
      title: t('admin.superadmin.colPhone'),
      key: 'requestedByPhone',
      render: (_: unknown, record: SuperadminBillingRequest) =>
        record.requestedBy?.contactNumber || '-',
    },
    {
      title: t('admin.team.colDate'),
      dataIndex: 'requestedAt',
      key: 'requestedAt',
      render: (value: string | undefined) => formatDate(value),
    },
    {
      title: t('admin.team.colActions'),
      key: 'actions',
      render: (_: unknown, record: SuperadminBillingRequest) => (
        <Space wrap>
          <Button
            size="small"
            onClick={() => {
              setSelectedBillingRequest(record);
              setBillingRequestModalOpen(true);
            }}
          >
            {t('admin.superadmin.manage')}
          </Button>
          {record.organization?.documentId ? (
            <Button
              size="small"
              icon={<EyeOutlined />}
              onClick={() => {
                const organization = organizations.find(
                  item => item.documentId === record.organization?.documentId,
                );
                if (organization) {
                  setSelectedOrganization(organization);
                }
              }}
            >
              {t('admin.superadmin.openOrg')}
            </Button>
          ) : null}
          {record.organization?.documentId ? (
            <Button
              size="small"
              type="primary"
              onClick={() => openOrganizationEditorFromBillingRequest(record)}
            >
              {t('admin.superadmin.activatePlan')}
            </Button>
          ) : null}
        </Space>
      ),
    },
  ];

  const membershipColumns = [
    {
      title: t('admin.superadmin.colUser'),
      key: 'user',
      render: (_: unknown, record: SuperadminMembership) => (
        <div className="flex flex-col">
          <Text strong>{record.user?.username || t('admin.superadmin.userNoName')}</Text>
          <Text type="secondary" className="text-xs">
            {record.user?.email || t('admin.superadmin.noEmail')}
          </Text>
        </div>
      ),
    },
    {
      title: t('admin.team.colRole'),
      key: 'role',
      render: (_: unknown, record: SuperadminMembership) => (
        <Space size={6}>
          {record.user?.isSuperAdmin ? <Tag color="magenta">Superadmin</Tag> : null}
          <Tag color="blue">{record.role?.name || t('admin.team.noRole')}</Tag>
        </Space>
      ),
    },
    {
      title: t('admin.team.colStatus'),
      key: 'status',
      render: (_: unknown, record: SuperadminMembership) => (
        <Space size={6}>
          <Tag color={record.isActive ? 'green' : 'default'}>
            {record.isActive ? t('admin.superadmin.opActive') : t('admin.superadmin.opInactive')}
          </Tag>
          {record.user?.blocked ? <Tag color="red">{t('admin.superadmin.blockedUser')}</Tag> : null}
        </Space>
      ),
    },
    {
      title: t('admin.superadmin.colCreated'),
      dataIndex: 'createdAt',
      key: 'createdAt',
      render: (value: string | undefined) => formatDate(value),
    },
    {
      title: t('admin.team.colActions'),
      key: 'actions',
      render: (_: unknown, record: SuperadminMembership) => (
        <Space wrap>
          <Select
            size="small"
            value={record.role?.documentId}
            className="min-w-[150px]"
            options={(membershipsQuery.data?.availableRoles || []).map((role) => ({
              label: role.name,
              value: role.documentId,
            }))}
            onChange={async (roleDocumentId) => {
              try {
                await membershipActions.updateRole.mutateAsync({
                  membershipDocumentId: record.documentId,
                  roleDocumentId,
                });
                message.success(t('admin.superadmin.roleUpdatedOk'));
              } catch (error: any) {
                message.error(error?.response?.data?.error?.message || t('admin.superadmin.roleUpdateFailed'));
              }
            }}
          />
          {record.isActive ? (
            <Button
              size="small"
              onClick={async () => {
                try {
                  await membershipActions.deactivate.mutateAsync(record.documentId);
                  message.success(t('admin.superadmin.memDeactivatedOk'));
                } catch (error: any) {
                  message.error(
                    error?.response?.data?.error?.message || t('admin.superadmin.memDeactivateFailed'),
                  );
                }
              }}
            >
              {t('admin.team.deactivateOk')}
            </Button>
          ) : (
            <Button
              size="small"
              onClick={async () => {
                try {
                  await membershipActions.reactivate.mutateAsync(record.documentId);
                  message.success(t('admin.superadmin.memReactivatedOk'));
                } catch (error: any) {
                  message.error(
                    error?.response?.data?.error?.message || t('admin.superadmin.memReactivateFailed'),
                  );
                }
              }}
            >
              {t('admin.team.reactivateOk')}
            </Button>
          )}
          <Popconfirm
            title={t('admin.superadmin.memRemoveTitle')}
            description={t('admin.superadmin.memRemoveBody')}
            onConfirm={async () => {
              try {
                await membershipActions.remove.mutateAsync(record.documentId);
                message.success(t('admin.superadmin.memRemovedOk'));
              } catch (error: any) {
                message.error(error?.response?.data?.error?.message || t('admin.superadmin.memRemoveFailed'));
              }
            }}
          >
            <Button size="small" danger icon={<DeleteOutlined />} />
          </Popconfirm>
        </Space>
      ),
    },
  ];

  const invitationColumns = [
    {
      title: t('admin.superadmin.colEmailEn'),
      dataIndex: 'email',
      key: 'email',
    },
    {
      title: t('admin.superadmin.colSuggestedRole'),
      key: 'role',
      render: (_: unknown, record: SuperadminInvitation) => record.role?.name || t('admin.team.noRole'),
    },
    {
      title: t('admin.superadmin.colInvitedBy'),
      key: 'invitedBy',
      render: (_: unknown, record: SuperadminInvitation) =>
        record.invitedBy?.email || record.invitedBy?.username || '-',
    },
    {
      title: t('admin.team.colDate'),
      dataIndex: 'invitedAt',
      key: 'invitedAt',
      render: (value: string | undefined) => formatDate(value),
    },
    {
      title: t('admin.team.colActions'),
      key: 'actions',
      render: (_: unknown, record: SuperadminInvitation) => (
        <Space wrap>
          <Button
            size="small"
            icon={<MailOutlined />}
            onClick={async () => {
              try {
                await invitationActions.resend.mutateAsync(record.documentId);
                message.success(t('admin.team.invitationResent', { email: record.email }));
              } catch (error: any) {
                message.error(error?.response?.data?.error?.message || t('admin.superadmin.resendFailed'));
              }
            }}
          >
            {t('admin.team.resend')}
          </Button>
          <Popconfirm
            title={t('admin.superadmin.cancelInvitation')}
            description={t('admin.superadmin.cancelInvitationBody', { email: record.email })}
            onConfirm={async () => {
              try {
                await invitationActions.cancel.mutateAsync(record.documentId);
                message.success(t('admin.team.invitationCancelledFor', { email: record.email }));
              } catch (error: any) {
                message.error(error?.response?.data?.error?.message || t('admin.superadmin.cancelInvitationFailed'));
              }
            }}
          >
            <Button size="small" icon={<StopOutlined />}>
              {t('common.cancel')}
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  const auditLogColumns = [
    {
      title: t('admin.team.colDate'),
      dataIndex: 'createdAt',
      key: 'createdAt',
      render: (value: string | undefined) => formatDate(value),
    },
    {
      title: t('admin.superadmin.colAction'),
      dataIndex: 'action',
      key: 'action',
      render: (_value: string, record: SuperadminAuditLog) => {
        const summary = formatAuditSummary(record);

        return (
          <div className="flex flex-col">
            <Text strong>{formatAuditActionLabel(record.action)}</Text>
            {summary ? (
              <Text type="secondary" className="text-xs">
                {summary}
              </Text>
            ) : null}
          </div>
        );
      },
    },
    {
      title: t('admin.superadmin.colTarget'),
      key: 'target',
      render: (_: unknown, record: SuperadminAuditLog) => record.targetLabel || record.targetType || '-',
    },
    {
      title: t('admin.superadmin.colActor'),
      key: 'actor',
      render: (_: unknown, record: SuperadminAuditLog) =>
        record.actor?.email || record.actor?.username || '-',
    },
    {
      title: t('admin.superadmin.colDetail'),
      key: 'details',
      render: (_: unknown, record: SuperadminAuditLog) => (
        <Button size="small" icon={<EyeOutlined />} onClick={() => setSelectedAuditLog(record)}>
          {t('admin.superadmin.viewDetail')}
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="min-w-0 space-y-2">
          <Button icon={<ArrowLeftOutlined />} onClick={onBack}>
            {t('common.back')}
          </Button>
          <div>
            <Title level={2} className="!mb-1">
              {t('admin.superadmin.pageTitle')}
            </Title>
            <Paragraph type="secondary" className="!mb-0">
              {t('admin.superadmin.pageSubtitle')}
            </Paragraph>
          </div>
        </div>
        <Card className="rounded-2xl border-slate-100 shadow-sm" styles={{ body: { padding: 16 } }}>
          <Space>
            <SafetyCertificateOutlined className="text-fuchsia-600" />
            <Text strong>{organizations.length}</Text>
            <Text type="secondary">{t('admin.superadmin.orgsVisible')}</Text>
          </Space>
        </Card>
      </div>

      <Card className="rounded-[28px] border border-slate-100 shadow-[0_18px_48px_rgba(15,35,95,0.08)]">
        <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="min-w-0">
            <Title level={4} className="!mb-1">
              {t('admin.superadmin.requestsTitle')}
            </Title>
            <Paragraph type="secondary" className="!mb-0">
              {t('admin.superadmin.requestsSubtitle')}
            </Paragraph>
          </div>
          <Space>
            <Tag color="gold">
              {t('admin.superadmin.pendingCount', {
                count: (billingRequestsQuery.data || []).filter(item => item.status === 'pending').length,
              })}
            </Tag>
            {billingRequestsQuery.isFetching ? <Spin size="small" /> : null}
          </Space>
        </div>

        <Table
          rowKey="documentId"
          columns={billingRequestColumns}
          dataSource={billingRequestsQuery.data || []}
          loading={billingRequestsQuery.isLoading}
          pagination={{ pageSize: 6 }}
          scroll={{ x: 'max-content' }}
          locale={{
            emptyText: <Empty description={t('admin.superadmin.requestsEmpty')} />,
          }}
        />
      </Card>

      <Card className="rounded-[28px] border border-slate-100 shadow-[0_18px_48px_rgba(15,35,95,0.08)]">
        <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <Input
            allowClear
            prefix={<SearchOutlined />}
            placeholder={t('admin.superadmin.searchPlaceholder')}
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
            className="w-full md:max-w-md"
          />
          <Select<ExpiryFilter>
            aria-label={t('admin.superadmin.expiryFilterAria')}
            value={expiryFilter}
            onChange={setExpiryFilter}
            className="w-full md:w-60"
            options={[
              { label: t('admin.superadmin.expiryAll'), value: 'all' },
              { label: t('admin.superadmin.expiryExpiring'), value: 'expiring' },
              { label: t('admin.superadmin.expiryExpired'), value: 'expired' },
            ]}
          />
          {isFetching ? <Spin size="small" /> : null}
        </div>

        <Table
          rowKey="documentId"
          columns={organizationColumns}
          dataSource={filteredOrganizations}
          loading={isLoading}
          pagination={{ pageSize: 8 }}
          scroll={{ x: 'max-content' }}
          locale={{
            emptyText: <Empty description={t('admin.superadmin.orgsEmpty')} />,
          }}
        />
      </Card>

      <Drawer
        title={
          selectedOrganization
            ? t('admin.superadmin.detailOf', { name: selectedOrganization.name })
            : t('admin.superadmin.detailTitle')
        }
        open={Boolean(selectedOrganization)}
        onClose={() => setSelectedOrganization(null)}
        size="min(920px, 100vw)"
      >
        {selectedOrganization ? (
          <div className="space-y-6">
            <Card>
              <Alert
                type={getOrganizationAccessNotice(selectedOrganization.status).type}
                showIcon
                title={getOrganizationAccessNotice(selectedOrganization.status).message}
                description={getOrganizationAccessNotice(selectedOrganization.status).description}
                className="mb-4 rounded-2xl"
              />
              <div className="mb-4 flex justify-end">
                <Button
                  onClick={() => {
                    if (!selectedOrganization) return;
                    openOrganizationEditor(selectedOrganization);
                  }}
                >
                  {t('admin.projects.editOrganization')}
                </Button>
              </div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
                <div>
                  <Text type="secondary">{t('admin.superadmin.fieldSlug')}</Text>
                  <div className="font-semibold">{selectedOrganization.slug}</div>
                </div>
                <div>
                  <Text type="secondary">{t('admin.superadmin.colPlan')}</Text>
                  <div className="font-semibold">{formatPlanLabel(selectedOrganization.plan)}</div>
                </div>
                <div>
                  <Text type="secondary">{t('admin.superadmin.colOpStatus')}</Text>
                  <div className="font-semibold">
                    {formatOperationalStatusLabel(selectedOrganization.status)}
                  </div>
                </div>
                <div>
                  <Text type="secondary">{t('admin.superadmin.colPlanStatus')}</Text>
                  <div className="font-semibold">
                    {formatPlanStatusLabel(selectedOrganization.planStatus)}
                  </div>
                </div>
                <div>
                  <Text type="secondary">{t('admin.superadmin.fieldUpdated')}</Text>
                  <div className="font-semibold">{formatDate(selectedOrganization.updatedAt)}</div>
                </div>
                <div>
                  <Text type="secondary">{t('admin.superadmin.fieldPlanExpires')}</Text>
                  <div className="flex flex-wrap items-center gap-2 font-semibold">
                    {formatDate(selectedOrganization.planExpiresAt || undefined)}
                    <PlanExpiryTag organization={selectedOrganization} />
                  </div>
                </div>
                <div>
                  <Text type="secondary">{t('admin.superadmin.fieldGraceEnd')}</Text>
                  <div className="font-semibold">
                    {formatDate(selectedOrganization.gracePeriodEndsAt || undefined)}
                  </div>
                </div>
                <div>
                  <Text type="secondary">{t('admin.superadmin.fieldAiLimit')}</Text>
                  <div className="font-semibold">
                    {typeof selectedOrganization.aiLimit === 'number'
                      ? selectedOrganization.aiLimit
                      : t('admin.superadmin.byPlan')}
                  </div>
                </div>
                <div>
                  <Text type="secondary">{t('admin.superadmin.fieldAiUsage')}</Text>
                  <div className="font-semibold">{selectedOrganization.aiUsageThisMonth || 0}</div>
                </div>
                <div>
                  <Text type="secondary">{t('admin.superadmin.fieldExportLimit')}</Text>
                  <div className="font-semibold">
                    {typeof selectedOrganization.exportLimitMonthly === 'number'
                      ? selectedOrganization.exportLimitMonthly
                      : t('admin.superadmin.byPlan')}
                  </div>
                </div>
                <div>
                  <Text type="secondary">{t('admin.superadmin.fieldExportUsage')}</Text>
                  <div className="font-semibold">{selectedOrganization.exportUsageThisMonth || 0}</div>
                </div>
                <div>
                  <Text type="secondary">{t('admin.superadmin.fieldPhone')}</Text>
                  <div className="font-semibold">{selectedOrganization.contactNumber || '-'}</div>
                </div>
                <div className="md:col-span-3">
                  <Text type="secondary">{t('admin.superadmin.fieldBillingNotes')}</Text>
                  <div className="font-semibold">{selectedOrganization.billingNotes || '-'}</div>
                </div>
              </div>
            </Card>

            <Card title={t('admin.superadmin.newInvitation')}>
              <Form
                form={inviteForm}
                layout="vertical"
                onFinish={async (values) => {
                  try {
                    await invitationActions.invite.mutateAsync({
                      email: String(values.email || '').trim().toLowerCase(),
                      roleDocumentId: String(values.roleDocumentId || ''),
                    });
                    message.success(t('admin.team.invitationCreated'));
                    inviteForm.setFieldValue('email', '');
                  } catch (error: any) {
                    message.error(error?.response?.data?.error?.message || t('admin.superadmin.inviteFailed'));
                  }
                }}
              >
                <div className="grid gap-4 md:grid-cols-[1fr_220px_auto]">
                  <Form.Item
                    label={t('admin.team.colEmail')}
                    name="email"
                    className="mb-0"
                    rules={[{ required: true, message: t('admin.superadmin.emailRequired') }]}
                  >
                    <Input placeholder={t('admin.superadmin.emailPlaceholder')} />
                  </Form.Item>
                  <Form.Item
                    label={t('admin.team.colRole')}
                    name="roleDocumentId"
                    className="mb-0"
                    rules={[{ required: true, message: t('admin.superadmin.roleRequired') }]}
                  >
                    <Select
                      options={(membershipsQuery.data?.availableRoles || []).map((role) => ({
                        label: role.name,
                        value: role.documentId,
                      }))}
                    />
                  </Form.Item>
                  <Form.Item label=" " className="mb-0">
                    <Button type="primary" htmlType="submit" loading={invitationActions.invite.isPending}>
                      {t('admin.team.invite')}
                    </Button>
                  </Form.Item>
                </div>
              </Form>
            </Card>

            <Card title={t('admin.superadmin.membershipsTitle')}>
              <Alert
                type="info"
                showIcon
                title={t('admin.superadmin.statesHelpTitle')}
                description={t('admin.superadmin.statesHelpBody')}
                className="mb-4 rounded-2xl"
              />
              <Table
                rowKey="documentId"
                columns={membershipColumns}
                dataSource={membershipsQuery.data?.memberships || []}
                loading={membershipsQuery.isLoading}
                scroll={{ x: 'max-content' }}
                pagination={false}
                locale={{
                  emptyText: <Empty description={t('admin.superadmin.membershipsEmpty')} />,
                }}
              />
            </Card>

            <Card title={t('admin.team.pendingInvites')}>
              <Table
                rowKey="documentId"
                columns={invitationColumns}
                dataSource={invitationsQuery.data?.invitations || []}
                loading={invitationsQuery.isLoading}
                scroll={{ x: 'max-content' }}
                pagination={false}
                locale={{
                  emptyText: <Empty description={t('admin.team.noInvites')} />,
                }}
              />
            </Card>

            <Card title={t('admin.superadmin.auditTitle')}>
              <Table
                rowKey="documentId"
                columns={auditLogColumns}
                dataSource={auditLogsQuery.data?.logs || []}
                loading={auditLogsQuery.isLoading}
                scroll={{ x: 'max-content' }}
                pagination={false}
                locale={{
                  emptyText: <Empty description={t('admin.superadmin.auditEmpty')} />,
                }}
              />
            </Card>
          </div>
        ) : null}
      </Drawer>

      <Modal
        title={t('admin.superadmin.auditDetailTitle')}
        open={Boolean(selectedAuditLog)}
        onCancel={() => setSelectedAuditLog(null)}
        footer={null}
        width={760}
      >
        {selectedAuditLog ? (
          <div className="space-y-4">
            <Alert
              type="info"
              showIcon
              className="rounded-2xl"
              title={formatAuditActionLabel(selectedAuditLog.action)}
              description={formatAuditSummary(selectedAuditLog) || t('admin.superadmin.noExtraSummary')}
            />

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <Text type="secondary">{t('admin.team.colDate')}</Text>
                <div className="font-semibold">{formatDate(selectedAuditLog.createdAt)}</div>
              </div>
              <div>
                <Text type="secondary">{t('admin.superadmin.colActor')}</Text>
                <div className="font-semibold">
                  {selectedAuditLog.actor?.email || selectedAuditLog.actor?.username || '-'}
                </div>
              </div>
              <div>
                <Text type="secondary">{t('admin.superadmin.colTarget')}</Text>
                <div className="font-semibold">
                  {selectedAuditLog.targetLabel || selectedAuditLog.targetType || '-'}
                </div>
              </div>
              <div>
                <Text type="secondary">{t('admin.superadmin.fieldInternalType')}</Text>
                <div className="font-semibold">{selectedAuditLog.action || '-'}</div>
              </div>
            </div>

            <Card title={t('admin.superadmin.recordedFields')} size="small">
              {selectedAuditLog.details && Object.keys(selectedAuditLog.details).length > 0 ? (
                <div className="space-y-4">
                  {getAuditChangeGroups(selectedAuditLog.details).map((group, index) => {
                    const previousFormatted =
                      group.previousKey
                        ? formatAuditDetailValue(group.previousKey, group.previousValue)
                        : null;
                    const nextFormatted =
                      group.nextKey ? formatAuditDetailValue(group.nextKey, group.nextValue) : null;
                    const singleFormatted =
                      group.singleKey
                        ? formatAuditDetailValue(group.singleKey, group.singleValue)
                        : null;
                    const hasPair = group.previousKey || group.nextKey;
                    const previousMultiline =
                      typeof previousFormatted === 'string' && previousFormatted.includes('\n');
                    const nextMultiline =
                      typeof nextFormatted === 'string' && nextFormatted.includes('\n');
                    const singleMultiline =
                      typeof singleFormatted === 'string' && singleFormatted.includes('\n');

                    return (
                      <div
                        key={`${group.label}-${index}`}
                        className="rounded-2xl border border-slate-200 bg-white p-4"
                      >
                        <Text strong>{group.label}</Text>

                        {hasPair ? (
                          <div className="mt-3 grid gap-3 md:grid-cols-2">
                            <div className="rounded-xl border border-rose-100 bg-rose-50/70 p-3">
                              <Tag color="red" className="mb-2">
                                {t('admin.superadmin.previous')}
                              </Tag>
                              {previousMultiline ? (
                                <pre className="overflow-auto rounded-lg bg-white/80 p-3 text-xs text-slate-700">
                                  {String(previousFormatted || '-')}
                                </pre>
                              ) : (
                                <div className="font-semibold text-slate-700">
                                  {String(previousFormatted || '-')}
                                </div>
                              )}
                            </div>
                            <div className="rounded-xl border border-emerald-100 bg-emerald-50/70 p-3">
                              <Tag color="green" className="mb-2">
                                {t('admin.superadmin.next')}
                              </Tag>
                              {nextMultiline ? (
                                <pre className="overflow-auto rounded-lg bg-white/80 p-3 text-xs text-slate-700">
                                  {String(nextFormatted || '-')}
                                </pre>
                              ) : (
                                <div className="font-semibold text-slate-700">
                                  {String(nextFormatted || '-')}
                                </div>
                              )}
                            </div>
                          </div>
                        ) : singleMultiline ? (
                          <pre className="mt-2 overflow-auto rounded-xl bg-slate-50 p-3 text-xs text-slate-700">
                            {String(singleFormatted || '-')}
                          </pre>
                        ) : (
                          <div className="mt-2 font-semibold">{String(singleFormatted || '-')}</div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <Empty description={t('admin.superadmin.noEventDetails')} />
              )}
            </Card>
          </div>
        ) : null}
      </Modal>

      <Modal
        title={t('admin.superadmin.manageRequestTitle')}
        open={billingRequestModalOpen}
        onCancel={() => {
          setBillingRequestModalOpen(false);
          setSelectedBillingRequest(null);
          billingRequestForm.resetFields();
        }}
        onOk={async () => {
          if (!selectedBillingRequest) return;

          try {
            const values = await billingRequestForm.validateFields();
            await billingRequestActions.updateBillingRequest.mutateAsync({
              billingRequestDocumentId: selectedBillingRequest.documentId,
              status: values.status,
              paymentMethod: values.paymentMethod || null,
              externalReference: String(values.externalReference || '').trim() || null,
              statusNotes: String(values.statusNotes || '').trim() || null,
            });

            message.success(t('admin.superadmin.requestUpdatedOk'));
            setBillingRequestModalOpen(false);
            setSelectedBillingRequest(null);
            billingRequestForm.resetFields();
          } catch (error: any) {
            if (error?.response?.data?.error?.details?.code === 'BILLING_REQUEST_PLAN_NOT_APPLIED') {
              message.error(t('admin.superadmin.requestPlanNotApplied'));
              return;
            }
            message.error(
              error?.response?.data?.error?.message || error?.message || t('admin.superadmin.requestUpdateFailed'),
            );
          }
        }}
        confirmLoading={billingRequestActions.updateBillingRequest.isPending}
        width={720}
      >
        {selectedBillingRequest ? (
          <div className="space-y-4">
            <Alert
              type="info"
              showIcon
              className="rounded-2xl"
              title={t('admin.superadmin.requestFor', {
                name: selectedBillingRequest.organization?.name || t('admin.superadmin.unnamedOrg'),
              })}
              description={t('admin.superadmin.requestedBy', {
                plan: formatPlanLabel(selectedBillingRequest.requestedPlan),
                user:
                  selectedBillingRequest.requestedBy?.email ||
                  selectedBillingRequest.requestedBy?.username ||
                  t('admin.superadmin.unknownUser'),
              })}
            />

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <Text type="secondary">{t('admin.superadmin.limitContext')}</Text>
                <div className="font-semibold">
                  {typeof selectedBillingRequest.currentCount === 'number' &&
                  typeof selectedBillingRequest.limitValue === 'number'
                    ? `${selectedBillingRequest.currentCount}/${selectedBillingRequest.limitValue}`
                    : '-'}
                </div>
              </div>
              <div>
                <Text type="secondary">{t('admin.superadmin.estimatedPrice')}</Text>
                <div className="font-semibold">
                  {formatBillingRequestPrice(selectedBillingRequest)}
                </div>
              </div>
              <div className="md:col-span-2">
                <Text type="secondary">{t('admin.superadmin.userNotes')}</Text>
                <div className="font-semibold">{selectedBillingRequest.notes || '-'}</div>
              </div>
            </div>

            <Alert
              type="warning"
              showIcon
              className="rounded-2xl"
              title={t('admin.superadmin.nextStepTitle')}
              description={t('admin.superadmin.nextStepBody')}
            />

            <Form form={billingRequestForm} layout="vertical">
              <div className="grid gap-4 md:grid-cols-2">
                <Form.Item
                  label={t('admin.superadmin.commercialStatus')}
                  name="status"
                  rules={[{ required: true, message: t('admin.superadmin.selectStatus') }]}
                >
                  <Select
                    options={[
                      { label: t('admin.superadmin.reqPending'), value: 'pending' },
                      { label: t('admin.superadmin.reqContacted'), value: 'contacted' },
                      { label: t('admin.superadmin.reqApproved'), value: 'approved' },
                      { label: t('admin.superadmin.reqRejected'), value: 'rejected' },
                      { label: t('admin.superadmin.reqFulfilled'), value: 'fulfilled' },
                    ]}
                  />
                </Form.Item>
                <Form.Item label={t('admin.superadmin.paymentMethod')} name="paymentMethod">
                  <Select
                    allowClear
                    options={[
                      { label: t('admin.superadmin.payTransfer'), value: 'manual_transfer' },
                      { label: 'Nequi', value: 'nequi' },
                      { label: 'WhatsApp', value: 'whatsapp' },
                      { label: 'Wompi', value: 'wompi' },
                      { label: 'Mercado Pago', value: 'mercadopago' },
                      { label: t('admin.superadmin.payOther'), value: 'other' },
                    ]}
                  />
                </Form.Item>
              </div>

              <Form.Item label={t('admin.superadmin.externalReference')} name="externalReference">
                <Input placeholder={t('admin.superadmin.externalReferencePlaceholder')} />
              </Form.Item>

              <Form.Item label={t('admin.superadmin.internalNotes')} name="statusNotes">
                <VoiceTextArea voiceSessionKey={`${selectedOrganization?.documentId || ""}:${selectedBillingRequest?.documentId || ""}:${billingRequestModalOpen}:${organizationModalOpen}`}
                  rows={4}
                  placeholder={t('admin.superadmin.internalNotesPlaceholder')}
                />
              </Form.Item>
            </Form>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <Text type="secondary">{t('admin.superadmin.lastStatus')}</Text>
                <div className="font-semibold">
                  {formatBillingRequestStatusLabel(selectedBillingRequest.status)}
                </div>
              </div>
              <div>
                <Text type="secondary">{t('admin.superadmin.handledBy')}</Text>
                <div className="font-semibold">
                  {selectedBillingRequest.handledBy?.email ||
                    selectedBillingRequest.handledBy?.username ||
                    '-'}
                </div>
              </div>
              <div>
                <Text type="secondary">{t('admin.superadmin.handledAt')}</Text>
                <div className="font-semibold">
                  {formatDate(selectedBillingRequest.handledAt || undefined)}
                </div>
              </div>
              <div>
                <Text type="secondary">{t('admin.superadmin.currentMethod')}</Text>
                <div className="font-semibold">
                  {formatPaymentMethodLabel(selectedBillingRequest.paymentMethod)}
                </div>
              </div>
            </div>

            <div className="flex justify-end">
              <Button
                type="primary"
                onClick={() => openOrganizationEditorFromBillingRequest(selectedBillingRequest)}
              >
                {t('admin.superadmin.openOrgApply')}
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        title={t('admin.projects.editOrganization')}
        open={organizationModalOpen}
        onCancel={closeOrganizationModal}
        footer={null}
        destroyOnHidden
      >
        <Form
          form={organizationForm}
          layout="vertical"
          onFinish={async (values) => {
            try {
              const updatedOrganizations = await organizationActions.updateOrganization.mutateAsync({
                plan: values.plan,
                status: values.status,
                planStatus: values.planStatus,
                planExpiresAt: values.planExpiresAt ? values.planExpiresAt.toISOString() : null,
                gracePeriodEndsAt: values.gracePeriodEndsAt
                  ? values.gracePeriodEndsAt.toISOString()
                  : null,
                aiLimit: typeof values.aiLimit === 'number' ? values.aiLimit : null,
                exportLimitMonthly:
                  typeof values.exportLimitMonthly === 'number' ? values.exportLimitMonthly : null,
                contactNumber: String(values.contactNumber || '').trim() || null,
                billingNotes: String(values.billingNotes || '').trim() || null,
                paymentMethod: values.paymentMethod || null,
                externalReference: String(values.externalReference || '').trim() || null,
              });
              message.success(t('admin.superadmin.orgUpdatedOk'));
              const savedPlan =
                updatedOrganizations.find(
                  (organization) => organization.documentId === selectedOrganization?.documentId,
                )?.plan || values.plan;
              if (
                billingRequestActivationContext &&
                !planSatisfiesRequest(savedPlan, billingRequestActivationContext.requestedPlan)
              ) {
                message.warning(
                  buildPendingRequestWarning(savedPlan, billingRequestActivationContext.requestedPlan),
                );
              } else if (billingRequestActivationContext) {
                try {
                  await billingRequestActions.updateBillingRequest.mutateAsync({
                    billingRequestDocumentId: billingRequestActivationContext.documentId,
                    status: 'fulfilled',
                    paymentMethod: values.paymentMethod || null,
                    externalReference: String(values.externalReference || '').trim() || null,
                    statusNotes:
                      `Plan ${values.plan} activado desde superadmin.` +
                      (values.planExpiresAt
                        ? ` Vence el ${values.planExpiresAt.format('DD/MM/YYYY HH:mm')}.`
                        : ''),
                  });
                } catch (billingRequestError: any) {
                  message.warning(
                    billingRequestError?.response?.data?.error?.details?.code ===
                      'BILLING_REQUEST_PLAN_NOT_APPLIED'
                      ? buildPendingRequestWarning(
                          savedPlan,
                          billingRequestActivationContext.requestedPlan,
                        )
                      : billingRequestError?.response?.data?.error?.message ||
                          t('admin.superadmin.planAppliedNotCompleted'),
                  );
                }
              }
              setSelectedOrganization(
                updatedOrganizations.find(
                  (organization) => organization.documentId === selectedOrganization?.documentId,
                ) || null,
              );
              closeOrganizationModal();
            } catch (error: any) {
              message.error(error?.response?.data?.error?.message || t('admin.superadmin.orgUpdateFailed'));
            }
          }}
        >
          {billingRequestActivationContext ? (
            <Alert
              type="success"
              showIcon
              title={t('admin.superadmin.guidedTitle')}
              description={t('admin.superadmin.guidedBody', {
                plan: formatPlanLabel(billingRequestActivationContext.requestedPlan),
                org: billingRequestActivationContext.organization?.name || t('admin.superadmin.theOrganization'),
              })}
              className="mb-4 rounded-2xl"
            />
          ) : null}
          {billingRequestActivationContext &&
          watchedOrganizationPlan &&
          !planSatisfiesRequest(watchedOrganizationPlan, billingRequestActivationContext.requestedPlan) ? (
            <Alert
              type="warning"
              showIcon
              title={t('admin.superadmin.planNotCovering', {
                plan: formatPlanLabel(billingRequestActivationContext.requestedPlan),
              })}
              className="mb-4 rounded-2xl"
            />
          ) : null}
          <Alert
            type="info"
            showIcon
            title={t('admin.superadmin.impactTitle')}
            description={t('admin.superadmin.impactBody')}
            className="mb-4 rounded-2xl"
          />
          <Form.Item
            label={t('admin.superadmin.colPlan')}
            name="plan"
            rules={[{ required: true, message: t('admin.superadmin.selectPlan') }]}
          >
            <Select
              options={[
                { label: 'Starter', value: 'starter' },
                { label: 'Growth', value: 'growth' },
                { label: 'Enterprise', value: 'enterprise' },
              ]}
            />
          </Form.Item>
          <Form.Item
            label={t('admin.superadmin.colOpStatus')}
            name="status"
            rules={[{ required: true, message: t('admin.superadmin.selectStatus') }]}
          >
            <Select
              options={[
                { label: t('admin.superadmin.opActive'), value: 'active' },
                { label: t('admin.superadmin.opInactive'), value: 'inactive' },
              ]}
            />
          </Form.Item>
          <Form.Item
            label={t('admin.superadmin.colPlanStatus')}
            name="planStatus"
            rules={[{ required: true, message: t('admin.superadmin.selectPlanStatus') }]}
          >
            <Select
              options={[
                { label: t('admin.superadmin.planActive'), value: 'active' },
                { label: t('admin.superadmin.planPastDue'), value: 'past_due' },
                { label: t('admin.superadmin.planCanceled'), value: 'canceled' },
              ]}
            />
          </Form.Item>
          <Form.Item
            label={t('admin.superadmin.planExpiresLabel')}
            name="planExpiresAt"
            extra={t('admin.superadmin.planExpiresExtra')}
          >
            <DatePicker showTime className="w-full" format={dateTimeFormat()} />
          </Form.Item>
          <Form.Item label={t('admin.superadmin.graceEndLabel')} name="gracePeriodEndsAt">
            <DatePicker showTime className="w-full" format={dateTimeFormat()} />
          </Form.Item>
          <Form.Item
            label={t('admin.superadmin.aiLimitLabel')}
            name="aiLimit"
            extra={t('admin.superadmin.leaveEmpty')}
          >
            <InputNumber min={0} precision={0} className="w-full" />
          </Form.Item>
          <Form.Item
            label={t('admin.superadmin.exportLimitLabel')}
            name="exportLimitMonthly"
            extra={t('admin.superadmin.leaveEmpty')}
          >
            <InputNumber min={0} precision={0} className="w-full" />
          </Form.Item>
          <Form.Item
            label={t('admin.superadmin.contactPhoneLabel')}
            name="contactNumber"
            extra={t('admin.superadmin.contactPhoneExtra')}
          >
            <Input placeholder="+57 300 123 4567" />
          </Form.Item>
          <Form.Item label={t('admin.superadmin.paymentMethod')} name="paymentMethod">
            <Select
              allowClear
              options={[
                { label: t('admin.superadmin.payManualTransfer'), value: 'manual_transfer' },
                { label: 'Nequi', value: 'nequi' },
                { label: 'WhatsApp', value: 'whatsapp' },
                { label: 'Wompi', value: 'wompi' },
                { label: 'MercadoPago', value: 'mercadopago' },
                { label: t('admin.superadmin.payOther'), value: 'other' },
              ]}
            />
          </Form.Item>
          <Form.Item label={t('admin.superadmin.externalReference')} name="externalReference">
            <Input placeholder={t('admin.superadmin.externalRefPlaceholder')} />
          </Form.Item>
          <Form.Item label={t('admin.superadmin.billingNotesLabel')} name="billingNotes">
            <VoiceTextArea voiceSessionKey={`${selectedOrganization?.documentId || ""}:${selectedBillingRequest?.documentId || ""}:${billingRequestModalOpen}:${organizationModalOpen}`} rows={4} placeholder={t('admin.superadmin.billingNotesPlaceholder')} />
          </Form.Item>
          <div className="flex justify-end gap-3">
            <Button onClick={closeOrganizationModal}>{t('common.cancel')}</Button>
            <Button type="primary" htmlType="submit" loading={organizationActions.updateOrganization.isPending}>
              {t('common.save')}
            </Button>
          </div>
        </Form>
      </Modal>
    </div>
  );
}
