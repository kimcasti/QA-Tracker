import '@fontsource/patrick-hand/400.css';
import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Alert, Button, Card, Collapse, Empty, Input, Modal, Popconfirm, Skeleton, Tag, Typography } from 'antd';
import { CopyOutlined, DownloadOutlined, FilePdfOutlined, FileZipOutlined, LayoutOutlined, PlusOutlined, ReloadOutlined, RobotOutlined } from '@ant-design/icons';
import { saveAs } from 'file-saver';
import { Trans, useTranslation } from 'react-i18next';
import { localeFor, tr } from '../../i18n/format';
import { deleteSketchVersion, expandSketches, generateSketches, hadServerResponse, loadSketches, SKETCH_LIMITS, type SketchScreen, type SketchVersion } from '../../services/sketchWireframeService';
import { designSystemLabel, sameDesignSystem, type DesignSystem } from '../../services/designSystem';
import { ConfirmDeleteButton } from './ConfirmDeleteButton';
import { designSystemMismatch, ProjectDesignSystemLine, versionLibraryName } from './ProjectDesignSystemLine';
import { removeVersionById } from './aiOutputDeletion';
import { copySvgText } from './sketch/copySvg';
import { SketchSvgView } from './sketch/SketchSvgView';
import { AiGeneratingBugito } from './AiGeneratingBugito';
import { readSketchHelpOpen, writeSketchHelpOpen } from './sketch/helpStorage';
import { buildVersionSummary, clip, SUMMARY_REQUEST_MAX } from './sketch/versionSummary';
import { SectionToggleButton } from './SectionToggleButton';
import { buildFigmaPayload } from './sketch/figmaLayout';
import { buildBoardSvg, buildScreenSvg, serializeSvg, type SvgNode } from './sketch/sketchSvg';

type Props = {
  projectId: string; projectName: string; hasBrief: boolean; canGenerate: boolean;
  /** Permiso para eliminar versiones: el de generar, sin exigir que el plan tenga IA. */
  canDelete?: boolean;
  /** Texto que sustituye al aviso de «falta el brief» (p. ej. para quien no puede generarlo). */
  briefHint?: string;
  /** Librería definida en el contexto del proyecto; `null`/`undefined` = sin librería. */
  designSystem?: DesignSystem | null;
  /** Solo si la persona puede editar el proyecto: abre la edición del contexto. */
  onChangeDesignSystem?: () => void;
  /** Si se pasa, la sección se pinta plegable dentro de un panel propio (sin margen superior). */
  collapsible?: { open: boolean; onToggle: () => void };
};

const slugify = (value: string, fallback: string) =>
  value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || fallback;

function downloadSvg(node: SvgNode, fileName: string) {
  saveAs(new Blob([serializeSvg(node)], { type: 'image/svg+xml;charset=utf-8' }), fileName);
}

const EXPAND_MIN = SKETCH_LIMITS.expansionRequestMin;
const EXPAND_MAX = SKETCH_LIMITS.expansionRequest;
const MAX_SCREENS = SKETCH_LIMITS.screens;

/** Texto de error de la petición de ampliación; vacío si es válida. */
function expandRequestError(text: string): string {
  const length = text.trim().length;
  if (length === 0) return tr('project.about.sketch.expand_required');
  if (length < EXPAND_MIN) return tr('project.about.sketch.expand_min', { count: EXPAND_MIN });
  if (length > EXPAND_MAX) return tr('project.about.sketch.expand_max', { count: EXPAND_MAX });
  return '';
}

const formatDate = (iso: string) => new Date(iso).toLocaleString(localeFor('es'));

