import {
  Button,
  Card,
  Checkbox,
  Empty,
  Form,
  Input,
  Modal,
  Select,
  Space,
  Table,
  Tag,
  Row,
  Col,
  Divider,
  Typography,
  Upload,
  message,
  Tooltip,
  List,
} from 'antd';
import {
  PlusOutlined,
  EyeOutlined,
  EditOutlined,
  DeleteOutlined,
  AppstoreOutlined,
  DeploymentUnitOutlined,
  SafetyCertificateOutlined,
  UploadOutlined,
  DownloadOutlined,
  InfoCircleOutlined,
  LinkOutlined,
  ArrowUpOutlined,
  ArrowDownOutlined,
  MenuOutlined,
  FileTextOutlined,
} from '@ant-design/icons';
import React, { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { saveAs } from 'file-saver';
import { useDeliveryUnits } from '../modules/delivery-units/hooks/useDeliveryUnits';
import {
  BULK_CLEAR_DELIVERY_UNIT,
  buildBulkDeliveryUnitUpdate,
} from '../modules/functionalities/utils/bulkDeliveryUnit';
import { useFunctionalities } from '../modules/functionalities/hooks/useFunctionalities';
import {
  buildNextFunctionalityCode,
  getNextFunctionalityCode,
  getFunctionalityCaseCount,
  functionalityDeletionConflict,
} from '../modules/functionalities/services/functionalitiesService';
import { runTrackedExport } from '../modules/plans/services/planAccessService';
import { useModules } from '../modules/settings/hooks/useModules';
import { useRoles } from '../modules/settings/hooks/useRoles';
import { useSprints } from '../modules/settings/hooks/useSprints';
import { syncImportedSprints } from '../modules/settings/services/importedSprints';
import { useWorkspaceAccess } from '../modules/workspace/hooks/useWorkspaceAccess';
import { GuideLauncher } from './guides/GuideLauncher';
import { functionalitiesGuide } from './guides/functionalitiesGuide';
import { toApiError } from '../config/http';
import {
  Functionality,
  FUNCTIONALITY_DEVELOPMENT_STATUSES,
  ImpactLevel,
  ProbabilityLevel,
  TestStatus,
  Priority,
  RiskLevel,
  TestType,
} from '../types';
import {
  labelImpact,
  labelPriority,
  labelProbability,
  labelRisk,
  labelTestStatus,
} from '../i18n/labels';
import { tr } from '../i18n/format';
import i18n from '../i18n/i18n';
import { calculateRiskLevel } from '../modules/functionalities/utils/riskMatrix';
import {
  moveFunctionalityToTarget,
  planFunctionalityOrder,
  type FunctionalityOrderChange,
} from '../utils/functionalityOrder';
import {
  countSelectedOutsideFilter,
  formatSelectionSummary,
  pruneSelectedKeys,
} from '../utils/selectionScope';
import {
  collectImportedValueSubstitutions,
  IMPORT_IMPACT_KEYS,
  IMPORT_PRIORITY_KEYS,
  IMPORT_PROBABILITY_KEYS,
  IMPORT_STATUS_KEYS,
  normalizeImportedImpactLevel,
  normalizeImportedPriority,
  normalizeImportedProbabilityLevel,
  normalizeImportedStatus,
  summarizeImportedValueSubstitutions,
} from '../utils/functionalityImportValues';
import type { FormInstance } from 'antd';
import type { ColumnsType, FilterValue } from 'antd/es/table/interface';

const TestCaseManagement = React.lazy(() => import('./TestCaseManagement'));

const { Title, Text } = Typography;

type NativeTableFilterState = {
  module: React.Key[] | null;
  riskLevel: React.Key[] | null;
  priority: React.Key[] | null;
  status: React.Key[] | null;
  deliveryUnit: React.Key[] | null;
  qaCoverage: React.Key[] | null;
};

type SummaryMetricCardProps = {
  label: string;
  value: number;
  valueClassName: string;
  lgSpan?: number;
};

type FunctionalityTableTitleProps = {
  planningMode: boolean;
  selectedCount: number;
  selectedOutsideFilterCount: number;
};

type FunctionalityTableToolbarProps = {
  functionalitySearch: string;
  hasActiveFilters: boolean;
  isViewer: boolean;
  planningMode: boolean;
  selectedCount: number;
  selectedPreset: QaPlanningPreset;
  isReorderAvailable: boolean;
  isReorderBlocked: boolean;
  onSearchChange: (value: string) => void;
  onClearFilters: () => void;
  onOpenBulkEdit: () => void;
  onPresetChange: (value: QaPlanningPreset) => void;
  onOpenReorder: () => void;
  onTogglePlanningMode: () => void;
  onOpenBulkDelete: () => void;
  isBulkDeleting: boolean;
};

type FunctionalityColumnFilters = NonNullable<ColumnsType<Functionality>[number]['filters']>;

type FunctionalityColumnsConfig = {
  isViewer: boolean;
  isReordering: boolean;
  tableFilters: NativeTableFilterState;
  nativeModuleFilters: FunctionalityColumnFilters;
  nativeStatusFilters: FunctionalityColumnFilters;
  orderedVisibleFunctionalities: Functionality[];
  onView: (record: Functionality) => void;
  onViewCases: (record: Functionality) => void;
  t: TFunction;
  onDelete: (id: string) => void;
  onMove: (id: string, direction: 'up' | 'down') => void;
};

type ImportedFunctionalityRow = Record<string, unknown>;

type SelectOption = {
  label: string;
  value: string;
};

type QaPlanningPreset =
  | 'all'
  | 'withoutCoverage'
  | 'smokeCandidates'
  | 'regressionCandidates'
  | 'highRisk'
  | 'highPriority';

type FunctionalityDeliveryUnitOption = {
  label: string;
  value: string;
};

type ImportedFunctionalityDraft = Functionality & {
  importReviewReasons: string[];
};

type PreparedFunctionalityImport = {
  functionalities: Functionality[];
  reviewRows: Array<{
    id: string;
    name: string;
    reasons: string[];
  }>;
  jiraRowsDetected: number;
};

type FunctionalityEditorFormProps = {
  form: FormInstance;
  /** Quien puede usar Configuración sabe dónde crear módulos y sprints; el resto debe pedirlos. */
  canAccessSettings: boolean;
  moduleOptions: SelectOption[];
  roleOptions: SelectOption[];
  sprintOptions: SelectOption[];
  deliveryUnitOptions: FunctionalityDeliveryUnitOption[];
  priorityOptions: SelectOption[];
  impactOptions: SelectOption[];
  probabilityOptions: SelectOption[];
  statusOptions: SelectOption[];
  t: TFunction;
  showQaClassification: boolean;
  onValuesChange: (changedValues: Record<string, unknown>) => void;
};

const INITIAL_NATIVE_TABLE_FILTERS: NativeTableFilterState = {
  module: null,
  riskLevel: null,
  priority: null,
  status: null,
  deliveryUnit: null,
  qaCoverage: null,
};

const RISK_BADGE_CLASSNAMES: Record<RiskLevel, string> = {
  [RiskLevel.HIGH]: 'border-red-200 bg-red-50 text-red-700',
  [RiskLevel.MEDIUM]: 'border-amber-200 bg-amber-50 text-amber-700',
  [RiskLevel.LOW]: 'border-emerald-200 bg-emerald-50 text-emerald-700',
};

const PRIORITY_BADGE_CLASSNAMES: Record<Priority, string> = {
  [Priority.CRITICAL]: 'border-red-200 bg-red-50 text-red-700',
  [Priority.HIGH]: 'border-orange-200 bg-orange-50 text-orange-700',
  [Priority.MEDIUM]: 'border-sky-200 bg-sky-50 text-sky-700',
  [Priority.LOW]: 'border-slate-200 bg-slate-50 text-slate-600',
};

const STATUS_BADGE_CONFIG: Partial<Record<TestStatus, { bg: string; text: string; dot: string }>> =
  {
    [TestStatus.BACKLOG]: { bg: 'bg-slate-100', text: 'text-slate-600', dot: 'bg-slate-400' },
    [TestStatus.IN_PROGRESS]: { bg: 'bg-blue-100', text: 'text-blue-700', dot: 'bg-blue-500' },
    [TestStatus.COMPLETED]: {
      bg: 'bg-emerald-100',
      text: 'text-emerald-700',
      dot: 'bg-emerald-500',
    },
    [TestStatus.MVP]: { bg: 'bg-amber-100', text: 'text-amber-700', dot: 'bg-amber-500' },
    [TestStatus.FAILED]: { bg: 'bg-blue-100', text: 'text-blue-700', dot: 'bg-blue-500' },
  };

const FALLBACK_STATUS_BADGE_CONFIG = {
  bg: 'bg-gray-100',
  text: 'text-gray-600',
  dot: 'bg-gray-400',
};

const FUNCTIONALITY_FORM_INITIAL_VALUES = {
  status: TestStatus.BACKLOG,
  priority: Priority.MEDIUM,
  impactLevel: ImpactLevel.MEDIUM,
  probabilityLevel: ProbabilityLevel.MEDIUM,
  isCore: false,
  isRegression: false,
  isSmoke: false,
};

function validateOptionalUrl(_: unknown, value?: string) {
  const normalizedValue = String(value || '').trim();
  if (!normalizedValue) return Promise.resolve();

  try {
    const parsed = new URL(normalizedValue);
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      throw new Error('Invalid protocol');
    }
  } catch {
    return Promise.reject(new Error(tr('planning.fn.jiraUrlInvalid')));
  }

  return Promise.resolve();
}

function valuesLooksLikeFunctionalityDuplicate(value?: string) {
  return String(value || '')
    .toLowerCase()
    .includes('already exists in this project');
}

function SummaryMetricCard({ label, value, valueClassName, lgSpan = 5 }: SummaryMetricCardProps) {
  return (
    <Col xs={24} sm={12} lg={lgSpan}>
      <Card className="rounded-2xl shadow-sm border-slate-100">
        <Text
          type="secondary"
          className="text-xs font-semibold text-slate-400 uppercase tracking-wider"
        >
          {label}
        </Text>
        <div className={`text-3xl font-bold mt-1 ${valueClassName}`}>{value}</div>
      </Card>
    </Col>
  );
}

function FieldLabelWithHelp({ label, help }: { label: string; help: string }) {
  const { t } = useTranslation();
  return (
    <span className="inline-flex items-center gap-2 font-semibold text-slate-600">
      {label}
      <Tooltip title={help} trigger={['hover', 'focus', 'click']}>
        <button
          type="button"
          aria-label={t('planning.fn.helpAbout', { label: label.toLowerCase() })}
          className="inline-flex h-5 w-5 cursor-help items-center justify-center rounded-full border-0 bg-transparent p-0 text-slate-400 transition-colors hover:bg-sky-50 hover:text-sky-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500"
        >
          <InfoCircleOutlined className="text-xs" />
        </button>
      </Tooltip>
    </span>
  );
}

/** Texto de un desplegable sin opciones: dice dónde crearlas (o a quién pedirlas). */
function emptyCatalogHint(kind: 'modules' | 'sprints', canAccessSettings: boolean) {
  return (
    <div className="px-2 py-1 text-sm text-qa-secondary">
      {tr(`planning.fn.emptyCatalog.${kind}.${canAccessSettings ? 'settings' : 'request'}`)}
    </div>
  );
}

