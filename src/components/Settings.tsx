import VoiceTextArea from './VoiceTextArea';
import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { labelAutomationStatus, labelAutomationType, labelDeliveryUnitStatus, labelDeliveryUnitType, labelPriority, labelTestType } from '../i18n/labels';
import { JiraAccountSettings } from '../modules/jira/components/JiraAccountSettings';
import { JiraProjectSettings } from '../modules/jira/components/JiraProjectSettings';
import { AssistantExtensionCard } from '../modules/assistant/components/AssistantExtensionCard';
import {
  Button,
  Card,
  DatePicker,
  Form,
  Input,
  InputNumber,
  message,
  Modal,
  Popconfirm,
  Select,
  Space,
  Switch,
  Table,
  Tooltip,
  Tag,
  Typography,
} from 'antd';
import {
  AppstoreOutlined,
  CalendarOutlined,
  CheckCircleFilled,
  ArrowRightOutlined,
  CloseOutlined,
  DeleteOutlined,
  EditOutlined,
  FileTextOutlined,
  FolderOpenOutlined,
  PlusOutlined,
  SearchOutlined,
  TeamOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { SettingsGuideControls } from './guides/SettingsGuideControls';
import {
  buildProjectSetupChecklist,
  hasProjectContext,
  type ProjectSetupItemKey,
} from './guides/projectSetupChecklist';
import {
  DEFAULT_SETTINGS_SECTION,
  SETTINGS_SECTION_PARAM,
  resolveSettingsSection,
  type SettingsSectionKey,
} from './guides/settingsSections';
import { useProjects } from '../modules/projects/hooks/useProjects';
import { deliveryActivityCategoryOptions, labelDeliveryActivityCategory } from '../modules/delivery-activity-templates/constants/categories';
import { useDeliveryActivityTemplates } from '../modules/delivery-activity-templates/hooks/useDeliveryActivityTemplates';
import { useDeliveryUnits } from '../modules/delivery-units/hooks/useDeliveryUnits';
import { ProjectProposalManager } from '../modules/project-proposals/components/ProjectProposalManager';
import { useProjectProposals } from '../modules/project-proposals/hooks/useProjectProposals';
import {
  formatAmountWithCurrencyCode,
  resolveDeliveryUnitCurrency,
} from '../modules/project-proposals/utils/currency';
import { useFunctionalities } from '../modules/functionalities/hooks/useFunctionalities';
import {
  getDeliveryUnitProgressPercent,
  getDeliveryUnitStatusMismatch,
} from '../modules/delivery-units/utils/statusMismatch';
import { getSelectableProposals } from '../modules/project-proposals/utils/proposalSelection';
import { useModules } from '../modules/settings/hooks/useModules';
import { useRoles } from '../modules/settings/hooks/useRoles';
import { useSprints } from '../modules/settings/hooks/useSprints';
import { useTestCaseTemplates } from '../modules/test-case-templates/hooks/useTestCaseTemplates';
import { caseTypeOptions, normalizeCaseType, caseToolOptions, validatedCaseTool } from '../modules/test-cases/utils/caseAuthoring';
import { buildModuleDeletionDescription, countFunctionalitiesInModule } from '../modules/settings/utils/moduleDeletion';
import { formatShortDate } from '../modules/settings/utils/formatShortDate';
import { useWorkspaceAccess } from '../modules/workspace/hooks/useWorkspaceAccess';
import {
  AutomationStatus,
  AutomationType,
  DeliveryUnitStatus,
  DeliveryUnitType,
  Module,
  Priority,
  Role,
  Sprint,
  TestCaseTemplate,
  TestStatus,
  TestType,
  deriveAutomationStatus,
  isAutomatedCoverageStatus,
  type DeliveryActivityTemplate,
  type DeliveryUnit,
} from '../types';

const { Title, Text } = Typography;
const { RangePicker } = DatePicker;
const { Option } = Select;

interface SettingsProps {
  projectId: string;
}

type SettingsTabKey = SettingsSectionKey;
type SettingsItem = Sprint | Role | Module | TestCaseTemplate | null;

const templatePriorityOptions = Object.values(Priority);
const templateAutomationStatusOptions = Object.values(AutomationStatus);
const templateAutomationTypeOptions = Object.values(AutomationType);
const deliveryUnitTypeOptions = Object.values(DeliveryUnitType);
const deliveryUnitStatusOptions = Object.values(DeliveryUnitStatus);

// Los valores del estado del sprint son los que se guardan en la base: solo cambia la etiqueta.
const SPRINT_STATUS_KEYS: Record<string, string> = {
  Planeado: 'settings.sprint_status.planned',
  'En Progreso': 'settings.sprint_status.in_progress',
  Completado: 'settings.sprint_status.completed',
};

function labelSprintStatus(value: string | undefined, t: TFunction) {
  const key = value ? SPRINT_STATUS_KEYS[value] : undefined;
  return key ? t(key) : value || '';
}

const SPRINT_STATUS_VALUES = Object.keys(SPRINT_STATUS_KEYS);

function formatDeliveryUnitType(type: DeliveryUnitType, t: TFunction) {
  return labelDeliveryUnitType(Object.values(DeliveryUnitType).includes(type) ? type : DeliveryUnitType.OTHER, t);
}

function formatDeliveryUnitStatus(status: DeliveryUnitStatus, t: TFunction) {
  return labelDeliveryUnitStatus(
    Object.values(DeliveryUnitStatus).includes(status) ? status : DeliveryUnitStatus.PLANNED,
    t,
  );
}

function renderDeliveryUnitStatusTag(status: DeliveryUnitStatus, t: TFunction) {
  const colorMap: Record<DeliveryUnitStatus, string> = {
    [DeliveryUnitStatus.PLANNED]: 'default',
    [DeliveryUnitStatus.IN_PROGRESS]: 'blue',
    [DeliveryUnitStatus.COMPLETED]: 'green',
    [DeliveryUnitStatus.PAUSED]: 'orange',
    [DeliveryUnitStatus.CANCELLED]: 'red',
  };

  return (
    <Tag color={colorMap[status]} className="rounded-full border-none px-3 py-0.5 font-medium">
      {formatDeliveryUnitStatus(status, t)}
    </Tag>
  );
}

const Settings: React.FC<SettingsProps> = ({ projectId }) => {
  const { t } = useTranslation();
  const { isViewer, canManageProposals } = useWorkspaceAccess();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { data: projects = [], isSuccess: projectsLoaded } = useProjects();
  const {
    data: sprints = [],
    save: saveSprint,
    delete: deleteSprint,
    isSuccess: sprintsLoaded,
  } = useSprints(projectId);
  const { data: roles = [], save: saveRole, delete: deleteRole, isSuccess: rolesLoaded } = useRoles(projectId);
  const {
    data: modules = [],
    save: saveModule,
    delete: deleteModule,
    isSuccess: modulesLoaded,
  } = useModules(projectId);
  const {
    data: projectFunctionalities,
    isError: functionalitiesFailed,
    isSuccess: functionalitiesLoaded,
  } = useFunctionalities(projectId);
  const {
    data: templates = [],
    save: saveTemplate,
    delete: deleteTemplate,
    isLoading: isLoadingTemplates,
    error: templatesError,
  } = useTestCaseTemplates(projectId);
  const {
    data: deliveryUnits = [],
    save: saveDeliveryUnit,
    delete: deleteDeliveryUnit,
    isSaving: isSavingDeliveryUnit,
  } = useDeliveryUnits(projectId);
  const {
    data: deliveryActivityTemplates = [],
    save: saveDeliveryActivityTemplate,
    delete: deleteDeliveryActivityTemplate,
    isSaving: isSavingDeliveryActivityTemplate,
  } = useDeliveryActivityTemplates(projectId);
  const { data: projectProposals = [] } = useProjectProposals(projectId);

  const activeTab = resolveSettingsSection(searchParams.get(SETTINGS_SECTION_PARAM));
  const [isModalVisible, setIsModalVisible] = useState(false);
  const [isDeliveryUnitModalVisible, setIsDeliveryUnitModalVisible] = useState(false);
  const [isDeliveryActivityModalVisible, setIsDeliveryActivityModalVisible] = useState(false);
  const [editingItem, setEditingItem] = useState<SettingsItem>(null);
  const [editingDeliveryUnit, setEditingDeliveryUnit] = useState<DeliveryUnit | null>(null);
  const [editingDeliveryActivity, setEditingDeliveryActivity] =
    useState<DeliveryActivityTemplate | null>(null);
  const [deliveryActivitySearch, setDeliveryActivitySearch] = useState('');
  const [deliveryActivityCategoryFilter, setDeliveryActivityCategoryFilter] = useState<string>();
  const [form] = Form.useForm();
  const [deliveryUnitForm] = Form.useForm();
  const watchedProposalDocumentId = Form.useWatch('proposalDocumentId', deliveryUnitForm) as
    | string
    | undefined;
  const deliveryUnitFormCurrency = resolveDeliveryUnitCurrency(
    watchedProposalDocumentId,
    projectProposals,
  );
  const [deliveryActivityForm] = Form.useForm();

  const closeModal = () => {
    setEditingItem(null);
    setIsModalVisible(false);
    form.resetFields();
  };

  const closeDeliveryUnitModal = () => {
    setEditingDeliveryUnit(null);
    setIsDeliveryUnitModalVisible(false);
    deliveryUnitForm.resetFields();
  };

  const closeDeliveryActivityModal = () => {
    setEditingDeliveryActivity(null);
    setIsDeliveryActivityModalVisible(false);
    deliveryActivityForm.resetFields();
  };

  const handleTabChange = (key: string) => {
    const nextSection = resolveSettingsSection(key);
    setSearchParams(
      previous => {
        const next = new URLSearchParams(previous);
        if (nextSection === DEFAULT_SETTINGS_SECTION) next.delete(SETTINGS_SECTION_PARAM);
        else next.set(SETTINGS_SECTION_PARAM, nextSection);
        return next;
      },
      { replace: true },
    );
    if (isModalVisible) closeModal();
    if (isDeliveryUnitModalVisible) closeDeliveryUnitModal();
    if (isDeliveryActivityModalVisible) closeDeliveryActivityModal();
  };

  const handleOpenModal = (item: SettingsItem = null) => {
    setEditingItem(item);

    if (item) {
      if (activeTab === 'sprints') {
        const sprint = item as Sprint;
        form.setFieldsValue({
          ...sprint,
          period: sprint.startDate && sprint.endDate
            ? [dayjs(sprint.startDate), dayjs(sprint.endDate)]
            : undefined,
        });
      } else if (activeTab === 'templates') {
        const template = item as TestCaseTemplate;
        form.setFieldsValue({
          ...template,
          automationStatus: deriveAutomationStatus(template),
          isAutomated: Boolean(template.isAutomated),
        });
      } else {
        form.setFieldsValue(item);
      }
    } else {
      form.resetFields();
      if (activeTab === 'sprints') {
        form.setFieldsValue({ status: 'Planeado' });
      }
      if (activeTab === 'templates') {
        form.setFieldsValue({
          testType: TestType.FUNCTIONAL,
          priority: Priority.MEDIUM,
          automationStatus: AutomationStatus.NOT_AUTOMATED,
          isAutomated: false,
        });
      }
    }

    setIsModalVisible(true);
  };

  const handleOpenDeliveryUnitModal = (item: DeliveryUnit | null = null) => {
    setEditingDeliveryUnit(item);

    if (item) {
      deliveryUnitForm.setFieldsValue({
        ...item,
        proposalDocumentId: item.proposalDocumentId,
        activityIds: item.activityIds || [],
      });
    } else {
      deliveryUnitForm.setFieldsValue({
        type: DeliveryUnitType.PHASE,
        status: DeliveryUnitStatus.PLANNED,
        sortOrder: deliveryUnits.length,
        proposalDocumentId: undefined,
        activityIds: [],
      });
    }

    setIsDeliveryUnitModalVisible(true);
  };

  const handleOpenDeliveryActivityModal = (item: DeliveryActivityTemplate | null = null) => {
    setEditingDeliveryActivity(item);

    if (item) {
      deliveryActivityForm.setFieldsValue(item);
    } else {
      deliveryActivityForm.setFieldsValue({
        isActive: true,
        category: undefined,
      });
    }

    setIsDeliveryActivityModalVisible(true);
  };

  const handleSave = async (values: any) => {
    const generatedId =
      editingItem?.id ||
      `${activeTab === 'sprints' ? 'S' : activeTab === 'roles' ? 'R' : activeTab === 'modules' ? 'M' : 'T'}${Date.now()}`;

    const payload: any = {
      id: generatedId,
      projectId,
      ...values,
    };

    if (activeTab === 'sprints') {
      payload.startDate = values.period[0].format('YYYY-MM-DD');
      payload.endDate = values.period[1].format('YYYY-MM-DD');
      delete payload.period;
    }

    if (activeTab === 'templates') {
      payload.automationStatus = values.automationStatus || AutomationStatus.NOT_AUTOMATED;
      payload.isAutomated = isAutomatedCoverageStatus(payload.automationStatus);
      payload.testType = normalizeCaseType(values.testType, (editingItem as TestCaseTemplate | null)?.testType);
      payload.automationTool = validatedCaseTool(values.automationTool, payload.automationStatus,
        (editingItem as TestCaseTemplate | null)?.automationTool,
        editingItem ? { originalAutomationStatus: deriveAutomationStatus(editingItem as TestCaseTemplate) } : undefined);
    }

    try {
      if (activeTab === 'sprints') await saveSprint(payload);
      else if (activeTab === 'roles') await saveRole(payload);
      else if (activeTab === 'modules') await saveModule(payload);
      else if (activeTab === 'templates') await saveTemplate(payload);

      message.success(t(`settings.${activeTab}.saved`));
      closeModal();
    } catch (error) {
      console.error(`Error saving ${activeTab}:`, error);
      message.error(t(`settings.${activeTab}.save_failed`));
    }
  };

  const handleDelete = async (id: string) => {
    try {
      if (activeTab === 'sprints') await deleteSprint(id);
      else if (activeTab === 'roles') await deleteRole(id);
      else if (activeTab === 'modules') await deleteModule(id);
      else if (activeTab === 'templates') await deleteTemplate(id);

      message.success(t('settings.deleted'));
    } catch (error) {
      console.error(`Error deleting ${activeTab}:`, error);
      message.error(t('settings.delete_failed'));
    }
  };

  const handleSaveDeliveryUnit = async () => {
    try {
      const values = await deliveryUnitForm.validateFields();
      await saveDeliveryUnit({
        documentId: editingDeliveryUnit?.documentId,
        id: editingDeliveryUnit?.id || `delivery-unit-${Date.now()}`,
        projectId,
        name: String(values.name || '').trim(),
        proposalDocumentId: values.proposalDocumentId || undefined,
        type: values.type,
        baseDescription: String(values.baseDescription || '').trim(),
        startDate: values.startDate || '',
        estimatedEndDate: values.estimatedEndDate || '',
        periodLabel: String(values.periodLabel || '').trim(),
        amount:
          typeof values.amount === 'number' && Number.isFinite(values.amount)
            ? values.amount
            : undefined,
        status: values.status,
        sortOrder:
          typeof values.sortOrder === 'number' && Number.isFinite(values.sortOrder)
            ? values.sortOrder
            : editingDeliveryUnit?.sortOrder ?? deliveryUnits.length,
        activityIds: Array.isArray(values.activityIds) ? values.activityIds : [],
      });
      message.success(t('settings.units.saved'));
      closeDeliveryUnitModal();
    } catch (error) {
      if (typeof error === 'object' && error !== null && 'errorFields' in error) return;
      console.error('Delivery unit save failed:', error);
      message.error(t('settings.units.save_failed'));
    }
  };

  const handleSaveDeliveryActivity = async () => {
    try {
      const values = await deliveryActivityForm.validateFields();
      await saveDeliveryActivityTemplate({
        documentId: editingDeliveryActivity?.documentId,
        id: editingDeliveryActivity?.id || `delivery-activity-${Date.now()}`,
        projectId,
        name: String(values.name || '').trim(),
        category: String(values.category || '').trim(),
        isActive: values.isActive !== false,
      });
      message.success(t('settings.activities.saved'));
      closeDeliveryActivityModal();
    } catch (error) {
      if (typeof error === 'object' && error !== null && 'errorFields' in error) return;
      console.error('Delivery activity save failed:', error);
      message.error(t('settings.activities.save_failed'));
    }
  };

  const handleDeleteDeliveryUnit = async (item: DeliveryUnit) => {
    if (!item.documentId) return;

    try {
      await deleteDeliveryUnit(item.documentId);
      message.success(t('settings.units.deleted'));
    } catch (error) {
      console.error('Delivery unit delete failed:', error);
      message.error(t('settings.units.delete_failed'));
    }
  };

  const handleDeleteDeliveryActivity = async (item: DeliveryActivityTemplate) => {
    if (!item.documentId) return;

    try {
      await deleteDeliveryActivityTemplate(item.documentId);
      message.success(t('settings.activities.deleted'));
    } catch (error) {
      console.error('Delivery activity delete failed:', error);
      message.error(t('settings.activities.delete_failed'));
    }
  };

  const normalizedDeliveryActivitySearch = deliveryActivitySearch.trim().toLowerCase();

  const filteredDeliveryActivityTemplates = deliveryActivityTemplates.filter(template => {
    const matchesSearch =
      !normalizedDeliveryActivitySearch ||
      template.name.toLowerCase().includes(normalizedDeliveryActivitySearch) ||
      String(template.category || '')
        .toLowerCase()
        .includes(normalizedDeliveryActivitySearch) ||
      labelDeliveryActivityCategory(template.category)
        .toLowerCase()
        .includes(normalizedDeliveryActivitySearch);

    const matchesCategory =
      !deliveryActivityCategoryFilter || template.category === deliveryActivityCategoryFilter;

    return matchesSearch && matchesCategory;
  });

  const sprintColumns = [
    {
      title: t('settings.columns.name'),
      dataIndex: 'name',
      key: 'name',
      render: (text: string) => <Text strong>{text}</Text>,
    },
    {
      title: t('settings.columns.period'),
      key: 'period',
      render: (_: unknown, record: Sprint) => (
        <Text type="secondary">
          {record.startDate && record.endDate
            ? `${formatShortDate(record.startDate)} - ${formatShortDate(record.endDate)}`
            : t('settings.sprints.dates_pending')}
        </Text>
      ),
    },
    {
      title: t('settings.columns.status'),
      dataIndex: 'status',
      key: 'status',
      render: (value: string) => labelSprintStatus(value, t),
    },
    {
      title: t('settings.columns.actions'),
      key: 'actions',
      render: (_: unknown, record: Sprint) => (
        <Space>
          {!isViewer ? (
            <Button type="text" icon={<EditOutlined />} onClick={() => handleOpenModal(record)} />
          ) : null}
        </Space>
      ),
    },
  ];

  const roleColumns = [
    {
      title: t('settings.columns.role_name'),
      dataIndex: 'name',
      key: 'name',
      render: (text: string) => <Text strong>{text}</Text>,
    },
    { title: t('settings.columns.description'), dataIndex: 'description', key: 'description' },
    {
      title: t('settings.columns.actions'),
      key: 'actions',
      render: (_: unknown, record: Role) => (
        <Space>
          {!isViewer ? (
            <>
              <Button type="text" icon={<EditOutlined />} onClick={() => handleOpenModal(record)} />
              <Popconfirm title={t('settings.roles.delete_confirm')} onConfirm={() => handleDelete(record.id)}>
                <Button type="text" danger icon={<DeleteOutlined />} />
              </Popconfirm>
            </>
          ) : null}
        </Space>
      ),
    },
  ];

  const moduleColumns = [
    {
      title: t('settings.columns.module_name'),
      dataIndex: 'name',
      key: 'name',
      render: (text: string) => <Text strong>{text}</Text>,
    },
    { title: t('settings.columns.description'), dataIndex: 'description', key: 'description' },
    {
      title: t('settings.columns.actions'),
      key: 'actions',
      render: (_: unknown, record: Module) => (
        <Space>
          {!isViewer ? (
            <>
              <Button type="text" icon={<EditOutlined />} onClick={() => handleOpenModal(record)} />
              <Popconfirm
                title={t('settings.modules.delete_confirm')}
                description={buildModuleDeletionDescription(
                  countFunctionalitiesInModule(record.name, functionalitiesFailed ? null : projectFunctionalities),
                )}
                okText={t('common.delete')}
                okButtonProps={{ danger: true }}
                cancelText={t('common.cancel')}
                onConfirm={() => handleDelete(record.id)}
              >
                <Button type="text" danger icon={<DeleteOutlined />} />
              </Popconfirm>
            </>
          ) : null}
        </Space>
      ),
    },
  ];

  const templateColumns = [
    {
      title: t('settings.columns.template_name'),
      dataIndex: 'name',
      key: 'name',
      render: (text: string) => <Text strong>{text}</Text>,
    },
    {
      title: t('settings.columns.module'),
      dataIndex: 'moduleName',
      key: 'moduleName',
      render: (text: string) => <Text>{text || t('settings.templates.no_module')}</Text>,
    },
    {
      title: t('settings.columns.type'),
      dataIndex: 'testType',
      key: 'testType',
      render: (value: string) => labelTestType(value, t),
    },
    {
      title: t('settings.columns.actions'),
      key: 'actions',
      render: (_: unknown, record: TestCaseTemplate) => (
        <Space>
          {!isViewer ? (
            <>
              <Button type="text" icon={<EditOutlined />} onClick={() => handleOpenModal(record)} />
              <Popconfirm title={t('settings.templates.delete_confirm')} onConfirm={() => handleDelete(record.id)}>
                <Button type="text" danger icon={<DeleteOutlined />} />
              </Popconfirm>
            </>
          ) : null}
        </Space>
      ),
    },
  ];

  const deliveryUnitColumns = [
    {
      title: t('settings.columns.name'),
      dataIndex: 'name',
      key: 'name',
      render: (text: string) => <Text strong>{text}</Text>,
    },
    {
      title: t('settings.columns.proposal'),
      dataIndex: 'proposalName',
      key: 'proposalName',
      render: (_: string, record: DeliveryUnit) =>
        record.proposalName ? (
          <div>
            <Text strong>{record.proposalName}</Text>
            <Text className="mt-1 block text-xs text-slate-500">
              {record.proposalOwner || t('settings.units.no_owner')}
            </Text>
          </div>
        ) : (
          <Text type="secondary">{t('settings.units.no_proposal')}</Text>
        ),
    },
    {
      title: t('settings.columns.type'),
      dataIndex: 'type',
      key: 'type',
      render: (value: DeliveryUnitType) => (
        <Tag className="rounded-full border-none bg-slate-100 px-3 py-0.5 text-slate-600">
          {formatDeliveryUnitType(value, t)}
        </Tag>
      ),
    },
    {
      title: t('settings.columns.period_dates'),
      key: 'period',
      render: (_: unknown, record: DeliveryUnit) => {
        if (record.periodLabel?.trim()) {
          return <Text>{record.periodLabel}</Text>;
        }

        if (record.startDate || record.estimatedEndDate) {
          return (
            <Text>
              {(record.startDate && formatShortDate(record.startDate)) || '-'} -{' '}
              {(record.estimatedEndDate && formatShortDate(record.estimatedEndDate)) || '-'}
            </Text>
          );
        }

        return <Text type="secondary">{t('settings.units.no_period')}</Text>;
      },
    },
    {
      title: t('settings.columns.activities'),
      key: 'activities',
      render: (_: unknown, record: DeliveryUnit) => (
        <Tag className="rounded-full border-none bg-qa-accent-soft px-3 py-0.5 text-qa-primary">
          {Array.isArray(record.activities) && record.activities.length > 0
            ? t('settings.units.activities_selected', { count: record.activities.length })
            : t('settings.units.no_activities')}
        </Tag>
      ),
    },
    {
      title: t('settings.columns.amount'),
      dataIndex: 'amount',
      key: 'amount',
      render: (value: number | undefined, record: DeliveryUnit) =>
        typeof value === 'number' ? (
          <Text strong>
            {formatAmountWithCurrencyCode(
              value,
              resolveDeliveryUnitCurrency(record.proposalDocumentId, projectProposals),
            )}
          </Text>
        ) : (
          <Text type="secondary">-</Text>
        ),
    },
    {
      title: t('settings.columns.status'),
      dataIndex: 'status',
      key: 'status',
      render: (value: DeliveryUnitStatus, record: DeliveryUnit) => {
        const unitKey = record.documentId || record.id;
        const unitFunctionalities = (projectFunctionalities || []).filter(
          item => item.deliveryUnitId && item.deliveryUnitId === unitKey,
        );
        const completed = unitFunctionalities.filter(item => item.status === TestStatus.COMPLETED).length;
        const mismatch = functionalitiesLoaded
          ? getDeliveryUnitStatusMismatch(
              value,
              getDeliveryUnitProgressPercent(completed, unitFunctionalities.length),
              unitFunctionalities.length,
            )
          : null;
        return (
          <Space size={6}>
            {renderDeliveryUnitStatusTag(value, t)}
            {mismatch ? (
              <Tooltip title={mismatch}>
                <WarningOutlined className="text-amber-500" aria-label={mismatch} />
              </Tooltip>
            ) : null}
          </Space>
        );
      },
    },
    {
      title: t('settings.columns.actions'),
      key: 'actions',
      render: (_: unknown, record: DeliveryUnit) => (
        <Space>
          {!isViewer ? (
            <>
              <Button type="text" icon={<EditOutlined />} onClick={() => handleOpenDeliveryUnitModal(record)} />
              <Popconfirm
                title={t('settings.units.delete_confirm')}
                onConfirm={() => void handleDeleteDeliveryUnit(record)}
              >
                <Button type="text" danger icon={<DeleteOutlined />} />
              </Popconfirm>
            </>
          ) : null}
        </Space>
      ),
    },
  ];

  const deliveryActivityColumns = [
    {
      title: t('settings.columns.name'),
      dataIndex: 'name',
      key: 'name',
      render: (_: string, record: DeliveryActivityTemplate) => (
        <div className="min-w-0">
          <Text strong className="block text-slate-800">
            {record.name}
          </Text>
          <div className="mt-2">
            <Tag className="rounded-full border-none bg-slate-100 px-3 py-1 text-xs text-slate-600">
              {labelDeliveryActivityCategory(record.category?.trim()) || t('settings.activities.no_category')}
            </Tag>
          </div>
        </div>
      ),
    },
    {
      title: t('settings.columns.status'),
      dataIndex: 'isActive',
      key: 'isActive',
      render: (value: boolean) => (
        <Tag
          color={value ? 'green' : 'default'}
          className="rounded-full border-none px-3 py-0.5 font-medium"
        >
          {value ? t('settings.activities.active') : t('settings.activities.inactive')}
        </Tag>
      ),
    },
    {
      title: t('settings.columns.actions'),
      key: 'actions',
      render: (_: unknown, record: DeliveryActivityTemplate) => (
        <Space>
          {!isViewer ? (
            <>
              <Button
                type="text"
                icon={<EditOutlined />}
                onClick={() => handleOpenDeliveryActivityModal(record)}
              />
              <Popconfirm
                title={t('settings.activities.delete_confirm')}
                onConfirm={() => void handleDeleteDeliveryActivity(record)}
              >
                <Button type="text" danger icon={<DeleteOutlined />} />
              </Popconfirm>
            </>
          ) : null}
        </Space>
      ),
    },
  ];

  // La tarjeta de primeros pasos espera a tener todos los datos para no parpadear al cargar.
  const setupDataLoaded =
    projectsLoaded && sprintsLoaded && modulesLoaded && rolesLoaded && functionalitiesLoaded;
  const setupChecklist = buildProjectSetupChecklist({
    hasContext: hasProjectContext(projects.find(project => project.id === projectId)?.purpose),
    sprintCount: sprints.length,
    moduleCount: modules.length,
    roleCount: roles.length,
    functionalityCount: projectFunctionalities?.length ?? 0,
  });
  const showSetupCard = setupDataLoaded && !setupChecklist.isSetupComplete;
  const setupActionLabels: Record<ProjectSetupItemKey, string> = {
    context: t('settings.setup.action_context'),
    sprints: t('settings.setup.action_sprints'),
    modules: t('settings.setup.action_modules'),
    roles: t('settings.setup.action_roles'),
    functionalities: t('settings.setup.action_functionalities'),
  };
  const handleSetupAction = (key: ProjectSetupItemKey) => {
    const base = `/projects/${encodeURIComponent(projectId)}`;
    if (key === 'context') navigate(`${base}/about?tab=contexto`);
    else if (key === 'functionalities') navigate(`${base}/functionalities`);
    else handleTabChange(key);
  };

  const sectionOptions: Array<{
    key: SettingsTabKey;
    label: string;
    icon: React.ReactNode;
  }> = [
    { key: 'sprints', label: t('settings.sections.sprints'), icon: <CalendarOutlined /> },
    { key: 'integrations', label: t('settings.sections.integrations'), icon: <AppstoreOutlined /> },
    { key: 'roles', label: t('settings.sections.roles'), icon: <TeamOutlined /> },
    { key: 'modules', label: t('settings.sections.modules'), icon: <AppstoreOutlined /> },
    { key: 'templates', label: t('settings.sections.templates'), icon: <FileTextOutlined /> },
    { key: 'proposal', label: t('settings.sections.proposal'), icon: <FolderOpenOutlined /> },
  ];

  const renderProposalTab = () => (
    <div className="mt-6 space-y-6">
      <ProjectProposalManager
        projectId={projectId}
        canManage={canManageProposals}
      />

      <Card className="rounded-2xl border-gray-100">
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <Title level={4}>{t('settings.units.title')}</Title>
            <Text type="secondary">
              {t('settings.units.subtitle')}
            </Text>
          </div>
          {!isViewer ? (
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => handleOpenDeliveryUnitModal()}
            >
              {t('settings.units.new')}
            </Button>
          ) : null}
        </div>

        <Table
          columns={deliveryUnitColumns}
          dataSource={deliveryUnits}
          rowKey={record => record.documentId || record.id}
          pagination={false}
          locale={{ emptyText: t('settings.units.empty') }}
          scroll={{ x: 'max-content' }}
          className="overflow-hidden rounded-2xl border border-slate-100"
          rowClassName={() => 'align-top'}
        />
      </Card>

      <Card className="rounded-2xl border-gray-100">
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <Title level={4}>{t('settings.activities.title')}</Title>
            <Text type="secondary">
              {t('settings.activities.subtitle')}
            </Text>
          </div>
          <div className="flex w-full flex-col gap-3 md:w-auto md:flex-row md:items-center">
            <Input
              allowClear
              value={deliveryActivitySearch}
              onChange={event => setDeliveryActivitySearch(event.target.value)}
              prefix={<SearchOutlined className="text-slate-400" />}
              placeholder={t('settings.activities.search_placeholder')}
              className="w-full md:w-[280px]"
            />
            <Select
              allowClear
              value={deliveryActivityCategoryFilter}
              onChange={value => setDeliveryActivityCategoryFilter(value)}
              placeholder={t('settings.activities.filter_placeholder')}
              className="w-full md:w-[280px]"
              options={deliveryActivityCategoryOptions.map(category => ({
                label: labelDeliveryActivityCategory(category),
                value: category,
              }))}
            />
            {!isViewer ? (
              <Button
                type="primary"
                icon={<PlusOutlined />}
                onClick={() => handleOpenDeliveryActivityModal()}
              >
                {t('settings.activities.new')}
              </Button>
            ) : null}
          </div>
        </div>

        <Table
          columns={deliveryActivityColumns}
          dataSource={filteredDeliveryActivityTemplates}
          rowKey={record => record.documentId || record.id}
          pagination={false}
          locale={{ emptyText: t('settings.activities.empty') }}
          className="overflow-hidden rounded-2xl border border-slate-100"
          rowClassName={() => 'align-top'}
          scroll={{ x: 'max-content', y: 480 }}
        />
      </Card>
    </div>
  );

  const renderTabContent = () => {
    if (activeTab === 'integrations') return <div className="mt-6"><JiraAccountSettings />{!isViewer && <JiraProjectSettings projectKey={projectId} />}<div className="mt-6"><AssistantExtensionCard /></div></div>;
    if (activeTab === 'sprints') {
      return (
        <div className="mt-6">
          <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <Title level={4}>{t('settings.sprints.title')}</Title>
              <Text type="secondary">
                {t('settings.sprints.subtitle')}
              </Text>
            </div>
            {!isViewer ? (
              <Button type="primary" icon={<PlusOutlined />} onClick={() => handleOpenModal()}>
                {t('settings.sprints.button_new')}
              </Button>
            ) : null}
          </div>
          <Table columns={sprintColumns} dataSource={sprints} rowKey="id" pagination={false} scroll={{ x: 'max-content' }} className="overflow-hidden rounded-lg border border-gray-100" />
        </div>
      );
    }

    if (activeTab === 'roles') {
      return (
        <div className="mt-6">
          <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <Title level={4}>{t('settings.roles.title')}</Title>
              <Text type="secondary">
                {t('settings.roles.subtitle')}
              </Text>
            </div>
            {!isViewer ? (
              <Button type="primary" icon={<PlusOutlined />} onClick={() => handleOpenModal()}>
                {t('settings.roles.button_new')}
              </Button>
            ) : null}
          </div>
          <Table columns={roleColumns} dataSource={roles} rowKey="id" pagination={false} scroll={{ x: 'max-content' }} className="overflow-hidden rounded-lg border border-gray-100" />
        </div>
      );
    }

    if (activeTab === 'modules') {
      return (
        <div className="mt-6">
          <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <Title level={4}>{t('settings.modules.title')}</Title>
              <Text type="secondary">
                {t('settings.modules.subtitle')}
              </Text>
            </div>
            {!isViewer ? (
              <Button type="primary" icon={<PlusOutlined />} onClick={() => handleOpenModal()}>
                {t('settings.modules.button_new')}
              </Button>
            ) : null}
          </div>
          <Table columns={moduleColumns} dataSource={modules} rowKey="id" pagination={false} scroll={{ x: 'max-content' }} className="overflow-hidden rounded-lg border border-gray-100" />
        </div>
      );
    }

    if (activeTab === 'proposal') {
      return renderProposalTab();
    }

    return (
      <div className="mt-6">
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
              <Title level={4}>{t('settings.templates.title')}</Title>
              <Text type="secondary">
                {t('settings.templates.subtitle')}
              </Text>
          </div>
          {!isViewer ? (
            <Button type="primary" icon={<PlusOutlined />} onClick={() => handleOpenModal()}>
              {t('settings.templates.button_new')}
            </Button>
          ) : null}
        </div>
        {templatesError ? (
          <div className="rounded-lg border border-red-200 bg-red-50 py-12 text-center">
            <Text type="danger">
              {t('settings.templates.load_error', { message: templatesError instanceof Error ? templatesError.message : t('settings.templates.unknown_error') })}
            </Text>
          </div>
        ) : isLoadingTemplates ? (
          <div className="py-12 text-center">
            <Text type="secondary">{t('settings.templates.loading')}</Text>
          </div>
        ) : templates.length > 0 ? (
          <Table columns={templateColumns} dataSource={templates} rowKey="id" pagination={false} scroll={{ x: 'max-content' }} className="overflow-hidden rounded-lg border border-gray-100" />
        ) : (
          <div className="rounded-lg border border-gray-100 bg-gray-50 py-12 text-center">
            <Text type="secondary">{t('settings.templates.empty')}</Text>
          </div>
        )}
      </div>
    );
  };

  return (
    <Card className="min-h-[600px] rounded-2xl border-slate-100 shadow-sm">
      <div className="relative z-20 flex flex-wrap items-center gap-3 border-b border-slate-200 pb-4">
        <Text strong className="text-slate-600">
          {t('settings.section_label')}
        </Text>
        <Select
          value={activeTab}
          onChange={handleTabChange}
          className="min-w-0 sm:min-w-[260px]"
          options={sectionOptions.map(section => ({
            value: section.key,
            label: section.label,
          }))}
        />
        <SettingsGuideControls section={activeTab} />
      </div>

      {showSetupCard ? (
        <section
          aria-labelledby="project-setup-title"
          className="relative z-0 mt-4 rounded-xl border border-qa-border bg-qa-bg p-4"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <h3 id="project-setup-title" className="m-0 text-base font-bold text-qa-text">
              {t('settings.setup.title')}
            </h3>
            <span className="text-sm font-semibold text-qa-secondary">
              {t('settings.setup.progress', { done: setupChecklist.progress.done, total: setupChecklist.progress.total })}
            </span>
          </div>
          <p className="m-0 mt-1 text-sm text-qa-secondary">
            {t('settings.setup.intro')}
          </p>
          <ul className="m-0 mt-3 grid list-none grid-cols-1 gap-2 p-0 md:grid-cols-2 xl:grid-cols-3">
            {setupChecklist.items.map(item => (
              <li
                key={item.key}
                className="flex min-w-0 flex-wrap items-center gap-3 rounded-lg border border-qa-border bg-qa-card p-3"
              >
                <div className="flex min-w-0 flex-1 basis-48 items-start gap-3">
                  {item.done ? (
                    <CheckCircleFilled aria-hidden="true" className="mt-px shrink-0 text-base text-qa-success" />
                  ) : (
                    <span aria-hidden="true" className="mt-0.5 size-4 shrink-0 rounded-full border-2 border-qa-border" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-qa-text">
                      {item.label}{' '}
                      <span className="font-normal text-qa-secondary">
                        ({item.done ? t('settings.setup.done') : item.required ? t('settings.setup.pending') : t('settings.setup.optional')})
                      </span>
                    </div>
                    <div className="text-xs text-qa-secondary">{item.description}</div>
                  </div>
                </div>
                {!item.done ? (
                  <Button
                    className="!h-11 w-full shrink-0 sm:w-auto"
                    icon={<ArrowRightOutlined />}
                    aria-label={t('settings.setup.action_aria', { action: setupActionLabels[item.key], label: item.label })}
                    onClick={() => handleSetupAction(item.key)}
                  >
                    {setupActionLabels[item.key]}
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="relative z-0">{renderTabContent()}</div>

      <Modal
        title={activeTab === 'integrations' || activeTab === 'proposal' ? undefined : t(`settings.${activeTab}.${editingItem ? 'modal_edit' : 'modal_new'}`)}
        open={isModalVisible}
        onCancel={closeModal}
        closeIcon={
          <button
            type="button"
            onClick={closeModal}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 transition hover:border-slate-300 hover:text-slate-700"
            aria-label={t('settings.close')}
          >
            <CloseOutlined />
          </button>
        }
        footer={null}
        width={activeTab === 'templates' ? 760 : 500}
        destroyOnHidden
      >
        <Form form={form} layout="vertical" onFinish={handleSave} className="mt-4">
          {activeTab === 'sprints' && (
            <>
              <Form.Item name="name" label={t('settings.form.sprint_name')} rules={[{ required: true, message: t('settings.form.required') }]}>
                <Input placeholder={t('settings.form.sprint_name_placeholder')} />
              </Form.Item>
              <Form.Item name="period" label={t('settings.form.sprint_period')} rules={[{ required: true, message: t('settings.form.required') }]}>
                <RangePicker className="w-full" />
              </Form.Item>
              <Form.Item name="status" label={t('settings.form.sprint_status')} rules={[{ required: true, message: t('settings.form.required') }]}>
                <Select>
                  {SPRINT_STATUS_VALUES.map(value => (
                    <Option key={value} value={value}>{labelSprintStatus(value, t)}</Option>
                  ))}
                </Select>
              </Form.Item>
              <Form.Item name="objective" label={t('settings.form.sprint_objective')}>
                <VoiceTextArea voiceSessionKey={`${projectId}:${activeTab}:${editingItem?.id || ''}:${editingDeliveryUnit?.id || ''}:${isModalVisible}:${isDeliveryUnitModalVisible}`} rows={4} placeholder={t('settings.form.sprint_objective_placeholder')} />
              </Form.Item>
            </>
          )}

          {activeTab === 'roles' && (
            <>
              <Form.Item name="name" label={t('settings.form.role_name')} rules={[{ required: true, message: t('settings.form.required') }]}>
                <Input placeholder={t('settings.form.role_name_placeholder')} />
              </Form.Item>
              <Form.Item name="description" label={t('settings.form.description')}>
                <VoiceTextArea voiceSessionKey={`${projectId}:${activeTab}:${editingItem?.id || ''}:${editingDeliveryUnit?.id || ''}:${isModalVisible}:${isDeliveryUnitModalVisible}`} rows={4} placeholder={t('settings.form.role_description_placeholder')} />
              </Form.Item>
            </>
          )}

          {activeTab === 'modules' && (
            <>
              <Form.Item name="name" label={t('settings.form.module_name')} rules={[{ required: true, message: t('settings.form.required') }]}>
                <Input placeholder={t('settings.form.module_name_placeholder')} />
              </Form.Item>
              <Form.Item name="description" label={t('settings.form.description')}>
                <VoiceTextArea voiceSessionKey={`${projectId}:${activeTab}:${editingItem?.id || ''}:${editingDeliveryUnit?.id || ''}:${isModalVisible}:${isDeliveryUnitModalVisible}`} rows={4} placeholder={t('settings.form.module_description_placeholder')} />
              </Form.Item>
            </>
          )}

          {activeTab === 'templates' && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Form.Item name="name" label={t('settings.form.template_name')} rules={[{ required: true, message: t('settings.form.required') }]} className="col-span-2">
                <Input placeholder={t('settings.form.template_name_placeholder')} />
              </Form.Item>
              <Form.Item name="description" label={t('settings.form.description')} className="col-span-2">
                <VoiceTextArea voiceSessionKey={`${projectId}:${activeTab}:${editingItem?.id || ''}:${editingDeliveryUnit?.id || ''}:${isModalVisible}:${isDeliveryUnitModalVisible}`} rows={4} placeholder={t('settings.form.template_description_placeholder')} />
              </Form.Item>
              <Form.Item name="preconditions" label={t('settings.form.preconditions')} className="col-span-2">
                <VoiceTextArea voiceSessionKey={`${projectId}:${activeTab}:${editingItem?.id || ''}:${editingDeliveryUnit?.id || ''}:${isModalVisible}:${isDeliveryUnitModalVisible}`} rows={4} placeholder={t('settings.form.preconditions_placeholder')} />
              </Form.Item>
              <Form.Item name="testSteps" label={t('settings.form.steps')} className="col-span-2">
                <VoiceTextArea voiceSessionKey={`${projectId}:${activeTab}:${editingItem?.id || ''}:${editingDeliveryUnit?.id || ''}:${isModalVisible}:${isDeliveryUnitModalVisible}`} rows={5} placeholder={t('settings.form.steps_placeholder')} />
              </Form.Item>
              <Form.Item name="expectedResult" label={t('settings.form.expected_result')} className="col-span-2">
                <VoiceTextArea voiceSessionKey={`${projectId}:${activeTab}:${editingItem?.id || ''}:${editingDeliveryUnit?.id || ''}:${isModalVisible}:${isDeliveryUnitModalVisible}`} rows={4} placeholder={t('settings.form.expected_result_placeholder')} />
              </Form.Item>
              <Form.Item name="moduleId" label={t('settings.form.module')} rules={[{ required: true, message: t('settings.form.required') }]}>
                <Select placeholder={t('settings.form.module_placeholder')} options={modules.map(module => ({ label: module.name, value: module.id }))} />
              </Form.Item>
              <Form.Item name="testType" label={t('settings.form.test_type')} rules={[{ required: true, message: t('settings.form.required') }]}>
                <Select options={caseTypeOptions((editingItem as TestCaseTemplate | null)?.testType).map(option => (option.label === option.value ? { ...option, label: labelTestType(option.value, t) } : option))} />
              </Form.Item>
              <Form.Item name="priority" label={t('settings.form.priority')} rules={[{ required: true, message: t('settings.form.required') }]}>
                <Select options={templatePriorityOptions.map(priority => ({ label: labelPriority(priority, t), value: priority }))} />
              </Form.Item>
              <Form.Item name="automationStatus" label={t('settings.form.automation_status')} rules={[{ required: true, message: t('settings.form.required') }]}>
                <Select options={templateAutomationStatusOptions.map(status => ({ label: labelAutomationStatus(status, t), value: status }))} />
              </Form.Item>
              <Form.Item name="automationType" label={t('settings.form.automation_type')}>
                <Select allowClear options={templateAutomationTypeOptions.map(type => ({ label: labelAutomationType(type, t), value: type }))} />
              </Form.Item>
              <Form.Item name="automationTool" label={t('settings.form.tool')} dependencies={['automationStatus']}
                rules={[({ getFieldValue }) => ({
                  validator: async (_, value) => {
                    validatedCaseTool(value, getFieldValue('automationStatus'),
                      (editingItem as TestCaseTemplate | null)?.automationTool,
                      editingItem ? { originalAutomationStatus: deriveAutomationStatus(editingItem as TestCaseTemplate) } : undefined);
                  },
                })]}>
                <Select allowClear options={caseToolOptions((editingItem as TestCaseTemplate | null)?.automationTool)} />
              </Form.Item>
              <Form.Item name="automationOwner" label={t('settings.form.owner')}>
                <Input placeholder={t('settings.form.owner_placeholder')} />
              </Form.Item>
              <Form.Item name="automationReference" label={t('settings.form.reference')} className="col-span-2">
                <Input placeholder={t('settings.form.reference_placeholder')} />
              </Form.Item>
              <Form.Item name="isAutomated" hidden valuePropName="checked">
                <Switch checkedChildren={t('settings.form.yes')} unCheckedChildren={t('settings.form.no')} />
              </Form.Item>
            </div>
          )}

          <div className="mt-6 flex justify-end gap-2">
            <Button onClick={closeModal}>{t('common.cancel')}</Button>
            {!isViewer ? (
              <Button type="primary" htmlType="submit">
                {t('common.save')}
              </Button>
            ) : null}
          </div>
        </Form>
      </Modal>

      <Modal
        title={editingDeliveryUnit ? t('settings.units.modal_edit') : t('settings.units.modal_new')}
        open={isDeliveryUnitModalVisible}
        onCancel={closeDeliveryUnitModal}
        footer={null}
        width={720}
        destroyOnHidden
        >
        <Form form={deliveryUnitForm} layout="vertical" onFinish={handleSaveDeliveryUnit} className="mt-4">
          <div className="space-y-6">
            <div>
              <Text className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                {t('settings.units.identity')}
              </Text>
              <Text type="secondary" className="mb-4 block text-sm">
                {t('settings.units.identity_hint')}
              </Text>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <Form.Item
                  name="name"
                  label={t('settings.form.name')}
                  rules={[{ required: true, message: t('settings.form.required') }]}
                  className="md:col-span-2"
                >
                  <Input placeholder={t('settings.units.name_placeholder')} className="h-11 rounded-xl" />
                </Form.Item>

                <Form.Item
                  name="type"
                  label={t('settings.form.type')}
                  rules={[{ required: true, message: t('settings.form.required') }]}
                >
                  <Select
                    className="h-11"
                    options={deliveryUnitTypeOptions.map(option => ({
                      label: formatDeliveryUnitType(option, t),
                      value: option,
                    }))}
                  />
                </Form.Item>

                <Form.Item
                  name="status"
                  label={t('settings.form.status')}
                  rules={[{ required: true, message: t('settings.form.required') }]}
                >
                  <Select
                    className="h-11"
                    options={deliveryUnitStatusOptions.map(option => ({
                      label: formatDeliveryUnitStatus(option, t),
                      value: option,
                    }))}
                  />
                </Form.Item>

                <Form.Item
                  name="proposalDocumentId"
                  label={t('settings.units.proposal')}
                  className="md:col-span-2"
                  extra={t('settings.units.proposal_hint')}
                >
                  <Select
                    allowClear
                    className="h-11"
                    placeholder={t('settings.units.proposal_placeholder')}
                    options={getSelectableProposals(
                      projectProposals,
                      editingDeliveryUnit?.proposalDocumentId,
                    ).map(proposal => ({
                      label: proposal.isPrimary ? t('settings.units.proposal_primary', { name: proposal.name }) : proposal.name,
                      value: proposal.documentId || proposal.id,
                    }))}
                  />
                </Form.Item>
              </div>
            </div>

            <div className="border-t border-slate-100 pt-6">
              <Text className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                {t('settings.units.planning')}
              </Text>
              <Text type="secondary" className="mb-4 block text-sm">
                {t('settings.units.planning_hint')}
              </Text>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <Form.Item name="startDate" label={t('settings.units.start_date')}>
                  <Input type="date" className="h-11 rounded-xl" />
                </Form.Item>

                <Form.Item name="estimatedEndDate" label={t('settings.units.end_date')}>
                  <Input type="date" className="h-11 rounded-xl" />
                </Form.Item>

                <Form.Item
                  name="periodLabel"
                  label={t('settings.units.period_label')}
                  extra={t('settings.units.period_hint')}
                >
                  <Input placeholder={t('settings.units.period_placeholder')} className="h-11 rounded-xl" />
                </Form.Item>

                <Form.Item name="amount" label={t('settings.units.amount')}>
                  <InputNumber
                    className="!w-full rounded-xl"
                    min={0}
                    controls={false}
                    addonBefore={deliveryUnitFormCurrency}
                  />
                </Form.Item>
              </div>
            </div>

            <div className="border-t border-slate-100 pt-6">
              <Text className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                {t('settings.units.tracking')}
              </Text>
              <Text type="secondary" className="mb-4 block text-sm">
                {t('settings.units.tracking_hint')}
              </Text>
              <div className="grid grid-cols-1 gap-4">
                <Form.Item
                  name="activityIds"
                  label={t('settings.units.activities_done')}
                  extra={
                    deliveryActivityTemplates.filter(item => item.isActive).length > 0
                      ? t('settings.units.activities_hint')
                      : t('settings.units.activities_hint_empty')
                  }
                >
                  <Select
                    mode="multiple"
                    allowClear
                    className="min-h-[44px]"
                    placeholder={t('settings.units.activities_placeholder')}
                    options={deliveryActivityTemplates
                      .filter(item => item.isActive)
                      .map(item => ({
                        label: item.category
                          ? `${item.name} · ${labelDeliveryActivityCategory(item.category)}`
                          : item.name,
                        value: item.documentId || item.id,
                      }))}
                  />
                </Form.Item>

                <Form.Item
                  name="baseDescription"
                  label={t('settings.units.base_description')}
                  extra={t('settings.units.base_description_hint')}
                >
                  <VoiceTextArea voiceSessionKey={`${projectId}:${activeTab}:${editingItem?.id || ''}:${editingDeliveryUnit?.id || ''}:${isModalVisible}:${isDeliveryUnitModalVisible}`}
                    rows={5}
                    className="rounded-xl"
                    placeholder={t('settings.units.base_description_placeholder')}
                  />
                </Form.Item>
              </div>
            </div>

          </div>

          <div className="mt-6 flex justify-end gap-2">
            <Button onClick={closeDeliveryUnitModal}>{t('common.cancel')}</Button>
            {!isViewer ? (
              <Button type="primary" htmlType="submit" loading={isSavingDeliveryUnit}>
                {t('settings.units.save')}
              </Button>
            ) : null}
          </div>
        </Form>
      </Modal>

      <Modal
        title={
          editingDeliveryActivity
            ? t('settings.activities.modal_edit')
            : t('settings.activities.modal_new')
        }
        open={isDeliveryActivityModalVisible}
        onCancel={closeDeliveryActivityModal}
        footer={null}
        width={640}
        destroyOnHidden
      >
        <Form
          form={deliveryActivityForm}
          layout="vertical"
          onFinish={handleSaveDeliveryActivity}
          className="mt-4"
        >
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Form.Item
              name="name"
              label={t('settings.form.name')}
              rules={[{ required: true, message: t('settings.form.required') }]}
              className="md:col-span-2"
            >
              <Input placeholder={t('settings.activities.name_placeholder')} />
            </Form.Item>

            <Form.Item name="isActive" label={t('settings.activities.active')} valuePropName="checked">
              <Switch checkedChildren={t('settings.form.yes')} unCheckedChildren={t('settings.form.no')} />
            </Form.Item>

            <Form.Item
              name="category"
              label={t('settings.activities.category')}
              className="md:col-span-2"
              rules={[{ required: true, message: t('settings.activities.category_required') }]}
              extra={t('settings.activities.category_hint')}
            >
              <Select
                showSearch
                placeholder={t('settings.activities.category_placeholder')}
                optionFilterProp="label"
                options={deliveryActivityCategoryOptions.map(category => ({
                  label: labelDeliveryActivityCategory(category),
                  value: category,
                }))}
              />
            </Form.Item>
          </div>

          <div className="mt-6 flex justify-end gap-2">
            <Button onClick={closeDeliveryActivityModal}>{t('common.cancel')}</Button>
            {!isViewer ? (
              <Button
                type="primary"
                htmlType="submit"
                loading={isSavingDeliveryActivityTemplate}
              >
                {t('settings.activities.save')}
              </Button>
            ) : null}
          </div>
        </Form>
      </Modal>
    </Card>
  );
};

export default Settings;