// Descargar todo / Copiar para Figma (SVG) / Copiar con Auto Layout (JSON para el plugin local de Figma).
// Solo hay un aviso a la vez: el de la última copia sustituye al de la anterior.
function useVersionActions(screens: SketchScreen[], projectName: string, tour?: string) {
  const { t } = useTranslation();
  const [copy, setCopy] = useState<{ kind: 'svg' | 'layout'; ok: boolean } | null>(null);
  const noteId = useId();
  const [helpOpen, setHelpOpen] = useState(readSketchHelpOpen);
  const downloadAll = () => downloadSvg(buildBoardSvg(screens), t('project.about.sketch.file_all', { name: slugify(projectName, tr('project.about.sketch.file_project_fallback')) }));
  const copyAs = async (kind: 'svg' | 'layout') => {
    setCopy(null);
    const text = kind === 'svg' ? serializeSvg(buildBoardSvg(screens)) : JSON.stringify(buildFigmaPayload(screens, projectName));
    const ok = await copySvgText(text);
    setCopy({ kind, ok });
  };
  const buttons = <div className="flex flex-wrap items-center gap-3" {...(tour ? { 'data-tour': tour } : {})}>
    <Button className="!min-h-11" icon={<DownloadOutlined />} onClick={downloadAll}>{t('project.about.sketch.download_all')}</Button>
    <Button className="!min-h-11" icon={<CopyOutlined />} onClick={() => void copyAs('svg')}>{t('project.about.sketch.copy_figma')}</Button>
    <Button className="!min-h-11" icon={<LayoutOutlined />} aria-describedby={noteId} onClick={() => void copyAs('layout')}>{t('project.about.sketch.copy_layout')}</Button>
  </div>;
  // La nota va en `feedback`, que cada sitio pinta una sola vez justo debajo de la fila de botones.
  const linkClass = 'inline-flex min-h-11 items-center gap-1.5 rounded text-qa-primary underline underline-offset-2 hover:text-qa-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-qa-primary';
  const feedback = <>
    {tour
      ? <>
        {/* Siempre en el DOM (aunque la ayuda esté plegada) para que aria-describedby del botón no se quede sin destino. */}
        <span id={noteId} className="sr-only">{t('project.about.sketch.layout_requires_plugin')}</span>
        <Collapse size="small" className="!mb-3" styles={{ header: { minHeight: 44, alignItems: 'center' } }} activeKey={helpOpen ? ['help'] : []}
          onChange={keys => { const next = keys.length > 0; setHelpOpen(next); writeSketchHelpOpen(next); }}
          items={[{
            key: 'help',
            label: <span className="font-medium">{t('project.about.sketch.help_title')}</span>,
            children: <div className="text-sm text-qa-secondary">
              <p className="m-0">{t('project.about.sketch.help_intro')}</p>
              <p className="m-0 mt-3 font-semibold text-qa-text">{t('project.about.sketch.help_to_figma')}</p>
              <ul className="m-0 mt-1 flex list-disc flex-col gap-1 pl-5">
                <li><Trans i18nKey="project.about.sketch.help_download" components={{ strong: <strong className="font-medium text-qa-text" /> }} /></li>
                <li><Trans i18nKey="project.about.sketch.help_copy" components={{ strong: <strong className="font-medium text-qa-text" /> }} /></li>
                <li><Trans i18nKey="project.about.sketch.help_layout" components={{ strong: <strong className="font-medium text-qa-text" /> }} />
                  <span className="flex flex-wrap items-center gap-x-4">
                    <a className={linkClass} href="/guias/instalar-plugin-figma.pdf" download><FilePdfOutlined aria-hidden />{t('project.about.sketch.install_guide')}</a>
                    <a className={linkClass} href="/guias/qa-tracker-bocetos-plugin.zip" download><FileZipOutlined aria-hidden />{t('project.about.sketch.download_plugin')}</a>
                  </span>
                </li>
              </ul>
            </div>,
          }]} />
      </>
      : <Typography.Paragraph id={noteId} className="text-qa-secondary !mb-3 text-sm">{t('project.about.sketch.layout_requires_plugin')}</Typography.Paragraph>}
    {copy?.ok && copy.kind === 'svg' && <Typography.Paragraph role="status" className="text-qa-secondary">{t('project.about.sketch.copied_svg')}</Typography.Paragraph>}
    {copy?.ok && copy.kind === 'layout' && <Typography.Paragraph role="status" className="text-qa-secondary">{t('project.about.sketch.copied_layout')}</Typography.Paragraph>}
    {copy && !copy.ok && copy.kind === 'svg' && <Alert className="mb-3" type="warning" showIcon title={t('project.about.sketch.copy_failed_svg')} />}
    {copy && !copy.ok && copy.kind === 'layout' && <Alert className="mb-3" type="warning" showIcon title={t('project.about.sketch.copy_failed_layout')} />}
  </>;
  return { buttons, feedback };
}

