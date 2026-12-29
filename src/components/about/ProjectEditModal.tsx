import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Avatar,
  Button,
  Col,
  DatePicker,
  Form,
  Input,
  Modal,
  Popconfirm,
  Row,
  Select,
  Spin,
  Typography,
  Upload,
  message,
} from 'antd';
import { DeleteOutlined, PlusOutlined, UploadOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { useTranslation } from 'react-i18next';
import { datePattern, tr } from '../../i18n/format';
import { labelProjectStatus } from '../../i18n/labels';
import { ParticipantSelect } from '../../modules/participant-directory/components/ParticipantSelect';
import { useParticipantDirectoryMembers } from '../../modules/participant-directory/hooks/useParticipantDirectoryMembers';
import {
  environmentAccountsQueryKey,
  useEnvironmentAccounts,
} from '../../modules/projects/hooks/useEnvironmentAccounts';
import { useProjects } from '../../modules/projects/hooks/useProjects';
import {
  saveEnvironmentAccounts,
  serverErrorMessage,
} from '../../modules/projects/services/environmentAccountsService';
import {
  ENVIRONMENT_ACCOUNTS_MAX,
  ENVIRONMENT_ACCOUNT_PASSWORD_MAX,
  ENVIRONMENT_ACCOUNT_ROLE_MAX,
  ENVIRONMENT_ACCOUNT_USERNAME_MAX,
  accountsForEnvironment,
  buildEnvironmentAccountsPayload,
  isEmptyAccountRow,
  isPayloadUnchanged,
  type EnvironmentAccountFormRow,
} from '../../modules/projects/utils/environmentAccounts';
import {
  ENVIRONMENT_URL_MAX_LENGTH,
  normalizeEnvironmentUrl,
} from '../../modules/projects/utils/environmentUrl';
import {
  PROJECT_ENVIRONMENTS_MAX,
  PROJECT_ENVIRONMENT_NAME_MAX,
  generateEnvironmentId,
  isValidEnvironmentId,
  normalizeEnvironmentName,
} from '../../modules/projects/utils/projectEnvironments';
import { useWorkspaceAccess } from '../../modules/workspace/hooks/useWorkspaceAccess';
import {
  ProjectStatus,
  type Project,
  type ProjectEnvironment,
  type ProjectEnvironmentAccount,
} from '../../types';
import { qaPalette } from '../../theme/palette';
import ProjectContextFields, { DESIGN_SYSTEM_FIELD_ID } from './ProjectContextFields';
import { designSystemFromDraft, draftFromDesignSystem, type DesignSystemDraft } from '../../services/designSystem';
import { normalizeContextLine } from './projectContextLines';
import { isApplicationType } from './projectAiContext';
import {
  buildProjectContextFields,
  getInitials,
  splitBusinessRules,
} from './projectEditHelpers';
import type { ContextSection } from './ProjectContextSummary';
import { useProjectLogoUpload } from './useProjectLogoUpload';

const { Text } = Typography;

const SECTION_TARGET_IDS: Record<ContextSection, string> = {
  context: 'project-context-title',
  requirements: 'project-requirements-label',
  rules: 'project-rules-label',
  designSystem: 'project-design-system-label',
};

// eslint-disable-next-line no-control-regex
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f-\u009f]/;

type EnvironmentRow =
  | { id?: unknown; name?: unknown; url?: unknown; accounts?: EnvironmentAccountFormRow[] }
  | undefined;

const isBlank = (value: unknown) => typeof value !== 'string' || !value.trim();
// Un entorno con nombre y URL vacíos pero con alguna cuenta escrita NO es una fila vacía:
// así la validación avisa en lugar de descartar en silencio las cuentas.
const isEmptyRow = (row: EnvironmentRow) =>
  isBlank(row?.name) &&
  isBlank(row?.url) &&
  (!Array.isArray(row?.accounts) || row.accounts.every(account => isEmptyAccountRow(account)));

type RuleContext = { getFieldValue: (name: string | Array<string | number>) => unknown };

