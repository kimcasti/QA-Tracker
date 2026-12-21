import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { tr } from '../../../i18n/format';
import { labelProposalStatus, labelProposalType } from '../../../i18n/labels';
import {
  Button,
  Card,
  Col,
  Empty,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Row,
  Select,
  Space,
  Switch,
  Table,
  Tag,
  Typography,
  message,
} from 'antd';
import {
  DeleteOutlined,
  EditOutlined,
  PlusOutlined,
  StarFilled,
} from '@ant-design/icons';
import {
  ProjectProposalStatus,
  ProposalType,
  type ProjectProposal,
} from '../../../types';
import { useProjectProposals } from '../hooks/useProjectProposals';
import { formatPhaseCount, normalizeProjectServiceBillingPhases } from '../utils/billingPhases';
import { BillingPhasesEditor } from './BillingPhasesEditor';
import { isPrimarySwitchLocked } from '../utils/proposalSelection';

const { Title, Text } = Typography;

const proposalStatusValues = [
  ProjectProposalStatus.DRAFT,
  ProjectProposalStatus.SENT,
  ProjectProposalStatus.APPROVED,
  ProjectProposalStatus.REJECTED,
  ProjectProposalStatus.ARCHIVED,
];

const proposalTypeValues = [ProposalType.PHASES, ProposalType.SERVICES, ProposalType.MIXED];

const STATUS_COLORS: Record<ProjectProposalStatus, string> = {
  [ProjectProposalStatus.DRAFT]: 'default',
  [ProjectProposalStatus.SENT]: 'blue',
  [ProjectProposalStatus.APPROVED]: 'green',
  [ProjectProposalStatus.REJECTED]: 'red',
  [ProjectProposalStatus.ARCHIVED]: 'orange',
};

function getStatusTag(status: ProjectProposalStatus) {
  return <Tag color={STATUS_COLORS[status]}>{labelProposalStatus(status)}</Tag>;
}

function buildNextProposalName(proposals: ProjectProposal[]) {
  const highestSequence = proposals.reduce((maxValue, proposal) => {
    // El nombre propuesto sigue el idioma activo, pero se reconoce el de ambos idiomas.
    const nameMatch = String(proposal.name || '').match(/(?:propuesta|proposal)\s*(\d+)/i);
    const proposalNumberMatch = String(proposal.proposalNumber || '').match(/(\d+)/);
    const candidate = Number(nameMatch?.[1] || proposalNumberMatch?.[1] || 0);

    return Number.isFinite(candidate) && candidate > maxValue ? candidate : maxValue;
  }, 0);

  return tr('project.proposals.default_name', { number: String(highestSequence + 1).padStart(3, '0') });
}

function buildNextProposalNumber(proposals: ProjectProposal[]) {
  const highestSequence = proposals.reduce((maxValue, proposal) => {
    const proposalNumberMatch = String(proposal.proposalNumber || '').match(/(\d+)/);
    const nameMatch = String(proposal.name || '').match(/(?:propuesta|proposal)\s*(\d+)/i);
    const candidate = Number(proposalNumberMatch?.[1] || nameMatch?.[1] || 0);

    return Number.isFinite(candidate) && candidate > maxValue ? candidate : maxValue;
  }, 0);

  return `PROP-${String(highestSequence + 1).padStart(3, '0')}`;
}

type Props = {
  projectId: string;
  /** Crear, editar y eliminar propuestas son rutas ADMIN (Owner y QA Lead). */
  canManage: boolean;
};

