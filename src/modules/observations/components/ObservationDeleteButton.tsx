import { Button, App as AntdApp, Tooltip } from 'antd';
import { DeleteOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { toApiError } from '../../../config/http';
import { useDeleteObservation } from '../hooks/useObservations';

interface Props {
  documentId: string;
  reporterName: string;
  projectDocumentId?: string;
  /** `icon` para la fila de la bandeja; `text` para el detalle. */
  variant?: 'icon' | 'text';
  onDeleted?: (documentId: string) => void;
}

export default function ObservationDeleteButton({ documentId, reporterName, projectDocumentId, variant = 'icon', onDeleted }: Props) {
  const { t } = useTranslation();
  const { message, modal } = AntdApp.useApp();
  const mutation = useDeleteObservation(projectDocumentId);

  const confirm = () => {
    modal.confirm({
      title: t('observations.delete.title'),
      content: t('observations.delete.content', { name: reporterName }),
      okText: t('observations.delete.confirm'),
      okButtonProps: { danger: true },
      cancelText: t('observations.delete.cancel'),
      onOk: async () => {
        try {
          await mutation.remove(documentId);
          message.success(t('observations.delete.success'));
          onDeleted?.(documentId);
          void mutation.discard(documentId);
        } catch (error) {
          message.error(toApiError(error).message || t('observations.delete.error'));
        }
      },
    });
  };

  const label = t('observations.delete.action');
  if (variant === 'text') {
    return <Button danger icon={<DeleteOutlined />} onClick={confirm}>{label}</Button>;
  }
  return (
    <Tooltip title={label}>
      <Button type="text" danger icon={<DeleteOutlined />} aria-label={`${label}: ${reporterName}`} onClick={confirm} />
    </Tooltip>
  );
}
