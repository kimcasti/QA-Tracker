import { Alert, Button, Input, Modal, Popconfirm, Skeleton, Switch, Typography, App as AntdApp } from 'antd';
import { CopyOutlined, FilePdfOutlined, FileTextOutlined } from '@ant-design/icons';
import { useState, type MouseEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { apiUrl } from '../../../config';
import { toApiError } from '../../../config/http';
import { useObservationSource } from '../hooks/useObservations';
import { buildEnvBlock, buildScriptTag, buildScriptTagLines, normalizeAppName } from './sourceSnippets';
import { guideFileName, personalizeGuide, type GuideLayout } from '../utils/integrationGuidePdf';
import { buildJiraTicketText, jiraTicketFileName } from '../utils/jiraTicket';
import guideUrl from '../assets/guia-integracion-widget.pdf?url';
import guideLayout from '../assets/guia-integracion-widget.fields.json';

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
  const { data: source, isLoading, isError, refetch, rotate, isRotating, update, isUpdating } = useObservationSource(projectDocumentId, open);
  const [rotateError, setRotateError] = useState<string | null>(null);
  const [recordingError, setRecordingError] = useState<string | null>(null);
  const [uatError, setUatError] = useState<string | null>(null);
  const [guideLoading, setGuideLoading] = useState(false);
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

  // El valor mostrado sale siempre de la caché del servidor: si el PUT falla, el interruptor vuelve solo a su estado anterior.
  const changeRecording = async (recordingEnabled: boolean) => {
    setRecordingError(null);
    try {
      await update({ recordingEnabled });
    } catch (error) {
      setRecordingError(toApiError(error).message || t('observations.source.recording_error'));
    }
  };

  const changeUat = async (uatEnabled: boolean) => {
    setUatError(null);
    try {
      await update({ uatEnabled });
    } catch (error) {
      setUatError(toApiError(error).message || t('observations.source.uat_error'));
    }
  };

  const triggerDownload = (href: string, fileName: string) => {
    const link = document.createElement('a');
    link.href = href;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const downloadGuide = async (event: MouseEvent<HTMLElement>) => {
    event.preventDefault();
    if (guideLoading || !key) return;
    setGuideLoading(true);
    try {
      const response = await fetch(guideUrl);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const bytes = await personalizeGuide(await response.arrayBuffer(), guideLayout as GuideLayout, {
        project: projectName ?? '',
        appName,
        qaUrl: origin,
        apiUrl: api,
        key,
        scriptTagLines: buildScriptTagLines(origin, api, key, appName),
        generatedAt: new Date(),
      });
      const blobUrl = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/pdf' }));
      try {
        triggerDownload(blobUrl, guideFileName(projectName));
      } finally {
        setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
      }
    } catch {
      message.warning(t('observations.source.guide_fallback'));
      triggerDownload(guideUrl, 'Guia-integracion-widget-QA-Tracker.pdf');
    } finally {
      setGuideLoading(false);
    }
  };

  const downloadJiraTicket = () => {
    const text = buildJiraTicketText({ projectName, appName, qaUrl: origin, apiUrl: api, generatedAt: new Date() });
    const blobUrl = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
    try {
      triggerDownload(blobUrl, jiraTicketFileName(projectName));
    } finally {
      setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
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
          title={t('observations.source.load_error')}
          action={<Button size="small" onClick={() => refetch()}>{t('observations.retry')}</Button>}
        />
      ) : null}
      {rotateError ? <Alert className="mb-3" type="error" showIcon title={rotateError} /> : null}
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
          <div className="mt-4">
            <Typography.Text strong>{t('observations.source.recording_title')}</Typography.Text>
            <div className="mt-1 flex items-center gap-3">
              <Switch
                checked={source.recordingEnabled}
                loading={isUpdating}
                disabled={isUpdating}
                onChange={changeRecording}
                aria-label={t('observations.source.recording_switch')}
                aria-describedby="obs-recording-hint"
              />
              <span>{t('observations.source.recording_switch')}</span>
            </div>
            <Typography.Text id="obs-recording-hint" type="secondary" className="mt-1 block">
              {t('observations.source.recording_hint')}
            </Typography.Text>
            {recordingError ? <Alert className="mt-2" type="error" showIcon title={recordingError} /> : null}
          </div>
          <div className="mt-4">
            <Typography.Text strong>{t('observations.source.uat_title')}</Typography.Text>
            <div className="mt-1 flex items-center gap-3">
              <Switch
                checked={source.uatEnabled}
                loading={isUpdating}
                disabled={isUpdating}
                onChange={changeUat}
                aria-label={t('observations.source.uat_switch')}
                aria-describedby="obs-uat-hint"
              />
              <span>{t('observations.source.uat_switch')}</span>
            </div>
            <Typography.Text id="obs-uat-hint" type="secondary" className="mt-1 block">
              {t('observations.source.uat_hint')}
            </Typography.Text>
            {uatError ? <Alert className="mt-2" type="error" showIcon title={uatError} /> : null}
          </div>
          <div className="mt-4 flex items-center justify-between gap-3">
            <div>
              <div>
                <Typography.Text strong>{t('observations.source.guide_title')}</Typography.Text>
              </div>
              <Typography.Text type="secondary">{t('observations.source.guide_hint')}</Typography.Text>
            </div>
            <Button
              className="shrink-0"
              type="primary"
              icon={<FilePdfOutlined />}
              loading={guideLoading}
              onClick={downloadGuide}
              href={guideUrl}
              download="Guia-integracion-widget-QA-Tracker.pdf"
            >
              {t('observations.source.guide_download')}
            </Button>
          </div>
          <div className="mt-4 flex items-center justify-between gap-3">
            <div>
              <div>
                <Typography.Text strong>{t('observations.source.jira_title')}</Typography.Text>
              </div>
              <Typography.Text type="secondary">{t('observations.source.jira_hint')}</Typography.Text>
            </div>
            <Button className="shrink-0" icon={<FileTextOutlined />} onClick={downloadJiraTicket}>
              {t('observations.source.jira_download')}
            </Button>
          </div>
        </>
      ) : null}
      {source ? <Alert className="mt-4" type="info" showIcon title={t('observations.source.origins_notice')} /> : null}
    </Modal>
  );
}
