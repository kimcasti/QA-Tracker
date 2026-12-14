import { useState } from 'react';
import { App as AntdApp, Form, Input, Modal, Select, Tag, Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { toApiError } from '../../../config/http';
import { useUpdateObservationStatus } from '../hooks/useObservations';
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

  if (!canEdit) return <ObservationStatusTag status={status} />;

  const closeModal = () => {
    setConclusionOpen(false);
    setModalError(null);
    form.resetFields();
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
        mask={{ closable: !mutation.isPending }}
        destroyOnHidden
      >
        <Typography.Paragraph type="secondary">{t('observations.conclusion.description')}</Typography.Paragraph>
        <Form form={form} layout="vertical">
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
        {modalError ? <Typography.Text type="danger" role="alert">{modalError}</Typography.Text> : null}
      </Modal>
    </>
  );
}
