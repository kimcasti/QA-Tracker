import { useMemo } from 'react';
import { Alert, Button, Collapse, Descriptions, Divider, Drawer, Grid, Image, Skeleton, Tag, Typography } from 'antd';
import dayjs from 'dayjs';
import { datePattern } from '../../../i18n/format';
import { useTranslation } from 'react-i18next';
import { useAppLanguage } from '../../../i18n/LanguageProvider';
import { findShortcutLabel } from '../embed/shortcuts';
import { useObservationDetail } from '../hooks/useObservations';
import type { ObservationContext, ObservationDetail } from '../types/model';
import { isSafeRecordingSrc, isSafeScreenshotSrc, sanitizeObservationHtml } from '../utils/observationHtml';
import { conclusionBlock } from '../utils/observationRules';
import ObservationDeleteButton from './ObservationDeleteButton';
import ObservationStatusControl from './ObservationStatusControl';


/** Todo valor del contexto es dato no confiable: siempre se convierte a texto plano. */
function asText(value: unknown): string {
  if (Array.isArray(value)) return value.map(asText).join(', ');
  if (value && typeof value === 'object') return JSON.stringify(value);
  return String(value ?? '');
}

function RecordTags({ record }: { record?: Record<string, unknown> }) {
  const entries = Object.entries(record || {});
  if (!entries.length) return null;
  return (
    <div className="flex flex-wrap gap-1">
      {entries.map(([key, value]) => (
        <Tag key={key} className="m-0 max-w-full whitespace-normal break-all">{`${key}: ${asText(value)}`}</Tag>
      ))}
    </div>
  );
}

/** Etiqueta del atajo según el idioma activo, sin mostrar el id interno; si no se conoce, solo el id. */
function CategoryValue({ id }: { id: string }) {
  const { language } = useAppLanguage();
  const label = findShortcutLabel(id, language);
  if (!label) return <>{id}</>;
  return <>{label}</>;
}

function ContextSection({ detail }: { detail: ObservationDetail }) {
  const { t } = useTranslation();
  const context: ObservationContext | null = detail.context;
  if (!context) {
    return <Typography.Text type="secondary">{t('observations.detail.no_context')}</Typography.Text>;
  }
  const { page, device, trail } = context;
  const items: Array<{ key: string; label: string; children: React.ReactNode }> = [];
  const push = (key: string, label: string, children: React.ReactNode) => items.push({ key, label, children });

  const route = page?.path || detail.route;
  if (route) push('route', t('observations.context.screen'), asText(route));
  if (page?.title) push('title', t('observations.context.page_title'), asText(page.title));
  if (page?.module || detail.module) push('module', t('observations.context.module'), asText(page?.module || detail.module));
  if (page?.query && Object.keys(page.query).length) push('query', t('observations.context.query'), <RecordTags record={page.query} />);
  if (context.filters && Object.keys(context.filters).length) push('filters', t('observations.context.filters'), <RecordTags record={context.filters} />);
  if (context.state && Object.keys(context.state).length) push('state', t('observations.context.state'), <RecordTags record={context.state} />);
  if (typeof context.secondsOnPage === 'number') {
    push('seconds', t('observations.context.seconds_on_page'), t('observations.context.seconds', { count: context.secondsOnPage }));
  }
  if (trail?.length) {
    push('trail', t('observations.context.trail'), (
      <ol className="m-0 list-decimal pl-4">
        {trail.map((step, index) => (
          <li key={`${step.path}-${index}`} className="break-all">
            {asText(step.path)} <Typography.Text type="secondary">({t('observations.context.seconds', { count: step.secondsOnPage })})</Typography.Text>
          </li>
        ))}
      </ol>
    ));
  }
  if (device?.viewport) push('viewport', t('observations.context.viewport'), `${asText(device.viewport.width)} x ${asText(device.viewport.height)}`);
  if (device?.screen) push('screen', t('observations.context.screen_size'), `${asText(device.screen.width)} x ${asText(device.screen.height)}`);
  if (device?.userAgent) push('ua', t('observations.context.browser'), <span className="break-all">{asText(device.userAgent)}</span>);
  if (device?.language) push('lang', t('observations.context.language'), asText(device.language));
  if (device?.timezone) push('tz', t('observations.context.timezone'), asText(device.timezone));

  return (
    <>
      <Descriptions bordered size="small" column={1} items={items} />
      <Collapse
        className="mt-3"
        size="small"
        items={[{
          key: 'raw',
          label: t('observations.context.raw'),
          // Renderizado como texto dentro de <pre>, nunca como HTML.
          children: <pre className="m-0 max-h-80 overflow-auto whitespace-pre-wrap break-all text-xs">{JSON.stringify(context, null, 2)}</pre>,
        }]}
      />
    </>
  );
}

interface Props {
  documentId: string | null;
  projectDocumentId?: string;
  canEdit: boolean;
  canDelete?: boolean;
  onClose: () => void;
  /** Se llama tras eliminar; quien lo recibe cierra el detalle y corrige la página de la bandeja. */
  onDeleted?: (documentId: string) => void;
}

