import { useState } from 'react';
import { Alert, App as AntdApp, Form, Input, Modal, Select, Skeleton, Tag, Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { toApiError } from '../../../config/http';
import { useObservationDetail, useUpdateObservationStatus } from '../hooks/useObservations';
import { OBSERVATION_LIMITS, OBSERVATION_STATUSES, type ObservationStatus } from '../types/contract';
import { requiresConclusion } from '../utils/observationRules';
import { OBSERVATION_STATUS_COLORS } from './observationStatus';

export function ObservationStatusTag({ status }: { status: ObservationStatus }) {
  const { t } = useTranslation();
  return <Tag color={OBSERVATION_STATUS_COLORS[status]}>{t(`observations.status.${status}`)}</Tag>;
}

interface Props {
  documentId: string;
  status: ObservationStatus;
  projectDocumentId?: string;
  /** Los viewers solo ven la etiqueta. */
  canEdit: boolean;
  size?: 'small' | 'middle';
}

export default function ObservationStatusControl({ documentId, status, projectDocumentId, canEdit, size = 'small' }: Props) {
  const { t } = useTranslation();
  const { message } = AntdApp.useApp();
  const [form] = Form.useForm<{ conclusion: string }>();
  const [conclusionOpen, setConclusionOpen] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const mutation = useUpdateObservationStatus(projectDocumentId);
  // La lista no trae la conclusión: al abrir el modal se lee el detalle (en el drawer ya está en caché)
  // para que la conclusión anterior se edite en vez de pisarse en silencio.
  const previous = useObservationDetail(conclusionOpen ? documentId : null);

  if (!canEdit) return <ObservationStatusTag status={status} />;

  const closeModal = () => {
    setConclusionOpen(false);
    setModalError(null);
    if (previous.isSuccess) form.resetFields();
  };

  const handleChange = async (next: ObservationStatus) => {
    if (next === status) return;
    if (requiresConclusion(next)) {
      // Decisión: "Atendida" nunca se guarda directo; el Select sigue mostrando el estado actual hasta confirmar.
      setConclusionOpen(true);
      return;
    }
    try {
      await mutation.mutateAsync({ documentId, status: next });
      message.success(t('observations.status_updated'));
    } catch (error) {
      message.error(toApiError(error).message || t('observations.status_error'));
    }
  };

  const handleConfirm = async () => {
    let values: { conclusion: string };
    try {
      values = await form.validateFields();
    } catch {
      // El Form.Item ya muestra el mensaje de validación; el modal sigue abierto.
      return;
    }
    setModalError(null);
    try {
      await mutation.mutateAsync({ documentId, status: 'resolved', conclusion: values.conclusion.trim() });
      message.success(t('observations.status_updated'));
      closeModal();
    } catch (error) {
      // El modal sigue abierto para poder reintentar.
      setModalError(toApiError(error).message || t('observations.status_error'));
    }
  };

  return (
    <>
      <Select<ObservationStatus>
        size={size}
        value={status}
        loading={mutation.isPending && !conclusionOpen}
        disabled={mutation.isPending}
        onChange={handleChange}
        aria-label={t('observations.change_status')}
        className="min-w-[130px]"
        options={OBSERVATION_STATUSES.map(value => ({
          value,
          label: <Tag color={OBSERVATION_STATUS_COLORS[value]} className="m-0">{t(`observations.status.${value}`)}</Tag>,
        }))}
        onClick={event => event.stopPropagation()}
      />
      <Modal
        open={conclusionOpen}
        title={t('observations.conclusion.title')}
        okText={t('observations.conclusion.confirm')}
        cancelText={t('observations.conclusion.cancel')}
        onOk={handleConfirm}
        onCancel={closeModal}
        confirmLoading={mutation.isPending}
        okButtonProps={{ disabled: !previous.isSuccess }}
        mask={{ closable: !mutation.isPending }}
        destroyOnHidden
      >
        <Typography.Paragraph type="secondary">{t('observations.conclusion.description')}</Typography.Paragraph>
        {previous.isError ? (
          <Alert type="error" showIcon className="mb-3" title={t('observations.conclusion.previous_error')} />
        ) : null}
        {previous.isLoading ? <Skeleton active paragraph={{ rows: 3 }} /> : null}
        {previous.isSuccess ? (
          <Form form={form} layout="vertical" initialValues={{ conclusion: previous.data.conclusion ?? '' }}>
            <Form.Item
              name="conclusion"
              label={t('observations.conclusion.label')}
              rules={[{ required: true, whitespace: true, message: t('observations.conclusion.required') }]}
            >
              <Input.TextArea
                rows={5}
                maxLength={OBSERVATION_LIMITS.conclusion}
                showCount
                placeholder={t('observations.conclusion.placeholder')}
                autoFocus
              />
            </Form.Item>
          </Form>
        ) : null}
        {modalError ? <Typography.Text type="danger" role="alert">{modalError}</Typography.Text> : null}
      </Modal>
    </>
  );
}