function FunctionalityEditorForm({
  showQaClassification,
  form,
  canAccessSettings,
  moduleOptions,
  roleOptions,
  sprintOptions,
  deliveryUnitOptions,
  priorityOptions,
  impactOptions,
  probabilityOptions,
  statusOptions,
  t,
  onValuesChange,
}: FunctionalityEditorFormProps) {
  return (
    <Form
      form={form}
      layout="vertical"
      className="mt-4"
      onValuesChange={onValuesChange}
      initialValues={FUNCTIONALITY_FORM_INITIAL_VALUES}
    >
      <Row gutter={[20, 0]}>
        <Col xs={24} md={10}>
          <Form.Item
            name="id"
            label={<span className="font-semibold text-slate-600">{t('planning.fn.form.id')}</span>}
            rules={[{ required: true, message: t('planning.fn.form.idRequired') }]}
          >
            <Input placeholder={t('planning.fn.form.idPlaceholder')} disabled className="h-10 rounded-lg" />
          </Form.Item>
        </Col>
        <Col xs={24} md={14}>
          <Form.Item
            name="module"
            label={<span className="font-semibold text-slate-600">{t('functionality.module')}</span>}
            rules={[{ required: true, message: t('planning.fn.form.moduleRequired') }]}
          >
            <Select
              placeholder={t('functionality.module_placeholder')}
              className="h-10 rounded-lg"
              options={moduleOptions}
              notFoundContent={emptyCatalogHint('modules', canAccessSettings)}
            />
          </Form.Item>
        </Col>
      </Row>

      <Form.Item
        name="name"
        label={<span className="font-semibold text-slate-600">{t('planning.fn.form.name')}</span>}
        rules={[{ required: true, message: t('planning.fn.form.nameRequired') }]}
      >
        <Input placeholder={t('planning.fn.form.namePlaceholder')} className="h-10 rounded-lg" />
      </Form.Item>

      <Form.Item
        name="jiraTaskUrl"
        label={<span className="font-semibold text-slate-600">{t('planning.fn.jiraLink')}</span>}
        rules={[{ validator: validateOptionalUrl }]}
      >
        <Input
          placeholder={t('planning.fn.jiraLinkPlaceholder')}
          className="h-10 rounded-lg"
        />
      </Form.Item>

      <Form.Item
        name="roles"
        label={<span className="font-semibold text-slate-600">{t('functionality.authorized_roles')}</span>}
      >
        <Select
          mode="multiple"
          placeholder={t('functionality.roles_placeholder')}
          className="executive-select"
          options={roleOptions}
        />
      </Form.Item>

      {showQaClassification && (
        <Form.Item
          label={<span className="font-semibold text-slate-600">{t('planning.fn.form.qaClassification')}</span>}
          extra={t('planning.fn.form.qaClassificationHelp')}
        >
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <Space size={16} wrap>
            <Form.Item name="isCore" valuePropName="checked" noStyle>
              <Checkbox>
                <span className="inline-flex items-center gap-2 whitespace-nowrap">
                  <span>{t('planning.fn.form.isCore')}</span>
                  <Tooltip
                    title={
                      <div className="space-y-2">
                        <p className="m-0">{t('planning.fn.form.coreTip1')}</p>
                        <p className="m-0">
                          {t('planning.fn.form.coreTip2')}
                        </p>
                        <p className="m-0">{t('planning.fn.form.coreTip3')}</p>
                      </div>
                    }
                  >
                    <span
                      className="inline-flex h-4 w-4 items-center justify-center rounded-full text-slate-400 transition-colors hover:text-slate-600"
                      onClick={event => {
                        event.preventDefault();
                        event.stopPropagation();
                      }}
                    >
                      <InfoCircleOutlined className="text-xs" />
                    </span>
                  </Tooltip>
                </span>
              </Checkbox>
            </Form.Item>
            <Form.Item name="isRegression" valuePropName="checked" noStyle>
              <Checkbox>
                <span className="inline-flex items-center gap-2 whitespace-nowrap">
                  <span>{t('planning.fn.form.isRegression')}</span>
                  <Tooltip
                    title={
                      <div className="space-y-2">
                        <p className="m-0">
                          {t('planning.fn.form.regressionTip1')}
                        </p>
                        <p className="m-0">
                          {t('planning.fn.form.regressionTip2')}
                        </p>
                      </div>
                    }
                  >
                    <span
                      className="inline-flex h-4 w-4 items-center justify-center rounded-full text-slate-400 transition-colors hover:text-slate-600"
                      onClick={event => {
                        event.preventDefault();
                        event.stopPropagation();
                      }}
                    >
                      <InfoCircleOutlined className="text-xs" />
                    </span>
                  </Tooltip>
                </span>
              </Checkbox>
            </Form.Item>
            <Form.Item name="isSmoke" valuePropName="checked" noStyle>
              <Checkbox>
                <span className="inline-flex items-center gap-2 whitespace-nowrap">
                  <span>{t('planning.fn.form.isSmoke')}</span>
                  <Tooltip
                    title={
                      <div className="space-y-2">
                        <p className="m-0">
                          {t('planning.fn.form.smokeTip1')}
                        </p>
                        <p className="m-0">
                          {t('planning.fn.form.smokeTip2')}
                        </p>
                      </div>
                    }
                  >
                    <span
                      className="inline-flex h-4 w-4 items-center justify-center rounded-full text-slate-400 transition-colors hover:text-slate-600"
                      onClick={event => {
                        event.preventDefault();
                        event.stopPropagation();
                      }}
                    >
                      <InfoCircleOutlined className="text-xs" />
                    </span>
                  </Tooltip>
                </span>
              </Checkbox>
            </Form.Item>
            </Space>
          </div>
        </Form.Item>
      )}

      <Row gutter={[20, 0]}>
        <Col xs={24} md={12}>
          <Form.Item
            name="priority"
            label={
              <FieldLabelWithHelp
                label={t('functionality.priority')}
                help={t('planning.fn.form.priorityHelp')}
              />
            }
            rules={[{ required: true, message: t('planning.fn.form.priorityRequired') }]}
          >
            <Select className="h-10 rounded-lg" options={priorityOptions} />
          </Form.Item>
        </Col>
        <Col xs={24} md={12}>
          <Form.Item
            name="impactLevel"
            label={
              <FieldLabelWithHelp
                label={t('planning.fn.impact')}
                help={t('planning.fn.form.impactHelp')}
              />
            }
            rules={[{ required: true, message: t('planning.fn.form.impactRequired') }]}
          >
            <Select className="h-10 rounded-lg" options={impactOptions} />
          </Form.Item>
        </Col>
      </Row>

      <Row gutter={[20, 0]}>
        <Col xs={24} md={12}>
          <Form.Item
            name="probabilityLevel"
            label={
              <FieldLabelWithHelp
                label={t('planning.fn.probability')}
                help={t('planning.fn.form.probabilityHelp')}
              />
            }
            rules={[{ required: true, message: t('planning.fn.form.probabilityRequired') }]}
          >
            <Select className="h-10 rounded-lg" options={probabilityOptions} />
          </Form.Item>
        </Col>
        <Col xs={24} md={12}>
          <Form.Item
            label={<span className="font-semibold text-slate-600">{t('planning.fn.form.calculatedRisk')}</span>}
            dependencies={['impactLevel', 'probabilityLevel']}
          >
            {({ getFieldValue }) => (
              <div
                aria-live="polite"
                className="flex h-10 items-center rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm font-medium text-slate-600"
              >
                {labelRisk(
                  calculateRiskLevel(
                    getFieldValue('impactLevel') || ImpactLevel.MEDIUM,
                    getFieldValue('probabilityLevel') || ProbabilityLevel.MEDIUM,
                  ),
                  t,
                )}
              </div>
            )}
          </Form.Item>
        </Col>
      </Row>

      <Row gutter={[20, 0]}>
        <Col xs={24} md={12}>
          <Form.Item
            name="sprint"
            label={<span className="font-semibold text-slate-600">{t('functionality.sprint')}</span>}
            rules={[{ required: true, message: t('planning.fn.form.sprintRequired') }]}
          >
            <Select
              placeholder={t('functionality.sprint_placeholder')}
              className="h-10 rounded-lg"
              options={sprintOptions}
              notFoundContent={emptyCatalogHint('sprints', canAccessSettings)}
            />
          </Form.Item>
        </Col>
        <Col xs={24} md={12}>
          <Form.Item
            name="deliveryUnitId"
            label={<span className="font-semibold text-slate-600">{t('planning.fn.form.deliveryUnit')}</span>}
          >
            <Select
              allowClear
              placeholder={t('planning.fn.form.deliveryUnitPlaceholder')}
              className="h-10 rounded-lg"
              options={deliveryUnitOptions}
            />
          </Form.Item>
        </Col>
      </Row>

      <Row gutter={[20, 0]}>
        <Col xs={24} md={12}>
          <Form.Item
            name="status"
            label={<span className="font-semibold text-slate-600">{t('planning.fn.form.currentStatus')}</span>}
            rules={[{ required: true, message: t('planning.fn.form.statusRequired') }]}
          >
            <Select className="h-10 rounded-lg" options={statusOptions} />
          </Form.Item>
        </Col>
        <Col xs={24} md={12}>
          <Form.Item
            name="deliveryDate"
            label={<span className="font-semibold text-slate-600">{t('planning.fn.form.deliveryDate')}</span>}
            rules={[{ required: true, message: t('planning.fn.form.deliveryDateRequired') }]}
          >
            <Input type="date" className="h-10 rounded-lg" />
          </Form.Item>
        </Col>
      </Row>
    </Form>
  );
}

function FunctionalityTableTitle({
  planningMode,
  selectedCount,
  selectedOutsideFilterCount,
}: FunctionalityTableTitleProps) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-3">
          <span className="text-slate-800 font-bold">
            {planningMode ? t('planning.fn.planningTitle') : t('planning.fn.listTitle')}
          </span>
          {selectedCount > 0 && (
            <Tag
              color="blue"
              className="rounded-full px-3 m-0 border-none bg-blue-50 text-blue-600 font-bold"
            >
              {formatSelectionSummary(
                t('planning.fn.selectedCount', { count: selectedCount }),
                selectedOutsideFilterCount,
                t('functionalities.selection.outsideFilter', { count: selectedOutsideFilterCount }),
              )}
            </Tag>
          )}
        </div>
        <span className="text-xs text-slate-400">
          {planningMode
            ? t('planning.fn.tableHelpPlanning')
            : t('planning.fn.tableHelpDefault')}
        </span>
      </div>
    </div>
  );
}

function FunctionalityTableToolbar({
  functionalitySearch,
  hasActiveFilters,
  isViewer,
  planningMode,
  selectedCount,
  selectedPreset,
  isReorderAvailable,
  isReorderBlocked,
  onSearchChange,
  onClearFilters,
  onOpenBulkEdit,
  onPresetChange,
  onOpenReorder,
  onTogglePlanningMode,
  onOpenBulkDelete,
  isBulkDeleting,
}: FunctionalityTableToolbarProps) {
  const { t } = useTranslation();
  return (
    <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
      {planningMode ? (
        <Button
          type="primary"
          icon={<SafetyCertificateOutlined />}
          onClick={onTogglePlanningMode}
          className="rounded-lg h-9 px-4"
        >
          {planningMode ? t('planning.fn.exitPlanning') : t('planning.fn.planningTitle')}
        </Button>
      ) : null}
      {planningMode ? (
        <Select
          value={selectedPreset}
          onChange={value => onPresetChange(value)}
          className="w-full sm:w-[220px]"
          options={[
            { label: t('planning.cov.preset.all'), value: 'all' },
            { label: t('planning.cov.noCoverage'), value: 'withoutCoverage' },
            { label: t('planning.cov.preset.smokeLong'), value: 'smokeCandidates' },
            { label: t('planning.cov.preset.regressionLong'), value: 'regressionCandidates' },
            { label: t('planning.cov.preset.highRisk'), value: 'highRisk' },
            { label: t('planning.cov.preset.highPriority'), value: 'highPriority' },
          ]}
        />
      ) : null}
      <Input.Search
        allowClear
        placeholder={
          planningMode ? t('planning.fn.searchPlanning') : t('planning.fn.searchDefault')
        }
        value={functionalitySearch}
        onChange={event => onSearchChange(event.target.value)}
        className="w-full sm:w-[260px]"
      />
      <Button
        onClick={onClearFilters}
        disabled={!hasActiveFilters && !functionalitySearch.trim()}
        className="rounded-lg h-9 px-4 text-slate-500"
      >
        {t('planning.fn.clearFilters')}
      </Button>
      {!isViewer && isReorderAvailable ? (
        <Tooltip
          title={
            isReorderBlocked
              ? t('planning.fn.clearFiltersToReorder')
              : undefined
          }
        >
          <span>
            <Button
              icon={<MenuOutlined />}
              disabled={isReorderBlocked}
              onClick={onOpenReorder}
              className="rounded-lg h-9 px-4"
            >
              {t('planning.fn.reorderButton')}
            </Button>
          </span>
        </Tooltip>
      ) : null}
      {!isViewer && selectedCount > 0 && (
        <Button
          onClick={onOpenBulkEdit}
          className="rounded-lg h-9 px-4 border-blue-200 text-blue-600 hover:bg-blue-50 flex items-center gap-2"
        >
          <EditOutlined /> {t('planning.fn.bulkEditButton')}
        </Button>
      )}
      {!isViewer && selectedCount > 0 && (
        <Button danger loading={isBulkDeleting} icon={<DeleteOutlined aria-hidden="true" />} onClick={onOpenBulkDelete}>
          {t('functionalities.bulkDelete.action')}
        </Button>
      )}
    </div>
  );
}

type QaPlanningFilterBarProps = {
  moduleOptions: SelectOption[];
  planningMode: boolean;
  qaPlanningPreset: QaPlanningPreset;
  riskOptions: SelectOption[];
  priorityOptions: SelectOption[];
  tableFilters: NativeTableFilterState;
  onPresetChange: (value: QaPlanningPreset) => void;
  onTableFilterChange: (key: keyof NativeTableFilterState, values: React.Key[] | null) => void;
};

type QaPlanningBulkActionsProps = {
  selectedCount: number;
  selectedOutsideFilterCount: number;
  onMarkRecentChange: () => void;
  onMarkSmoke: () => void;
  onMarkRegression: () => void;
  onSetHighImpact: () => void;
  onSetHighPriority: () => void;
  onClearCoverage: () => void;
  onOpenBulkEdit: () => void;
};