export default function ObservationDetailDrawer({ documentId, projectDocumentId, canEdit, canDelete = false, onClose, onDeleted }: Props) {
  const { t } = useTranslation();
  const screens = Grid.useBreakpoint();
  const { data: detail, isLoading, isError, refetch } = useObservationDetail(documentId);
  const block = detail ? conclusionBlock(detail.status, detail.conclusion) : null;
  const safeHtml = useMemo(() => (detail?.noteHtml ? sanitizeObservationHtml(detail.noteHtml) : ''), [detail?.noteHtml]);

  return (
    <Drawer
      open={Boolean(documentId)}
      onClose={onClose}
      title={t('observations.detail.title')}
      size={screens.md ? 640 : '100%'}
      destroyOnHidden
    >
      {isLoading ? <Skeleton active paragraph={{ rows: 8 }} /> : null}
      {isError ? (
        <Alert
          type="error"
          showIcon
          title={t('observations.detail.load_error')}
          action={<Button size="small" onClick={() => refetch()}>{t('observations.retry')}</Button>}
        />
      ) : null}
      {detail ? (
        <div className="flex flex-col gap-2">
          <Typography.Title level={5} className="!mb-1">{t('observations.detail.who')}</Typography.Title>
          <Descriptions
            bordered
            size="small"
            column={1}
            items={[
              { key: 'name', label: t('observations.detail.name'), children: detail.reporterName },
              { key: 'email', label: t('observations.detail.email'), children: detail.reporterEmail },
              { key: 'created', label: t('observations.detail.created'), children: dayjs(detail.createdAt).format(datePattern('shortTime')) },
              {
                key: 'result',
                label: t('observations.detail.result'),
                children: <Tag color={detail.result === 'ok' ? 'green' : 'default'}>{t(`observations.result.${detail.result}`)}</Tag>,
              },
              ...(detail.category ? [{ key: 'category', label: t('observations.detail.category'), children: <CategoryValue id={detail.category} /> }] : []),
              ...(detail.sourceApp ? [{ key: 'app', label: t('observations.detail.source_app'), children: detail.sourceApp }] : []),
              ...(detail.sourceOrigin ? [{ key: 'origin', label: t('observations.detail.source_origin'), children: <span className="break-all">{detail.sourceOrigin}</span> }] : []),
            ]}
          />

          <Divider className="my-3" />
          <Typography.Title level={5} className="!mb-1">{t('observations.detail.status')}</Typography.Title>
          <div>
            <ObservationStatusControl
              documentId={detail.documentId}
              status={detail.status}
              projectDocumentId={projectDocumentId}
              canEdit={canEdit}
              size="middle"
            />
          </div>
          {block ? (
            <Descriptions
              bordered
              size="small"
              column={1}
              className="mt-2"
              items={[
                { key: 'conclusion', label: t(block === 'previous' ? 'observations.detail.previous_conclusion' : 'observations.detail.conclusion'), children: <span className="whitespace-pre-wrap break-words">{detail.conclusion}</span> },
                ...(detail.resolvedAt ? [{ key: 'at', label: t('observations.detail.resolved_at'), children: dayjs(detail.resolvedAt).format(datePattern('shortTime')) }] : []),
                ...(detail.resolvedByName ? [{ key: 'by', label: t('observations.detail.resolved_by'), children: detail.resolvedByName }] : []),
              ]}
            />
          ) : null}

          <Divider className="my-3" />
          <Typography.Title level={5} className="!mb-1">{t('observations.detail.note')}</Typography.Title>
          {safeHtml ? (
            <div
              className="qa-rich-text-content break-words rounded-lg border border-slate-100 bg-slate-50 p-3"
              dangerouslySetInnerHTML={{ __html: safeHtml }}
            />
          ) : (
            <Typography.Text type="secondary">{t('observations.detail.no_note')}</Typography.Text>
          )}

          {isSafeScreenshotSrc(detail.screenshot) ? (
            <>
              <Divider className="my-3" />
              <Typography.Title level={5} className="!mb-1">{t('observations.detail.screenshot')}</Typography.Title>
              <Image src={detail.screenshot} alt={t('observations.detail.screenshot')} className="max-w-full rounded-lg" />
            </>
          ) : null}

          {detail.hasRecording || detail.recording ? (
            <>
              <Divider className="my-3" />
              <Typography.Title level={5} className="!mb-1">{t('observations.detail.recording')}</Typography.Title>
              {isSafeRecordingSrc(detail.recording) ? (
                <video
                  src={detail.recording}
                  controls
                  muted
                  playsInline
                  preload="metadata"
                  aria-label={t('observations.detail.recording')}
                  className="block max-h-[360px] w-full rounded-lg border border-slate-200 bg-black"
                />
              ) : (
                <Typography.Text type="secondary">{t('observations.detail.recording_unavailable')}</Typography.Text>
              )}
            </>
          ) : null}

          <Divider className="my-3" />
          <Typography.Title level={5} className="!mb-1">{t('observations.detail.context')}</Typography.Title>
          <ContextSection detail={detail} />

          {canDelete ? (
            <>
              <Divider className="my-3" />
              <div>
                <ObservationDeleteButton
                  documentId={detail.documentId}
                  reporterName={detail.reporterName}
                  projectDocumentId={projectDocumentId}
                  variant="text"
                  onDeleted={onDeleted}
                />
              </div>
            </>
          ) : null}
        </div>
      ) : null}
    </Drawer>
  );
}
