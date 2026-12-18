import '@fontsource/patrick-hand/400.css';
import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { BugitoEmpty } from '../bugito/BugitoEmpty';
import { Alert, Button, Card, Collapse, Modal, Popconfirm, Skeleton, Tag, Typography } from 'antd';
import { CopyOutlined, DownloadOutlined, LayoutOutlined, ReloadOutlined, RobotOutlined } from '@ant-design/icons';
import { saveAs } from 'file-saver';
import { deleteSketchVersion, generateSketches, hadServerResponse, loadSketches, type SketchScreen, type SketchVersion } from '../../services/sketchWireframeService';
import { designSystemFromDraft, designSystemLabel, draftFromDesignSystem, hasDesignSystemErrors, validateDesignSystemDraft, type DesignSystem, type DesignSystemDraft } from '../../services/designSystem';
import { ConfirmDeleteButton } from './ConfirmDeleteButton';
import { DesignSystemFields } from './DesignSystemFields';
import { removeVersionById } from './aiOutputDeletion';
import { copySvgText } from './sketch/copySvg';
import { SketchSvgView } from './sketch/SketchSvgView';
import { SectionToggleButton } from './SectionToggleButton';
import { buildFigmaPayload } from './sketch/figmaLayout';
import { buildBoardSvg, buildScreenSvg, serializeSvg, type SvgNode } from './sketch/sketchSvg';

type Props = {
  projectId: string; projectName: string; hasBrief: boolean; canGenerate: boolean;
  /** Permiso para eliminar versiones: el de generar, sin exigir que el plan tenga IA. */
  canDelete?: boolean;
  /** Si se pasa, la sección se pinta plegable dentro de un panel propio (sin margen superior). */
  collapsible?: { open: boolean; onToggle: () => void };
};

const slugify = (value: string, fallback: string) =>
  value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || fallback;

function downloadSvg(node: SvgNode, fileName: string) {
  saveAs(new Blob([serializeSvg(node)], { type: 'image/svg+xml;charset=utf-8' }), fileName);
}

const formatDate = (iso: string) => new Date(iso).toLocaleString('es');

// Descargar todo / Copiar para Figma (SVG) / Copiar con Auto Layout (JSON para el plugin local de Figma).
// Solo hay un aviso a la vez: el de la última copia sustituye al de la anterior.
function useVersionActions(screens: SketchScreen[], projectName: string) {
  const [copy, setCopy] = useState<{ kind: 'svg' | 'layout'; ok: boolean } | null>(null);
  const noteId = useId();
  const downloadAll = () => downloadSvg(buildBoardSvg(screens), `bocetos-${slugify(projectName, 'proyecto')}.svg`);
  const copyAs = async (kind: 'svg' | 'layout') => {
    setCopy(null);
    const text = kind === 'svg' ? serializeSvg(buildBoardSvg(screens)) : JSON.stringify(buildFigmaPayload(screens, projectName));
    const ok = await copySvgText(text);
    setCopy({ kind, ok });
  };
  const buttons = <>
    <Button className="!min-h-11" icon={<DownloadOutlined />} onClick={downloadAll}>Descargar todo (SVG)</Button>
    <Button className="!min-h-11" icon={<CopyOutlined />} onClick={() => void copyAs('svg')}>Copiar para Figma</Button>
    <Button className="!min-h-11" icon={<LayoutOutlined />} aria-describedby={noteId} onClick={() => void copyAs('layout')}>Copiar con Auto Layout</Button>
  </>;
  // La nota va en `feedback`, que cada sitio pinta una sola vez justo debajo de la fila de botones.
  const feedback = <>
    <Typography.Paragraph id={noteId} className="text-qa-secondary !mb-3 text-sm">«Copiar con Auto Layout» requiere el plugin «QA Tracker · Bocetos» en Figma de escritorio.</Typography.Paragraph>
    {copy?.ok && copy.kind === 'svg' && <Typography.Paragraph role="status" className="text-qa-secondary">Copiado. Abre tu archivo de Figma y pulsa Ctrl+V para pegarlo como capas editables.</Typography.Paragraph>}
    {copy?.ok && copy.kind === 'layout' && <Typography.Paragraph role="status" className="text-qa-secondary">Copiado. En Figma, abre el plugin «QA Tracker · Bocetos» y pega con Ctrl+V.</Typography.Paragraph>}
    {copy && !copy.ok && copy.kind === 'svg' && <Alert className="mb-3" type="warning" showIcon title="No se pudo copiar al portapapeles. Usa «Descargar todo (SVG)» y arrastra el archivo a Figma." />}
    {copy && !copy.ok && copy.kind === 'layout' && <Alert className="mb-3" type="warning" showIcon title="No se pudo copiar al portapapeles. Comprueba que el navegador permita el acceso al portapapeles y vuelve a pulsar «Copiar con Auto Layout»." />}
  </>;
  return { buttons, feedback };
}