export function ProjectProposalManager({ projectId, canManage }: Props) {
  const { t } = useTranslation();
  const proposalStatusOptions = proposalStatusValues.map(value => ({ label: labelProposalStatus(value, t), value }));
  const proposalTypeOptions = proposalTypeValues.map(value => ({ label: labelProposalType(value, t), value }));
  const { data: proposals = [], isLoading, save, delete: deleteProposal, isSaving } =
    useProjectProposals(projectId);
  const [form] = Form.useForm();
  const watchedCurrency = Form.useWatch('currency', form) as string | undefined;
  const [editingProposal, setEditingProposal] = useState<ProjectProposal | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const primarySwitchLocked = isPrimarySwitchLocked(editingProposal);
  const primaryProposal = proposals.find(proposal => proposal.isPrimary) || proposals[0] || null;

  const closeModal = () => {
    setEditingProposal(null);
    setIsModalOpen(false);
    form.resetFields();
  };

  const openCreateModal = () => {
    setEditingProposal(null);
    form.setFieldsValue({
      name: buildNextProposalName(proposals),
      status: ProjectProposalStatus.DRAFT,
      isPrimary: proposals.length === 0,
      proposalType: ProposalType.PHASES,
      currency: 'USD',
      serviceBillingPhases: [],
    });
    setIsModalOpen(true);
  };

  const openEditModal = (proposal: ProjectProposal) => {
    setEditingProposal(proposal);
    form.setFieldsValue({
      ...proposal,
    });
    setIsModalOpen(true);
  };

  const handleSave = async () => {
    try {
      const values = await form.validateFields();
      await save({
        documentId: editingProposal?.documentId,
        id: editingProposal?.id || `proposal-${Date.now()}`,
        projectId,
        name: String(values.name || '').trim(),
        status: values.status,
        isPrimary: primarySwitchLocked || values.isPrimary === true,
        serviceBillingPhases: normalizeProjectServiceBillingPhases(values.serviceBillingPhases),
        proposalType: values.proposalType || undefined,
        proposalSentAt: values.proposalSentAt || '',
        projectStartAt: values.projectStartAt || '',
        contractNumber: String(values.contractNumber || '').trim(),
        proposalNumber:
          String(editingProposal?.proposalNumber || '').trim() || buildNextProposalNumber(proposals),
        currency: String(values.currency || '').trim() || 'USD',
        paymentTermsDays:
          typeof values.paymentTermsDays === 'number' && Number.isFinite(values.paymentTermsDays)
            ? values.paymentTermsDays
            : undefined,
        proposalOwner: String(values.proposalOwner || '').trim(),
      });
      message.success(editingProposal ? t('project.proposals.updated') : t('project.proposals.created'));
      closeModal();
    } catch (error) {
      if (typeof error === 'object' && error !== null && 'errorFields' in error) return;
      console.error('Proposal save failed:', error);
      message.error(t('project.proposals.save_failed'));
    }
  };

  const handleDelete = async (proposal: ProjectProposal) => {
    if (!proposal.documentId) return;

    try {
      await deleteProposal(proposal.documentId);
      message.success(t('project.proposals.deleted'));
    } catch (error) {
      console.error('Proposal delete failed:', error);
      message.error(t('project.proposals.delete_failed'));
    }
  };

  const handleSetPrimary = async (proposal: ProjectProposal) => {
    try {
      await save({
        ...proposal,
        isPrimary: true,
        serviceBillingPhases: normalizeProjectServiceBillingPhases(proposal.serviceBillingPhases),
      });
      message.success(t('project.proposals.primary_updated'));
    } catch (error) {
      console.error('Set primary proposal failed:', error);
      message.error(t('project.proposals.primary_failed'));
    }
  };

  const columns = [
    {
      title: t('project.proposals.column_proposal'),
      dataIndex: 'name',
      key: 'name',
      render: (_: string, record: ProjectProposal) => (
        <div>
          <Space size={8}>
            <Text strong>{record.name}</Text>
            {record.isPrimary ? <Tag color="gold">{t('project.proposals.primary')}</Tag> : null}
          </Space>
          <div className="mt-1">
            <Text type="secondary">
              {record.proposalNumber ? t('project.proposals.number', { number: record.proposalNumber }) : t('project.proposals.no_number')}
            </Text>
          </div>
        </div>
      ),
    },
    {
      title: t('project.proposals.column_status'),
      dataIndex: 'status',
      key: 'status',
      render: (value: ProjectProposalStatus) => getStatusTag(value),
    },
    {
      title: t('project.proposals.column_owner'),
      dataIndex: 'proposalOwner',
      key: 'proposalOwner',
      render: (value?: string) => value || t('project.proposals.not_defined'),
    },
    {
      title: t('project.proposals.column_phases'),
      key: 'serviceBillingPhases',
      render: (_: unknown, record: ProjectProposal) => {
        const phases = normalizeProjectServiceBillingPhases(record.serviceBillingPhases);
        return formatPhaseCount(phases.length);
      },
    },
    {
      title: t('project.proposals.column_actions'),
      key: 'actions',
      render: (_: unknown, record: ProjectProposal) => (
        <Space wrap>
          {!record.isPrimary && canManage ? (
            <Button type="link" onClick={() => void handleSetPrimary(record)}>
              {t('project.proposals.mark_primary')}
            </Button>
          ) : null}
          {canManage ? (
            <>
              <Button type="text" icon={<EditOutlined />} onClick={() => openEditModal(record)} />
              <Popconfirm title={t('project.proposals.delete_confirm')} onConfirm={() => void handleDelete(record)}>
                <Button type="text" danger icon={<DeleteOutlined />} />
              </Popconfirm>
            </>
          ) : null}
        </Space>
      ),
    },
  ];

  return (
    <div className="mt-6 space-y-6">
      <Card className="rounded-2xl border-gray-100">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <Title level={4}>{t('project.proposals.title')}</Title>
            <Text type="secondary">
              {t('project.proposals.subtitle')}
            </Text>
          </div>
          {canManage ? (
            <Space wrap>
              <Button
                type="primary"
                icon={<PlusOutlined />}
                onClick={openCreateModal}
              >
                {t('project.proposals.new')}
              </Button>
            </Space>
          ) : null}
        </div>

        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-4">
          <div className="rounded-2xl border border-slate-100 bg-slate-50/70 px-4 py-4">
            <Text className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {t('project.proposals.total')}
            </Text>
            <Title level={3} className="!mb-0 !mt-2">
              {proposals.length}
            </Title>
          </div>
          <div className="rounded-2xl border border-slate-100 bg-slate-50/70 px-4 py-4">
            <Text className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {t('project.proposals.sent')}
            </Text>
            <Title level={3} className="!mb-0 !mt-2">
              {proposals.filter(proposal => proposal.status === ProjectProposalStatus.SENT).length}
            </Title>
          </div>
          <div className="rounded-2xl border border-slate-100 bg-slate-50/70 px-4 py-4">
            <Text className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {t('project.proposals.approved')}
            </Text>
            <Title level={3} className="!mb-0 !mt-2">
              {proposals.filter(proposal => proposal.status === ProjectProposalStatus.APPROVED).length}
            </Title>
          </div>
          <div className="rounded-2xl border border-slate-100 bg-slate-50/70 px-4 py-4">
            <Text className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {t('project.proposals.primary_proposal')}
            </Text>
            <Text className="mt-2 block text-sm font-medium text-slate-700">
              {primaryProposal?.name || t('project.proposals.not_defined_f')}
            </Text>
          </div>
        </div>

        {primaryProposal ? (
          <div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50/70 px-5 py-4">
            <Space size={10} wrap>
              <StarFilled className="text-amber-500" />
              <Text strong>{primaryProposal.name}</Text>
              {getStatusTag(primaryProposal.status)}
            </Space>
            <div className="mt-2 grid grid-cols-1 gap-2 text-sm text-slate-600 md:grid-cols-3">
              <span>{primaryProposal.proposalNumber || t('project.proposals.no_number')}</span>
              <span>{primaryProposal.proposalOwner || t('project.proposals.no_owner')}</span>
              <span>{primaryProposal.currency || 'USD'}</span>
            </div>
          </div>
        ) : null}
      </Card>

      <Card className="rounded-2xl border-gray-100">
        {proposals.length === 0 && !isLoading ? (
          <Empty description={t('project.proposals.empty')} />
        ) : (
          <Table
            columns={columns}
            dataSource={proposals}
            rowKey={record => record.documentId || record.id}
            loading={isLoading}
            pagination={false}
            scroll={{ x: 'max-content' }}
            className="overflow-hidden rounded-2xl border border-slate-100"
          />
        )}
      </Card>

      <Modal
        title={editingProposal ? t('project.proposals.edit') : t('project.proposals.new')}
        open={isModalOpen}
        onCancel={closeModal}
        onOk={() => void handleSave()}
        okText={editingProposal ? t('project.proposals.save_changes') : t('project.proposals.create')}
        cancelText={t('common.cancel')}
        width={860}
        confirmLoading={isSaving}
        destroyOnHidden
      >
        <Form form={form} layout="vertical" className="mt-4">
          <Row gutter={16}>
            <Col xs={24} md={14}>
              <Form.Item
                name="name"
                label={t('project.proposals.name')}
                rules={[{ required: true, message: t('project.proposals.name_required') }]}
              >
                <Input placeholder={t('project.proposals.name_placeholder')} />
              </Form.Item>
            </Col>
            <Col xs={24} md={5}>
              <Form.Item
                name="status"
                label={t('project.proposals.column_status')}
                rules={[{ required: true, message: t('project.proposals.field_required') }]}
              >
                <Select options={proposalStatusOptions} />
              </Form.Item>
            </Col>
            <Col xs={24} md={5}>
              <Form.Item
                name="isPrimary"
                label={t('project.proposals.primary')}
                valuePropName="checked"
                extra={primarySwitchLocked ? t('project.proposals.primary_locked') : undefined}
              >
                <Switch checkedChildren={t('project.proposals.yes')} unCheckedChildren={t('project.proposals.no')} disabled={primarySwitchLocked} />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col xs={24} md={8}>
              <Form.Item name="proposalType" label={t('project.proposals.type')}>
                <Select options={proposalTypeOptions} />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="proposalSentAt" label={t('project.proposals.sent_at')}>
                <Input type="date" />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="projectStartAt" label={t('project.proposals.start_at')}>
                <Input type="date" />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col xs={24} md={12}>
              <Form.Item name="contractNumber" label={t('project.proposals.contract_number')}>
                <Input placeholder={t('project.proposals.contract_placeholder')} />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="proposalOwner" label={t('project.proposals.column_owner')}>
                <Input placeholder={t('project.proposals.owner_placeholder')} />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col xs={24} md={8}>
              <Form.Item name="currency" label={t('project.proposals.currency')}>
                <Input placeholder="USD" />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="paymentTermsDays" label={t('project.proposals.payment_terms')}>
                <InputNumber className="!w-full" min={0} controls={false} />
              </Form.Item>
            </Col>
          </Row>

          <BillingPhasesEditor currency={watchedCurrency} />
        </Form>
      </Modal>
    </div>
  );
}