// En una fila de cuenta con algún dato, el rol y el usuario son obligatorios.
// Una fila totalmente vacía no bloquea: se descarta al guardar.
const accountRequiredRule =
  (environmentIndex: number, accountIndex: number, errorMessage: string) =>
  ({ getFieldValue }: RuleContext) => ({
    validator(_: unknown, value: unknown) {
      const row = getFieldValue(['environments', environmentIndex, 'accounts', accountIndex]) as
        | EnvironmentAccountFormRow
        | undefined;
      if (isEmptyAccountRow(row)) return Promise.resolve();
      return isBlank(value)
        ? Promise.reject(new Error(errorMessage))
        : Promise.resolve();
    },
  });

// Una fila con nombre y URL vacíos no bloquea el guardado: se descarta al guardar.
const environmentNameRule =
  (index: number) =>
  ({ getFieldValue }: RuleContext) => ({
    validator(_: unknown, value: unknown) {
      const rows = (getFieldValue('environments') as EnvironmentRow[] | undefined) ?? [];
      if (isEmptyRow(rows[index])) return Promise.resolve();

      const name = normalizeEnvironmentName(value);
      if (!name || CONTROL_CHARACTERS.test(name)) {
        return Promise.reject(new Error(tr('project.about.edit.environment_name_required')));
      }

      const key = name.toLocaleLowerCase('es');
      const isDuplicated = rows.some(
        (row, rowIndex) =>
          rowIndex !== index && normalizeEnvironmentName(row?.name).toLocaleLowerCase('es') === key,
      );
      return isDuplicated
        ? Promise.reject(new Error(tr('project.about.edit.environment_duplicate')))
        : Promise.resolve();
    },
  });

const environmentUrlRule =
  (index: number) =>
  ({ getFieldValue }: RuleContext) => ({
    validator(_: unknown, value: unknown) {
      const rows = (getFieldValue('environments') as EnvironmentRow[] | undefined) ?? [];
      if (isEmptyRow(rows[index])) return Promise.resolve();

      const url = normalizeEnvironmentUrl(value);
      return url.ok && url.value
        ? Promise.resolve()
        : Promise.reject(new Error(tr('project.about.edit.environment_url_invalid')));
    },
  });

function collectEnvironments(rows: unknown): ProjectEnvironment[] {
  if (!Array.isArray(rows)) return [];

  return (rows as EnvironmentRow[]).flatMap(row => {
    if (isEmptyRow(row)) return [];
    const url = normalizeEnvironmentUrl(row?.url);
    return url.ok && url.value
      ? [
          {
            id: isValidEnvironmentId(row?.id) ? row.id : generateEnvironmentId(),
            name: normalizeEnvironmentName(row?.name),
            url: url.value,
          },
        ]
      : [];
  });
}

export type ProjectEditModalProps = {
  project: Project;
  open: boolean;
  onClose: () => void;
  initialSection?: ContextSection | null;
  /**
   * Modo «solo contexto» (Designer): muestra únicamente tipo de aplicación, objetivo, sistema de diseño,
   * requisitos y normas, y guarda con PUT /projects/:documentId/context. No consulta participantes
   * ni cuentas de entorno (rutas que ese rol no puede usar).
   */
  contextOnly?: boolean;
};