function VersionGallery({ version, projectName, onOpen, showActions = false, onDelete }: { version: SketchVersion; projectName: string; onOpen: (node: SvgNode, title: string) => void; showActions?: boolean; onDelete?: (version: SketchVersion) => Promise<void> }) {
  const { screens, pending } = version.spec;
  const nodes = useMemo(() => screens.map((screen: SketchScreen, index) => buildScreenSvg(screen, index)), [screens]);
  const actions = useVersionActions(screens, projectName);
  return <div>
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
        <Typography.Text className="text-qa-secondary">{screens.length} {screens.length === 1 ? 'pantalla' : 'pantallas'} · {formatDate(version.createdAt)}</Typography.Text>
        {version.designSystem && <Tag className="!m-0 max-w-full !whitespace-normal [overflow-wrap:anywhere]">{designSystemLabel(version.designSystem)}</Tag>}
      </div>
      {(showActions || onDelete) && <div className="flex flex-wrap items-center gap-3">
        {showActions && actions.buttons}
        {onDelete && <ConfirmDeleteButton variant="text" label="Eliminar versión"
          title="¿Eliminar esta versión?"
          content={<>
            <p className="m-0">Versión del {formatDate(version.createdAt)}.</p>
            <p className="m-0 mt-2">No se puede deshacer y no devuelve la consulta de IA usada.</p>
          </>}
          successMessage="Versión eliminada." errorMessage="No pudimos eliminar la versión."
          onConfirm={() => onDelete(version)} />}
      </div>}
    </div>
    {showActions && actions.feedback}
    {pending && pending.length > 0 && <Typography.Paragraph className="text-qa-secondary">Módulos sin boceto en esta versión: {pending.join(', ')}</Typography.Paragraph>}
    <ol className="m-0 grid list-none grid-cols-1 gap-4 p-0 xl:grid-cols-2">
      {screens.map((screen: SketchScreen, index) => <li key={screen.id} className="min-w-0">
        <Card className="qa-wireframe-design-card" size="small" title={<span className="whitespace-normal break-words">{screen.title}</span>}
          extra={<Button className="!min-h-11" size="small" icon={<DownloadOutlined />}
            onClick={() => downloadSvg(nodes[index], `boceto-${String(index + 1).padStart(2, '0')}-${slugify(screen.title, 'pantalla')}.svg`)}>Descargar SVG</Button>}>
          <button type="button" aria-label={`Ampliar boceto: ${screen.title}`} onClick={() => onOpen(nodes[index], screen.title)}
            className="block w-full cursor-zoom-in rounded border border-qa-border bg-white p-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-qa-primary">
            <SketchSvgView node={nodes[index]} label={`Boceto de la pantalla ${screen.title}`} />
          </button>
        </Card>
      </li>)}
    </ol>
  </div>;
}

export function ProjectSketchWireframes(props: Props) {
  return <ProjectSketchWireframesContent key={props.projectId} {...props} />;
}