function QaPlanningFilterBar({
  moduleOptions,
  planningMode,
  qaPlanningPreset,
  riskOptions,
  priorityOptions,
  tableFilters,
  onPresetChange,
  onTableFilterChange,
}: QaPlanningFilterBarProps) {
  const { t } = useTranslation();
  if (!planningMode) return null;

  const presetButtons: Array<{ value: QaPlanningPreset; label: string }> = [
    { value: 'all', label: t('planning.cov.preset.all') },
    { value: 'withoutCoverage', label: t('planning.cov.noCoverage') },
    { value: 'smokeCandidates', label: t('planning.cov.preset.smokeShort') },
    { value: 'regressionCandidates', label: t('planning.cov.preset.regressionShort') },
    { value: 'highRisk', label: t('planning.cov.preset.highRisk') },
    { value: 'highPriority', label: t('planning.cov.preset.highPriority') },
  ];

  return (
    <Card className="rounded-2xl border-slate-200 shadow-sm">
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap gap-2">
          {presetButtons.map(preset => (
            <Button
              key={preset.value}
              type={qaPlanningPreset === preset.value ? 'primary' : 'default'}
              className="rounded-full"
              onClick={() => onPresetChange(preset.value)}
            >
              {preset.label}
            </Button>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          <Select
            allowClear
            placeholder={t('planning.fn.filterModule')}
            value={tableFilters.module?.[0] as string | undefined}
            onChange={value => onTableFilterChange('module', value ? [value] : null)}
            options={moduleOptions}
          />
          <Select
            allowClear
            placeholder={t('planning.fn.filterCoverage')}
            value={tableFilters.qaCoverage?.[0] as string | undefined}
            onChange={value => onTableFilterChange('qaCoverage', value ? [value] : null)}
            options={[
              { label: 'Core', value: 'core' },
              { label: t('planning.cov.noCoverage'), value: 'without-coverage' },
              { label: t('planning.cov.regression'), value: 'regression' },
              { label: 'Smoke', value: 'smoke' },
              { label: t('planning.cov.withAutomation'), value: 'with-automation' },
              { label: t('planning.cov.withoutAutomation'), value: 'without-automation' },
              { label: t('planning.cov.recentChange'), value: 'recent-change' },
            ]}
          />
          <Select
            allowClear
            placeholder={t('planning.fn.filterRisk')}
            value={tableFilters.riskLevel?.[0] as string | undefined}
            onChange={value => onTableFilterChange('riskLevel', value ? [value] : null)}
            options={riskOptions}
          />
          <Select
            allowClear
            placeholder={t('planning.fn.filterPriority')}
            value={tableFilters.priority?.[0] as string | undefined}
            onChange={value => onTableFilterChange('priority', value ? [value] : null)}
            options={priorityOptions}
          />
        </div>
      </div>
    </Card>
  );
}

function QaPlanningBulkActions({
  selectedCount,
  selectedOutsideFilterCount,
  onMarkRecentChange,
  onMarkSmoke,
  onMarkRegression,
  onSetHighImpact,
  onSetHighPriority,
  onClearCoverage,
  onOpenBulkEdit,
}: QaPlanningBulkActionsProps) {
  const { t } = useTranslation();
  if (selectedCount === 0) {
    return (
      <Card className="rounded-2xl border-dashed border-slate-200 bg-slate-50 shadow-sm">
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description={t('planning.fn.bulkQuickEmpty')}
        />
      </Card>
    );
  }

  return (
    <Card className="rounded-2xl border-blue-100 bg-blue-50/70 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-sm font-semibold text-slate-800">
            {formatSelectionSummary(
              t('planning.fn.selectedFunctionalities', { count: selectedCount }),
              selectedOutsideFilterCount,
            )}
          </div>
          <div className="text-sm text-slate-500">
            {t('planning.fn.bulkQuickHelp')}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button className="rounded-full" onClick={onMarkRecentChange}>
            {t('planning.fn.markRecentChange')}
          </Button>
          <Button className="rounded-full" onClick={onMarkSmoke}>
            {t('planning.fn.markSmoke')}
          </Button>
          <Button className="rounded-full" onClick={onMarkRegression}>
            {t('planning.fn.markRegression')}
          </Button>
          <Button className="rounded-full" danger onClick={onSetHighImpact}>
            {t('planning.fn.highImpact')}
          </Button>
          <Button className="rounded-full" type="primary" onClick={onSetHighPriority}>
            {t('planning.fn.highPriority')}
          </Button>
          <Button className="rounded-full" onClick={onClearCoverage}>
            {t('planning.fn.clearCoverage')}
          </Button>
          <Button className="rounded-full" onClick={onOpenBulkEdit}>
            {t('planning.fn.moreOptions')}
          </Button>
        </div>
      </div>
    </Card>
  );
}

function FunctionalityDetailValue({ label, value }: { label: string; value?: React.ReactNode }) {
  return (
    <div className="min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-3">
      <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">{label}</div>
      <div className="mt-1 min-w-0 text-sm text-slate-700">{value || 'N/A'}</div>
    </div>
  );
}

function renderTruncatedText(
  value: string | undefined,
  className = 'block truncate text-slate-700',
) {
  const content = String(value || 'N/A');

  return (
    <Tooltip title={content}>
      <span className={className}>{content}</span>
    </Tooltip>
  );
}

function parseDateOnly(value?: string) {
  if (!value) return null;

  const parsed = new Date(`${value}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return null;

  return parsed;
}

function getStableFunctionalitySortOrder(
  functionality: Pick<Functionality, 'sortOrder'>,
  fallback = 0,
) {
  return typeof functionality.sortOrder === 'number' && Number.isFinite(functionality.sortOrder)
    ? functionality.sortOrder
    : fallback;
}

function formatRecentChangeBadge(value?: string) {
  const parsed = parseDateOnly(value);
  if (!parsed) return null;

  const today = new Date();
  const todayAtMidnight = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const diffInDays = Math.round(
    (todayAtMidnight.getTime() - parsed.getTime()) / (1000 * 60 * 60 * 24),
  );

  if (diffInDays <= 0) return tr('planning.cov.updatedToday');

  return tr('planning.cov.updatedDays', { count: diffInDays });
}

function getFunctionalityMetrics(functionalities: Functionality[]) {
  return {
    total: functionalities.length,
    completed: functionalities.filter(f => f.status === TestStatus.COMPLETED).length,
    inProgress: functionalities.filter(f => f.status === TestStatus.IN_PROGRESS).length,
    backlog: functionalities.filter(f => f.status === TestStatus.BACKLOG).length,
    mvp: functionalities.filter(f => f.status === TestStatus.MVP).length,
  };
}

function getQaPlanningMetrics(functionalities: Functionality[]) {
  return {
    total: functionalities.length,
    withoutCoverage: functionalities.filter(f => !f.isSmoke && !f.isRegression).length,
    smoke: functionalities.filter(f => f.isSmoke).length,
    regression: functionalities.filter(f => f.isRegression).length,
    highRisk: functionalities.filter(f => f.riskLevel === RiskLevel.HIGH).length,
    highPriority: functionalities.filter(
      f => f.priority === Priority.CRITICAL || f.priority === Priority.HIGH,
    ).length,
  };
}

function matchesQaCoverageFilter(record: Functionality, value: string) {
  switch (value) {
    case 'core':
      return record.isCore;
    case 'without-coverage':
      return !record.isSmoke && !record.isRegression;
    case 'regression':
      return record.isRegression;
    case 'smoke':
      return record.isSmoke;
    case 'recent-change':
      return Boolean(record.lastFunctionalChangeAt);
    default:
      return false;
  }
}

function matchesQaPlanningPreset(record: Functionality, preset: QaPlanningPreset) {
  switch (preset) {
    case 'withoutCoverage':
      return !record.isSmoke && !record.isRegression;
    case 'smokeCandidates':
      return !record.isSmoke && (record.isCore || record.riskLevel === RiskLevel.HIGH);
    case 'regressionCandidates':
      return (
        !record.isRegression &&
        (record.isCore ||
          record.riskLevel === RiskLevel.HIGH ||
          record.priority === Priority.CRITICAL ||
          record.priority === Priority.HIGH)
      );
    case 'highRisk':
      return record.riskLevel === RiskLevel.HIGH;
    case 'highPriority':
      return record.priority === Priority.CRITICAL || record.priority === Priority.HIGH;
    case 'all':
    default:
      return true;
  }
}

function getFunctionalityAttentionLevel(record: Functionality) {
  const hasCoverage = record.isSmoke || record.isRegression;
  const isHighRisk = record.riskLevel === RiskLevel.HIGH;
  const isHighPriority = record.priority === Priority.CRITICAL || record.priority === Priority.HIGH;

  if (!hasCoverage && isHighRisk && isHighPriority) return 'critical-gap';
  if (!hasCoverage && (isHighRisk || isHighPriority)) return 'coverage-gap';
  if (isHighRisk || isHighPriority) return 'watch';
  return 'default';
}

function getFunctionalityRowClassName(record: Functionality) {
  const attention = getFunctionalityAttentionLevel(record);

  if (attention === 'critical-gap') {
    return 'bg-red-50/60';
  }

  if (attention === 'coverage-gap') {
    return 'bg-amber-50/60';
  }

  return '';
}

function getCoverageTags(record: Functionality) {
  const isHighPriority = record.priority === Priority.CRITICAL || record.priority === Priority.HIGH;
  const needsCoverageAttention =
    !record.isSmoke &&
    !record.isRegression &&
    (record.riskLevel === RiskLevel.HIGH || isHighPriority);

  return [
    record.isCore ? { key: 'core', className: 'bg-slate-900 text-white', label: 'Core' } : null,
    record.isRegression
      ? {
          key: 'regression',
          className: 'bg-purple-50 text-purple-700',
          label: tr('planning.cov.regression'),
        }
      : null,
    record.isSmoke
      ? { key: 'smoke', className: 'bg-orange-50 text-orange-700', label: 'Smoke' }
      : null,
    record.lastFunctionalChangeAt
      ? {
          key: 'recent-change',
          className: 'bg-sky-50 text-sky-700',
          label: tr('planning.cov.recentChange'),
        }
      : null,
    needsCoverageAttention
      ? {
          key: 'coverage-gap',
          className: 'bg-red-50 text-red-700',
          label: tr('planning.cov.noCriticalCoverage'),
        }
      : null,
  ].filter(Boolean) as Array<{ key: string; className: string; label: string }>;
}

function getImportedFieldValue(item: ImportedFunctionalityRow, keys: string[]) {
  for (const key of keys) {
    const value = item[key];
    if (value !== undefined && value !== null && value !== '') {
      return value;
    }
  }

  return undefined;
}

function parseBooleanLike(value: unknown) {
  const normalized = String(value ?? '')
    .trim()
    .toLowerCase();

  return (
    normalized === 'true' || normalized === 'sí' || normalized === 'si' || normalized === 'yes'
  );
}

function normalizeComparableText(value: string | undefined) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function resolveImportedSprint(
  value: unknown,
  availableSprints: string[],
): {
  sprint?: string;
  reviewReason?: string;
} {
  const candidate = String(value ?? '').trim();
  if (!candidate) {
    return {};
  }

  const normalizedCandidate = normalizeComparableText(candidate);
  const matchedSprint = availableSprints.find(
    sprintName => normalizeComparableText(sprintName) === normalizedCandidate,
  );

  if (matchedSprint) {
    return { sprint: matchedSprint };
  }

  return {
    reviewReason: tr('planning.fn.import.sprintMissing', { sprint: candidate }),
  };
}

function isJiraImportedRow(item: ImportedFunctionalityRow) {
  return Boolean(
    getImportedFieldValue(item, [
      'Clave de incidencia',
      'Issue key',
      'Issue Key',
      'Resumen',
      'Summary',
      'Tipo de Incidencia',
      'Issue Type',
      'Issue type',
    ]),
  );
}

function resolveImportedJiraTaskUrl(item: ImportedFunctionalityRow) {
  return String(
    getImportedFieldValue(item, [
      'jiraTaskUrl',
      'Jira',
      'Jira URL',
      'Link de tarea Jira',
      'Jira task link',
      'Issue URL',
      'Issue Url',
      'URL',
      'Url',
    ]) ?? '',
  ).trim();
}

function mapImportedRowsToFunctionalities(
  importedData: ImportedFunctionalityRow[],
  projectId: string | undefined,
  availableSprints: string[],
): PreparedFunctionalityImport {
  const drafts = importedData.map((item, index) => {
    const rawRoles = getImportedFieldValue(item, ['roles', 'Roles', 'Roles Autorizados']);
    const roles = Array.isArray(rawRoles)
      ? rawRoles
      : String(rawRoles ?? '')
          .split(',')
          .map((role: string) => role.trim())
          .filter(Boolean);
    const isJiraRow = isJiraImportedRow(item);
    const importedSprint = resolveImportedSprint(
      getImportedFieldValue(item, ['sprint', 'Sprint']),
      availableSprints,
    );
    const reviewReasons = importedSprint.reviewReason ? [importedSprint.reviewReason] : [];
    const jiraIssueKey = String(
      getImportedFieldValue(item, ['Clave de incidencia', 'Issue key', 'Issue Key']) ?? '',
    ).trim();

    return {
      id:
        String(
          getImportedFieldValue(item, [
            'id',
            'ID',
            'Code',
            'Código',
            'Clave de incidencia',
            'Issue key',
            'Issue Key',
          ]) ?? '',
        ).trim() || `IMP-${Date.now()}-${index}`,
      projectId: projectId || '',
      module:
        String(
          getImportedFieldValue(item, ['module', 'Module', 'Módulo', 'Modulo']) ?? '',
        ).trim() || (isJiraRow ? tr('planning.fn.import.moduleFromJira') : tr('planning.fn.import.moduleDefault')),
      name:
        String(
          getImportedFieldValue(item, [
            'name',
            'Name',
            'Funcionalidad',
            'Functionality',
            'Nombre de la Funcionalidad',
            'Functionality name',
            'Resumen',
            'Summary',
          ]) ?? '',
        ).trim() || tr('planning.fn.import.noName'),
      jiraIssueKey,
      jiraTaskUrl: resolveImportedJiraTaskUrl(item),
      jiraIssueType: String(
        getImportedFieldValue(item, ['Tipo de Incidencia', 'Issue Type', 'Issue type']) ?? '',
      ).trim(),
      roles: roles.length > 0 ? roles : ['Todos'],
      testTypes: [TestType.FUNCTIONAL],
      isCore: parseBooleanLike(item.isCore ?? item['Core'] ?? item['Es Core'] ?? item['Is Core']),
      isRegression: parseBooleanLike(item.isRegression ?? item['Regresión'] ?? item['Regresion'] ?? item['Regression']),
      isSmoke: parseBooleanLike(item.isSmoke ?? item['Smoke']),
      lastFunctionalChangeAt: String(
        item.lastFunctionalChangeAt ?? item['Último Cambio Funcional'] ?? item['Last functional change'] ?? '',
      ),
      deliveryDate:
        String(
          getImportedFieldValue(item, ['deliveryDate', 'Fecha Entrega', 'Fecha de Entrega', 'Delivery date', 'Delivery Date']) ?? '',
        ).trim() || new Date().toISOString().split('T')[0],
      status: normalizeImportedStatus(getImportedFieldValue(item, IMPORT_STATUS_KEYS)),
      priority: normalizeImportedPriority(getImportedFieldValue(item, IMPORT_PRIORITY_KEYS)),
      impactLevel: normalizeImportedImpactLevel(
        getImportedFieldValue(item, IMPORT_IMPACT_KEYS),
      ),
      probabilityLevel: normalizeImportedProbabilityLevel(
        getImportedFieldValue(item, IMPORT_PROBABILITY_KEYS),
      ),
      riskLevel: calculateRiskLevel(
        normalizeImportedImpactLevel(getImportedFieldValue(item, IMPORT_IMPACT_KEYS)),
        normalizeImportedProbabilityLevel(
          getImportedFieldValue(item, IMPORT_PROBABILITY_KEYS),
        ),
      ),
      sprint: importedSprint.sprint,
      importReviewReasons: reviewReasons,
    } satisfies ImportedFunctionalityDraft;
  });

  return {
    functionalities: drafts.map(({ importReviewReasons, ...functionality }) => functionality),
    reviewRows: drafts
      .filter(item => item.importReviewReasons.length > 0)
      .map(item => ({
        id: item.id,
        name: item.name,
        reasons: item.importReviewReasons,
      })),
    jiraRowsDetected: drafts.filter(item => Boolean(item.jiraIssueKey)).length,
  };
}

function resolveImportedFunctionalityIds(
  functionalities: Functionality[],
  reservedFunctionalities: Array<Pick<Functionality, 'id' | 'module'>>,
) {
  const usedIds = new Set(reservedFunctionalities.map(item => item.id));

  return functionalities.map(item => {
    const hasGeneratedImportId = /^IMP-\d+-\d+$/.test(item.id);
    const requestedId = item.id.trim();
    const needsGeneratedId = hasGeneratedImportId || !requestedId || usedIds.has(requestedId);
    const resolvedId = needsGeneratedId
      ? buildNextFunctionalityCode(item.module, reservedFunctionalities)
      : requestedId;

    usedIds.add(resolvedId);
    reservedFunctionalities.push({ id: resolvedId, module: item.module });

    return {
      ...item,
      id: resolvedId,
    };
  });
}

function buildFunctionalityExportData(functionalities: Functionality[]) {
  return functionalities.map(item => ({
    [tr('planning.fn.export.col.id')]: item.id || '',
    [tr('planning.fn.export.col.module')]: item.module || '',
    [tr('planning.fn.export.col.functionality')]: item.name || '',
    [tr('planning.fn.export.col.jiraKey')]: item.jiraIssueKey || '',
    [tr('planning.fn.export.col.jira')]: item.jiraTaskUrl || '',
    [tr('planning.fn.export.col.jiraType')]: item.jiraIssueType || '',
    [tr('planning.fn.export.col.roles')]: Array.isArray(item.roles) ? item.roles.join(', ') : '',
    Core: item.isCore ? tr('planning.common.yes') : tr('planning.common.no'),
    [tr('planning.fn.export.col.regression')]: item.isRegression ? tr('planning.common.yes') : tr('planning.common.no'),
    Smoke: item.isSmoke ? tr('planning.common.yes') : tr('planning.common.no'),
    [tr('planning.fn.export.col.lastChange')]: item.lastFunctionalChangeAt || '',
    [tr('planning.fn.export.col.deliveryDate')]: item.deliveryDate || '',
    Sprint: item.sprint || '',
    [tr('planning.fn.export.col.priority')]: item.priority ? labelPriority(item.priority, i18n.t) : '',
    [tr('planning.fn.export.col.impact')]: item.impactLevel ? labelImpact(item.impactLevel) : '',
    [tr('planning.fn.export.col.probability')]: item.probabilityLevel ? labelProbability(item.probabilityLevel) : '',
    [tr('planning.fn.export.col.risk')]: item.riskLevel ? labelRisk(item.riskLevel, i18n.t) : '',
    [tr('planning.fn.export.col.status')]: item.status ? labelTestStatus(item.status, i18n.t) : '',
  }));
}

function createFunctionalityColumns({
  isViewer,
  isReordering,
  tableFilters,
  nativeModuleFilters,
  nativeStatusFilters,
  orderedVisibleFunctionalities,
  onView,
  onViewCases,
  t,
  onDelete,
  onMove,
}: FunctionalityColumnsConfig): ColumnsType<Functionality> {
  return [
    {
      title: (
        <span className="text-[11px] font-bold text-slate-500 tracking-wider uppercase">
          {t('functionality.module')}
        </span>
      ),
      dataIndex: 'module',
      key: 'module',
      width: 150,
      ellipsis: true,
      filters: nativeModuleFilters,
      filterSearch: true,
      filteredValue: tableFilters.module,
      onFilter: (value: boolean | React.Key, record: Functionality) =>
        record.module === String(value),
      render: (module: string) => renderTruncatedText(module, 'block truncate text-slate-600'),
    },
    {
      title: (
        <span className="text-[11px] font-bold text-slate-500 tracking-wider uppercase">
          {t('planning.fn.col.functionality')}
        </span>
      ),
      dataIndex: 'name',
      key: 'name',
      width: 420,
      ellipsis: true,
      render: (name: string, record: Functionality) => {
        const recentChangeLabel = formatRecentChangeBadge(record.lastFunctionalChangeAt);

        return (
          <div className="flex min-w-0 flex-col gap-1">
            <div className="flex min-w-0 items-center gap-1.5">
              <Tooltip title={name}>
                <span className="block truncate text-[13px] font-medium text-slate-700">
                  {name}
                </span>
              </Tooltip>
            </div>
            {recentChangeLabel ? (
              <Tooltip title={t('planning.fn.lastChangeTooltip', { date: record.lastFunctionalChangeAt })}>
                <span className="inline-flex w-fit rounded-full border border-sky-100 bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-sky-700">
                  🕒 {recentChangeLabel}
                </span>
              </Tooltip>
            ) : null}
          </div>
        );
      },
    },
    {
      title: (
        <span className="text-[11px] font-bold text-slate-500 tracking-wider uppercase whitespace-nowrap">
          {t('planning.fn.col.devStatus')}
        </span>
      ),
      dataIndex: 'status',
      key: 'status',
      width: 160,
      filters: nativeStatusFilters,
      filteredValue: tableFilters.status,
      onFilter: (value: boolean | React.Key, record: Functionality) => record.status === value,
      render: (status: TestStatus) => {
        const config = STATUS_BADGE_CONFIG[status] || FALLBACK_STATUS_BADGE_CONFIG;

        return (
          <div
            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full ${config.bg} ${config.text} text-[11px] font-bold`}
          >
            <span className={`w-2 h-2 rounded-full ${config.dot}`} />
            {labelTestStatus(status, t)}
          </div>
        );
      },
    },
    {
      title: (
        <span className="text-[11px] font-bold text-slate-500 tracking-wider uppercase">
          {t('planning.fn.col.actions')}
        </span>
      ),
      key: 'actions',
      width: isViewer ? 112 : 208,
      render: (_: unknown, record: Functionality) => (
        <Space size={6} wrap>
          <Tooltip title={t('planning.fn.viewDetail')}>
            <Button
              icon={<EyeOutlined />}
              onClick={() => onView(record)}
              size="small"
              className="rounded-full text-slate-700 border-slate-200 hover:bg-slate-50"
            />
          </Tooltip>
          <Tooltip title={t('functionalities.viewCases')}>
            <Button
              icon={<FileTextOutlined />}
              onClick={() => onViewCases(record)}
              size="small"
              aria-label={t('functionalities.viewCasesOf', { name: record.name })}
              className="rounded-full text-slate-700 border-slate-200 hover:bg-slate-50"
            />
          </Tooltip>
          {!isViewer ? (
            <>
              <Tooltip title={t('planning.cases.col.moveUp')}>
                <Button
                  icon={<ArrowUpOutlined />}
                  onClick={() => onMove(record.id, 'up')}
                  size="small"
                  disabled={
                    isReordering ||
                    orderedVisibleFunctionalities.filter(item => item.module === record.module).findIndex(
                      item => item.id === record.id,
                    ) === 0
                  }
                  className="rounded-full"
                />
              </Tooltip>
              <Tooltip title={t('planning.cases.col.moveDown')}>
                <Button
                  icon={<ArrowDownOutlined />}
                  onClick={() => onMove(record.id, 'down')}
                  size="small"
                  disabled={
                    isReordering ||
                    orderedVisibleFunctionalities.filter(item => item.module === record.module).findIndex(
                      item => item.id === record.id,
                    ) ===
                      orderedVisibleFunctionalities.filter(item => item.module === record.module)
                        .length -
                        1
                  }
                  className="rounded-full"
                />
              </Tooltip>
              <Button
                icon={<DeleteOutlined />}
                danger
                onClick={() => onDelete(record.id)}
                size="small"
                className="rounded-full"
              />
            </>
          ) : null}
        </Space>
      ),
    },
  ];
}

