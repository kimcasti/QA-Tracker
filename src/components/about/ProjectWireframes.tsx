import React, { useEffect, useId, useRef, useState } from 'react';
import { Alert, Button, Card, Empty, Image, Modal, Skeleton, Space, Tag, Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { deleteWireframeVersion, generateWireframe, updateWireframe, loadWireframes, safeStitchUrl, safeWireframeImage, type WireframeGallery } from '../../services/stitchService';
import { DesignLibraryIcon } from './DesignLibraryIcon';
import { designSystemLabel, type DesignSystem } from '../../services/designSystem';
import { designSystemMismatch, ProjectDesignSystemLine, versionLibraryName } from './ProjectDesignSystemLine';
import { ConfirmDeleteButton } from './ConfirmDeleteButton';
import { formatVersionDate, getStitchDeleteState, removeVersionById } from './aiOutputDeletion';

import { SectionToggleButton } from './SectionToggleButton';
import { compactFlowSummary, formatWireframeScreenTitle } from './wireframePresentation';

const statusKeys: Record<string, string | null> = { generating: 'project.about.wireframes.status.generating', completed: 'project.about.wireframes.status.completed', partial: 'project.about.wireframes.status.partial', error: 'project.about.wireframes.status.error', uncertain: null };
type Props = {
  projectId: string; hasBrief: boolean; canGenerate: boolean;
  /** Permiso para eliminar versiones: el de generar, sin exigir que el plan tenga IA. */
  canDelete?: boolean;
  /**
   * Permiso para revisar (`updateWireframe`) el diseño existente. Sin él nunca se llama a esa operación:
   * con historial se genera una versión nueva con `generateWireframe`. Por defecto, el de generar.
   */
  canUpdate?: boolean;
  /** Texto que sustituye al aviso de «falta el brief» (p. ej. para quien no puede generarlo). */
  briefHint?: string;
  /** Librería definida en el contexto del proyecto; `null`/`undefined` = sin librería. */
  designSystem?: DesignSystem | null;
  /** Solo si la persona puede editar el proyecto: abre la edición del contexto. */
  onChangeDesignSystem?: () => void;
  /** Si se pasa, la sección se pinta plegable dentro de un panel propio (sin margen superior). */
  collapsible?: { open: boolean; onToggle: () => void };
};

function WireframeVersionCard({ version, versionNumber, latest = false, onDelete }: { version: WireframeGallery['versions'][number]; versionNumber: number; latest?: boolean; onDelete?: (version: WireframeGallery['versions'][number]) => Promise<void> }) {
  const { t } = useTranslation();
  const deleteState = getStitchDeleteState(version.status);
  const screens = version.screens.map((screen, step) => ({ ...screen, step, preview: safeWireframeImage(screen.imageDataUrl) }));
  const previews = screens.filter(screen => screen.preview);
  const moreScreens = screens.filter(screen => !screen.preview);
  const stitchUrl = safeStitchUrl(version.stitchUrl);
  const flowSummary = compactFlowSummary(version.flowSummary);
  return <Card className="qa-wireframe-design-card" size="small" title={latest ? <Space wrap><Typography.Text strong>{t('project.about.wireframes.latest_design')}</Typography.Text><Tag color="blue">{t('project.about.wireframes.version', { number: versionNumber })}</Tag></Space> : t('project.about.wireframes.version', { number: versionNumber })}>
    <Space wrap style={{ marginBottom: 12 }}>{statusKeys[version.status] && <Tag>{t(statusKeys[version.status] as string)}</Tag>}{version.designSystem && <Tag className="!m-0 max-w-full !whitespace-normal [overflow-wrap:anywhere]"><span className="inline-flex items-center gap-1.5"><DesignLibraryIcon library={version.designSystem.library} size={14} />{designSystemLabel(version.designSystem)}</span></Tag>}<Typography.Text type="secondary">{formatVersionDate(version.createdAt)}</Typography.Text></Space>
    {version.message && <Typography.Paragraph>{version.message}</Typography.Paragraph>}
    {flowSummary && <><Typography.Text strong style={{ display: 'block', marginBottom: 6 }}>{t('project.about.wireframes.proposed_flow')}</Typography.Text><Typography.Paragraph>{flowSummary}</Typography.Paragraph></>}
    <Typography.Paragraph type="secondary">{t('project.about.wireframes.screens_available', { count: version.screens.length })} · {t('project.about.wireframes.static_views')}</Typography.Paragraph>
    {previews.length > 0 && <ol aria-label={t('project.about.wireframes.flow_screens')} style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))', gap: 16 }}>
      {previews.map(screen => <li key={screen.id} style={{ marginBottom: 12, minWidth: 0 }}>
        <Typography.Text strong style={{ display: 'block', marginBottom: 8 }}>{formatWireframeScreenTitle(screen.step, screen.title)}</Typography.Text>
        <Image src={screen.preview} alt={screen.title} style={{ width: '100%', maxHeight: latest ? 560 : 360, objectFit: 'contain' }} />
      </li>)}
    </ol>}
    {moreScreens.length > 0 && <section aria-label={stitchUrl ? t('project.about.wireframes.more_in_stitch') : t('project.about.wireframes.design_screens')} style={{ marginTop: 12, paddingTop: 16, borderTop: '1px solid var(--qa-color-border, #d9e5ef)' }}>
      <Typography.Text strong>{stitchUrl ? t('project.about.wireframes.more_in_stitch') : t('project.about.wireframes.design_screens')}</Typography.Text>
      <Typography.Paragraph type="secondary" style={{ marginTop: 6, marginBottom: 8 }}>{stitchUrl ? t('project.about.wireframes.open_stitch_next') : t('project.about.wireframes.no_preview')}</Typography.Paragraph>
      <ul aria-label={stitchUrl ? t('project.about.wireframes.screens_in_stitch') : t('project.about.wireframes.screens_without_preview')} style={{ paddingLeft: 20, margin: 0 }}>
        {moreScreens.map(screen => <li key={screen.id} style={{ marginBottom: 4, overflowWrap: 'anywhere' }}>{screen.title}</li>)}
      </ul>
      {stitchUrl && <a href={stitchUrl} target="_blank" rel="noopener noreferrer" style={{ display: 'inline-block', marginTop: 12 }}>{t('project.about.wireframes.open_stitch')}</a>}
    </section>}
    {stitchUrl && moreScreens.length === 0 && <><Typography.Paragraph type="secondary">{t('project.about.wireframes.open_stitch_result')}</Typography.Paragraph><a href={stitchUrl} target="_blank" rel="noopener noreferrer">{t('project.about.wireframes.open_stitch')}</a></>}
    {onDelete && <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-qa-border pt-3">
      <ConfirmDeleteButton variant="text" label={t('project.about.wireframes.delete_version')} disabled={!deleteState.allowed}
        title={t('project.about.wireframes.delete_version_confirm')}
        content={<>
          <p className="m-0">{t('project.about.wireframes.version_dated', { number: versionNumber, date: formatVersionDate(version.createdAt) })}</p>
          <p className="m-0 mt-2">{t('project.about.wireframes.delete_version_consequence')}</p>
        </>}
        successMessage={t('project.about.wireframes.version_deleted')} errorMessage={t('project.about.wireframes.version_delete_failed')}
        onConfirm={() => onDelete(version)} />
      {!deleteState.allowed && <span role="note" className="text-sm text-qa-secondary">{deleteState.reason}</span>}
    </div>}
  </Card>;
}

