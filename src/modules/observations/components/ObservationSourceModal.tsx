import { Alert, Button, Input, Modal, Popconfirm, Skeleton, Typography, App as AntdApp } from 'antd';
import { CopyOutlined } from '@ant-design/icons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { apiUrl } from '../../../config';
import { toApiError } from '../../../config/http';
import { useObservationSource } from '../hooks/useObservations';
import { buildEnvBlock, buildScriptTag, normalizeAppName } from './sourceSnippets';

interface Props {
  open: boolean;
  projectDocumentId?: string;
  /** Nombre del proyecto actual; se usa como `data-app`. Si falta, se muestra el marcador traducido. */
  projectName?: string;
  onClose: () => void;
}

/**
 * Las variables VITE_OBSERVACIONES_* solo las lee el propio cliente de QA Tracker; en cualquier
 * otra aplicación no hacen nada y confunden. Se oculta el bloque; basta con ponerla en true para mostrarlo.
 */
const SHOW_ENV_BLOCK = false;

/** Decisión: si VITE_API_URL está vacío (API en el mismo origen) se usa el origen de la página. */
function resolveApiUrl() {
  return apiUrl || (typeof window !== 'undefined' ? window.location.origin : '');
}

export { buildEnvBlock, buildScriptTag };

export default function ObservationSourceModal({ open, projectDocumentId, projectName, onClose }: Props) {
  const { t } = useTranslation();
  const { message } = AntdApp.useApp();
  const { data: source, isLoading, isError, refetch, rotate, isRotating } = useObservationSource(projectDocumentId, open);
  const [rotateError, setRotateError] = useState<string | null>(null);
  const key = source?.ingestKey || null;
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const api = resolveApiUrl();
  const appName = normalizeAppName(projectName) || t('observations.source.app_name_placeholder');

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      message.success(t('observations.source.copied'));
    } catch {
      /* Sin permiso de portapapeles: la persona puede seleccionar el texto manualmente. */
    }
  };

  const generate = async () => {
    setRotateError(null);
    try {
      await rotate();
      message.success(t('observations.source.generated'));
    } catch (error) {
      setRotateError(toApiError(error).message || t('observations.source.save_error'));
    }
  };

  const block = (title: string, text: string) => (
    <div className="mt-4">
      <div className="mb-1 flex items-center justify-between">
        <Typography.Text strong>{title}</Typography.Text>
        <Button size="small" icon={<CopyOutlined />} onClick={() => copy(text)} aria-label={`${t('observations.source.copy')}: ${title}`}>
          {t('observations.source.copy')}
        </Button>
      </div>
      <pre className="m-0 overflow-auto whitespace-pre-wrap break-all rounded-lg bg-slate-50 p-3 text-xs">{text}</pre>
    </div>
  );

  return (
    <Modal
      open={open}
      onCancel={onClose}
      title={t('observations.source.title')}
      footer={<Button onClick={onClose}>{t('observations.source.close')}</Button>}
      width={680}
      destroyOnHidden
    >
      <Typography.Paragraph>{t('observations.source.description')}</Typography.Paragraph>
      {isLoading ? <Skeleton active paragraph={{ rows: 3 }} /> : null}
      {isError ? (
        <Alert
          type="error"
          showIcon
          message={t('observations.source.load_error')}
          action={<Button size="small" onClick={() => refetch()}>{t('observations.retry')}</Button>}
        />
      ) : null}
      {rotateError ? <Alert className="mb-3" type="error" showIcon message={rotateError} /> : null}
      {source && !key ? (
        <Button type="primary" loading={isRotating} onClick={generate}>
          {t('observations.source.generate')}
        </Button>
      ) : null}
      {source && key ? (
        <>
          <Typography.Text strong>{t('observations.source.key_label')}</Typography.Text>
          <div className="mt-1 flex gap-2">
            <Input readOnly value={key} aria-label={t('observations.source.key_label')} />
            <Button icon={<CopyOutlined />} onClick={() => copy(key)} aria-label={`${t('observations.source.copy')}: ${t('observations.source.key_label')}`} />
            <Popconfirm
              title={t('observations.source.regenerate_confirm')}
              okText={t('observations.source.regenerate_ok')}
              cancelText={t('observations.conclusion.cancel')}
              onConfirm={generate}
            >
              <Button loading={isRotating}>{t('observations.source.regenerate')}</Button>
            </Popconfirm>
          </div>
          {SHOW_ENV_BLOCK ? block(t('observations.source.env_title'), buildEnvBlock(origin, api, key)) : null}
          {block(t('observations.source.script_title'), buildScriptTag(origin, api, key, appName))}
        </>
      ) : null}
      {source ? <Alert className="mt-4" type="info" showIcon message={t('observations.source.origins_notice')} /> : null}
    </Modal>
  );
}