function VersionGallery({ version, projectName, onOpen, showActions = false, onDelete }: { version: SketchVersion; projectName: string; onOpen: (node: SvgNode, title: string) => void; showActions?: boolean; onDelete?: (version: SketchVersion) => Promise<void> }) {
  const { t } = useTranslation();
  const { screens, expansion } = version.spec;
  const firstNew = expansion ? screens.length - expansion.addedScreens : screens.length;
  const nodes = useMemo(() => screens.map((screen: SketchScreen, index) => buildScreenSvg(screen, index)), [screens]);
  const actions = useVersionActions(screens, projectName);
  const summary = useMemo(() => buildVersionSummary({
    screenTitles: screens.map(screen => screen.title), createdAt: version.createdAt,
    libraryLabel: version.designSystem ? designSystemLabel(version.designSystem) : undefined,
    addedTitles: expansion ? screens.slice(firstNew).map(screen => screen.title) : undefined,
  }), [screens, version.createdAt, version.designSystem, expansion, firstNew]);
  return <div>
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
        <Typography.Paragraph className="text-qa-secondary !mb-0 min-w-0 [overflow-wrap:anywhere]">
          {summary.lead}<strong className="font-semibold text-qa-text">{summary.count}</strong>{summary.afterCount}
          {summary.added && <> {summary.addedLead} <strong className="font-semibold text-qa-text">{summary.added}</strong></>}{summary.rest}
        </Typography.Paragraph>
        {version.designSystem && <Tag className="!m-0 max-w-full !whitespace-normal [overflow-wrap:anywhere]">{designSystemLabel(version.designSystem)}</Tag>}
      </div>
      {(showActions || onDelete) && <div className="flex flex-wrap items-center gap-3">
        {showActions && actions.buttons}
        {onDelete && <ConfirmDeleteButton variant="text" label={t('project.about.wireframes.delete_version')}
          title={t('project.about.wireframes.delete_version_confirm')}
          content={<>
            <p className="m-0">{t('project.about.sketch.version_dated', { date: formatDate(version.createdAt) })}</p>
            <p className="m-0 mt-2">{t('project.about.sketch.delete_consequence')}</p>
          </>}
          successMessage={t('project.about.wireframes.version_deleted')} errorMessage={t('project.about.wireframes.version_delete_failed')}
          onConfirm={() => onDelete(version)} />}
      </div>}
    </div>
    {showActions && actions.feedback}
    <ol className="m-0 grid list-none grid-cols-1 gap-4 p-0 xl:grid-cols-2">
      {screens.map((screen: SketchScreen, index) => <li key={screen.id} className="min-w-0">
        <Card className="qa-wireframe-design-card" size="small" title={<span className="whitespace-normal break-words">{screen.title}{index >= firstNew && <Tag color="blue" className="!ml-2">{t('project.about.sketch.new_tag')}</Tag>}</span>}
          extra={<Button className="!min-h-11" size="small" icon={<DownloadOutlined />}
            onClick={() => downloadSvg(nodes[index], t('project.about.sketch.file_screen', { number: String(index + 1).padStart(2, '0'), name: slugify(screen.title, tr('project.about.sketch.file_screen_fallback')) }))}>{t('project.about.sketch.download_svg')}</Button>}>
          <button type="button" aria-label={t('project.about.sketch.enlarge', { title: screen.title })} onClick={() => onOpen(nodes[index], screen.title)}
            className="block w-full cursor-zoom-in rounded border border-qa-border bg-white p-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-qa-primary">
            <SketchSvgView node={nodes[index]} label={t('project.about.sketch.screen_sketch', { title: screen.title })} />
          </button>
        </Card>
      </li>)}
    </ol>
  </div>;
}