function ProjectSketchWireframesContent({ projectId, projectName, hasBrief, canGenerate, canDelete = false, collapsible }: Props) {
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
  // Se guarda junto a la configuración: el reintento repite también la misma librería.
  const attempt = useRef<{ requestId: string; designSystem: DesignSystem | null } | null>(null);
  // null = sin tocar: el valor se deriva de la versión más reciente.
  const [dsDraft, setDsDraft] = useState<DesignSystemDraft | null>(null);
  const [dsAttempted, setDsAttempted] = useState(false);

  const refresh = async () => {
    setLoading(true);
    try {
      const next = await loadSketches(projectId);
      if (!alive.current) return false;
      setVersions(next); setLoadError('');
      return true;
    } catch (cause) {
      if (alive.current) setLoadError(cause instanceof Error && cause.message ? cause.message : 'No pudimos cargar los bocetos.');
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
  // Con un reintento pendiente se muestra (y se repite) la configuración ya enviada.
  const dsEffective: DesignSystemDraft = needsRetry && attempt.current ? draftFromDesignSystem(attempt.current.designSystem) : dsDraft ?? draftFromDesignSystem(latest?.designSystem);
  const dsErrors = validateDesignSystemDraft(dsEffective);
  const dsHasErrors = hasDesignSystemErrors(dsErrors);
  const generate = async () => {
    if (gate.current || !canGenerate || !alive.current) return;
    if (!attempt.current) {
      if (dsHasErrors) { setDsAttempted(true); return; }
      attempt.current = { requestId: crypto.randomUUID(), designSystem: designSystemFromDraft(dsEffective) };
    }
    const { requestId: id, designSystem } = attempt.current;
    gate.current = true; setBusy(true); setError(''); setNeedsRetry(false);
    try {
      const created = await generateSketches(projectId, id, designSystem);
      attempt.current = null;
      if (!alive.current) return;
      setDsDraft(null); setDsAttempted(false);
      setVersions(current => [created, ...(current ?? []).filter(item => item.id !== created.id)].slice(0, 10));
    } catch (cause) {
      if (!alive.current) return;
      if (hadServerResponse(cause)) {
        attempt.current = null;
        setError(cause instanceof Error && cause.message ? cause.message : 'No se pudieron generar los bocetos.');
      } else {
        setNeedsRetry(true);
        setError('No recibimos respuesta del servidor. Es posible que la versión sí se haya guardado: revisa la lista o reintenta sin riesgo de duplicar.');
        void refresh();
      }
    } finally {
      gate.current = false;
      if (alive.current) setBusy(false);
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
  const latestActions = useVersionActions(latest?.spec.screens ?? [], projectName);
  const generateButton = <Button type="primary" className="!min-h-11" icon={<RobotOutlined />} loading={busy} disabled={disabled}
    onClick={latest ? (dsHasErrors ? () => setDsAttempted(true) : undefined) : () => void generate()}>{latest ? 'Regenerar bocetos' : 'Generar bocetos'}</Button>;

  const summary = collapsible && !open && latest
    ? `${latest.spec.screens.length} ${latest.spec.screens.length === 1 ? 'pantalla' : 'pantallas'}`
    : null;

  return <section aria-label="Bocetos de pantallas" className={`min-w-0 ${collapsible ? '' : 'mt-6'}`.trim()}>
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
      <div className={`flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1 ${collapsible ? 'flex-1' : ''}`.trim()}>
        <Typography.Title level={4} style={{ margin: 0 }}>Bocetos de pantallas</Typography.Title>
        {summary && <span className="text-sm text-qa-secondary">{summary}</span>}
      </div>
      {collapsible && <div className="order-2 shrink-0 sm:order-3"><SectionToggleButton title="Bocetos de pantallas" open={open} controlsId={bodyId} onToggle={collapsible.onToggle} /></div>}
      {open && (canGenerate || latest) && <div className={`flex flex-wrap items-center gap-3 ${collapsible ? 'order-3 w-full sm:order-2 sm:w-auto sm:justify-end' : ''}`.trim()}>
        {canGenerate && (latest ? <Popconfirm title="Se creará una versión nueva y contará como un uso de IA." okText="Regenerar" cancelText="Cancelar" onConfirm={() => void generate()} disabled={disabled || dsHasErrors}>{generateButton}</Popconfirm> : generateButton)}
        {canGenerate && noBrief && <span className="text-sm text-qa-secondary">Genera el brief del proyecto para habilitar esta acción.</span>}
        {latest && latestActions.buttons}
      </div>}
    </div>
    <div id={bodyId} hidden={!open} className="mt-3">
    {latest && latestActions.feedback}
    <Typography.Paragraph className="text-qa-secondary">Una pantalla por módulo, en marco de escritorio. Descarga el SVG y arrástralo a Figma para editarlo.</Typography.Paragraph>

    {canGenerate && versions && <DesignSystemFields value={dsEffective} onChange={setDsDraft} disabled={needsRetry || busy} errors={dsAttempted ? dsErrors : undefined} />}

    {busy && <Typography.Paragraph role="status" className="text-qa-secondary">Generando bocetos… puede tardar hasta dos minutos.</Typography.Paragraph>}
    {error && <Alert className="mb-3" type="warning" showIcon title={error}
      action={needsRetry && <Button className="!min-h-11" size="small" disabled={busy} onClick={() => void generate()}>Reintentar</Button>} />}
    {loadError && <Alert className="mb-3" type="error" showIcon title={loadError}
      action={<Button className="!min-h-11" size="small" icon={<ReloadOutlined />} disabled={loading} onClick={() => void refresh()}>Reintentar</Button>} />}

    {!versions ? (loading ? <Skeleton active title={false} paragraph={{ rows: 2 }} /> : null)
      : !latest ? <BugitoEmpty pose="pensando" description="Aún no has generado bocetos de pantallas." />
      : <>
        <VersionGallery key={latest.id} version={latest} projectName={projectName} onDelete={deleteVersion} onOpen={(node, title) => setPreview({ node, title })} />
        {older.length > 0 && <Collapse className="mt-4" items={[{
          key: 'history',
          label: `Versiones anteriores (${older.length})`,
          children: <Collapse accordion items={older.map(version => ({
            key: version.id,
            label: version.designSystem ? `${formatDate(version.createdAt)} · ${designSystemLabel(version.designSystem)}` : formatDate(version.createdAt),
            children: <VersionGallery showActions version={version} projectName={projectName} onDelete={deleteVersion} onOpen={(node, title) => setPreview({ node, title })} />,
          }))} />,
        }]} />}
      </>}
    </div>

    <Modal open={Boolean(preview)} onCancel={() => setPreview(null)} footer={null} destroyOnHidden width="min(1200px, 96vw)" title={preview?.title}>
      {preview && <SketchSvgView node={preview.node} label={`Boceto ampliado: ${preview.title}`} />}
    </Modal>
  </section>;
}

export default ProjectSketchWireframes;