export default function ProjectEditModal({
  project,
  open,
  onClose,
  initialSection,
  contextOnly = false,
}: ProjectEditModalProps) {
  const { t } = useTranslation();
  const { canEditProject, canEditProjectContext } = useWorkspaceAccess();
  // Guardar el proyecto y las cuentas de entorno son rutas de Owner, QA Lead y Designer; el resto solo consulta.
  // En modo contexto basta con poder editar el contexto.
  const isViewer = contextOnly ? !canEditProjectContext : !canEditProject;
  const { save: saveProject, saveContext, isSaving, isSavingContext } = useProjects();
  const { data: participantDirectoryMembers = [], isLoading: isParticipantDirectoryLoading } =
    useParticipantDirectoryMembers(!contextOnly);
  const { logoPreview, setLogoPreview, isSavingLogo, handleLogoUpload, handleLogoRemove } =
    useProjectLogoUpload(project);
  const [projectForm] = Form.useForm();

  const hasDocumentId = Boolean(project.documentId) && !contextOnly;
  const accountsQuery = useEnvironmentAccounts(project.documentId, open && !contextOnly);
  const queryClient = useQueryClient();
  // Las cuentas se vuelcan en el formulario una sola vez por apertura. Solo si es true se puede
  // enviar el PUT de cuentas: un PUT es un reemplazo total y, sin carga correcta, borraría datos.
  const [accountsReady, setAccountsReady] = useState(false);
  const [isSavingAccounts, setIsSavingAccounts] = useState(false);
  const loadedAccountsRef = useRef<ProjectEnvironmentAccount[] | null>(null);
  const projectRef = useRef(project);

  // Siempre apunta al último `project`; se declara antes que los efectos que lo leen.
  useEffect(() => {
    projectRef.current = project;
  });

  // Relleno: al abrir (o montarse ya abierto) y cuando cambia el proyecto editado (`project.id`).
  // No depende de la identidad de `project`: un refetch tras guardar, o tras subir el avatar,
  // no debe pisar lo que la persona tiene escrito.
  useEffect(() => {
    if (!open) {
      loadedAccountsRef.current = null;
      setAccountsReady(false);
      return;
    }

    const current = projectRef.current;
    loadedAccountsRef.current = null;
    setAccountsReady(false);
    setLogoPreview(current.logo);
    projectForm.setFieldsValue({
      name: current.name,
      description: current.description,
      version: current.version,
      status: current.status,
      applicationCreatedAt:
        current.applicationCreatedAt && dayjs(current.applicationCreatedAt).isValid()
          ? dayjs(current.applicationCreatedAt)
          : null,
      environments: (current.environments || []).map(environment => ({
        ...environment,
        accounts: [],
      })),
      applicationType: current.applicationType || undefined,
      designSystem: draftFromDesignSystem(current.designSystem),
      purpose: current.purpose,
      teamMembers: current.teamMembers || [],
      coreRequirements: current.coreRequirements || [],
      businessRules: splitBusinessRules(current.businessRules),
    });
  }, [open, project.id, projectForm, setLogoPreview]);

  // Vuelca las cuentas una sola vez por apertura, cuando termina su carga (sin datos en caché
  // desfasados: se espera a que acabe la consulta). Conserva lo que ya se haya editado en los
  // entornos: solo asigna `accounts` a cada fila según su `id`.
  useEffect(() => {
    if (!open || accountsReady || contextOnly) return;
    if (!accountsQuery.isSuccess || accountsQuery.isFetching) return;

    const accounts = accountsQuery.data ?? [];
    const rows = (projectForm.getFieldValue('environments') as EnvironmentRow[] | undefined) ?? [];
    projectForm.setFieldValue(
      ['environments'],
      rows.map(row => ({
        ...row,
        accounts: accountsForEnvironment(accounts, typeof row?.id === 'string' ? row.id : undefined),
      })),
    );
    loadedAccountsRef.current = accounts;
    setAccountsReady(true);
  }, [open, accountsReady, contextOnly, accountsQuery.isSuccess, accountsQuery.isFetching, accountsQuery.data, projectForm]);

  const accountsError =
    hasDocumentId && !accountsReady && accountsQuery.isError && !accountsQuery.isFetching;
  const accountsLoading =
    hasDocumentId && !accountsReady && !accountsError;

  const handleAfterOpenChange = (isOpen: boolean) => {
    if (!isOpen || !initialSection) return;
    document.getElementById(SECTION_TARGET_IDS[initialSection])?.scrollIntoView({ block: 'start' });
    if (initialSection === 'designSystem') document.getElementById(DESIGN_SYSTEM_FIELD_ID)?.focus({ preventScroll: true });
  };

  const handleClose = () => {
    onClose();
    setLogoPreview(project.logo);
    projectForm.resetFields();
  };

  const handleSaveContext = async () => {
    try {
      const values = await projectForm.validateFields();
      if (!project.documentId) throw new Error(t('project.about.edit.project_not_found'));
      await saveContext({
        documentId: project.documentId,
        fields: buildProjectContextFields(values),
      });
      message.success(t('project.about.edit.context_updated'));
      onClose();
    } catch (error) {
      if (typeof error === 'object' && error !== null && 'errorFields' in error) {
        const first = (error as { errorFields: Array<{ name: Array<string | number> }> })
          .errorFields[0];
        if (first?.name) {
          projectForm.scrollToField(first.name, { block: 'center' });
          projectForm.focusField(first.name);
        }
        return;
      }
      console.error('Failed to save project context:', error);
      message.error(t('project.about.edit.context_save_failed'));
    }
  };

  const handleSaveProject = async () => {
    try {
      const values = await projectForm.validateFields();
      // Las filas se leen del almacén del formulario: incluye `id`, `documentId` y `hasPassword`.
      const environmentRows = projectForm.getFieldValue('environments');
      const environments = collectEnvironments(environmentRows);
      const updatedProject: Project = {
        ...project,
        name: values.name.trim(),
        description: String(values.description || '').trim(),
        version: String(values.version || '').trim(),
        status: values.status,
        applicationCreatedAt: values.applicationCreatedAt
          ? values.applicationCreatedAt.format('YYYY-MM-DD')
          : '',
        environments,
        applicationType: isApplicationType(values.applicationType) ? values.applicationType : '',
        designSystem: values.designSystem ? designSystemFromDraft(values.designSystem as DesignSystemDraft) : null,
        purpose: String(values.purpose || '').trim(),
        teamMembers: Array.isArray(values.teamMembers)
          ? values.teamMembers.map((member: string) => member.trim()).filter(Boolean)
          : [],
        coreRequirements: (Array.isArray(values.coreRequirements) ? values.coreRequirements : [])
          .map((item: string) => normalizeContextLine(item))
          .filter(Boolean),
        businessRules: (Array.isArray(values.businessRules) ? values.businessRules : [])
          .map((item: string) => normalizeContextLine(item))
          .filter(Boolean)
          .join('\n'),
        logo: logoPreview,
      };

      // REGLA CRÍTICA: el PUT de cuentas (reemplazo total) solo se prepara si las cuentas se
      // cargaron bien en esta apertura. Sin carga correcta o sin documentId no existe payload.
      const loadedAccounts = loadedAccountsRef.current;
      const accountsPayload =
        accountsReady && project.documentId && loadedAccounts
          ? buildEnvironmentAccountsPayload(
              environmentRows,
              new Set(environments.map(environment => environment.id)),
            )
          : null;

      await saveProject(updatedProject);

      if (
        accountsPayload &&
        project.documentId &&
        loadedAccounts &&
        !isPayloadUnchanged(accountsPayload, loadedAccounts)
      ) {
        setIsSavingAccounts(true);
        try {
          await saveEnvironmentAccounts(project.documentId, accountsPayload);
          await queryClient.invalidateQueries({
            queryKey: environmentAccountsQueryKey(project.documentId),
          });
        } catch (saveError) {
          // Sin console.*: el error de la petición arrastra el cuerpo (contraseñas) en `config.data`.
          const detail = serverErrorMessage(saveError);
          message.error(
            `${t('project.about.edit.accounts_save_failed')}${detail ? ` ${detail}` : ''}`,
          );
          return;
        } finally {
          setIsSavingAccounts(false);
        }
      }

      message.success(t('project.about.edit.project_updated'));
      onClose();
    } catch (error) {
      if (typeof error === 'object' && error !== null && 'errorFields' in error) {
        // La sección con el error puede quedar fuera de vista: llevar hasta el primer campo y enfocarlo.
        const first = (error as { errorFields: Array<{ name: Array<string | number> }> })
          .errorFields[0];
        if (first?.name) {
          const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
          projectForm.scrollToField(first.name, {
            block: 'center',
            behavior: reduceMotion ? 'auto' : 'smooth',
          });
          projectForm.focusField(first.name);
        }
        return;
      }
      console.error('Failed to save project:', error);
      message.error(t('project.about.edit.project_save_failed'));
    }
  };

  return (
    <Modal
      title={
        <span className="text-lg font-bold text-slate-800">
          {contextOnly ? t('project.about.edit.title_context') : t('project.about.edit.title')}
        </span>
      }
      open={open}
      afterOpenChange={handleAfterOpenChange}
      onOk={!isViewer ? (contextOnly ? handleSaveContext : handleSaveProject) : undefined}
      onCancel={handleClose}
      width={920}
      centered
      okText={t('project.about.edit.save_changes')}
      cancelText={t('common.cancel')}
      destroyOnHidden
      okButtonProps={{
        loading: contextOnly ? isSavingContext : isSaving || isSavingLogo || isSavingAccounts,
        disabled: accountsLoading,
        style: { display: isViewer ? 'none' : undefined },
      }}
    >
      <Form form={projectForm} layout="vertical" className="mt-4" disabled={isViewer}>
        {contextOnly ? null : <>
        <h3 className="mb-3 mt-0 text-base font-semibold text-qa-text">{t('project.about.edit.profile')}</h3>
        <div className="mb-5 flex items-center gap-4 rounded-[24px] border border-slate-100 bg-slate-50/80 p-4">
          <Avatar
            size={72}
            shape="square"
            src={logoPreview}
            style={{
              borderRadius: 20,
              background: logoPreview
                ? undefined
                : `linear-gradient(135deg, ${qaPalette.primary} 0%, ${qaPalette.accent} 100%)`,
              color: '#fff',
              fontWeight: 700,
              fontSize: 24,
            }}
          >
            {!logoPreview ? getInitials(project.name) : null}
          </Avatar>
          <div className="flex-1">
            <Text className="block text-sm font-semibold text-slate-700">{t('project.about.edit.avatar')}</Text>
            <Text className="block text-slate-400">
              {t('project.about.edit.avatar_hint')}
            </Text>
          </div>
          {!isViewer ? (
            <div className="flex flex-wrap items-center justify-end gap-2">
              <Upload
                showUploadList={false}
                beforeUpload={handleLogoUpload}
                accept=".png,.jpg,.jpeg,.webp,.svg"
              >
                <Button icon={<UploadOutlined />} className="rounded-2xl" loading={isSavingLogo}>
                  {t('project.about.edit.upload_avatar')}
                </Button>
              </Upload>
              {logoPreview ? (
                <Popconfirm
                  title={t('project.about.edit.remove_avatar_confirm')}
                  description={t('project.about.edit.remove_avatar_hint')}
                  okText={t('project.about.edit.remove')}
                  cancelText={t('common.cancel')}
                  onConfirm={() => handleLogoRemove()}
                >
                  <Button danger icon={<DeleteOutlined />} className="rounded-2xl" disabled={isSavingLogo}>
                    {t('project.about.edit.remove_avatar')}
                  </Button>
                </Popconfirm>
              ) : null}
            </div>
          ) : null}
        </div>

        <Row gutter={16}>
          <Col xs={24} md={12}>
            <Form.Item name="name" label={t('project.about.edit.name')} rules={[{ required: true }]}>
              <Input size="large" />
            </Form.Item>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item name="description" label={t('project.about.edit.description')}>
              <Input size="large" />
            </Form.Item>
          </Col>
        </Row>

        <Row gutter={16}>
          <Col xs={24} md={12}>
            <Form.Item name="version" label={t('project.about.edit.version')} rules={[{ required: true }]}>
              <Input size="large" />
            </Form.Item>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item name="status" label={t('project.about.edit.status')} rules={[{ required: true }]}>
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
              label={t('project.about.edit.dev_start')}
              extra={t('project.about.edit.dev_start_hint')}
            >
              <DatePicker
                size="large"
                format={datePattern('short')}
                allowClear
                className="w-full"
                placeholder={t('project.about.edit.select_date')}
                disabledDate={current => !!current && current.isAfter(dayjs(), 'day')}
              />
            </Form.Item>
          </Col>
        </Row>

        <section
          role="group"
          aria-labelledby="project-environments-label"
          className="mb-6 min-w-0"
        >
          <span id="project-environments-label" className="text-sm font-medium text-qa-text">
            {t('project.about.edit.environments')}
          </span>
          <p className="mb-3 mt-1 text-sm text-qa-secondary">
            {t('project.about.edit.environments_hint')}
          </p>
          {accountsError ? (
            <Alert
              type="warning"
              showIcon
              className="mb-3"
              title={t('project.about.accounts.load_error')}
              action={
                <Button size="small" onClick={() => void accountsQuery.refetch()}>
                  {t('project.about.retry')}
                </Button>
              }
            />
          ) : null}
          <Form.List name="environments">
            {(fields, { add, remove }) => (
              <div className="flex flex-col gap-3">
                {fields.map(field => (
                  <div
                    key={field.key}
                    className="min-w-0 rounded-xl border border-qa-border bg-qa-card p-3 sm:p-4"
                  >
                    <div className="grid min-w-0 grid-cols-1 items-start gap-2 md:grid-cols-[minmax(0,12rem)_minmax(0,1fr)_auto]">
                      <Form.Item
                        name={[field.name, 'name']}
                        className="!mb-0 min-w-0"
                        dependencies={[['environments', field.name, 'url']]}
                        rules={[environmentNameRule(field.name)]}
                      >
                        <Input
                          size="large"
                          maxLength={PROJECT_ENVIRONMENT_NAME_MAX}
                          autoComplete="off"
                          placeholder={t('project.about.edit.environment_name_placeholder')}
                          aria-label={t('project.about.edit.environment_name')}
                        />
                      </Form.Item>
                      <Form.Item
                        name={[field.name, 'url']}
                        className="!mb-0 min-w-0"
                        dependencies={[['environments', field.name, 'name']]}
                        rules={[environmentUrlRule(field.name)]}
                      >
                        <Input
                          size="large"
                          maxLength={ENVIRONMENT_URL_MAX_LENGTH}
                          inputMode="url"
                          autoComplete="off"
                          placeholder={t('project.about.edit.environment_url_placeholder')}
                          aria-label={t('project.about.edit.environment_url')}
                        />
                      </Form.Item>
                      {!isViewer ? (
                        <Button
                          type="text"
                          icon={<DeleteOutlined />}
                          onClick={() => remove(field.name)}
                          aria-label={t('project.about.edit.remove_environment')}
                          className="!h-11 !w-11 !text-qa-secondary md:!h-10 md:!w-10"
                        />
                      ) : null}
                    </div>

                    <div className="mt-3 min-w-0 border-t border-qa-border pt-3">
                      <span className="text-sm font-medium text-qa-text">{t('project.about.accounts.title')}</span>
                      {accountsLoading ? (
                        <div
                          role="status"
                          className="mt-2 flex items-center gap-2 text-sm text-qa-secondary"
                        >
                          <Spin size="small" />
                          {t('project.about.edit.accounts_loading')}
                        </div>
                      ) : null}
                      {accountsReady ? (
                        <Form.List name={[field.name, 'accounts']}>
                          {(accountFields, { add: addAccount, remove: removeAccount }) => (
                            <div className="mt-2 flex flex-col gap-3 md:gap-2">
                              {accountFields.map(accountField => {
                                const accountPath = [
                                  'environments',
                                  field.name,
                                  'accounts',
                                  accountField.name,
                                ];
                                const hasStoredPassword =
                                  projectForm.getFieldValue([...accountPath, 'hasPassword']) === true;
                                return (
                                  <div
                                    key={accountField.key}
                                    className="grid min-w-0 grid-cols-1 items-start gap-2 border-b border-qa-border pb-4 last:border-b-0 last:pb-0 md:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_minmax(0,1fr)_auto] md:border-b-0 md:pb-0"
                                  >
                                    <Form.Item
                                      name={[accountField.name, 'role']}
                                      className="!mb-0 min-w-0"
                                      dependencies={[
                                        [...accountPath, 'username'],
                                        [...accountPath, 'password'],
                                      ]}
                                      rules={[
                                        accountRequiredRule(
                                          field.name,
                                          accountField.name,
                                          t('project.about.edit.account_role_required'),
                                        ),
                                      ]}
                                    >
                                      <Input
                                        maxLength={ENVIRONMENT_ACCOUNT_ROLE_MAX}
                                        autoComplete="off"
                                        placeholder={t('project.about.edit.account_role_placeholder')}
                                        aria-label={t('project.about.edit.account_role')}
                                      />
                                    </Form.Item>
                                    <Form.Item
                                      name={[accountField.name, 'username']}
                                      className="!mb-0 min-w-0"
                                      dependencies={[
                                        [...accountPath, 'role'],
                                        [...accountPath, 'password'],
                                      ]}
                                      rules={[
                                        accountRequiredRule(
                                          field.name,
                                          accountField.name,
                                          t('project.about.edit.account_username_required'),
                                        ),
                                      ]}
                                    >
                                      <Input
                                        maxLength={ENVIRONMENT_ACCOUNT_USERNAME_MAX}
                                        autoComplete="off"
                                        placeholder={t('project.about.edit.account_username_placeholder')}
                                        aria-label={t('project.about.edit.account_username')}
                                      />
                                    </Form.Item>
                                    <Form.Item
                                      name={[accountField.name, 'password']}
                                      className="!mb-0 min-w-0"
                                    >
                                      <Input.Password
                                        maxLength={ENVIRONMENT_ACCOUNT_PASSWORD_MAX}
                                        autoComplete="new-password"
                                        placeholder={
                                          hasStoredPassword
                                            ? t('project.about.edit.password_saved')
                                            : t('project.about.edit.password_optional')
                                        }
                                        aria-label={t('project.about.edit.account_password')}
                                      />
                                    </Form.Item>
                                    {!isViewer ? (
                                      <Button
                                        type="text"
                                        icon={<DeleteOutlined />}
                                        onClick={() => removeAccount(accountField.name)}
                                        aria-label={t('project.about.edit.remove_account')}
                                        className="!h-11 !w-11 !text-qa-secondary md:!h-8 md:!w-8"
                                      />
                                    ) : null}
                                  </div>
                                );
                              })}
                              {accountFields.some(
                                (_, index) =>
                                  projectForm.getFieldValue([
                                    'environments',
                                    field.name,
                                    'accounts',
                                    index,
                                    'hasPassword',
                                  ]) === true,
                              ) ? (
                                <p className="m-0 text-sm text-qa-secondary">
                                  {t('project.about.edit.password_keep_hint')}
                                </p>
                              ) : null}
                              {!isViewer && accountFields.length < ENVIRONMENT_ACCOUNTS_MAX ? (
                                <Button
                                  type="link"
                                  icon={<PlusOutlined />}
                                  onClick={() =>
                                    addAccount({
                                      role: '',
                                      username: '',
                                      password: '',
                                      hasPassword: false,
                                    })
                                  }
                                  className="!h-11 self-start !px-0 !text-qa-primary hover:!text-qa-primary-hover sm:!h-8"
                                >
                                  {t('project.about.edit.add_account')}
                                </Button>
                              ) : null}
                            </div>
                          )}
                        </Form.List>
                      ) : null}
                    </div>
                  </div>
                ))}
                {!isViewer && fields.length < PROJECT_ENVIRONMENTS_MAX ? (
                  <Button
                    type="dashed"
                    icon={<PlusOutlined />}
                    onClick={() =>
                      add({ id: generateEnvironmentId(), name: '', url: '', accounts: [] })
                    }
                    className="self-start"
                  >
                    {t('project.about.edit.add_environment')}
                  </Button>
                ) : null}
              </div>
            )}
          </Form.List>
        </section>

        <Form.Item name="teamMembers" label={t('project.about.edit.base_participants')}>
          <ParticipantSelect
            size="large"
            members={participantDirectoryMembers}
            valueField="fullName"
            placeholder={t('project.about.edit.base_participants_placeholder')}
            loading={isParticipantDirectoryLoading}
          />
        </Form.Item>
        </>}

        <ProjectContextFields voiceSessionKey={`${project.id}:${open}`} />
      </Form>
    </Modal>
  );
}