export function ProjectSketchWireframes(props: Props) {
  return <ProjectSketchWireframesContent key={props.projectId} {...props} />;
}

function ProjectSketchWireframesContent({ projectId, projectName, hasBrief, canGenerate, canDelete = false, briefHint, designSystem, onChangeDesignSystem, collapsible }: Props) {
  const { t } = useTranslation();
  const bodyId = useId();
  const open = collapsible ? collapsible.open : true;
  const [versions, setVersions] = useState<SketchVersion[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [needsRetry, setNeedsRetry] = useState(false);
  const [preview, setPreview] = useState<{ node: SvgNode; title: string } | null>(null);
  const alive = useRef(true);
  const gate = useRef(false);
  // Se conserva tras un fallo SIN respuesta del servidor: el reintento repite el mismo requestId.
  // Se guarda junto a la librería del proyecto: la petición no la lleva, la pone el servidor; si cambia, el reintento ya no es el mismo.
  const attempt = useRef<{ requestId: string; designSystem: DesignSystem | null } | null>(null);
  // Ampliación: modal, texto y estado. La fuente es siempre la versión más reciente.
  const [expandOpen, setExpandOpen] = useState(false);
  const [expandText, setExpandText] = useState('');
  const [expandTouched, setExpandTouched] = useState(false);
  const [expandError, setExpandError] = useState('');
  const [expanding, setExpanding] = useState(false);
  const expandAttempt = useRef<{ requestId: string; sourceVersionId: string; request: string; designSystem: DesignSystem | null } | null>(null);
  const expandFieldId = useId();

  const refresh = async () => {
    setLoading(true);
    try {
      const next = await loadSketches(projectId);
      if (!alive.current) return false;
      setVersions(next); setLoadError('');
      return true;
    } catch (cause) {
      if (alive.current) setLoadError(cause instanceof Error && cause.message ? cause.message : t('project.about.sketch.load_failed'));
      return false;
    } finally {
      if (alive.current) setLoading(false);
    }
  };

  useEffect(() => {
    alive.current = true;
    void refresh();
    return () => { alive.current = false; };
  }, [projectId]);

  const latest = versions?.[0];
  const projectDesignSystem = designSystem ?? null;
  // Versión más reciente generada con otra librería que la del proyecto.
  const mismatch = Boolean(latest) && designSystemMismatch(latest?.designSystem, projectDesignSystem);
  const generate = async () => {
    if (gate.current || !canGenerate || !alive.current) return;
    // Solo se repite el requestId si la librería del proyecto no cambió desde el intento fallido.
    if (!attempt.current || !sameDesignSystem(attempt.current.designSystem, projectDesignSystem)) {
      attempt.current = { requestId: crypto.randomUUID(), designSystem: projectDesignSystem };
    }
    const { requestId: id } = attempt.current;
    gate.current = true; setBusy(true); setError(''); setNeedsRetry(false);
    try {
      const created = await generateSketches(projectId, id);
      attempt.current = null;
      if (!alive.current) return;
      setVersions(current => [created, ...(current ?? []).filter(item => item.id !== created.id)].slice(0, 10));
    } catch (cause) {
      if (!alive.current) return;
      if (hadServerResponse(cause)) {
        attempt.current = null;
        setError(cause instanceof Error && cause.message ? cause.message : t('project.about.sketch.generate_failed'));
      } else {
        setNeedsRetry(true);
        setError(t('project.about.sketch.no_response_retry'));
        void refresh();
      }
    } finally {
      gate.current = false;
      if (alive.current) setBusy(false);
    }
  };

  const openExpand = () => {
    if (gate.current || !canGenerate) return;
    if (!expandAttempt.current) setExpandText('');
    setExpandTouched(false); setExpandError(''); setExpandOpen(true);
  };
  const closeExpand = () => { if (!gate.current) setExpandOpen(false); };

  const expand = async () => {
    if (gate.current || !canGenerate || !alive.current || !latest) return;
    const request = expandText.trim();
    if (expandRequestError(request)) { setExpandTouched(true); return; }
    // Solo se repite el requestId si es exactamente la misma petición (fuente, texto y librería del proyecto) tras un fallo sin respuesta.
    let current = expandAttempt.current;
    if (!current || current.sourceVersionId !== latest.id || current.request !== request || !sameDesignSystem(current.designSystem, projectDesignSystem)) {
      current = expandAttempt.current = { requestId: crypto.randomUUID(), sourceVersionId: latest.id, request, designSystem: projectDesignSystem };
    }
    gate.current = true; setBusy(true); setExpanding(true); setExpandError('');
    try {
      const created = await expandSketches(projectId, current.requestId, current.sourceVersionId, current.request);
      expandAttempt.current = null;
      if (!alive.current) return;
      setVersions(list => [created, ...(list ?? []).filter(item => item.id !== created.id)].slice(0, 10));
      setExpandOpen(false); setExpandText(''); setExpandTouched(false);
    } catch (cause) {
      if (!alive.current) return;
      if (hadServerResponse(cause)) {
        expandAttempt.current = null;
        setExpandError(cause instanceof Error && cause.message ? cause.message : t('project.about.sketch.expand_failed'));
      } else {
        setExpandError(t('project.about.sketch.no_response_expand'));
        void refresh();
      }
    } finally {
      gate.current = false;
      if (alive.current) { setBusy(false); setExpanding(false); }
    }
  };

  // Al borrar se retira de la lista local: la más reciente que queda pasa a ser la versión principal.
  const removeVersion = async (version: SketchVersion) => {
    await deleteSketchVersion(projectId, version.id);
    if (alive.current) setVersions(current => removeVersionById(current ?? [], version.id));
  };
  const deleteVersion = canDelete && !busy ? removeVersion : undefined;

  const older = versions?.slice(1) ?? [];
  const noBrief = !hasBrief && !latest;
  const disabled = loading || busy || noBrief;
  const latestActions = useVersionActions(latest?.spec.screens ?? [], projectName, 'sketch-export');
  const atMaxScreens = (latest?.spec.screens.length ?? 0) >= MAX_SCREENS;
  const expandBlocked = disabled || atMaxScreens;
  const expandValidation = expandTouched ? expandRequestError(expandText) : '';
  const generateButton = <Button type="primary" data-tour="sketch-generate" className="!min-h-11" icon={<RobotOutlined />} loading={busy} disabled={disabled}
    onClick={latest ? undefined : () => void generate()}>{latest ? t('project.about.sketch.regenerate') : t('project.about.sketch.generate')}</Button>;

  const summary = collapsible && !open && latest
    ? t('project.about.sketch.screens_short', { count: latest.spec.screens.length })
    : null;

  return <section aria-label={t('project.about.sketch.title')} data-tour="sketch-section" className={`min-w-0 ${collapsible ? '' : 'mt-6'}`.trim()}>
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
      <div className={`flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1 ${collapsible ? 'flex-1' : ''}`.trim()}>
        <Typography.Title level={4} style={{ margin: 0 }}>{t('project.about.sketch.title')}</Typography.Title>
        {summary && <span className="text-sm text-qa-secondary">{summary}</span>}
      </div>
      {collapsible && <div className="order-2 shrink-0 sm:order-3"><SectionToggleButton title={t('project.about.sketch.title')} open={open} controlsId={bodyId} onToggle={collapsible.onToggle} /></div>}
      {open && (canGenerate || latest) && <div className={`flex flex-wrap items-center gap-3 ${collapsible ? 'order-3 w-full sm:order-2 sm:w-auto sm:justify-end' : ''}`.trim()}>
        {canGenerate && (latest ? <Popconfirm title={t('project.about.sketch.confirm_new_version')} okText={t('project.about.sketch.regenerate_ok')} cancelText={t('common.cancel')} onConfirm={() => void generate()} disabled={disabled}>{generateButton}</Popconfirm> : generateButton)}
        {canGenerate && noBrief && <span className="text-sm text-qa-secondary">{briefHint ?? t('project.about.wireframes.brief_needed')}</span>}
        {canGenerate && latest && <Button className="!min-h-11" data-tour="sketch-expand" icon={<PlusOutlined />} disabled={expandBlocked} onClick={() => openExpand()}>{t('project.about.sketch.add_screens')}</Button>}
        {latest && latestActions.buttons}
      </div>}
    </div>
    <div id={bodyId} hidden={!open} className="mt-3">
    {canGenerate && latest && atMaxScreens && <Typography.Paragraph className="text-qa-secondary !mb-3 text-sm">{t('project.about.sketch.max_screens', { count: MAX_SCREENS })}</Typography.Paragraph>}
    {latest && latestActions.feedback}

    {versions && <ProjectDesignSystemLine tour={canGenerate ? 'sketch-design-system' : undefined} designSystem={projectDesignSystem} onChange={onChangeDesignSystem} />}
    {versions && latest && mismatch && <Alert className="mb-3" type="info" showIcon data-testid="sketch-design-system-mismatch"
      title={<span className="[overflow-wrap:anywhere]">{t('project.about.sketch.mismatch', { library: latest.designSystem ? t('project.about.wireframes.with_library', { name: versionLibraryName(latest.designSystem) }) : t('project.about.wireframes.without_library'), action: projectDesignSystem ? t('project.about.sketch.apply_library', { name: designSystemLabel(projectDesignSystem) }) : t('project.about.sketch.remove_library') })}</span>}
      action={canGenerate && <Popconfirm title={t('project.about.sketch.confirm_new_version')} okText={t('project.about.sketch.regenerate_ok')} cancelText={t('common.cancel')} onConfirm={() => void generate()} disabled={disabled}>
        <Button className="!min-h-11" size="small" icon={<RobotOutlined />} loading={busy} disabled={disabled}>{t('project.about.sketch.regenerate')}</Button>
      </Popconfirm>} />}

    {busy && !expanding && <AiGeneratingBugito mode="sketch-generate" size={120} className="mb-3" />}
    {error && <Alert className="mb-3" type="warning" showIcon title={error}
      action={needsRetry && <Button className="!min-h-11" size="small" disabled={busy} onClick={() => void generate()}>{t('project.about.retry')}</Button>} />}
    {loadError && <Alert className="mb-3" type="error" showIcon title={loadError}
      action={<Button className="!min-h-11" size="small" icon={<ReloadOutlined />} disabled={loading} onClick={() => void refresh()}>{t('project.about.retry')}</Button>} />}

    {!versions ? (loading ? <Skeleton active title={false} paragraph={{ rows: 2 }} /> : null)
      : !latest ? (busy ? null : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('project.about.sketch.empty')} />)
      : <>
        <VersionGallery key={latest.id} version={latest} projectName={projectName} onDelete={deleteVersion} onOpen={(node, title) => setPreview({ node, title })} />
        {older.length > 0 && <Collapse className="mt-4" items={[{
          key: 'history',
          label: t('project.about.sketch.previous_versions', { count: older.length }),
          children: <Collapse accordion items={older.map(version => ({
            key: version.id,
            label: version.designSystem ? `${formatDate(version.createdAt)} · ${designSystemLabel(version.designSystem)}` : formatDate(version.createdAt),
            children: <VersionGallery showActions version={version} projectName={projectName} onDelete={deleteVersion} onOpen={(node, title) => setPreview({ node, title })} />,
          }))} />,
        }]} />}
      </>}
    </div>

    <Modal open={expandOpen} title={t('project.about.sketch.expand_title')} onCancel={closeExpand} destroyOnHidden width="min(560px, 96vw)"
      closable={!expanding} mask={{ closable: false }} keyboard={!expanding}
      footer={<div className="flex flex-wrap justify-end gap-2">
        <Button className="!min-h-11" disabled={expanding} onClick={closeExpand}>{t('common.cancel')}</Button>
        <Button type="primary" className="!min-h-11" icon={<PlusOutlined />} loading={expanding} onClick={() => void expand()}>{t('project.about.sketch.add_screens')}</Button>
      </div>}>
      <div className="flex flex-col gap-3">
        <div>
          <label htmlFor={expandFieldId} className="mb-1 block text-sm font-medium text-qa-text">{t('project.about.sketch.expand_label')}</label>
          <Input.TextArea id={expandFieldId} autoFocus rows={4} value={expandText} disabled={expanding} onChange={event => setExpandText(event.target.value)}
            status={expandValidation ? 'error' : undefined} aria-invalid={expandValidation ? true : undefined} aria-required
            aria-describedby={`${expandFieldId}-help ${expandFieldId}-count${expandValidation ? ` ${expandFieldId}-error` : ''}`} />
          <div className="mt-1 flex flex-wrap items-start justify-between gap-x-3 gap-y-1 text-sm">
            <span id={`${expandFieldId}-help`} className="min-w-0 flex-1 text-qa-secondary">{t('project.about.sketch.expand_help')}</span>
            <span id={`${expandFieldId}-count`} className={expandText.trim().length > EXPAND_MAX ? 'text-qa-danger' : 'text-qa-secondary'}>{expandText.trim().length}/{EXPAND_MAX}</span>
          </div>
          {expandValidation && <span id={`${expandFieldId}-error`} role="alert" className="mt-1 block text-sm text-qa-danger">{expandValidation}</span>}
        </div>
        {latest?.spec.expansion && <Typography.Paragraph className="text-qa-secondary !mb-0 text-sm [overflow-wrap:anywhere]">{t('project.about.sketch.last_expansion', { request: clip(latest.spec.expansion.request, SUMMARY_REQUEST_MAX) })}</Typography.Paragraph>}
        {latest?.spec.pending && latest.spec.pending.length > 0 && <div>
          <Typography.Text className="mb-1 block text-sm font-medium text-qa-text" id={`${expandFieldId}-pending`}>{t('project.about.sketch.pending_modules')}</Typography.Text>
          <div role="group" aria-labelledby={`${expandFieldId}-pending`} className="flex flex-wrap gap-2">
            {latest.spec.pending.map(item => <Button key={item} size="small" className="!h-auto !min-h-11 max-w-full !whitespace-normal [overflow-wrap:anywhere]" disabled={expanding} onClick={() => setExpandText(item.slice(0, EXPAND_MAX))}>{item}</Button>)}
          </div>
        </div>}
        {latest && mismatch && <Typography.Paragraph className="text-qa-secondary !mb-0 text-sm" data-testid="expand-design-system-note">{t('project.about.sketch.keep_library', { name: versionLibraryName(latest.designSystem) })}</Typography.Paragraph>}
        <Typography.Paragraph className="text-qa-secondary !mb-0 text-sm">{t('project.about.sketch.current_unchanged')}</Typography.Paragraph>
        {expanding && <AiGeneratingBugito mode="sketch-expand" size={96} />}
        {expandError && <Alert type="error" showIcon title={expandError} />}
      </div>
    </Modal>

    <Modal open={Boolean(preview)} onCancel={() => setPreview(null)} footer={null} destroyOnHidden width="min(1200px, 96vw)" title={preview?.title}>
      {preview && <SketchSvgView node={preview.node} label={t('project.about.sketch.enlarged', { title: preview.title })} />}
    </Modal>
  </section>;
}

export default ProjectSketchWireframes;
