import { Alert, Button, Drawer, Modal, Popover, Spin } from 'antd';
import { DeleteOutlined, EditOutlined, InfoCircleOutlined, MenuFoldOutlined, MenuUnfoldOutlined, ReloadOutlined } from '@ant-design/icons';
import { lazy, Suspense, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { useWorkspaceAccess } from '../workspace/hooks/useWorkspaceAccess';
import { invalidateWorkspaceCache } from '../workspace/services/workspaceService';
import { BulkPasteCasesModal } from '../test-cases/components/BulkPasteCasesModal';
import type { TestCase } from '../../types';
import type { BatchResult } from '../test-cases/utils/saveBatch';
import { CanvasBoard } from './components/CanvasBoard';
import { arrangeCanvas, canManageCanvas, canvasColors, CanvasWriteGate, planCanvasArrange, undoCanvasArrange } from './hooks/canvasUiModel';
import type { CanvasArrangePlan } from './hooks/canvasUiModel';
import { canvasKey } from './utils/canvasState';
import { canvasNoteText, sanitizeCanvasNoteHtml } from './utils/noteHtml';
import { createCanvasCases, loadCanvas, saveCanvas, saveCanvasFunctionality, saveCanvasModule } from './services/canvasService';
import { resolveCanvasCaseEdit } from './caseEditContext';
import type { CanvasColor, CanvasData, CanvasFunctionalityInput, CanvasState } from './types';
import './components/canvas.css';
import './components/workspace.css';

const TestCaseManagement = lazy(() => import('../../components/TestCaseManagement'));
type Point = { x: number; y: number };
type Tool = 'module' | 'functionality' | 'note' | 'cases';
type RecordEditor = { kind: 'module' | 'functionality'; documentId?: string; parentId?: string; name: string; position?: Point; color: CanvasColor; fields?: CanvasFunctionalityInput };
type NoteEditor = { id?: string; html: string; anchorId?: string; position?: Point; color: CanvasColor };
const ignore = () => {};
const buildEnumOptions = (t: TFunction) => ({
  priority: [['critical', t('priority.critical')], ['high', t('priority.high')], ['medium', t('priority.medium')], ['low', t('priority.low')]],
  impactLevel: [['high', t('impact.high')], ['medium', t('impact.medium')], ['low', t('impact.low')]],
  probabilityLevel: [['high', t('probability.high')], ['medium', t('probability.medium')], ['low', t('probability.low')]],
  status: [['backlog', t('status.backlog')], ['in_progress', t('status.in_progress')], ['mvp', t('status.mvp')], ['post_mvp', t('status.post_mvp')], ['completed', t('status.completed')], ['failed', t('status.failed')]],
});

export default function CanvasWorkspace({ projectId }: { projectId: string }) {
  const { t } = useTranslation();
  const colors = Object.entries(canvasColors) as Array<[CanvasColor, { label: string; value: string }]>;
  const enumOptions = buildEnumOptions(t);
  const queryClient = useQueryClient();
  const access = useWorkspaceAccess();
  const queryKey = useMemo(() => ['canvas', projectId], [projectId]);
  const query = useQuery({ queryKey, queryFn: () => loadCanvas(projectId), retry: false, staleTime: 0, refetchOnWindowFocus: false });
  const data = query.data;
  const latest = useRef<CanvasData | undefined>(data); latest.current = data;
  const gate = useMemo(() => new CanvasWriteGate(), [projectId]);
  const assertWriteActive = useMemo(() => () => gate.assertActive(), [gate]);
  useEffect(() => { gate.active = true; return () => gate.dispose(); }, [gate]);
  useEffect(() => { if (query.isError) gate.blocked = true; }, [query.isError, gate]);
  const canEdit = !access.isError && !access.isArchivedProject && canManageCanvas(data?.context.organizationDocumentId, access.data?.memberships);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [toolboxCollapsed, setToolboxCollapsed] = useState(false);
  const toolboxId = useId();
  const [helpOpen, setHelpOpen] = useState(false);
  const helpId = useId();
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [zoom, setZoom] = useState(1);
  const [editor, setEditor] = useState<RecordEditor>();
  const [noteEditor, setNoteEditor] = useState<NoteEditor>();
  const [reader, setReader] = useState<string>();
  const [deleteNoteId, setDeleteNoteId] = useState<string>();
  const [targetKind, setTargetKind] = useState<'functionality' | 'cases'>();
  const [targetId, setTargetId] = useState('');
  const [bulkId, setBulkId] = useState<string>();
  const [colorKey, setColorKey] = useState<string>();
  const [arrangeOpen, setArrangeOpen] = useState(false);
  const [undoArrangePlan, setUndoArrangePlan] = useState<CanvasArrangePlan>();
  const [search, setSearch] = useSearchParams();
  const rootRef = useRef<HTMLElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  // Initialize only when this editor body mounts/changes note. Parent UI updates
  // (reference, link input, errors) must not replace the user's live DOM/selection.
  const attachNoteBody = useMemo(() => (element: HTMLDivElement | null) => {
    bodyRef.current = element;
    if (element) element.innerHTML = sanitizeCanvasNoteHtml(noteEditor?.html || '');
  }, [noteEditor?.id, noteEditor?.html]);
  const selection = useRef<Range | null>(null);
  // El aviso «Deshacer» dura unos segundos; al salir del Canvas el componente se desmonta y desaparece.
  useEffect(() => {
    if (!undoArrangePlan) return;
    const timer = setTimeout(() => setUndoArrangePlan(undefined), 12000);
    return () => clearTimeout(timer);
  }, [undoArrangePlan]);
  const [linkBox, setLinkBox] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [linkError, setLinkError] = useState('');
  const busy = pending || query.isFetching || query.isError || gate.blocked;
  const catalog = data?.catalog;
  const unassignedCases = catalog?.unassignedCases ?? [];
  const state = data?.snapshot.state;
  const targets = useMemo(() => catalog ? [
    ...catalog.modules.map(item => ({ key: canvasKey('module', item.documentId), name: t('workspace.canvas.target.module', { name: item.name }) })),
    ...catalog.functionalities.map(item => ({ key: canvasKey('functionality', item.documentId), name: t('workspace.canvas.target.functionality', { name: item.name }) })),
    ...catalog.cases.map(item => ({ key: canvasKey('case', item.documentId), name: t('workspace.canvas.target.case', { name: item.title }) })),
  ] : [], [catalog, t]);
  const targetExists = (key: string) => targets.some(item => item.key === key);

  function publish(next: CanvasData) {
    gate.assertActive(); latest.current = next; queryClient.setQueryData(queryKey, next);
  }
  async function fresh() { const next = await loadCanvas(projectId); publish(next); return next; }
  async function commitVisual(nextState: CanvasState) {
    gate.assertActive(); const current = latest.current;
    if (!current) throw new Error(t('workspace.canvas.not_loaded'));
    const snapshot = await saveCanvas(current.context.documentId, current.snapshot.revision, nextState, assertWriteActive);
    gate.assertActive(); publish({ ...latest.current!, snapshot });
  }
  async function runWrite<T,>(operation: () => Promise<T>): Promise<T> {
    if (!canEdit) throw new Error(t('workspace.canvas.no_permission'));
    setPending(true); setError(''); setNotice('');
    try { return await gate.run(operation); }
    catch (cause) {
      if (gate.active) {
        const status = (cause as { response?: { status?: number } })?.response?.status;
        const reason = status === 409 ? t('workspace.canvas.changed_elsewhere') : (cause instanceof Error ? cause.message : t('workspace.canvas.save_failed'));
        setError(`${reason}${gate.blocked ? t('workspace.canvas.reload_for_safety') : ''}`);
      }
      throw cause;
    } finally { if (gate.active) setPending(false); }
  }
  const writeVisual = (transform: (current: CanvasState) => CanvasState) => runWrite(() => commitVisual(transform(latest.current!.snapshot.state)));
  function clearEditors() { setHelpOpen(false); setEditor(undefined); setNoteEditor(undefined); setReader(undefined); setDeleteNoteId(undefined); setTargetKind(undefined); setBulkId(undefined); setColorKey(undefined); setLinkBox(false); setArrangeOpen(false); setUndoArrangePlan(undefined); }
  async function refresh() {
    if (gate.pending) return;
    clearEditors(); setError(''); setPending(true);
    try { await fresh(); gate.reset(); setNotice(t('workspace.canvas.refreshed')); }
    catch (cause) { gate.blocked = true; setError(cause instanceof Error ? cause.message : t('workspace.canvas.reload_failed')); }
    finally { if (gate.active) setPending(false); }
  }
  function askArrange() {
    if (!canEdit || busy || !catalog || !state) return;
    if (planCanvasArrange(catalog, state, heights()).changed === 0) { setUndoArrangePlan(undefined); setNotice(t('workspace.canvas.already_sorted')); return; }
    setNotice(''); setArrangeOpen(true);
  }
  async function confirmArrange() {
    if (!catalog || busy || !canEdit) return;
    setArrangeOpen(false);
    let applied: CanvasArrangePlan | undefined;
    await writeVisual(current => { applied = planCanvasArrange(catalog, current, heights()); return { ...current, nodes: applied.nodes }; })
      .then(() => { if (gate.active && applied && applied.changed > 0) setUndoArrangePlan(applied); }).catch(ignore);
  }
  async function undoArrange() {
    const plan = undoArrangePlan;
    if (!plan || busy || !canEdit) return;
    setUndoArrangePlan(undefined);
    await writeVisual(current => undoCanvasArrange(current, plan))
      .then(() => { if (gate.active) setNotice(t('workspace.canvas.positions_restored')); }).catch(ignore);
  }
  function heights() {
    const result: Record<string, number> = {};
    rootRef.current?.querySelectorAll<HTMLElement>('.canvas-node[data-node]').forEach(el => { result[el.dataset.node!] = el.offsetHeight; });
    return result;
  }
  function focusCard(key: string) {
    requestAnimationFrame(() => {
      if (!gate.active) return;
      const el = Array.from(rootRef.current?.querySelectorAll<HTMLElement>('[data-node]') || []).find(item => item.dataset.node === key);
      el?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); el?.focus({ preventScroll: true });
    });
  }
  async function recordVisual(kind: 'module' | 'functionality', id: string, creation: RecordEditor) {
    const current = await fresh(); gate.assertActive();
    const key = canvasKey(kind, id);
    const fallback = arrangeCanvas(current.catalog, current.snapshot.state, heights())[key] || { x: 40, y: 50 };
    try { await commitVisual({ ...current.snapshot.state, nodes: { ...current.snapshot.state.nodes, [key]: { ...fallback, ...creation.position, color: creation.color } } }); }
    catch (cause) { setNotice(t('workspace.canvas.record_saved_not_laid_out')); throw cause; }
    focusCard(key);
  }
  async function saveRecord(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!editor || busy || !canEdit) return;
    const input = new FormData(event.currentTarget); const name = String(input.get('name') || '').trim();
    if (!name) { setError(t('workspace.canvas.enter_name')); return; }
    const draft = editor;
    await runWrite(async () => {
      const current = latest.current!;
      if (draft.kind === 'module') {
        const saved = await saveCanvasModule(current.context.documentId, { documentId: draft.documentId, name }, assertWriteActive);
        gate.assertActive(); setEditor(undefined);
        if (!draft.documentId) await recordVisual('module', saved.documentId, draft); else await fresh();
      } else {
        const fields: CanvasFunctionalityInput = { name, ...(draft.documentId ? { documentId: draft.documentId } : {}), moduleDocumentId: draft.parentId ?? null };
        for (const field of ['sprintDocumentId', 'deliveryDate', 'priority', 'impactLevel', 'probabilityLevel', 'status'] as const) {
          (fields as Record<string, unknown>)[field] = String(input.get(field) || '') || null;
        }
        const saved = await saveCanvasFunctionality(current.context.documentId, fields, assertWriteActive);
        gate.assertActive(); setEditor(undefined);
        if (!draft.documentId) await recordVisual('functionality', saved.documentId, draft); else await fresh();
      }
      invalidateWorkspaceCache();
      await Promise.allSettled(['functionalities', 'modules', 'workspace'].map(key => queryClient.invalidateQueries({ queryKey: [key] })));
      if (gate.active) setNotice(t('workspace.canvas.record_saved'));
    }).catch(ignore);
  }
  function openRecord(kind: 'module' | 'functionality', documentId?: string, parentId?: string, position?: Point) {
    if (!canEdit || busy || !catalog || !state) return;
    setError('');
    const item = kind === 'module' ? catalog.modules.find(m => m.documentId === documentId) : catalog.functionalities.find(f => f.documentId === documentId);
    if (documentId && !item) return;
    const func = kind === 'functionality' ? catalog.functionalities.find(f => f.documentId === documentId) : undefined;
    const parent = func?.moduleDocumentId ?? parentId;
    if (kind === 'functionality' && !documentId && !catalog.modules.some(m => m.documentId === parent)) return;
    setEditor({ kind, documentId, parentId: parent || undefined, name: item?.name || '', fields: func, position, color: state.newElementColor });
  }
  function openNote(id?: string, anchorId?: string, position?: Point) {
    if (!canEdit || busy || !state || (anchorId && !targetExists(anchorId))) return;
    const note = id ? state.notes.find(item => item.id === id) : undefined;
    if (id && !note) return;
    setReader(undefined); setError(''); setLinkBox(false); setLinkError(''); selection.current = null;
    setNoteEditor({ id, html: note?.html || '', anchorId: note?.anchorId || anchorId, position, color: state.newElementColor });
  }
  function openNotes(anchorId: string) {
    if (!state || !targetExists(anchorId)) return;
    if (state.notes.some(note => note.anchorId === anchorId)) setReader(anchorId);
    else if (canEdit) openNote(undefined, anchorId);
  }
  async function saveNote() {
    if (!noteEditor || !bodyRef.current || busy || !canEdit) return;
    const html = sanitizeCanvasNoteHtml(bodyRef.current.innerHTML);
    if (!canvasNoteText(html).trim()) { setError(t('workspace.canvas.note_empty')); return; }
    if (html.length > 20000) { setError(t('workspace.canvas.note_too_long')); return; }
    if (noteEditor.anchorId && !targetExists(noteEditor.anchorId)) { setError(t('workspace.canvas.anchor_gone')); return; }
    const draft = noteEditor, id = draft.id || crypto.randomUUID(); const key = canvasKey('note', id);
    await writeVisual(current => {
      if (draft.id && !current.notes.some(note => note.id === draft.id)) throw new Error(t('workspace.canvas.note_gone'));
      const note = { id, html, ...(draft.anchorId ? { anchorId: draft.anchorId } : {}) };
      const nodes = { ...current.nodes };
      if (!nodes[key]) {
        const bottom = Math.max(50, ...current.notes.filter(n => !n.anchorId).map(n => {
          const pos = current.nodes[canvasKey('note', n.id)]; return (pos?.y ?? 50) + Math.max(220, heights()[canvasKey('note', n.id)] || 220) + 28;
        }));
        nodes[key] = { x: draft.position?.x ?? 780, y: draft.position?.y ?? bottom, color: draft.color };
      }
      return { ...current, nodes, notes: draft.id ? current.notes.map(n => n.id === id ? note : n) : [...current.notes, note] };
    }).then(() => { if (!gate.active) return; setNoteEditor(undefined); setNotice(t('workspace.canvas.note_saved')); if (!draft.anchorId) focusCard(key); }).catch(ignore);
  }
  function rememberSelection() {
    const value = window.getSelection();
    if (value?.rangeCount && bodyRef.current?.contains(value.anchorNode) && bodyRef.current.contains(value.focusNode)) selection.current = value.getRangeAt(0).cloneRange();
  }
  function restoreSelection() {
    bodyRef.current?.focus();
    if (selection.current && bodyRef.current?.contains(selection.current.commonAncestorContainer)) { const value = window.getSelection(); value?.removeAllRanges(); value?.addRange(selection.current); }
  }
  function format(command: string) { restoreSelection(); document.execCommand(command); rememberSelection(); }
  function insertLink() {
    let url: URL; try { url = new URL(linkUrl); if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw new Error(); }
    catch { setLinkError(t('workspace.canvas.link_invalid')); return; }
    restoreSelection();
    if (window.getSelection()?.isCollapsed) document.execCommand('insertText', false, url.href);
    else document.execCommand('createLink', false, url.href);
    setLinkBox(false); setLinkUrl(''); setLinkError(''); rememberSelection();
  }
  async function confirmDeleteNote() {
    if (!deleteNoteId || busy) return;
    const id = deleteNoteId;
    await writeVisual(current => {
      if (!current.notes.some(note => note.id === id)) throw new Error(t('workspace.canvas.note_changed'));
      const nodes = { ...current.nodes }; delete nodes[canvasKey('note', id)];
      return { ...current, nodes, notes: current.notes.filter(note => note.id !== id) };
    }).then(() => { if (!gate.active) return; setDeleteNoteId(undefined); if (reader && !latest.current!.snapshot.state.notes.some(n => n.anchorId === reader)) setReader(undefined); setNotice(t('workspace.canvas.note_deleted')); }).catch(ignore);
  }
  function startTool(kind: Tool) {
    if (!canEdit || busy) return;
    if (kind === 'module') openRecord('module');
    else if (kind === 'note') openNote();
    else { setTargetKind(kind); setTargetId(''); }
  }
  function dropTool(kind: Tool, anchorId: string | undefined, x: number, y: number, sourceProjectId: string) {
    if (sourceProjectId !== projectId || !canEdit || busy || !catalog) return;
    const point = { x: Math.max(0, Math.min(100000, x)), y: Math.max(0, Math.min(100000, y)) };
    if (kind === 'module' && !anchorId) openRecord('module', undefined, undefined, point);
    if (kind === 'functionality' && catalog.modules.some(m => canvasKey('module', m.documentId) === anchorId)) openRecord('functionality', undefined, anchorId!.slice(7), point);
    if (kind === 'cases') { const parent = catalog.functionalities.find(f => canvasKey('functionality', f.documentId) === anchorId); if (parent) setBulkId(parent.documentId); }
    if (kind === 'note' && (!anchorId || targetExists(anchorId))) openNote(undefined, anchorId, anchorId ? undefined : point);
  }
  async function saveBulk(cases: TestCase[], onProgress: (count: number) => void): Promise<BatchResult> {
    if (!bulkId) throw new Error(t('workspace.canvas.select_functionality_error'));
    return runWrite(async () => {
      const result = await createCanvasCases(latest.current!.context.documentId, bulkId, cases, onProgress, assertWriteActive);
      gate.assertActive();
      if (result.failed?.ambiguous) gate.blocked = true;
      try { await fresh(); } catch { gate.blocked = true; setError(t('workspace.canvas.reload_result_failed')); }
      invalidateWorkspaceCache();
      await Promise.allSettled(['test-cases', 'functionalities', 'workspace'].map(key => queryClient.invalidateQueries({ queryKey: [key] })));
      return result;
    });
  }
  const ErrorNotice = () => {
    const message = error || (query.isError || gate.blocked ? t('workspace.canvas.update_failed') : '');
    return message ? <Alert type="error" showIcon title={message} /> : null;
  };
  if (query.isPending) return <section className="canvas-screen"><h1>Canvas</h1><Spin description={t('workspace.canvas.loading')}><div style={{ height: 120 }} /></Spin></section>;
  if (!data || !catalog || !state) return <section className="canvas-screen"><h1>Canvas</h1><Alert type="error" showIcon title={t('workspace.canvas.load_failed')} description={t('workspace.canvas.load_failed_detail')} /><Button onClick={() => void refresh()}>{t('workspace.canvas.reload')}</Button><ErrorNotice /></section>;
  const selectedColor = colorKey ? state.nodes[colorKey]?.color || 'default' : 'default';
  const colorName = targets.find(t => t.key === colorKey)?.name || t('workspace.canvas.note_fallback');
  const currentPosition = colorKey ? state.nodes[colorKey] || arrangeCanvas(catalog, state, heights())[colorKey] || { x: 0, y: 0 } : { x: 0, y: 0 };
  const bulkParent = catalog.functionalities.find(item => item.documentId === bulkId);
  const caseId = search.get('case'), caseCode = search.get('functionality');
  const caseContext = caseId && caseCode ? resolveCanvasCaseEdit(catalog, projectId, caseCode, caseId) : null;
  const returnToCanvas = () => { setSearch({}); void refresh(); };
  if (caseId) return <section className="canvas-screen canvas-case-page"><Button onClick={returnToCanvas}>{t('workspace.canvas.back_to_canvas')}</Button>{caseContext ? <Suspense fallback={<Spin />}><TestCaseManagement key={`${projectId}:${caseContext.functionality.documentId}:${caseId}`} projectId={projectId} functionalityId={caseContext.functionality.code} functionalityDocumentId={caseContext.functionality.documentId} organizationDocumentId={data.context.organizationDocumentId} functionalityName={caseContext.functionality.name} moduleName={caseContext.moduleName} initialCaseId={caseId} readOnly={!canEdit || busy} assertWriteActive={assertWriteActive} onClose={returnToCanvas} /></Suspense> : <Alert type="error" title={t('workspace.canvas.case_not_in_canvas')} />}</section>;
  return <section className="canvas-screen" ref={rootRef} aria-label={t('workspace.canvas.aria_canvas')}>
    <header className="canvas-screen-heading"><div className="canvas-heading-title"><h1>Canvas</h1><div className="canvas-summary">{t('workspace.canvas.summary', { modules: catalog.modules.length, functionalities: catalog.functionalities.length, cases: catalog.cases.length + unassignedCases.length })}</div></div><div className="canvas-toolbar"><Button icon={<ReloadOutlined aria-hidden />} disabled={pending} onClick={() => void refresh()}>{t('workspace.canvas.reload')}</Button><Button disabled={!canEdit || busy} onClick={askArrange}>{t('workspace.canvas.arrange')}</Button>{canEdit && <Button type="primary" disabled={busy} onClick={() => openRecord('module')}>{t('workspace.canvas.add_module')}</Button>}</div></header>
    {unassignedCases.length > 0 && <section role="region" aria-label={t('workspace.canvas.unassigned.region')} className="mb-4 min-w-0" style={{ overflowWrap: 'anywhere' }}>
      <Alert type="warning" showIcon title={t('workspace.canvas.unassigned.title')} description={t('workspace.canvas.unassigned.description')} />
      <details className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm">
        <summary className="cursor-pointer font-medium">{t('workspace.canvas.unassigned.summary', { count: unassignedCases.length })}</summary>
        <ul className="mt-2 max-h-48 list-inside list-disc overflow-y-auto">{unassignedCases.map(item => <li key={item.documentId}>{item.title}</li>)}</ul>
      </details>
    </section>}
    <div aria-live="polite"><ErrorNotice />{undoArrangePlan && <Alert type="success" showIcon title={t('workspace.canvas.sorted')} action={<Button size="small" disabled={busy} onClick={() => void undoArrange()}>{t('workspace.canvas.undo')}</Button>} />}{notice && <p className="canvas-feedback" role="status">{notice}</p>}{!canEdit && <p className="canvas-feedback">{t('workspace.canvas.read_only')}</p>}</div>
    <div className="canvas-workspace">
      {canEdit && <aside className="canvas-toolbox" data-collapsed={toolboxCollapsed || undefined} aria-label={t('workspace.canvas.toolbox.aria')}><div className="canvas-toolbox-heading flex items-center justify-between gap-1"><h2 hidden={toolboxCollapsed}>{t('workspace.canvas.toolbox.heading')}</h2>{!toolboxCollapsed && <Popover placement="bottom" trigger="click" open={helpOpen} onOpenChange={setHelpOpen} destroyOnHidden title={t('workspace.canvas.toolbox.info_title')} content={<div id={helpId} role="region" aria-label={t('workspace.canvas.toolbox.help_aria')} className="space-y-2 text-xs" style={{ maxWidth: 'min(260px, calc(100vw - 48px))' }} onKeyDown={event => { if (event.key === 'Escape') setHelpOpen(false); }}><p>{t('workspace.canvas.toolbox.help_new_only')}</p><p>{t('workspace.canvas.toolbox.help_hierarchy')}</p><p>{t('workspace.canvas.toolbox.help_connections')}</p><Button size="small" aria-label={t('workspace.canvas.toolbox.close_info')} onClick={() => setHelpOpen(false)}>{t('workspace.canvas.toolbox.close')}</Button></div>}><Button type="text" shape="circle" icon={<InfoCircleOutlined aria-hidden />} aria-label={t('workspace.canvas.toolbox.info_title')} aria-expanded={helpOpen} aria-controls={helpOpen ? helpId : undefined} style={{ width: 36, height: 36, flexShrink: 0 }} onKeyDown={event => { if (event.key === 'Escape') setHelpOpen(false); }} /></Popover>}<Button type="text" className="canvas-toolbox-toggle" icon={toolboxCollapsed ? <MenuUnfoldOutlined aria-hidden /> : <MenuFoldOutlined aria-hidden />} aria-label={toolboxCollapsed ? t('workspace.canvas.toolbox.expand') : t('workspace.canvas.toolbox.collapse')} title={toolboxCollapsed ? t('workspace.canvas.toolbox.expand') : t('workspace.canvas.toolbox.collapse')} aria-expanded={!toolboxCollapsed} aria-controls={toolboxId} style={{ width: 36, height: 36, flexShrink: 0 }} onClick={() => { setHelpOpen(false); setToolboxCollapsed(value => !value); }} /></div><div id={toolboxId} className="canvas-toolbox-body" hidden={toolboxCollapsed}><p>{t('workspace.canvas.toolbox.hint')}</p><div className="canvas-tool-buttons">{(['module', 'functionality', 'note', 'cases'] as Tool[]).map((kind, index) => <button key={kind} type="button" disabled={busy} draggable={!busy} onClick={() => startTool(kind)} onDragStart={event => { if (busy) { event.preventDefault(); return; } event.dataTransfer.setData('application/x-qa-canvas', JSON.stringify({ projectId, kind })); event.dataTransfer.effectAllowed = 'copy'; }}>{[t('workspace.canvas.tool.module'), t('workspace.canvas.tool.functionality'), t('workspace.canvas.tool.note'), t('workspace.canvas.tool.cases')][index]}</button>)}</div><h3>{t('workspace.canvas.toolbox.new_color')}</h3><div role="radiogroup" aria-label={t('workspace.canvas.toolbox.new_color')} className="canvas-new-colors">{colors.map(([key, value]) => <button role="radio" aria-checked={state.newElementColor === key} aria-label={value.label} title={value.label} disabled={busy} key={key} style={{ background: value.value }} onClick={() => void writeVisual(current => ({ ...current, newElementColor: key })).catch(ignore)}><span aria-hidden="true">{state.newElementColor === key ? '✓' : ''}</span></button>)}</div><p>{canvasColors[state.newElementColor].label}</p></div></aside>}
      <div className="canvas-board-stage"><CanvasBoard projectId={projectId} catalog={catalog} state={state} canEdit={canEdit} busy={busy} zoom={zoom} expanded={expanded} onToggle={id => setExpanded(current => ({ ...current, [id]: !current[id] }))} onEditCase={(code, id) => setSearch({ case: id, functionality: code })} onNotes={openNotes} onEditModule={id => openRecord('module', id)} onEditFunctionality={id => openRecord('functionality', id)} onCreateFunctionality={id => openRecord('functionality', undefined, id)} onAddCases={id => { if (canEdit && !busy) setBulkId(id); }} onEditNote={id => openNote(id)} onDeleteNote={id => { if (canEdit && !busy) setDeleteNoteId(id); }} onColor={key => { if (canEdit && !busy) setColorKey(key); }} onMove={(key, x, y) => { if (canEdit && !busy) void writeVisual(current => ({ ...current, nodes: { ...current.nodes, [key]: { ...current.nodes[key], x, y } } })).catch(ignore); }} onDropTool={dropTool} /><div className="canvas-zoom" role="group" aria-label={t('workspace.canvas.zoom.group')}><button aria-label={t('workspace.canvas.zoom.out')} disabled={zoom <= .5} onClick={() => setZoom(value => Math.max(.5, Number((value - .1).toFixed(1))))}>−</button><output>{Math.round(zoom * 100)}%</output><button aria-label={t('workspace.canvas.zoom.in')} disabled={zoom >= 1.5} onClick={() => setZoom(value => Math.min(1.5, Number((value + .1).toFixed(1))))}>+</button><button onClick={() => setZoom(1)}>100%</button></div></div>
    </div>
    <Drawer open={!!editor} title={editor?.documentId ? (editor.kind === 'module' ? t('workspace.canvas.drawer.edit_module') : t('workspace.canvas.drawer.edit_functionality')) : editor?.kind === 'module' ? t('workspace.canvas.drawer.new_module') : t('workspace.canvas.drawer.new_functionality')} onClose={() => { if (!pending) setEditor(undefined); }} mask={{ closable: !pending }} keyboard={!pending} size={460} destroyOnHidden>
      {editor && <form className="canvas-form" onSubmit={event => void saveRecord(event)} key={`${editor.kind}:${editor.documentId || 'new'}`}><p>{t('workspace.canvas.project_prefix')} <strong>{projectId}</strong></p><p>{t('workspace.canvas.drawer.real_record')}</p><ErrorNotice /><label>{t('workspace.canvas.drawer.name')}<input name="name" required maxLength={160} defaultValue={editor.name} autoFocus disabled={busy} /></label>{editor.kind === 'functionality' && <><p>{t('workspace.canvas.drawer.module_line', { name: catalog.modules.find(item => item.documentId === editor.parentId)?.name || t('workspace.canvas.drawer.no_module') })}</p><section className="canvas-optional"><p>{t('workspace.canvas.drawer.optional_hint')}</p><label>{t('workspace.canvas.drawer.sprint')}<select name="sprintDocumentId" defaultValue={editor.fields?.sprintDocumentId || ''} disabled={busy}><option value="">{t('workspace.canvas.drawer.unassigned')}</option>{catalog.sprints.map(item => <option value={item.documentId} key={item.documentId}>{item.name}</option>)}</select></label><label>{t('workspace.canvas.drawer.delivery_date')}<input name="deliveryDate" type="date" defaultValue={editor.fields?.deliveryDate || ''} disabled={busy} /></label>{(['priority', 'impactLevel', 'probabilityLevel', 'status'] as const).map((field, i) => <label key={field}>{t('workspace.canvas.drawer.optional_field', { field: [t('workspace.canvas.drawer.field.priority'), t('workspace.canvas.drawer.field.impact'), t('workspace.canvas.drawer.field.probability'), t('workspace.canvas.drawer.field.status')][i] })}<select name={field} aria-label={t('workspace.canvas.drawer.optional_field', { field: [t('workspace.canvas.drawer.field.priority'), t('workspace.canvas.drawer.field.impact'), t('workspace.canvas.drawer.field.probability'), t('workspace.canvas.drawer.field.status')][i] })} defaultValue={editor.fields?.[field] || ''} disabled={busy}><option value="">{t('workspace.canvas.drawer.undefined')}</option>{enumOptions[field].map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>)}</section></>}<div className="canvas-form-actions"><Button disabled={pending} onClick={() => setEditor(undefined)}>{t('common.cancel')}</Button><Button type="primary" htmlType="submit" loading={pending} disabled={busy}>{editor.documentId ? t('workspace.canvas.drawer.save_changes') : t('workspace.canvas.drawer.create_record')}</Button></div></form>}
    </Drawer>
    <Modal open={!!noteEditor} title={noteEditor?.id ? t('workspace.canvas.note.edit') : t('workspace.canvas.note.new')} onCancel={() => { if (!pending) setNoteEditor(undefined); }} footer={null} destroyOnHidden mask={{ closable: !pending }} keyboard={!pending} width={540}>
      {noteEditor && <div className="canvas-form"><p>{t('workspace.canvas.project_prefix')} <strong>{projectId}</strong></p><ErrorNotice /><label>{t('workspace.canvas.note.related')}<select value={noteEditor.anchorId || ''} disabled={busy} onChange={event => setNoteEditor({ ...noteEditor, anchorId: event.target.value || undefined })}><option value="">{t('workspace.canvas.note.free')}</option>{targets.map(item => <option key={item.key} value={item.key}>{item.name}</option>)}</select></label><label id="canvas-note-body-label">{t('workspace.canvas.note.content')}</label><div className="canvas-note-tools" role="toolbar" aria-label={t('workspace.canvas.note.format')}><button disabled={busy} onMouseDown={event => event.preventDefault()} onClick={() => format('bold')} aria-label={t('workspace.canvas.note.bold')}><strong>B</strong></button><button disabled={busy} onMouseDown={event => event.preventDefault()} onClick={() => format('insertUnorderedList')}>{t('workspace.canvas.note.list')}</button><button disabled={busy} onMouseDown={event => event.preventDefault()} onClick={() => { rememberSelection(); setLinkBox(true); }}>{t('workspace.canvas.note.link')}</button></div><div key={noteEditor.id || 'new-note'} ref={attachNoteBody} role="textbox" aria-labelledby="canvas-note-body-label" aria-multiline="true" contentEditable={!busy} suppressContentEditableWarning className="canvas-note-editor" onMouseUp={rememberSelection} onKeyUp={rememberSelection} onInput={rememberSelection} onPaste={event => { event.preventDefault(); document.execCommand('insertText', false, event.clipboardData.getData('text/plain')); rememberSelection(); }} onDrop={event => { event.preventDefault(); event.stopPropagation(); }} />{linkBox && <div><label>{t('workspace.canvas.note.link_url')}<input type="url" value={linkUrl} aria-invalid={linkError ? true : undefined} onChange={event => { setLinkUrl(event.target.value); setLinkError(''); }} /></label>{linkError && <Alert type="error" showIcon title={linkError} />}<Button onClick={insertLink}>{t('workspace.canvas.note.insert_link')}</Button></div>}<p>{t('workspace.canvas.note.rules')}</p><div className="canvas-form-actions"><Button disabled={pending} onClick={() => setNoteEditor(undefined)}>{t('common.cancel')}</Button><Button type="primary" disabled={busy} loading={pending} onClick={() => void saveNote()}>{t('workspace.canvas.note.save')}</Button></div></div>}
    </Modal>
    <Modal open={!!reader} title={t('workspace.canvas.reader.title')} onCancel={() => setReader(undefined)} footer={<Button onClick={() => setReader(undefined)}>{t('workspace.canvas.toolbox.close')}</Button>} destroyOnHidden width={540}>
      <p>{targets.find(item => item.key === reader)?.name}<br />{t('workspace.canvas.project_prefix')} <strong>{projectId}</strong></p><ErrorNotice />{state.notes.filter(note => note.anchorId === reader).map(note => <section className="canvas-attached-note" key={note.id}><header style={{ background: canvasColors[state.nodes[canvasKey('note', note.id)]?.color || 'default'].value }}>{t('workspace.canvas.reader.note_header')}</header><div className="canvas-attached-note-body" dangerouslySetInnerHTML={{ __html: sanitizeCanvasNoteHtml(note.html) }} />{canEdit && <div className="canvas-attached-note-actions"><Button type="text" icon={<EditOutlined aria-hidden />} aria-label={t('workspace.canvas.reader.edit_note')} title={t('workspace.canvas.reader.edit_note')} disabled={busy} onClick={() => openNote(note.id)} /><Button type="text" danger icon={<DeleteOutlined aria-hidden />} aria-label={t('workspace.canvas.reader.delete_note')} title={t('workspace.canvas.reader.delete_note')} disabled={busy} onClick={() => setDeleteNoteId(note.id)} /></div>}</section>)}{canEdit && <Button type="primary" disabled={busy} onClick={() => openNote(undefined, reader)}>{t('workspace.canvas.reader.add_another')}</Button>}
    </Modal>
    <Modal open={arrangeOpen} title={t('workspace.canvas.arrange_modal.title')} onCancel={() => { if (!pending) setArrangeOpen(false); }} mask={{ closable: !pending }} keyboard={!pending} destroyOnHidden footer={null} width={450}>
      <p>{t('workspace.canvas.arrange_modal.body')}</p><div className="canvas-form-actions"><Button autoFocus disabled={pending} onClick={() => setArrangeOpen(false)}>{t('common.cancel')}</Button><Button type="primary" disabled={busy} loading={pending} onClick={() => void confirmArrange()}>{t('workspace.canvas.arrange_modal.confirm')}</Button></div>
    </Modal>
    <Modal open={!!deleteNoteId} title={t('workspace.canvas.delete_note.title')} onCancel={() => { if (!pending) setDeleteNoteId(undefined); }} mask={{ closable: !pending }} keyboard={!pending} destroyOnHidden footer={null} width={450}>
      <p>{t('workspace.canvas.project_prefix')} <strong>{projectId}</strong></p><blockquote className="canvas-note-preview">{canvasNoteText(state.notes.find(note => note.id === deleteNoteId)?.html || '').slice(0, 180)}</blockquote><p>{t('workspace.canvas.delete_note.body')}</p><ErrorNotice /><div className="canvas-form-actions"><Button autoFocus disabled={pending} onClick={() => setDeleteNoteId(undefined)}>{t('common.cancel')}</Button><Button type="primary" danger disabled={busy} loading={pending} onClick={() => void confirmDeleteNote()}>{t('workspace.canvas.reader.delete_note')}</Button></div>
    </Modal>
    <Modal open={!!targetKind} title={targetKind === 'cases' ? t('workspace.canvas.target.select_functionality') : t('workspace.canvas.target.select_module')} onCancel={() => setTargetKind(undefined)} footer={null} destroyOnHidden>
      <form className="canvas-form" onSubmit={event => { event.preventDefault(); if (!targetId || busy || !canEdit) return; if (targetKind === 'functionality' && catalog.modules.some(m => m.documentId === targetId)) openRecord('functionality', undefined, targetId); if (targetKind === 'cases' && catalog.functionalities.some(f => f.documentId === targetId)) setBulkId(targetId); setTargetKind(undefined); }}><p>{t('workspace.canvas.target.explicit')}</p><label>{targetKind === 'cases' ? t('workspace.canvas.tool.functionality') : t('workspace.canvas.tool.module')}<select value={targetId} required onChange={event => setTargetId(event.target.value)}><option value="">{t('workspace.canvas.target.choose')}</option>{(targetKind === 'cases' ? catalog.functionalities : catalog.modules).map(item => <option key={item.documentId} value={item.documentId}>{item.name}</option>)}</select></label><div className="canvas-form-actions"><Button onClick={() => setTargetKind(undefined)}>{t('common.cancel')}</Button><Button type="primary" htmlType="submit" disabled={!targetId || busy}>{t('workspace.canvas.target.continue')}</Button></div></form>
    </Modal>
    <Modal open={!!colorKey} title={t('workspace.canvas.color.title')} onCancel={() => setColorKey(undefined)} footer={<Button onClick={() => setColorKey(undefined)}>{t('workspace.canvas.toolbox.close')}</Button>} destroyOnHidden width={440}>
      <p>{colorName}</p><ErrorNotice /><div role="radiogroup" aria-label={t('workspace.canvas.color.palette')} className="canvas-color-options">{colors.map(([key, value]) => <button role="radio" key={key} aria-checked={selectedColor === key} disabled={busy} onClick={() => void writeVisual(current => ({ ...current, nodes: { ...current.nodes, [colorKey!]: { ...currentPosition, ...current.nodes[colorKey!], color: key } } })).catch(ignore)}><span style={{ background: value.value }} aria-hidden="true">{selectedColor === key ? '✓' : ''}</span>{value.label}</button>)}</div><p>{t('workspace.canvas.color.selected', { name: canvasColors[selectedColor].label })}</p>{colorKey?.startsWith('module:') && <Button disabled={busy} onClick={() => void writeVisual(current => { const nodes = { ...current.nodes }; const fallback = arrangeCanvas(catalog, current, heights()); catalog.functionalities.filter(item => item.moduleDocumentId === colorKey.slice(7)).forEach(item => { const key = canvasKey('functionality', item.documentId); nodes[key] = { ...fallback[key], ...nodes[key], color: selectedColor }; }); return { ...current, nodes }; }).catch(ignore)}>{t('workspace.canvas.color.apply_children')}</Button>}<form className="canvas-form" key={colorKey} onSubmit={event => { event.preventDefault(); const form = new FormData(event.currentTarget); const x = Number(form.get('x')), y = Number(form.get('y')); if (!Number.isFinite(x) || !Number.isFinite(y) || busy) return; void writeVisual(current => ({ ...current, nodes: { ...current.nodes, [colorKey!]: { ...currentPosition, ...current.nodes[colorKey!], x, y } } })).catch(ignore); }}><h3>{t('workspace.canvas.color.position')}</h3><p>{t('workspace.canvas.color.position_hint')}</p><div className="canvas-position"><label>X<input name="x" type="number" min="0" max="100000" required defaultValue={currentPosition.x} disabled={busy} /></label><label>Y<input name="y" type="number" min="0" max="100000" required defaultValue={currentPosition.y} disabled={busy} /></label></div><Button htmlType="submit" disabled={busy}>{t('workspace.canvas.color.move')}</Button></form>
    </Modal>
    {bulkParent && <BulkPasteCasesModal projectId={projectId} functionalityId={bulkParent.code} functionalityName={bulkParent.name} existingCases={catalog.cases.filter(item => item.functionalityDocumentId === bulkId).map(item => item.testCase)} onSave={saveBulk} onClose={() => setBulkId(undefined)} />}
  </section>;
}