export function ProjectWireframes(props: Props) {
  return <ProjectWireframesContent key={props.projectId} {...props} />;
}

function ProjectWireframesContent({ projectId, hasBrief, canGenerate, canDelete = false, canUpdate = canGenerate, briefHint, designSystem, onChangeDesignSystem, collapsible }: Props) {
  const { t } = useTranslation();
  const bodyId = useId();
  const open = collapsible ? collapsible.open : true;
  const [gallery, setGallery] = useState<WireframeGallery | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [locked, setLocked] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [outcomeLocked, setOutcomeLocked] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const historyId = useId();
  const gate = useRef(false);
  const alive = useRef(true);
  const allowed = useRef(canGenerate);
  allowed.current = canGenerate;
  const allowedUpdate = useRef(canUpdate);
  allowedUpdate.current = canUpdate;
  const intent = useRef<{ requestId: string; source: string | null; sourceVersionId?: string } | null>(null);
  const inFlight = gallery?.versions.some(v => v.status === 'generating') ?? false;
  const hasHistory = Boolean(gallery?.versions.length);
  // Revisar el diseño existente exige poder actualizar; sin ello, con historial se genera una versión nueva (requiere brief).
  const revising = hasHistory && canUpdate;
  const needsBrief = !revising;
  const disabled = !gallery?.configured || (needsBrief && !hasBrief) || loading || busy || locked || outcomeLocked || inFlight;
  const openConfirmation = () => {
    if (disabled || gate.current || !allowed.current || !alive.current) return;
    const source = gallery?.versions[0];
    intent.current = { requestId: crypto.randomUUID(), source: source ? JSON.stringify(source) : null, sourceVersionId: canUpdate ? source?.id : undefined };
    setFeedback(''); setConfirm(true);
  };
  const refresh = async (explicit = false) => {
    if (gate.current) return;
    setLoading(true);
    try {
      const next = await loadWireframes(projectId);
      if (!alive.current) return;
      setGallery(next);
      if (explicit) {
        setError(''); setLocked(false);
        setFeedback(JSON.stringify(next) === JSON.stringify(gallery) ? t('project.about.wireframes.gallery_unchanged') : t('project.about.wireframes.gallery_reloaded'));
      }
    } catch {
      if (!alive.current) return;
      setError(t('project.about.wireframes.load_failed')); setLocked(true);
    } finally {
      if (alive.current) setLoading(false);
    }
  };
  useEffect(() => {
    alive.current = true;
    void refresh();
    return () => { alive.current = false; };
  }, [projectId]);
  useEffect(() => {
    if (!gallery?.versions.some(v => v.status === 'generating')) return;
    const timer = window.setInterval(() => { void refresh(); }, 4000);
    return () => window.clearInterval(timer);
  }, [gallery?.versions, projectId]);
  useEffect(() => { setHistoryOpen(false); }, [gallery?.versions[0]?.id]);
  // El servidor usa la librería del proyecto al generar o actualizar: la petición no la lleva.
  const projectDesignSystem = designSystem ?? null;
  const latestVersion = gallery?.versions[0];
  // Solo con librería en el proyecto: sin ella, al actualizar el servidor conserva la de la versión origen.
  const mismatch = Boolean(latestVersion && projectDesignSystem) && designSystemMismatch(latestVersion?.designSystem, projectDesignSystem);
  const generate = async () => {
    const snapshot = intent.current;
    if (gate.current || !alive.current || !allowed.current || disabled || !confirm || !snapshot) return;
    gate.current = true; setBusy(true); setFeedback('');
    let posted = false;
    let acknowledged = false;
    try {
      // Read-only preflight: never silently substitute a different revision source.
      const current = await loadWireframes(projectId);
      if (!alive.current || !allowed.current) return;
      setGallery(current);
      const source = current.versions[0];
      if ((source ? JSON.stringify(source) : null) !== snapshot.source) {
        setConfirm(false); intent.current = null;
        setError(t('project.about.wireframes.source_changed'));
        return;
      }
      if (!current.configured || current.versions.some(v => v.status === 'generating')) {
        setConfirm(false); intent.current = null;
        setError(t('project.about.wireframes.stitch_unavailable'));
        return;
      }
      if (!alive.current || !allowed.current) return;
      posted = true;
      const result = snapshot.sourceVersionId && allowedUpdate.current
        ? await updateWireframe(projectId, snapshot.sourceVersionId, snapshot.requestId)
        : await generateWireframe(projectId, snapshot.requestId);
      acknowledged = true;
      if (!alive.current) return;
      setConfirm(false);
      const next = await loadWireframes(projectId);
      if (!alive.current) return;
      const saved = next.versions.find(v => v.id === result.id);
      // Status, screens and provider metadata may progress after the acknowledgement.
      // Correlate the accepted request and preserve its immutable source instead.
      if (!saved || result.id !== snapshot.requestId || result.id === snapshot.sourceVersionId || saved.createdAt !== result.createdAt ||
          (snapshot.sourceVersionId && !next.versions.some(v => v.id === snapshot.sourceVersionId && JSON.stringify(v) === snapshot.source))) {
        throw new Error(t('project.about.wireframes.verify_failed'));
      }
      setGallery(next); setError(''); intent.current = null;
      if (saved.status === 'completed') {
        setFeedback(snapshot.sourceVersionId ? t('project.about.wireframes.design_updated') : t('project.about.wireframes.design_generated'));
      } else if (saved.status === 'generating') {
        // A verified accepted job uses the existing in-flight gate and polling,
        // not the sticky lock reserved for an unknown write outcome.
        setFeedback(t('project.about.wireframes.request_accepted'));
      } else {
        setError(saved.message || t('project.about.wireframes.version_incomplete'));
        if (saved.status === 'uncertain') setOutcomeLocked(true);
      }
    } catch (cause) {
      if (!alive.current) return;
      setConfirm(false); setLocked(true);
      if (posted) {
        setOutcomeLocked(true);
        const response = (cause as { response?: { status?: number; data?: { error?: { message?: unknown } } } }).response;
        // A verification GET rejection says nothing about whether POST committed.
        const rejected = !acknowledged && response?.status && response.status >= 400 && response.status < 500;
        const detail = response?.data?.error?.message;
        const rejectionMessage = detail === 'A wireframe is pending or uncertain. Active/legacy work or ambiguous accounting requires reconciliation; revision cannot release it.'
          ? t('project.about.wireframes.reconciliation_required')
          : typeof detail === 'string' ? detail.slice(0, 1000) : t('project.about.wireframes.server_blocked');
        setError(rejected ? rejectionMessage :
          t('project.about.wireframes.maybe_sent'));
      } else {
        intent.current = null;
        setError(t('project.about.wireframes.load_failed'));
      }
    } finally { gate.current = false; if (alive.current) setBusy(false); }
  };
  // Tras borrar, la versión más reciente que queda pasa a ser la principal (o aparece el estado vacío).
  const removeVersion = async (version: WireframeGallery['versions'][number]) => {
    await deleteWireframeVersion(projectId, version.id);
    if (!alive.current) return;
    setGallery(current => current ? { ...current, versions: removeVersionById(current.versions, version.id) } : current);
    setError(''); setFeedback('');
  };
  const deleteVersion = canDelete && !busy ? removeVersion : undefined;
  const summary = collapsible && !open && gallery?.versions.length ? t('project.about.wireframes.version', { number: gallery.versions.length }) : null;
  return <section aria-label={t('project.about.wireframes.title')} style={collapsible ? undefined : { marginTop: 24 }}>
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2" style={{ marginBottom: open ? 12 : 0 }}>
      <div className={`flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1 ${collapsible ? 'flex-1' : ''}`.trim()}>
        <Typography.Title level={4} style={{ margin: 0 }}>{t('project.about.wireframes.title')}</Typography.Title>
        {summary && <Typography.Text type="secondary">{summary}</Typography.Text>}
      </div>
      {collapsible && <div className="order-2 shrink-0 sm:order-3"><SectionToggleButton title={t('project.about.wireframes.title')} open={open} controlsId={bodyId} onToggle={collapsible.onToggle} /></div>}
      {open && <div className={`flex flex-wrap items-center gap-2 ${collapsible ? 'order-3 w-full sm:order-2 sm:w-auto sm:justify-end' : ''}`.trim()}>
        <Button className="!min-h-11" type="link" size="small" title={t('project.about.wireframes.reload_hint')} onClick={() => void refresh(true)} disabled={busy || loading}>{t('project.about.wireframes.reload')}</Button>
        {canGenerate && <Button type={disabled ? 'default' : 'primary'} data-tour="stitch-generate" disabled={disabled} onClick={openConfirmation}>{revising ? t('project.about.wireframes.update_design') : hasHistory ? t('project.about.wireframes.generate_new_version') : t('project.about.wireframes.generate_flow')}</Button>}
        {canGenerate && needsBrief && !hasBrief && <span className="text-sm text-qa-secondary">{briefHint ?? t('project.about.wireframes.brief_needed')}</span>}
      </div>}
    </div>
    <div id={bodyId} hidden={!open}>
    <Typography.Paragraph type="secondary">{t('project.about.wireframes.five_screens')}</Typography.Paragraph>

    {gallery && <ProjectDesignSystemLine designSystem={projectDesignSystem} onChange={onChangeDesignSystem} />}
    {gallery && latestVersion && mismatch && projectDesignSystem && <Alert type="info" showIcon data-testid="stitch-design-system-mismatch" style={{ marginBottom: 12 }}
      title={<span className="[overflow-wrap:anywhere]">{t('project.about.wireframes.mismatch', { library: latestVersion.designSystem ? t('project.about.wireframes.with_library', { name: versionLibraryName(latestVersion.designSystem) }) : t('project.about.wireframes.without_library'), target: designSystemLabel(projectDesignSystem) })}</span>}
      action={canGenerate && <Button size="small" className="!min-h-11" disabled={disabled} onClick={openConfirmation}>{t('project.about.wireframes.update_design')}</Button>} />}
    {gallery && !gallery.configured && canGenerate && <Alert type="warning" title={t('project.about.wireframes.not_configured')} style={{ marginBottom: 12 }} />}
    {canGenerate && gallery?.versions.some(v => v.status === 'generating') && <Typography.Paragraph type="secondary">{t('project.about.wireframes.in_progress')}</Typography.Paragraph>}
    {outcomeLocked && <Typography.Paragraph type="secondary">{t('project.about.wireframes.outcome_locked')}</Typography.Paragraph>}
    {feedback && <Typography.Paragraph role="status" type="secondary">{feedback}</Typography.Paragraph>}
    {error && <Alert type="warning" title={error} style={{ marginBottom: 12 }} />}
    {!gallery ? (loading ? <Skeleton active title={false} paragraph={{ rows: 2 }} /> : null) : !gallery.versions.length ? <Empty description={<>
      <Typography.Text strong>{t('project.about.wireframes.empty_title')}</Typography.Text>
      <Typography.Paragraph type="secondary" style={{ marginTop: 8 }}>{hasBrief ? t('project.about.wireframes.empty_ready') : t('project.about.wireframes.empty_no_brief')}</Typography.Paragraph>
    </>} /> :
      <>
        <section aria-label={t('project.about.wireframes.latest_design')}>
          <WireframeVersionCard version={gallery.versions[0]} versionNumber={gallery.versions.length} latest onDelete={deleteVersion} />
        </section>
        {gallery.versions.length > 1 && <section aria-label={t('project.about.wireframes.history')} style={{ marginTop: 16 }}>
          <Button type="text" aria-expanded={historyOpen} aria-controls={historyId} onClick={() => setHistoryOpen(value => !value)} style={{ paddingInline: 0 }}>
            <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" style={{ marginRight: 8, transform: historyOpen ? 'rotate(90deg)' : undefined }}><path d="m4 2 4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.5" /></svg>
            {t('project.about.wireframes.history')} ({gallery.versions.length - 1})
          </Button>
          <div id={historyId} hidden={!historyOpen}>
            {historyOpen && <div style={{ marginTop: 12, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: 16 }}>
              {gallery.versions.slice(1).map((version, index) => <WireframeVersionCard key={version.id} version={version} versionNumber={gallery.versions.length - index - 1} onDelete={deleteVersion} />)}
            </div>}
          </div>
        </section>}
      </>}
    <Typography.Paragraph type="secondary" style={{ fontSize: 12, marginTop: 12 }}>{t('project.about.wireframes.privacy')}</Typography.Paragraph>
    </div>
    <Modal styles={{ header: { paddingRight: 32 } }} title={revising ? t('project.about.wireframes.modal_update') : hasHistory ? t('project.about.wireframes.modal_new_version') : t('project.about.wireframes.modal_generate')} open={confirm} onCancel={() => { if (!gate.current) { setConfirm(false); intent.current = null; } }} onOk={() => void generate()} okText={revising ? t('project.about.wireframes.ok_update') : hasHistory ? t('project.about.wireframes.ok_new_version') : t('project.about.wireframes.ok_send')} cancelText={t('common.cancel')} confirmLoading={busy} closable={!busy} mask={{ closable: !busy }} keyboard={!busy} okButtonProps={{ disabled, style: disabled ? { backgroundImage: 'none', backgroundColor: '#f5f5f5', color: '#767676' } : undefined }} cancelButtonProps={{ disabled: busy }}>
      {hasHistory ? <>
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>{t('project.about.wireframes.modal_history_1')}</Typography.Text>
        <Typography.Paragraph type="secondary" style={{ fontSize: 12, marginTop: 12, marginBottom: 0 }}>{t('project.about.wireframes.modal_history_2')}</Typography.Paragraph>
      </> : <>
        <p>{t('project.about.wireframes.modal_first_1')}</p>
        <p>{t('project.about.wireframes.modal_first_2')}</p>
      </>}
    </Modal>
  </section>;
}