export default function FunctionalityList({
  filter,
  initialPlanningMode = false,
  projectId,
}: {
  filter?: 'regression' | 'smoke';
  initialPlanningMode?: boolean;
  projectId?: string;
}) {
  const { t } = useTranslation();
  const {
    data: functionalitiesData,
    save,
    delete: deleteFunc,
    bulkUpdate,
    bulkAdd,
    reorder,
    refetch: refetchFunctionalities,
  } = useFunctionalities(projectId);
  const { data: modulesData = [], isSuccess: modulesLoaded } = useModules(projectId);
  const { data: rolesData = [] } = useRoles(projectId);
  const {
    data: sprintsData = [],
    refetch: refetchSprints,
    save: saveImportedSprint,
    isSuccess: sprintsLoaded,
  } = useSprints(projectId);
  const { data: deliveryUnitsData = [] } = useDeliveryUnits(projectId);
  const { isViewer, canExport, canAccessSettings } = useWorkspaceAccess();
  const navigate = useNavigate();

  const allFunctionalities = Array.isArray(functionalitiesData) ? functionalitiesData : [];

  const [tableFilters, setTableFilters] = useState<NativeTableFilterState>(
    INITIAL_NATIVE_TABLE_FILTERS,
  );
  const [functionalitySearch, setFunctionalitySearch] = useState('');
  const [isQaPlanningMode, setIsQaPlanningMode] = useState(initialPlanningMode);
  const [qaPlanningPreset, setQaPlanningPreset] = useState<QaPlanningPreset>('all');

  React.useEffect(() => {
    setIsQaPlanningMode(initialPlanningMode);
  }, [initialPlanningMode]);

  const functionalities = allFunctionalities.filter(f => {
    if (!f) return false;

    return !filter || (filter === 'regression' ? f.isRegression : f.isSmoke);
  });

  const orderedFunctionalities = React.useMemo(
    () =>
      [...functionalities].sort((left, right) => {
        const moduleCompare = String(left?.module || '').localeCompare(String(right?.module || ''));

        if (moduleCompare !== 0) {
          return moduleCompare;
        }

        const sortOrderCompare =
          getStableFunctionalitySortOrder(left) - getStableFunctionalitySortOrder(right);

        if (sortOrderCompare !== 0) {
          return sortOrderCompare;
        }

        return String(left?.id || '').localeCompare(String(right?.id || ''));
      }),
    [functionalities],
  );

  const nativeModuleFilters = React.useMemo(
    () =>
      Array.from(new Set(allFunctionalities.map(item => item?.module).filter(Boolean)))
        .sort((left, right) => String(left).localeCompare(String(right)))
        .map(module => ({
          text: String(module),
          value: String(module),
        })),
    [allFunctionalities],
  );

  const nativeStatusFilters = React.useMemo(
    () =>
      FUNCTIONALITY_DEVELOPMENT_STATUSES.map(status => ({
        text: labelTestStatus(status, t),
        value: status,
      })),
    [t],
  );

  const nativeQaCoverageFilters = React.useMemo(
    () => [
      { text: 'Core', value: 'core' },
      { text: t('planning.cov.noCoverage'), value: 'without-coverage' },
      { text: t('planning.cov.regression'), value: 'regression' },
      { text: 'Smoke', value: 'smoke' },
      { text: t('planning.cov.withAutomation'), value: 'with-automation' },
      { text: t('planning.cov.withoutAutomation'), value: 'without-automation' },
      { text: t('planning.cov.recentChange'), value: 'recent-change' },
    ],
    [t],
  );

  const hasActiveNativeTableFilters = React.useMemo(
    () => Object.values(tableFilters).some(value => Array.isArray(value) && value.length > 0),
    [tableFilters],
  );

  const filteredFunctionalities = React.useMemo(() => {
    const normalizedSearch = functionalitySearch.trim().toLowerCase();
    const qaCoverageFilter = String(tableFilters.qaCoverage?.[0] || '');

    const matchesQaCoverageFilter = (item: Functionality) => {
      if (!qaCoverageFilter) return true;

      switch (qaCoverageFilter) {
        case 'core':
          return Boolean(item.isCore);
        case 'without-coverage':
          return !item.isSmoke && !item.isRegression;
        case 'regression':
          return Boolean(item.isRegression);
        case 'smoke':
          return Boolean(item.isSmoke);
        case 'recent-change':
          return Boolean(item.lastFunctionalChangeAt);
        default:
          return true;
      }
    };

    if (!normalizedSearch) {
      const scopedItems = isQaPlanningMode
        ? orderedFunctionalities.filter(
            item => matchesQaPlanningPreset(item, qaPlanningPreset) && matchesQaCoverageFilter(item),
          )
        : orderedFunctionalities.filter(matchesQaCoverageFilter);

      return scopedItems;
    }

    return orderedFunctionalities.filter(item => {
        const matchesSearch =
          String(item?.name || '')
            .toLowerCase()
            .includes(normalizedSearch) ||
          String(item?.id || '')
            .toLowerCase()
            .includes(normalizedSearch) ||
          String(item?.module || '')
            .toLowerCase()
            .includes(normalizedSearch);

        const matchesPreset = isQaPlanningMode
          ? matchesQaPlanningPreset(item, qaPlanningPreset)
          : true;

        return matchesSearch && matchesPreset && matchesQaCoverageFilter(item);
      });
  }, [
    orderedFunctionalities,
    functionalitySearch,
    isQaPlanningMode,
    qaPlanningPreset,
    tableFilters.qaCoverage,
  ]);

  const clearNativeTableFilters = () => {
    setTableFilters(INITIAL_NATIVE_TABLE_FILTERS);
    setFunctionalitySearch('');
    setQaPlanningPreset('all');
  };

  const setSingleTableFilter = (key: keyof NativeTableFilterState, values: React.Key[] | null) => {
    setTableFilters(current => ({
      ...current,
      [key]: values,
    }));
  };

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isBulkModalOpen, setIsBulkModalOpen] = useState(false);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [isReordering, setIsReordering] = useState(false);
  const [isReorderModalOpen, setIsReorderModalOpen] = useState(false);
  const [reorderDraft, setReorderDraft] = useState<Functionality[]>([]);
  const [draggedFunctionalityId, setDraggedFunctionalityId] = useState<string | null>(null);
  const [detailFunctionality, setDetailFunctionality] = useState<Functionality | null>(null);
  const [editingFunc, setEditingFunc] = useState<Functionality | null>(null);
  const [nextFunctionalityIdPreview, setNextFunctionalityIdPreview] = useState('');
  const [form] = Form.useForm();
  const [bulkForm] = Form.useForm();
  const selectedModule = Form.useWatch('module', form);

  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([]);
  const [bulkDeleteTargets, setBulkDeleteTargets] = useState<Functionality[]>([]);
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);
  const bulkDeleteLock = useRef(false);
  const [singleDelete, setSingleDelete] = useState(false);
  const [protectedTargets, setProtectedTargets] = useState<Array<{ target: Functionality; count?: number }>>([]);
  const [caseView, setCaseView] = useState<Functionality | null>(null);

  // Al cambiar de proyecto la selección no se arrastra.
  React.useEffect(() => {
    setSelectedRowKeys([]);
  }, [projectId]);

  // Las filas que ya no existen (borradas) salen de la selección.
  React.useEffect(() => {
    setSelectedRowKeys(current => {
      if (current.length === 0) return current;
      const next = pruneSelectedKeys(current, allFunctionalities.map(item => item.id));
      return next.length === current.length ? current : next;
    });
  }, [allFunctionalities]);

  const preflightDeletion = async (targets: Functionality[]) => {
    if (!projectId) throw new Error('Missing project scope.');
    const counts = await Promise.all(targets.map(async target => ({
      target, count: await getFunctionalityCaseCount(projectId, target.documentId || ''),
    })));
    const protectedRows = counts.filter(item => item.count > 0);
    if (protectedRows.length) {
      setBulkDeleteTargets([]);
      setProtectedTargets(protectedRows);
      return false;
    }
    return true;
  };

  const openDelete = async (targets: Functionality[], single: boolean) => {
    if (isViewer || bulkDeleteLock.current || !targets.length) return;
    bulkDeleteLock.current = true;
    setIsBulkDeleting(true);
    setSingleDelete(single);
    try {
      if (await preflightDeletion(targets)) setBulkDeleteTargets(targets);
    } catch {
      message.error(t('functionalities.deleteGuard.failed'));
    } finally {
      bulkDeleteLock.current = false;
      setIsBulkDeleting(false);
    }
  };

  const openBulkDelete = () => {
    if (isViewer || bulkDeleteLock.current) return;
    // Ant Table rowKey is the business id, not the persistence documentId.
    void openDelete(allFunctionalities.filter(item => selectedRowKeys.includes(item.id)), false);
  };

  const confirmBulkDelete = async () => {
    if (isViewer || bulkDeleteLock.current || !bulkDeleteTargets.length) return;
    bulkDeleteLock.current = true;
    setIsBulkDeleting(true);
    try {
      // Preflight failures are the only failures that can guarantee no DELETE began.
      try {
        if (!await preflightDeletion(bulkDeleteTargets)) return;
      } catch {
        message.error(t('functionalities.deleteGuard.failed'));
        setBulkDeleteTargets([]);
        return;
      }
      const outcomes = await Promise.allSettled(bulkDeleteTargets.map(item => deleteFunc(item.id)));
      const conflicts = outcomes.flatMap((outcome, index) => {
        const conflict = outcome.status === 'rejected' ? functionalityDeletionConflict(outcome.reason) : undefined;
        return conflict ? [{ target: { ...bulkDeleteTargets[index], documentId: conflict.functionalityDocumentId }, count: conflict.caseCount }] : [];
      });
      if (conflicts.length) setProtectedTargets(conflicts);
      // Reconcile even rejected/lost responses against the final scoped list.
      const refreshed = await refetchFunctionalities();
      if (refreshed.error || !refreshed.data) {
        message.error(t('functionalities.bulkDelete.unverified'));
        setBulkDeleteTargets([]);
        return;
      }
      const remaining = bulkDeleteTargets.filter(target => refreshed.data.some(item =>
        target.documentId ? item.documentId === target.documentId : item.id === target.id,
      ));
      setSelectedRowKeys(remaining.map(item => item.id));
      const deleted = bulkDeleteTargets.length - remaining.length;
      const summary = t('functionalities.bulkDelete.result', { deleted, failed: remaining.length });
      if (remaining.length || conflicts.length) message.warning(summary);
      else message.success(summary);
      setBulkDeleteTargets([]);
    } catch {
      message.error(t('functionalities.bulkDelete.unverified'));
      setBulkDeleteTargets([]);
    } finally {
      bulkDeleteLock.current = false;
      setIsBulkDeleting(false);
    }
  };

  const selectedModuleForReorder =
    tableFilters.module?.length === 1 ? String(tableFilters.module[0]) : null;
  const selectedModuleFunctionalities = React.useMemo(
    () =>
      selectedModuleForReorder
        ? orderedFunctionalities.filter(item => item.module === selectedModuleForReorder)
        : [],
    [orderedFunctionalities, selectedModuleForReorder],
  );
  const isReorderAvailable = selectedModuleFunctionalities.length > 3;
  const isReorderBlocked =
    Boolean(functionalitySearch.trim()) ||
    Boolean(tableFilters.riskLevel?.length) ||
    Boolean(tableFilters.priority?.length) ||
    Boolean(tableFilters.status?.length) ||
    Boolean(tableFilters.deliveryUnit?.length) ||
    Boolean(tableFilters.qaCoverage?.length) ||
    (isQaPlanningMode && qaPlanningPreset !== 'all') ||
    Boolean(filter);

  const moduleOptions = React.useMemo(
    () => modulesData.map(item => ({ label: item.name, value: item.name })),
    [modulesData],
  );
  const roleOptions = React.useMemo(
    () => rolesData.map(item => ({ label: item.name, value: item.name })),
    [rolesData],
  );
  const sprintOptions = React.useMemo(
    () => sprintsData.map(item => ({ label: item.name, value: item.name })),
    [sprintsData],
  );
  const deliveryUnitOptions = React.useMemo(
    () =>
      deliveryUnitsData.map(item => ({
        label: item.periodLabel ? `${item.name} - ${item.periodLabel}` : item.name,
        value: item.documentId || item.id,
      })),
    [deliveryUnitsData],
  );
  const priorityOptions = React.useMemo(
    () =>
      Object.values(Priority).map(priority => ({
        label: labelPriority(priority, t),
        value: priority,
      })),
    [t],
  );
  const riskOptions = React.useMemo(
    () =>
      Object.values(RiskLevel).map(risk => ({
        label: labelRisk(risk, t),
        value: risk,
      })),
    [t],
  );
  const impactOptions = React.useMemo(
    () =>
      Object.values(ImpactLevel).map(impact => ({
        label: labelImpact(impact),
        value: impact,
      })),
    [t],
  );
  const probabilityOptions = React.useMemo(
    () =>
      Object.values(ProbabilityLevel).map(probability => ({
        label: labelProbability(probability),
        value: probability,
      })),
    [t],
  );
  const statusOptions = React.useMemo(
    () =>
      FUNCTIONALITY_DEVELOPMENT_STATUSES.map(status => ({
        label: labelTestStatus(status, t),
        value: status,
      })),
    [t],
  );
  const configuredSprintNames = React.useMemo(
    () => sprintsData.map(item => item.name).filter(Boolean),
    [sprintsData],
  );

  React.useEffect(() => {
    if (!isModalOpen || editingFunc || !projectId || !selectedModule) {
      if (!editingFunc) {
        setNextFunctionalityIdPreview('');
      }
      return;
    }

    void syncNextFunctionalityId(selectedModule);
  }, [allFunctionalities, editingFunc, form, isModalOpen, projectId, selectedModule]);

  const syncNextFunctionalityId = async (moduleName: string) => {
    if (!moduleName) {
      setNextFunctionalityIdPreview('');
      form.setFieldsValue({ id: '' });
      return '';
    }

    const fallbackId = buildNextFunctionalityCode(moduleName, allFunctionalities);

    if (!projectId) {
      setNextFunctionalityIdPreview(fallbackId);
      form.setFieldsValue({ id: fallbackId });
      return fallbackId;
    }

    try {
      const nextId = await getNextFunctionalityCode(projectId, moduleName);
      setNextFunctionalityIdPreview(nextId || fallbackId);
      form.setFieldsValue({ id: nextId || fallbackId });
      return nextId || fallbackId;
    } catch (error) {
      console.error('Next functionality code sync failed:', error);
      setNextFunctionalityIdPreview(fallbackId);
      form.setFieldsValue({ id: fallbackId });
      return fallbackId;
    }
  };

  const handleEdit = (func: Functionality) => {
    setEditingFunc(func);
    setNextFunctionalityIdPreview(func.id);
    form.setFieldsValue(func);
    setIsModalOpen(true);
  };

  const handleView = (func: Functionality) => {
    setDetailFunctionality(func);
    setIsDetailModalOpen(true);
  };

  const handleEditFromDetail = () => {
    if (!detailFunctionality) return;

    setIsDetailModalOpen(false);
    handleEdit(detailFunctionality);
  };

  const handleDelete = (id: string) => {
    const target = allFunctionalities.find(item => item.id === id);
    if (target) void openDelete([target], true);
  };

  const handlePersistReorder = async (changes: FunctionalityOrderChange[]) => {
    const reorderItems = changes
      .filter((item): item is FunctionalityOrderChange & { documentId: string } => Boolean(item.documentId))
      .map(item => ({ documentId: item.documentId, sortOrder: item.sortOrder }));
    if (reorderItems.length === 0) return;
    setIsReordering(true);
    try {
      await reorder(reorderItems);
      message.success(t('planning.fn.msg.orderUpdated'));
    } catch (error) {
      message.error(
        error instanceof Error
          ? toApiError(error).message
          : t('planning.fn.msg.orderError'),
      );
    } finally {
      setIsReordering(false);
    }
  };

  const handleMoveFunctionality = async (functionalityId: string, direction: 'up' | 'down') => {
    const selectedFunctionality = filteredFunctionalities.find(item => item.id === functionalityId);

    if (!selectedFunctionality) {
      return;
    }

    const visibleModuleFunctionalities = filteredFunctionalities.filter(
      item => item.module === selectedFunctionality.module,
    );
    const currentIndex = visibleModuleFunctionalities.findIndex(item => item.id === functionalityId);

    if (currentIndex === -1) {
      return;
    }

    const targetIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1;
    if (targetIndex < 0 || targetIndex >= visibleModuleFunctionalities.length) {
      return;
    }

    const sourceFunctionality = visibleModuleFunctionalities[currentIndex];
    const targetFunctionality = visibleModuleFunctionalities[targetIndex];

    if (!sourceFunctionality || !targetFunctionality) {
      return;
    }

    // El cálculo se hace sobre el módulo completo, aunque la vecina visible dependa del filtro.
    const moduleFunctionalities = orderedFunctionalities.filter(
      item => item.module === sourceFunctionality.module,
    );
    const moved = moveFunctionalityToTarget(
      moduleFunctionalities,
      sourceFunctionality.id,
      targetFunctionality.id,
    );
    await handlePersistReorder(planFunctionalityOrder(moved));
  };

  const openReorderModal = () => {
    if (isReorderBlocked || !isReorderAvailable) return;

    setReorderDraft(selectedModuleFunctionalities);
    setDraggedFunctionalityId(null);
    setIsReorderModalOpen(true);
  };

  const moveReorderDraftItem = (sourceId: string, targetId: string) => {
    if (sourceId === targetId) return;

    setReorderDraft(current => {
      const sourceIndex = current.findIndex(item => item.id === sourceId);
      const targetIndex = current.findIndex(item => item.id === targetId);
      if (sourceIndex < 0 || targetIndex < 0) return current;

      const next = [...current];
      const [movedFunctionality] = next.splice(sourceIndex, 1);
      next.splice(targetIndex, 0, movedFunctionality);
      return next;
    });
  };

  const handleSaveFunctionalityOrder = async () => {
    const reorderItems = planFunctionalityOrder(reorderDraft)
      .filter((item): item is FunctionalityOrderChange & { documentId: string } => Boolean(item.documentId))
      .map(item => ({ documentId: item.documentId, sortOrder: item.sortOrder }));

    setIsReordering(true);
    try {
      if (reorderItems.length > 0) {
        await reorder(reorderItems);
      }
      setIsReorderModalOpen(false);
      setDraggedFunctionalityId(null);
      message.success(t('planning.fn.msg.orderUpdated'));
    } catch (error) {
      message.error(
        error instanceof Error
          ? toApiError(error).message
          : t('planning.fn.msg.orderError'),
      );
    } finally {
      setIsReordering(false);
    }
  };

  const handleSave = async () => {
    try {
      const values = await form.validateFields();

      const finalId = editingFunc?.id
        ? editingFunc.id
        : values.module
          ? await syncNextFunctionalityId(values.module)
          : values.id || nextFunctionalityIdPreview;

      const payload = {
        ...editingFunc,
        ...values,
        id: finalId,
        riskLevel: calculateRiskLevel(values.impactLevel, values.probabilityLevel),
        jiraTaskUrl: values.jiraTaskUrl?.trim() || '',
        roles: values.roles ?? editingFunc?.roles ?? [],
        testTypes: values.testTypes || editingFunc?.testTypes || [TestType.FUNCTIONAL],
        isCore: Boolean(values.isCore),
        isRegression: Boolean(values.isRegression),
        isSmoke: Boolean(values.isSmoke),
        projectId: projectId || '',
        sortOrder: editingFunc?.sortOrder ?? allFunctionalities.length,
      };
      await save(payload);
      message.success(
        editingFunc
          ? t('planning.fn.msg.updated')
          : t('planning.fn.msg.created'),
      );
      setIsModalOpen(false);
      form.resetFields();
      setEditingFunc(null);
    } catch (error) {
      console.error('Validation failed:', error);
      const apiError = toApiError(error);
      const duplicateCodeError =
        !editingFunc &&
        valuesLooksLikeFunctionalityDuplicate(apiError.message) &&
        Boolean(form.getFieldValue('module'));

      if (duplicateCodeError) {
        const moduleName = form.getFieldValue('module');
        const nextId = await syncNextFunctionalityId(moduleName);
        message.warning(t('planning.fn.msg.idTaken', { id: nextId }));
        return;
      }

      message.error(apiError.message || t('planning.fn.msg.saveError'));
    }
  };

  const handleBulkSave = async () => {
    try {
      const values = await bulkForm.validateFields();
      const updates: Partial<Functionality> = {};

      if (values.roles) updates.roles = values.roles;
      if (values.module) updates.module = values.module;
      if (values.sprint) updates.sprint = values.sprint;
      if (typeof values.isCore === 'boolean') updates.isCore = values.isCore;
      if (typeof values.isRegression === 'boolean') updates.isRegression = values.isRegression;
      if (typeof values.isSmoke === 'boolean') updates.isSmoke = values.isSmoke;
      if (values.priority) updates.priority = values.priority;
      if (values.impactLevel) updates.impactLevel = values.impactLevel;
      if (values.probabilityLevel) updates.probabilityLevel = values.probabilityLevel;
      if (values.status) updates.status = values.status;
      Object.assign(updates, buildBulkDeliveryUnitUpdate(values.deliveryUnitId));
      if (values.markRecentChange) {
        updates.lastFunctionalChangeAt = new Date().toISOString().split('T')[0];
      }

      if (Object.keys(updates).length > 0) {
        await bulkUpdate({
          functionalities: allFunctionalities.filter(item =>
            selectedRowKeys.includes(item.id),
          ),
          updates,
        });
        setIsBulkModalOpen(false);
        setSelectedRowKeys([]);
        bulkForm.resetFields();
      }
    } catch (error) {
      console.error('Bulk update failed:', error);
    }
  };

  const applyQuickBulkUpdate = async (updates: Partial<Functionality>, successMessage: string) => {
    if (selectedRowKeys.length === 0) return;

    try {
      await bulkUpdate({
        functionalities: allFunctionalities.filter(item =>
          selectedRowKeys.includes(item.id),
        ),
        updates,
      });
      message.success(successMessage);
    } catch (error) {
      console.error('Quick bulk update failed:', error);
      message.error(t('planning.fn.msg.bulkError'));
    }
  };

  const handleBulkMarkRecentChange = async () => {
    await applyQuickBulkUpdate(
      { lastFunctionalChangeAt: new Date().toISOString().split('T')[0] },
      t('planning.fn.msg.recentApplied'),
    );
  };

  const onSelectChange = (newSelectedRowKeys: React.Key[]) => {
    setSelectedRowKeys(newSelectedRowKeys);
  };

  // La selección sobrevive a la búsqueda y a los filtros, así que puede haber filas ocultas.
  const selectedOutsideFilterCount = countSelectedOutsideFilter(
    selectedRowKeys,
    filteredFunctionalities.map(item => item.id),
  );
  const bulkDeleteOutsideFilterCount = singleDelete
    ? 0
    : countSelectedOutsideFilter(
        bulkDeleteTargets.map(item => item.id),
        filteredFunctionalities.map(item => item.id),
      );

  const rowSelection = {
    selectedRowKeys,
    onChange: onSelectChange,
    preserveSelectedRowKeys: true,
  };

  const handleNativeTableChange = (filters: Record<string, FilterValue | null>) => {
    setTableFilters({
      module: (filters.module as React.Key[] | null) || null,
      riskLevel: (filters.riskLevel as React.Key[] | null) || null,
      priority: (filters.priority as React.Key[] | null) || null,
      status: (filters.status as React.Key[] | null) || null,
      deliveryUnit: (filters.deliveryUnit as React.Key[] | null) || null,
      qaCoverage: (filters.qaCoverage as React.Key[] | null) || null,
    });
  };

  const columns = React.useMemo(
    () =>
      createFunctionalityColumns({
        isViewer,
        isReordering,
        tableFilters,
        nativeModuleFilters,
        nativeStatusFilters,
        orderedVisibleFunctionalities: filteredFunctionalities,
        onView: handleView,
        onViewCases: setCaseView,
        t,
        onDelete: handleDelete,
        onMove: handleMoveFunctionality,
      }),
    [
      isViewer,
      isReordering,
      tableFilters,
      nativeModuleFilters,
      nativeStatusFilters,
      filteredFunctionalities,
      handleDelete,
      handleMoveFunctionality,
    ],
  );

  const handleImport = (file: File) => {
    const reader = new FileReader();
    const lowerFileName = file.name.toLowerCase();
    const isSpreadsheet =
      lowerFileName.endsWith('.xlsx') ||
      lowerFileName.endsWith('.xls') ||
      lowerFileName.endsWith('.csv');
    const isTxt = lowerFileName.endsWith('.txt');

    reader.onload = async e => {
      setIsImporting(true);
      message.open({
        key: 'functionality-import',
        type: 'loading',
        content: t('planning.fn.import.importing', { name: file.name }),
        duration: 0,
      });

      try {
        let importedData: any[] = [];

        if (isSpreadsheet) {
          const XLSX = await import('xlsx');
          const data = new Uint8Array(e.target?.result as ArrayBuffer);
          const workbook = XLSX.read(data, { type: 'array' });
          const firstSheetName = workbook.SheetNames[0];
          const worksheet = workbook.Sheets[firstSheetName];
          importedData = XLSX.utils.sheet_to_json(worksheet, { defval: '' });
        } else if (isTxt) {
          const text = e.target?.result as string;
          // Assume CSV-like format for TXT or one JSON per line
          try {
            importedData = JSON.parse(text);
          } catch {
            // Try CSV parsing
            const lines = text.split('\n');
            const headers = lines[0].split(',').map(h => h.trim());
            importedData = lines
              .slice(1)
              .map((line, lineIndex) => ({ line, lineIndex }))
              .filter(({ line }) => line.trim())
              .map(({ line, lineIndex }) => {
                const values = line.split(',').map(v => v.trim());
                const obj: any = {};
                headers.forEach((h, i) => (obj[h] = values[i]));
                // Número de fila tal como se ve en un editor (la 1 es la cabecera).
                Object.defineProperty(obj, '__rowNum__', { value: lineIndex + 1 });
                return obj;
              });
          }
        }

        if (importedData.length === 0) {
          message.destroy('functionality-import');
          message.warning(t('planning.fn.import.noValidData'));
          return;
        }

        const valueSubstitutions = collectImportedValueSubstitutions(
          importedData as ImportedFunctionalityRow[],
        );
        if (valueSubstitutions.length > 0) {
          // Antes de guardar nada (ni siquiera sprints): el usuario decide.
          message.destroy('functionality-import');
          const substitutionSummary = summarizeImportedValueSubstitutions(valueSubstitutions);
          const confirmed = await new Promise<boolean>(resolve => {
            Modal.confirm({
              title: t('planning.fn.import.unknownTitle'),
              width: 640,
              okText: t('planning.fn.import.importAnyway'),
              cancelText: t('planning.cases.cancel'),
              content: (
                <div className="space-y-3 pt-2">
                  <p className="m-0 text-slate-600">
                    {t('planning.fn.import.unknownBody', { count: substitutionSummary.total })}
                  </p>
                  <ul className="m-0 max-h-72 list-disc space-y-1 overflow-y-auto pl-5 text-sm">
                    {substitutionSummary.lines.map(line => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                  {substitutionSummary.hidden > 0 ? (
                    <p className="m-0 text-sm text-slate-600">
                      {t('planning.fn.import.unknownMore', { hidden: substitutionSummary.hidden, total: substitutionSummary.total })}
                    </p>
                  ) : null}
                </div>
              ),
              onOk: () => resolve(true),
              onCancel: () => resolve(false),
            });
          });
          if (!confirmed) return;
          message.open({
            key: 'functionality-import',
            type: 'loading',
            content: t('planning.fn.import.importing', { name: file.name }),
            duration: 0,
          });
        }

        const sprintSync = await syncImportedSprints(importedData, projectId, {
          list: async () => {
            const result = await refetchSprints();
            if (result.error) throw result.error;
            if (!result.data) throw new Error(t('planning.fn.import.sprintsFailed'));
            return result.data;
          },
          save: saveImportedSprint,
        });
        const preparedImport = mapImportedRowsToFunctionalities(
          importedData as ImportedFunctionalityRow[],
          projectId,
          sprintSync.sprintNames,
        );

        const reservedFunctionalities: Array<Pick<Functionality, 'id' | 'module'>> =
          allFunctionalities.map(item => ({
            id: item.id,
            module: item.module,
          }));
        const normalizedFuncs = resolveImportedFunctionalityIds(
          preparedImport.functionalities.map((item, index) => ({
            ...item,
            sortOrder: allFunctionalities.length + index,
          })),
          reservedFunctionalities,
        );

        const count = await bulkAdd(normalizedFuncs);
        const skippedCount = Math.max(normalizedFuncs.length - count, 0);
        message.open({
          key: 'functionality-import',
          type: 'success',
          content:
            skippedCount > 0
              ? t('planning.fn.import.doneSkipped', { count, skipped: skippedCount })
              : t('planning.fn.import.done', { count }),
          duration: 4,
        });

        if (
          preparedImport.reviewRows.length > 0 ||
          preparedImport.jiraRowsDetected > 0 ||
          skippedCount > 0
        ) {
          Modal.info({
            title:
              preparedImport.jiraRowsDetected > 0
                ? t('planning.fn.import.summaryJira')
                : t('planning.fn.import.summary'),
            width: 720,
            content: (
              <div className="space-y-3 pt-2">
                <p className="m-0 text-slate-600">
                  {[
                    t('planning.fn.import.summaryImported', { count }),
                    sprintSync.createdSprintNames.length > 0
                      ? t('planning.fn.import.summarySprints', { count: sprintSync.createdSprintNames.length })
                      : '',
                    skippedCount > 0 ? t('planning.fn.import.summarySkipped', { count: skippedCount }) : '',
                    preparedImport.reviewRows.length > 0
                      ? t('planning.fn.import.summaryReview', { count: preparedImport.reviewRows.length })
                      : t('planning.fn.import.summaryNoReview'),
                  ].filter(Boolean).join(' ')}
                </p>
                {preparedImport.reviewRows.length > 0 ? (
                  <div className="max-h-72 overflow-y-auto rounded-xl border border-amber-200 bg-amber-50 p-3">
                    <ul className="m-0 list-disc space-y-2 pl-5 text-sm text-amber-900">
                      {preparedImport.reviewRows.map(row => (
                        <li key={`${row.id}-${row.name}`}>
                          <span className="font-semibold">{row.id}</span> - {row.name}
                          <div className="text-xs text-amber-800">{row.reasons.join(' ')}</div>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>
            ),
          });
        }
      } catch (err) {
        console.error('Import error:', err);
        message.destroy('functionality-import');
        message.error(toApiError(err).message || t('planning.fn.import.fileError'));
      } finally {
        setIsImporting(false);
      }
    };

    if (isSpreadsheet) {
      reader.readAsArrayBuffer(file);
    } else {
      reader.readAsText(file);
    }

    return false; // Prevent auto-upload
  };

  const handleExport = async () => {
    try {
      if (!projectId) {
        message.warning(t('planning.fn.export.noProject'));
        return;
      }

      if (!filteredFunctionalities || filteredFunctionalities.length === 0) {
        message.warning(t('planning.fn.export.noData'));
        return;
      }

      const exportData = buildFunctionalityExportData(filteredFunctionalities);

      await runTrackedExport({
        projectId,
        action: async () => {
          const XLSX = await import('xlsx');
          const worksheet = XLSX.utils.json_to_sheet(exportData);
          const workbook = XLSX.utils.book_new();
          XLSX.utils.book_append_sheet(workbook, worksheet, t('planning.fn.export.sheet'));

          const fileName = t('planning.fn.export.fileName', {
            scope: filter || t('planning.fn.export.scopeAll'),
            date: new Date().toISOString().split('T')[0],
          });

          try {
            XLSX.writeFile(workbook, fileName);
          } catch (writeErr) {
            console.error('XLSX.writeFile error:', writeErr);
            const workbookBuffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
            const blob = new Blob([workbookBuffer], {
              type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            });
            saveAs(blob, fileName);
          }
        },
      });

      message.success(t('planning.fn.export.done'));
    } catch (err) {
      console.error('Export error details:', err);
      message.error(t('planning.fn.export.error'));
    }
  };

  const handleValuesChange = (changedValues: Record<string, unknown>) => {
    if (!editingFunc && changedValues.module) {
      void syncNextFunctionalityId(String(changedValues.module));
    }
  };

  const {
    total: totalFuncs,
    completed: completedFuncs,
    inProgress: inProgressFuncs,
    backlog: backlogFuncs,
    mvp: mvpFuncs,
  } = React.useMemo(() => getFunctionalityMetrics(allFunctionalities), [allFunctionalities]);
  const qaPlanningMetrics = React.useMemo(
    () => getQaPlanningMetrics(filteredFunctionalities),
    [filteredFunctionalities],
  );

  // Solo se avisa cuando ya cargaron y de verdad falta algo (no durante la carga).
  const missingSetup = [
    modulesLoaded && modulesData.length === 0
      ? { plural: t('planning.fn.missing.plural.modules'), section: 'modules', action: t('planning.fn.missing.action.modules') }
      : null,
    sprintsLoaded && sprintsData.length === 0
      ? { plural: t('planning.fn.missing.plural.sprints'), section: 'sprints', action: t('planning.fn.missing.action.sprints') }
      : null,
  ].filter((item): item is { plural: string; section: string; action: string } => item !== null);

  return (
    <div className="space-y-6 pb-10">
      {/* Header Pattern */}
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div className="flex min-w-0 flex-col gap-1">
          <Title level={2} className="m-0 font-bold text-slate-800">
            {isQaPlanningMode ? t('planning.fn.planningTitle') : t('planning.fn.pageTitle')}
          </Title>
          <Text type="secondary" className="text-slate-500">
            {isQaPlanningMode
              ? t('planning.fn.pageSubtitlePlanning')
              : t('planning.fn.pageSubtitle')}
          </Text>
        </div>
        <Space size={[8, 8]} wrap>
          {canExport ? (
            <Button icon={<UploadOutlined />} onClick={handleExport} className="rounded-lg h-10">
              {t('planning.fn.export.button')}
            </Button>
          ) : null}
          {!isViewer ? (
            <>
              <GuideLauncher guide={functionalitiesGuide} text={t('planning.fn.howToCreate')} autoOpen className="!h-10 rounded-lg" />
              <Upload
                beforeUpload={handleImport}
                showUploadList={false}
                accept=".xlsx,.xls,.csv,.txt"
                disabled={isImporting}
              >
                <Button
                  icon={<DownloadOutlined />}
                  className="rounded-lg h-10"
                  loading={isImporting}
                  disabled={isImporting}
                >
                  {isImporting ? t('planning.fn.import.importingShort') : t('planning.fn.import.button')}
                </Button>
              </Upload>
              <Button
                type="primary"
                icon={<PlusOutlined />}
                onClick={() => {
                  setEditingFunc(null);
                  setNextFunctionalityIdPreview('');
                  form.resetFields();
                  form.setFieldsValue(FUNCTIONALITY_FORM_INITIAL_VALUES);
                  setIsModalOpen(true);
                }}
                className="rounded-lg h-10 px-6"
              >
                {t('planning.fn.newFunctionality')}
              </Button>
            </>
          ) : null}
        </Space>
      </div>

      {missingSetup.length > 0 ? (
        <Card className="mb-6 rounded-2xl border-sky-100 bg-sky-50/70 shadow-sm">
          <div className="flex items-start gap-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white text-sky-600 shadow-sm">
              <InfoCircleOutlined className="text-lg" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-slate-800">
                {t('planning.fn.missing.title', { items: missingSetup.map(item => item.plural).join(t('planning.fn.missing.and')) })}
              </div>
              <div className="mt-1 text-sm text-slate-500">
                {t('planning.fn.missing.body')}
                {canAccessSettings ? '' : ` ${t('planning.fn.missing.request')}`}
              </div>
              {canAccessSettings && projectId ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  {missingSetup.map(item => (
                    <Button
                      key={item.section}
                      className="!h-11 rounded-lg"
                      onClick={() =>
                        navigate(`/projects/${encodeURIComponent(projectId)}/config?section=${item.section}`)
                      }
                    >
                      {item.action}
                    </Button>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
        </Card>
      ) : null}

      {isQaPlanningMode ? (
        <Card className="rounded-2xl border-amber-100 bg-amber-50/70 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="text-sm font-semibold text-slate-800">
                {t('planning.fn.focusTitle')}
              </div>
              <div className="mt-1 text-sm text-slate-500">
                {t('planning.fn.focusBody')}
              </div>
            </div>
            <Tag className="m-0 rounded-full border-0 bg-white px-3 py-1 text-amber-700">
              {t('planning.fn.visibleCount', { count: filteredFunctionalities.length })}
            </Tag>
          </div>
        </Card>
      ) : null}

      <QaPlanningFilterBar
        planningMode={isQaPlanningMode}
        qaPlanningPreset={qaPlanningPreset}
        moduleOptions={moduleOptions}
        riskOptions={riskOptions}
        priorityOptions={priorityOptions}
        tableFilters={tableFilters}
        onPresetChange={setQaPlanningPreset}
        onTableFilterChange={setSingleTableFilter}
      />

      {/* Metrics Cards */}
      <Row gutter={[20, 20]} className="mt-4">
        {isQaPlanningMode ? (
          <>
            <SummaryMetricCard
              label={t('planning.fn.metric.totalVisible')}
              value={qaPlanningMetrics.total}
              valueClassName="text-slate-800"
              lgSpan={4}
            />
            <SummaryMetricCard
              label={t('planning.cov.noCoverage')}
              value={qaPlanningMetrics.withoutCoverage}
              valueClassName="text-slate-700"
            />
            <SummaryMetricCard
              label="Smoke"
              value={qaPlanningMetrics.smoke}
              valueClassName="text-orange-600"
            />
            <SummaryMetricCard
              label={t('planning.cov.regression')}
              value={qaPlanningMetrics.regression}
              valueClassName="text-violet-600"
            />
            <SummaryMetricCard
              label={t('planning.cov.preset.highRisk')}
              value={qaPlanningMetrics.highRisk}
              valueClassName="text-red-600"
            />
            <SummaryMetricCard
              label={t('planning.cov.preset.highPriority')}
              value={qaPlanningMetrics.highPriority}
              valueClassName="text-amber-600"
            />
          </>
        ) : (
          <>
            <SummaryMetricCard
              label={t('planning.fn.metric.total')}
              value={totalFuncs}
              valueClassName="text-slate-800"
              lgSpan={4}
            />
            <SummaryMetricCard
              label={t('planning.fn.metric.completed')}
              value={completedFuncs}
              valueClassName="text-emerald-600"
            />
            <SummaryMetricCard
              label={t('planning.fn.metric.inDevelopment')}
              value={inProgressFuncs}
              valueClassName="text-blue-600"
            />
            <SummaryMetricCard
              label="Backlog"
              value={backlogFuncs}
              valueClassName="text-slate-500"
            />
            <SummaryMetricCard label="MVP" value={mvpFuncs} valueClassName="text-amber-600" />
          </>
        )}
      </Row>

      {isQaPlanningMode && !isViewer ? (
        <QaPlanningBulkActions
          selectedCount={selectedRowKeys.length}
          selectedOutsideFilterCount={selectedOutsideFilterCount}
          onMarkRecentChange={() => void handleBulkMarkRecentChange()}
          onMarkSmoke={() =>
            applyQuickBulkUpdate({ isSmoke: true }, t('planning.fn.msg.markedSmoke'))
          }
          onMarkRegression={() =>
            applyQuickBulkUpdate({ isRegression: true }, t('planning.fn.msg.markedRegression'))
          }
          onSetHighImpact={() =>
            applyQuickBulkUpdate({ impactLevel: ImpactLevel.HIGH }, t('planning.fn.msg.highImpactApplied'))
          }
          onSetHighPriority={() =>
            applyQuickBulkUpdate({ priority: Priority.HIGH }, t('planning.fn.msg.highPriorityApplied'))
          }
          onClearCoverage={() =>
            applyQuickBulkUpdate(
              { isSmoke: false, isRegression: false, isCore: false },
              t('planning.fn.msg.coverageCleared'),
            )
          }
          onOpenBulkEdit={() => setIsBulkModalOpen(true)}
        />
      ) : null}

      {/* Table Card */}
      <Card
        className="rounded-2xl shadow-sm border-slate-100"
        title={
          <FunctionalityTableTitle
            planningMode={isQaPlanningMode}
            selectedCount={selectedRowKeys.length}
            selectedOutsideFilterCount={selectedOutsideFilterCount}
          />
        }
        extra={
          <FunctionalityTableToolbar
            functionalitySearch={functionalitySearch}
            onSearchChange={value => setFunctionalitySearch(value)}
            onClearFilters={clearNativeTableFilters}
            hasActiveFilters={hasActiveNativeTableFilters}
            isViewer={isViewer}
            planningMode={isQaPlanningMode}
            selectedCount={selectedRowKeys.length}
            selectedPreset={qaPlanningPreset}
            onOpenBulkDelete={openBulkDelete}
            isBulkDeleting={isBulkDeleting}
            isReorderAvailable={isReorderAvailable}
            isReorderBlocked={isReorderBlocked}
            onOpenBulkEdit={() => setIsBulkModalOpen(true)}
            onPresetChange={setQaPlanningPreset}
            onOpenReorder={openReorderModal}
            onTogglePlanningMode={() => {
              setIsQaPlanningMode(current => !current);
              setSelectedRowKeys([]);
              setTableFilters(INITIAL_NATIVE_TABLE_FILTERS);
              setQaPlanningPreset('all');
            }}
          />
        }
      >
        <Table
          rowSelection={
            isViewer
              ? undefined
              : {
                  ...rowSelection,
                  columnWidth: 44,
                }
          }
          columns={columns}
          dataSource={filteredFunctionalities}
          rowKey="id"
          rowClassName={record => getFunctionalityRowClassName(record)}
          className="executive-table functionality-table"
          size="small"
          scroll={{ x: 'max-content' }}
          pagination={{ pageSize: 20 }}
          loading={isReordering}
          onChange={(_, filters) => handleNativeTableChange(filters)}
        />
      </Card>

      <Modal
        title={t('functionalities.deleteGuard.title')}
        open={protectedTargets.length > 0 && !isViewer}
        onCancel={() => setProtectedTargets([])}
        footer={<Button onClick={() => setProtectedTargets([])}>{t('common.cancel')}</Button>}
        centered
      >
        <p>{t('functionalities.deleteGuard.reassign')}</p>
        {protectedTargets.map(({ target, count }) => <div key={target.documentId} style={{ marginTop: 16, overflowWrap: 'anywhere' }}>
          <strong>{target.id} — {target.name}</strong>
          <p>{typeof count === 'number' ? t('functionalities.deleteGuard.count', { count }) : t('functionalities.deleteGuard.hasCases')}</p>
          <Button onClick={() => { setProtectedTargets([]); setCaseView(target); }}>{t('functionalities.deleteGuard.view')}</Button>
        </div>)}
      </Modal>
      <Modal open={Boolean(caseView)} title={t('functionalities.deleteGuard.view')} footer={null}
        onCancel={() => setCaseView(null)} width={1200} destroyOnHidden>
        {caseView && projectId && <React.Suspense fallback={null}><TestCaseManagement
          projectId={projectId} functionalityId={caseView.id} functionalityDocumentId={caseView.documentId}
          functionalityName={caseView.name} moduleName={caseView.module} onClose={() => setCaseView(null)}
        /></React.Suspense>}
      </Modal>
      <Modal
        title={singleDelete ? t('functionalities.deleteGuard.confirm') : t('functionalities.bulkDelete.title', { count: bulkDeleteTargets.length })}
        open={bulkDeleteTargets.length > 0 && !isViewer}
        onCancel={() => { if (!bulkDeleteLock.current) setBulkDeleteTargets([]); }}
        onOk={confirmBulkDelete}
        confirmLoading={isBulkDeleting}
        cancelButtonProps={{ disabled: isBulkDeleting }}
        closable={!isBulkDeleting}
        mask={{ closable: !isBulkDeleting }}
        keyboard={!isBulkDeleting}
        okText={t('common.delete')}
        cancelText={t('common.cancel')}
        okButtonProps={{ danger: true }}
        centered
      >
        <p>{singleDelete ? t('functionalities.deleteGuard.consequence') : t('functionalities.bulkDelete.consequence')}</p>
        {bulkDeleteOutsideFilterCount > 0 ? (
          <p className="font-medium">{t('functionalities.bulkDelete.outsideFilter', { count: bulkDeleteOutsideFilterCount })}</p>
        ) : null}
      </Modal>

      <Modal
        title={`${t('planning.fn.reorder.title')}${selectedModuleForReorder ? ` - ${selectedModuleForReorder}` : ''}`}
        open={isReorderModalOpen}
        onCancel={() => {
          if (!isReordering) {
            setIsReorderModalOpen(false);
            setDraggedFunctionalityId(null);
          }
        }}
        closable={!isReordering}
        mask={{ closable: !isReordering }}
        keyboard={!isReordering}
        width={720}
        footer={[
          <Button
            key="cancel"
            disabled={isReordering}
            onClick={() => setIsReorderModalOpen(false)}
          >
            {t('common.cancel')}
          </Button>,
          <Button
            key="save"
            type="primary"
            loading={isReordering}
            onClick={() => void handleSaveFunctionalityOrder()}
          >
            {t('planning.cases.reorder.save')}
          </Button>,
        ]}
      >
        <Text type="secondary" className="mb-4 block text-sm">
          {t('planning.fn.reorder.help')}
        </Text>
        <List
          className="max-h-[55vh] overflow-y-auto rounded-xl border border-slate-200"
          dataSource={reorderDraft}
          locale={{ emptyText: t('planning.fn.reorder.empty') }}
          renderItem={(functionality, index) => {
            const isDragging = draggedFunctionalityId === functionality.id;

            return (
              <List.Item
                key={functionality.id}
                draggable={!isReordering}
                className={`cursor-grab px-4 py-3 transition ${
                  isDragging ? 'bg-sky-50 opacity-60' : 'bg-white hover:bg-slate-50'
                } ${isReordering ? 'cursor-not-allowed' : 'active:cursor-grabbing'}`}
                onDragStart={event => {
                  setDraggedFunctionalityId(functionality.id);
                  event.dataTransfer.effectAllowed = 'move';
                }}
                onDragOver={event => event.preventDefault()}
                onDrop={event => {
                  event.preventDefault();
                  if (draggedFunctionalityId) {
                    moveReorderDraftItem(draggedFunctionalityId, functionality.id);
                  }
                  setDraggedFunctionalityId(null);
                }}
                onDragEnd={() => setDraggedFunctionalityId(null)}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-sky-100 text-xs font-bold text-sky-700">
                    {index + 1}
                  </span>
                  <MenuOutlined className="shrink-0 text-slate-400" />
                  <div className="min-w-0">
                    <Text strong className="block truncate text-slate-800">
                      {functionality.name || t('planning.fn.reorder.fallbackName')}
                    </Text>
                    <Text type="secondary" className="block truncate text-xs">
                      {functionality.id}
                    </Text>
                  </div>
                </div>
              </List.Item>
            );
          }}
        />
      </Modal>

      <Modal
        title={
          <span className="text-lg font-bold text-slate-800">
            {editingFunc ? t('planning.fn.editTitle') : t('planning.fn.newFunctionality')}
          </span>
        }
        open={isModalOpen}
        onOk={isViewer ? undefined : handleSave}
        onCancel={() => setIsModalOpen(false)}
        width={650}
        centered
        okText={t('common.save')}
        cancelText={t('common.cancel')}
        className="executive-modal"
        okButtonProps={{ disabled: isViewer }}
      >
        <FunctionalityEditorForm
          showQaClassification={Boolean(editingFunc)}
          form={form}
          canAccessSettings={canAccessSettings}
          moduleOptions={moduleOptions}
          roleOptions={roleOptions}
          sprintOptions={sprintOptions}
          deliveryUnitOptions={deliveryUnitOptions}
          priorityOptions={priorityOptions}
          impactOptions={impactOptions}
          probabilityOptions={probabilityOptions}
          statusOptions={statusOptions}
          t={t}
          onValuesChange={handleValuesChange}
        />
      </Modal>

      <Modal
        title={
          <div className="flex items-start justify-between gap-3 pr-8">
            <span className="min-w-0 text-base font-bold text-slate-800 sm:text-lg">
              {t('planning.fn.detail.title')}
            </span>
            {!isViewer && detailFunctionality ? (
              <Button className="shrink-0" type="primary" aria-label={t('planning.fn.detail.editAria')} icon={<EditOutlined aria-hidden="true" />} onClick={handleEditFromDetail}>
                <span className="hidden sm:inline">{t('planning.fn.detail.editAria')}</span>
                <span className="sm:hidden">{t('common.edit')}</span>
              </Button>
            ) : null}
          </div>
        }
        open={isDetailModalOpen}
        onCancel={() => setIsDetailModalOpen(false)}
        centered
        width={760}
        footer={
          <div className="flex justify-end gap-3">
            <Button onClick={() => setIsDetailModalOpen(false)}>{t('planning.bulkPaste.close')}</Button>
          </div>
        }
      >
        {detailFunctionality ? (
          <div className="space-y-4 bg-slate-50/80 px-1 py-2">
            <div className="space-y-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="mb-4 flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-slate-100 text-slate-600">
                    <AppstoreOutlined className="text-lg" />
                  </div>
                  <div className="text-sm text-slate-500">
                    {t('planning.fn.detail.identificationHelp')}
                  </div>
                </div>
                <div className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">
                  {t('planning.fn.detail.identification')}
                </div>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <FunctionalityDetailValue label="ID" value={detailFunctionality.id} />
                  <FunctionalityDetailValue label={t('functionality.module')} value={detailFunctionality.module} />
                  <FunctionalityDetailValue
                    label={t('planning.fn.col.functionality')}
                    value={detailFunctionality.name}
                  />
                  <FunctionalityDetailValue
                    label={t('planning.fn.detail.authorizedRoles')}
                    value={
                      detailFunctionality.roles.length > 0
                        ? detailFunctionality.roles.join(', ')
                        : 'N/A'
                    }
                  />
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="mb-4 flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-slate-100 text-slate-600">
                    <LinkOutlined className="text-lg" />
                  </div>
                  <div className="text-sm text-slate-500">
                    {t('planning.fn.detail.jiraHelp')}
                  </div>
                </div>
                <div className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">
                  Jira
                </div>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <FunctionalityDetailValue
                    label="Jira key"
                    value={detailFunctionality.jiraIssueKey}
                  />
                  <FunctionalityDetailValue
                    label={t('planning.fn.detail.jiraIssueType')}
                    value={detailFunctionality.jiraIssueType}
                  />
                </div>
                <div className="mt-3">
                  <FunctionalityDetailValue
                    label={t('planning.fn.jiraLink')}
                    value={
                      detailFunctionality.jiraTaskUrl ? (
                        <a
                          href={detailFunctionality.jiraTaskUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="block break-all text-blue-600 hover:text-blue-700"
                        >
                          {detailFunctionality.jiraTaskUrl}
                        </a>
                      ) : undefined
                    }
                  />
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="mb-4 flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-slate-100 text-slate-600">
                    <DeploymentUnitOutlined className="text-lg" />
                  </div>
                  <div className="text-sm text-slate-500">
                    {t('planning.fn.detail.deliveryHelp')}
                  </div>
                </div>
                <div className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">
                  {t('planning.fn.detail.delivery')}
                </div>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <FunctionalityDetailValue
                    label={t('planning.fn.detail.deliveryDate')}
                    value={detailFunctionality.deliveryDate}
                  />
                  <FunctionalityDetailValue
                    label={t('planning.fn.detail.lastChange')}
                    value={detailFunctionality.lastFunctionalChangeAt}
                  />
                  <FunctionalityDetailValue
                    label={t('planning.fn.detail.deliveryUnit')}
                    value={detailFunctionality.deliveryUnitName}
                  />
                </div>
              </div>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        title={
          <span className="text-lg font-bold text-slate-800">
            {t('planning.fn.bulk.title', { count: selectedRowKeys.length })}
          </span>
        }
        open={isBulkModalOpen}
        onOk={isViewer ? undefined : handleBulkSave}
        onCancel={() => setIsBulkModalOpen(false)}
        width={500}
        centered
        okText={t('planning.fn.bulk.ok')}
        cancelText={t('common.cancel')}
        className="executive-modal"
        okButtonProps={{ disabled: isViewer }}
      >
        <Typography.Paragraph type="secondary" className="mb-4">
          {t('planning.fn.bulk.help')}
        </Typography.Paragraph>
        <Form form={bulkForm} layout="vertical">
          <Form.Item
            name="roles"
            label={<span className="font-semibold text-slate-600">{t('functionality.authorized_roles')}</span>}
          >
            <Select
              mode="multiple"
              placeholder={t('planning.fn.bulk.rolesPlaceholder')}
              className="executive-select"
              options={rolesData.map(item => ({ label: item.name, value: item.name }))}
            />
          </Form.Item>

          <Form.Item
            name="module"
            label={<span className="font-semibold text-slate-600">{t('functionality.module')}</span>}
          >
            <Select
              placeholder={t('planning.fn.bulk.modulePlaceholder')}
              className="h-10 rounded-lg"
              options={moduleOptions}
            />
          </Form.Item>

          <Form.Item
            name="sprint"
            label={<span className="font-semibold text-slate-600">{t('functionality.sprint')}</span>}
          >
            <Select
              allowClear
              placeholder={t('planning.fn.bulk.sprintPlaceholder')}
              className="h-10 rounded-lg"
              options={sprintOptions}
            />
          </Form.Item>

          <Form.Item label={<span className="font-semibold text-slate-600">{t('planning.fn.bulk.qaCoverage')}</span>}>
            <Space orientation="vertical" size={10}>
              <Form.Item name="isCore" valuePropName="checked" noStyle>
                <Checkbox>{t('planning.fn.bulk.markCore')}</Checkbox>
              </Form.Item>
              <Form.Item name="isRegression" valuePropName="checked" noStyle>
                <Checkbox>{t('planning.fn.bulk.markRegression')}</Checkbox>
              </Form.Item>
              <Form.Item name="isSmoke" valuePropName="checked" noStyle>
                <Checkbox>{t('planning.fn.bulk.markSmoke')}</Checkbox>
              </Form.Item>
            </Space>
          </Form.Item>

          <Form.Item
            name="priority"
            label={<span className="font-semibold text-slate-600">{t('functionality.priority')}</span>}
          >
            <Select
              placeholder={t('planning.fn.bulk.priorityPlaceholder')}
              className="h-10 rounded-lg"
              options={priorityOptions}
            />
          </Form.Item>

          <Form.Item
            name="impactLevel"
            label={<span className="font-semibold text-slate-600">{t('planning.fn.impact')}</span>}
          >
            <Select
              placeholder={t('planning.fn.bulk.impactPlaceholder')}
              className="h-10 rounded-lg"
              options={impactOptions}
            />
          </Form.Item>

          <Form.Item
            name="probabilityLevel"
            label={<span className="font-semibold text-slate-600">{t('planning.fn.probability')}</span>}
          >
            <Select
              placeholder={t('planning.fn.bulk.probabilityPlaceholder')}
              className="h-10 rounded-lg"
              options={probabilityOptions}
            />
          </Form.Item>

          <Form.Item
            name="status"
            label={<span className="font-semibold text-slate-600">{t('planning.fn.form.currentStatus')}</span>}
          >
            <Select
              placeholder={t('planning.fn.bulk.statusPlaceholder')}
              className="h-10 rounded-lg"
              options={FUNCTIONALITY_DEVELOPMENT_STATUSES.map(v => ({
                label: labelTestStatus(v, t),
                value: v,
              }))}
            />
          </Form.Item>

          <Form.Item
            name="deliveryUnitId"
            label={<span className="font-semibold text-slate-600">{t('planning.fn.form.deliveryUnit')}</span>}
          >
            <Select
              allowClear
              placeholder={t('planning.fn.bulk.noChange')}
              className="h-10 rounded-lg"
              options={[
                { label: t('planning.fn.bulk.removeDeliveryUnit'), value: BULK_CLEAR_DELIVERY_UNIT },
                ...deliveryUnitsData.map(item => ({
                  label: item.periodLabel ? `${item.name} - ${item.periodLabel}` : item.name,
                  value: item.documentId || item.id,
                })),
              ]}
            />
          </Form.Item>

          <Form.Item name="markRecentChange" valuePropName="checked">
            <Checkbox>{t('planning.fn.bulk.markRecentToday')}</Checkbox>
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
