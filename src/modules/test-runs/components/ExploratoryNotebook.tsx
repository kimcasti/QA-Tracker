import { useEffect, useRef, useState } from 'react';
import { MessageSquare, Bug, Check, Lightbulb, CircleHelp, Plus } from 'lucide-react';
import { JiraIssueButton } from '../../jira/components/JiraIssueButton';
import EvidenceRichEditor from '../../../components/EvidenceRichEditor';
import { hasMeaningfulEvidenceContent, stripHtmlToText } from '../../../utils/evidenceRichText';
import type { Functionality, TestRun } from '../../../types';
import type { ExploratoryNote, ExploratoryNoteType, ExploratoryNotebookData } from '../types/exploratory';
import { emptyNotebook, newNote, noteIsDirty, NOTE_TYPES, saveNote, notebookCounts, notebookSummary, splitByNotes, GENERAL_TEMPLATE, safeReferenceUrl, prepareExploratoryIssue } from './exploratoryNotebookModel';
import './ExploratoryNotebook.css';

export interface ExploratoryNotebookProps {
  run: TestRun;
  functionalities: Functionality[];
  canEdit: boolean;
  onSave: (data: ExploratoryNotebookData) => Promise<ExploratoryNotebookData>;
  onReload: () => Promise<void>;
  onDirtyChange?: (dirty: boolean) => void;
}
const ICONS = { 'Observación': MessageSquare, Bug, Correcto: Check, Mejora: Lightbulb, Pregunta: CircleHelp };
const noteTypes = Object.keys(NOTE_TYPES) as ExploratoryNoteType[];
const makeNote = (functionalityId: string) => newNote(functionalityId, crypto.randomUUID(), new Date().toISOString());

export function ExploratoryNotebook(props: ExploratoryNotebookProps) {
  return <Notebook key={props.run.id} {...props} />;
}
export default ExploratoryNotebook;

function Notebook({ run, functionalities, canEdit, onSave, onReload, onDirtyChange }: ExploratoryNotebookProps) {
  const [data, setData] = useState<ExploratoryNotebookData>(() => run.exploratoryNotebook || emptyNotebook());
  const [lastFunctionality, setLastFunctionality] = useState(functionalities[0]?.id || '');
  const [selected, setSelected] = useState('new');
  const [drafts, setDrafts] = useState<Record<string, ExploratoryNote>>(() => ({ new: makeNote(functionalities[0]?.id || '') }));
  const [pending, setPending] = useState(false);
  const pendingRef = useRef(false);
  const [error, setError] = useState('');
  const [blocked, setBlocked] = useState(false);
  const blockedRef = useRef(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [tab, setTab] = useState<'notes' | 'summary'>('notes');
  const [conclusionDraft, setConclusionDraft] = useState<string | null>(null);
  const [editingConclusions, setEditingConclusions] = useState(false);
  const [templateOpen, setTemplateOpen] = useState(false);
  const [finishDialog, setFinishDialog] = useState<'dirty' | 'review' | null>(null);
  const [historyExpanded, setHistoryExpanded] = useState(false);
  const [referenceEditing, setReferenceEditing] = useState<string | null>(null);
  const [jiraNoteId, setJiraNoteId] = useState<string | null>(null);
  const [titleFocusRequest, setTitleFocusRequest] = useState(0);
  const titleRef = useRef<HTMLInputElement>(null);
  const conclusions = conclusionDraft ?? data.conclusionsHtml;
  const conclusionDirty = conclusionDraft !== null && conclusionDraft !== data.conclusionsHtml;
  const counts = notebookCounts(data);
  const summary = notebookSummary(data);
  const [featureFilter, setFeatureFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const saved = data.notes.find(note => note.id === selected);
  const note = drafts[selected] || saved || drafts.new;
  const dirty = noteIsDirty(note, saved);
  const anyDirty = conclusionDirty || Object.entries(drafts).some(([key, value]) => noteIsDirty(value, data.notes.find(item => item.id === key)));
  const editable = canEdit && data.state === 'active' && !pending && !blocked;
  const dirtyCallback = useRef(onDirtyChange);
  dirtyCallback.current = onDirtyChange;
  useEffect(() => { dirtyCallback.current?.(anyDirty); }, [anyDirty]);
  useEffect(() => () => { dirtyCallback.current?.(false); }, []);
  useEffect(() => {
    const incoming = run.exploratoryNotebook;
    if (incoming) setData(previous => incoming.revision >= previous.revision ? incoming : previous);
  }, [run.exploratoryNotebook]);
  useEffect(() => {
    const guard = (event: BeforeUnloadEvent) => { if (anyDirty) { event.preventDefault(); event.returnValue = ''; } };
    window.addEventListener('beforeunload', guard);
    return () => window.removeEventListener('beforeunload', guard);
  }, [anyDirty]);
  // Keep keyboard focus inside the active confirmation; Escape never discards.
  useEffect(() => {
    if (!discardOpen && !templateOpen && !finishDialog) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    const dialog = document.querySelector<HTMLElement>('.exploratory-notebook .en-dialog');
    const controls = () => Array.from(dialog?.querySelectorAll<HTMLElement>('button:not(:disabled), [tabindex="0"], a[href]') || []);
    controls()[0]?.focus();
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (!pendingRef.current) { setDiscardOpen(false); setTemplateOpen(false); setFinishDialog(null); }
      }
      if (event.key === 'Tab') {
        const targets = controls();
        const first = targets[0], last = targets[targets.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => { document.removeEventListener('keydown', handleKey); if (previousFocus?.isConnected) previousFocus.focus(); };
  }, [discardOpen, templateOpen, finishDialog]);
  // Declared after the dialog effect on purpose: its cleanup restores focus first, then the title takes it.
  useEffect(() => { if (titleFocusRequest) titleRef.current?.focus(); }, [titleFocusRequest]);
  const update = (changes: Partial<ExploratoryNote>) => setDrafts(previous => {
    const next = { ...previous };
    const updated = { ...note, ...changes };
    // A reverted edit must read future server updates, not shadow them with a clean snapshot.
    if (saved && !noteIsDirty(updated, saved)) delete next[selected];
    else next[selected] = updated;
    return next;
  });
  const featureName = (id: string) => { const feature = functionalities.find(item => item.id === id); return feature ? `${feature.module} / ${feature.name}` : `Funcionalidad ${id}`; };
  const persist = async (next: ExploratoryNotebookData) => {
    if (pendingRef.current || blockedRef.current || !canEdit || data.state === 'completed') return undefined;
    pendingRef.current = true; setPending(true); setError('');
    try { const result = await onSave(next); setData(result); return result; }
    catch (cause) {
      const failure = cause as { uncertain?: boolean; status?: number; response?: { status?: number }; message?: string };
      const conflict = failure.status === 409 || failure.response?.status === 409 || /409|revision|revisión/i.test(failure.message || '');
      if (failure.uncertain || conflict) { setBlocked(true); blockedRef.current = true; }
      setError(failure.uncertain ? 'No se pudo verificar el resultado del guardado. Actualiza antes de realizar más cambios.' : conflict ? 'La revisión del cuaderno cambió. Actualiza para guardar sobre la versión vigente.' : failure.message || 'No se pudo guardar.');
      return undefined;
    }
    finally { pendingRef.current = false; setPending(false); }
  };
  const reload = async () => {
    if (pendingRef.current) return;
    pendingRef.current = true; setPending(true);
    try { await onReload(); setBlocked(false); blockedRef.current = false; setError(''); }
    catch { setError('No se pudo verificar el cuaderno. Reintenta actualizar; tus borradores siguen aquí.'); }
    finally { pendingRef.current = false; setPending(false); }
  };
  const saveCurrentNote = async () => {
    if (!editable || !dirty || !note.functionalityId || !(note.title.trim() || hasMeaningfulEvidenceContent(note.contentHtml))) return;
    if (note.jiraIssueKey && !/^[A-Z][A-Z0-9_]*-\d+$/.test(note.jiraIssueKey)) { setError('La clave del ticket debe tener formato QA-123.'); return; }
    if (note.jiraIssueUrl && (!note.jiraIssueKey || !safeReferenceUrl(note.jiraIssueUrl))) { setError('La URL del ticket debe ser HTTPS y acompañar una clave.'); return; }
    const isNew = selected === 'new';
    const result = await persist(saveNote(data, note, new Date().toISOString()));
    if (!result) return;
    if (isNew) {
      setLastFunctionality(note.functionalityId);
      setReferenceEditing(null);
      setJiraNoteId(null);
    }
    setDrafts(previous => {
      const next = { ...previous };
      delete next[selected];
      if (isNew) next.new = makeNote(note.functionalityId);
      return next;
    });
    setSelected(isNew ? 'new' : note.id);
  };
  const selectNew = () => {
    if (!drafts.new) setDrafts(previous => ({ ...previous, new: makeNote(lastFunctionality) }));
    setSelected('new');
  };
  const grouping = splitByNotes(functionalities, data);
  const optionLabel = (id: string) => { const count = grouping.noteCounts[id] || 0; return count ? `${featureName(id)} · ${count} ${count === 1 ? 'nota' : 'notas'}` : featureName(id); };
  const writeNoteFor = (functionalityId: string) => {
    if (!editable) return;
    // The review dialog only opens without pending drafts, so reusing the clean new draft loses nothing.
    setDrafts(previous => ({ ...previous, new: { ...(previous.new ?? makeNote(functionalityId)), functionalityId } }));
    setSelected('new'); setTab('notes'); setFinishDialog(null); setTitleFocusRequest(value => value + 1);
  };
  const visibleNotes = data.notes.filter(item => (!featureFilter || item.functionalityId === featureFilter) && (!typeFilter || item.type === typeFilter)).slice().sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  return <section className="exploratory-notebook" aria-label="Cuaderno exploratorio">
    {error && <div className="en-alert" role="alert">{error} El borrador se conserva. <button className="en-quiet" disabled={pending} onClick={() => void reload()}>Actualizar cuaderno</button></div>}
    {discardOpen && <div className="en-dialog-backdrop"><section className="en-dialog" role="dialog" aria-modal="true" aria-label="¿Descartar cambios de esta nota?"><h2>¿Descartar cambios de esta nota?</h2><p>Las otras notas y sus borradores se conservan.</p><div className="en-actions"><button className="en-quiet" onClick={() => setDiscardOpen(false)}>Cancelar</button><button className="en-primary" onClick={() => { setDrafts(previous => { const next = { ...previous }; if (selected === 'new') next.new = makeNote(lastFunctionality); else delete next[selected]; return next; }); setDiscardOpen(false); }}>Descartar borrador</button></div></section></div>}
    <div className="en-toolbar"><div className="en-tabs" aria-label="Secciones del cuaderno"><button aria-pressed={tab === 'notes'} onClick={() => setTab('notes')}>Bitácora</button><button aria-pressed={tab === 'summary'} onClick={() => setTab('summary')}>Resumen</button></div><div className="en-lifecycle">{data.state === 'completed' ? <span className="en-tag">Exploración finalizada</span> : <><span className="en-tag">{data.state === 'paused' ? 'Exploración pausada' : 'En exploración'}</span>{canEdit && <><button className="en-quiet" disabled={pending || blocked} onClick={() => void persist({ ...data, state: data.state === 'paused' ? 'active' : 'paused' })}>{data.state === 'paused' ? 'Reanudar exploración' : 'Pausar exploración'}</button><button className="en-quiet" disabled={!editable} onClick={() => setFinishDialog(anyDirty ? 'dirty' : 'review')}>Finalizar exploración</button></>}</>}</div></div>
    {!canEdit && <p className="en-muted">Solo lectura.</p>}
    {data.state === 'paused' && <p className="en-alert">La exploración está pausada. Reanuda para editar; tus borradores se conservan.</p>}
    {templateOpen && <div className="en-dialog-backdrop"><section className="en-dialog" role="dialog" aria-modal="true" aria-label="Insertar plantilla General"><h2>¿Cómo insertar la plantilla General?</h2><p>La plantilla contiene preguntas orientativas, no resultados inferidos.</p><div className="en-actions"><button className="en-quiet" onClick={() => setTemplateOpen(false)}>Cancelar</button><button className="en-quiet" onClick={() => { setConclusionDraft(GENERAL_TEMPLATE); setTemplateOpen(false); }}>Reemplazar contenido</button><button className="en-primary" onClick={() => { setConclusionDraft(conclusions + GENERAL_TEMPLATE); setTemplateOpen(false); }}>Añadir al final</button></div></section></div>}
    {finishDialog && <div className="en-dialog-backdrop"><section className="en-dialog" role="dialog" aria-modal="true" aria-label={finishDialog === 'dirty' ? 'Borradores pendientes' : 'Revisar finalización'}><h2>{finishDialog === 'dirty' ? 'Hay borradores sin guardar' : 'Revisar finalización'}</h2>{finishDialog === 'dirty' ? <><p>Guarda o descarta explícitamente tus borradores de notas y conclusiones antes de finalizar. No se ha finalizado la exploración.</p><div className="en-actions"><button className="en-primary" onClick={() => setFinishDialog(null)}>Volver al cuaderno</button></div></> : <>{grouping.withoutNotes.length > 0 && <section className="en-alert en-unnoted" aria-label="Funcionalidades sin notas"><p><strong>{grouping.withoutNotes.length} {grouping.withoutNotes.length === 1 ? 'funcionalidad sin notas' : 'funcionalidades sin notas'}</strong></p><ul className="en-unnoted-list">{grouping.withoutNotes.map(item => <li key={item.id}><span>{featureName(item.id)}</span><button className="en-quiet" disabled={!editable} aria-label={`Escribir nota de ${featureName(item.id)}`} onClick={() => writeNoteFor(item.id)}>Escribir nota</button></li>)}</ul><p className="en-muted">Puedes finalizar igualmente, pero después no podrás añadir notas.</p></section>}<p className="en-muted">Revisa las mismas conclusiones del resumen. Finalizar bloqueará la edición del cuaderno.</p><EvidenceRichEditor aria-label="Conclusiones para finalizar" value={conclusions} disabled showMarkers={false} showImageUpload={false} minHeightClassName="en-note-height" /><div className="en-actions"><button className="en-quiet" disabled={pending} onClick={() => setFinishDialog(null)}>Cancelar</button><button className="en-primary" disabled={!editable} onClick={async () => { const result = await persist({ ...data, conclusionsHtml: conclusions, state: 'completed' }); if (result) { setConclusionDraft(null); setFinishDialog(null); } }}>Confirmar finalización</button></div></>}</section></div>}
    <div className="en-workspace" hidden={tab !== 'notes'}>
      <aside className={`en-history ${historyExpanded ? '' : 'is-collapsed'}`} aria-label="Índice de notas">
        <div className="en-history-heading"><h2>Bitácora <span>{data.notes.length}</span></h2><button className="en-quiet en-mobile-history" aria-expanded={historyExpanded} onClick={() => setHistoryExpanded(value => !value)}>{historyExpanded ? 'Ocultar historial' : 'Ver historial'}</button></div>
        <button className="en-primary en-new" disabled={!editable} onClick={selectNew}><Plus size={16} aria-hidden="true" />Nueva nota</button>
        <div className="en-history-body"><div className="en-filters">
          <select aria-label="Filtrar notas por funcionalidad" value={featureFilter} onChange={event => setFeatureFilter(event.target.value)}><option value="">Todas las funcionalidades</option>{functionalities.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
          <select aria-label="Filtrar notas por tipo" value={typeFilter} onChange={event => setTypeFilter(event.target.value)}><option value="">Todos los tipos</option>{Object.entries(NOTE_TYPES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
        </div>
        <ol className="en-history-list">{visibleNotes.map(item => { const Icon = ICONS[item.type]; return <li key={item.id}><button className={`en-history-item ${selected === item.id ? 'is-selected' : ''}`} onClick={() => setSelected(item.id)} disabled={pending}>
          <span className={`en-marker en-${item.type}`}><Icon size={16} strokeWidth={1.5} aria-hidden="true" /></span>
          <span className="en-entry"><span className="en-entry-meta"><span>{NOTE_TYPES[item.type]}</span><time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })}</time></span><strong>{item.title || stripHtmlToText(item.contentHtml).slice(0, 80) || 'Nota con evidencia'}</strong><small>{featureName(item.functionalityId)}</small>{drafts[item.id] && noteIsDirty(drafts[item.id], item) && <small>Borrador sin guardar</small>}</span>
        </button></li>; })}</ol>
        {!visibleNotes.length && <p className="en-muted">{data.notes.length ? 'Sin notas para estos filtros.' : 'Tu exploración empieza con una nota.'}</p>}
        <p className="en-history-help">Los borradores se conservan al cambiar de nota, solo mientras esta página siga abierta.</p></div>
      </aside>
      {selected === 'browse' ? <section className="en-editor en-note-selection" aria-label="Selección de nota">
        <h2>Notas de {featureName(featureFilter)}</h2>
        <p className="en-muted">Selecciona una nota del historial para consultarla o editarla.</p>
      </section> : <section className="en-editor" aria-label="Editor de nota">
        <header className="en-editor-heading"><div><h2>{selected === 'new' ? 'Nueva nota' : 'Editar nota'}</h2><p className="en-muted">Documenta mientras exploras.</p></div><div className="en-actions">{dirty && canEdit && <button className="en-quiet" disabled={pending} onClick={() => setDiscardOpen(true)}>Descartar cambios</button>}<span className="en-tag">{dirty ? 'Borrador sin guardar' : saved ? 'Nota guardada' : 'Borrador'}</span></div></header>
        <div className="en-context"><label>Funcionalidad<select aria-label="Funcionalidad de la nota" value={note.functionalityId} disabled={!editable} onChange={event => update({ functionalityId: event.target.value })}><option value="" disabled>Selecciona una funcionalidad</option>{grouping.withoutNotes.length > 0 && <optgroup label={`Sin notas (${grouping.withoutNotes.length})`}>{grouping.withoutNotes.map(item => <option key={item.id} value={item.id}>{optionLabel(item.id)}</option>)}</optgroup>}{grouping.withNotes.length > 0 && <optgroup label={`Con notas (${grouping.withNotes.length})`}>{grouping.withNotes.map(item => <option key={item.id} value={item.id}>{optionLabel(item.id)}</option>)}</optgroup>}</select></label><label>Tipo<select aria-label="Tipo de nota" value={note.type} disabled={!editable} onChange={event => update({ type: event.target.value as ExploratoryNoteType })}>{Object.entries(NOTE_TYPES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label></div>
        <div className="en-writing"><input ref={titleRef} className="en-title" aria-label="Título opcional" placeholder="Título opcional" value={note.title} disabled={!editable} onChange={event => update({ title: event.target.value })} />
          <EvidenceRichEditor key={selected} enableImageEditing aria-label="Contenido de la nota" value={note.contentHtml} onChange={contentHtml => update({ contentHtml })} disabled={!editable} showMarkers={false} showTables minHeightClassName="en-note-height" placeholder="¿Qué estás probando? ¿Qué descubriste? Escribe o pega una imagen aquí…" />
          <p className="en-muted">Adjunta una imagen o pégala con Ctrl + V.</p>
        </div>
        {note.type === 'Bug' && <section className="en-jira" aria-label="Jira de la nota"><span className="en-tag">Pendiente de revisar</span><p className="en-muted">Esta nota no crea un bug en el Historial de Bugs. Para darle seguimiento, repórtala en Jira o vincula un ticket existente.</p>{note.jiraIssueKey && <p>{safeReferenceUrl(note.jiraIssueUrl) ? <a className="en-reference" href={safeReferenceUrl(note.jiraIssueUrl)} target="_blank" rel="noopener noreferrer">{note.jiraIssueKey}</a> : <span>{note.jiraIssueKey}</span>} <small className="en-muted">{dirty ? 'Referencia en borrador; sin verificación remota.' : 'Referencia guardada; sin verificación remota.'}</small></p>}{canEdit && <button className="en-quiet" disabled={!editable} onClick={() => setReferenceEditing(referenceEditing === selected ? null : selected)}>{note.jiraIssueKey ? 'Editar referencia existente' : 'Vincular referencia existente'}</button>}{referenceEditing === selected && <><p className="en-muted">Se guardará con la nota. No consulta ni modifica Jira.</p><div className="en-link-fields"><label>Clave del ticket<input aria-label="Clave del ticket" placeholder="QA-123" disabled={!editable} value={note.jiraIssueKey || ''} onChange={event => update({ jiraIssueKey: event.target.value })} /></label><label>URL del ticket (opcional)<input aria-label="URL del ticket (opcional)" placeholder="https://…" disabled={!editable} value={note.jiraIssueUrl || ''} onChange={event => update({ jiraIssueUrl: event.target.value })} /></label></div></>}</section>}
        {note.type === 'Bug' && saved && !note.jiraIssueKey && canEdit && <div className="en-jira"><button className="en-quiet" disabled={!editable || dirty} onClick={() => setJiraNoteId(note.id)}>Reportar en Jira</button>{dirty && <p className="en-muted">Guarda la nota antes de preparar el reporte.</p>}{jiraNoteId === note.id && <JiraIssueButton key={note.id} projectKey={run.projectId} disabled={!editable || dirty} prepare={async () => { if (!editable || dirty || pendingRef.current || blockedRef.current) throw new Error('Guarda los cambios primero.'); return prepareExploratoryIssue(run.id, note); }} onCreated={() => { setJiraNoteId(null); setBlocked(true); blockedRef.current = true; void reload(); }} />}</div>}
        <footer className="en-editor-footer"><span className="en-muted">{pending ? 'Guardando…' : 'Guarda para conservar tu nota en el cuaderno.'}</span><button className="en-primary" disabled={!editable || !dirty || !note.functionalityId || !(note.title.trim() || hasMeaningfulEvidenceContent(note.contentHtml))} onClick={() => void saveCurrentNote()}>{selected === 'new' ? 'Guardar nota' : 'Guardar cambios'}</button></footer>
      </section>}
    </div>
    <section className="en-summary" hidden={tab !== 'summary'} aria-label="Resumen exploratorio">
      <h2>Resumen y conclusiones</h2>
      <div className="en-metrics"><span>{counts.notes} {counts.notes === 1 ? 'nota' : 'notas'}</span><span>{counts.images} {counts.images === 1 ? 'imagen' : 'imágenes'}</span></div>
      <h3>Notas por tipo</h3>
      <div className="en-type-counts" aria-label="Notas por tipo">{noteTypes.map(type => { const Icon = ICONS[type]; return <span key={type} aria-label={`${NOTE_TYPES[type]}: ${summary.types[type]}`}><Icon size={17} strokeWidth={1.5} aria-hidden="true" />{NOTE_TYPES[type]}<strong>{summary.types[type]}</strong></span>; })}</div>
      <h3>Resumen por funcionalidad</h3>
      <p className="en-muted">Resumen automático de las notas guardadas. No incluye borradores ni indica cobertura completa.</p>
      {summary.functionalities.length ? <div className="en-summary-scroll"><table className="en-summary-table" aria-label="Notas por funcionalidad">
        <thead><tr><th scope="col">Funcionalidad</th><th scope="col">Notas</th><th scope="col">Distribución por tipo</th><th scope="col">Evidencias</th></tr></thead>
        <tbody>{summary.functionalities.map(row => <tr key={row.functionalityId}>
          <th scope="row"><button className="en-feature-link" disabled={pending} aria-label={`Ver notas de ${featureName(row.functionalityId)}`} onClick={() => { setFeatureFilter(row.functionalityId); setTypeFilter(''); setSelected('browse'); setTab('notes'); setHistoryExpanded(true); }}>{featureName(row.functionalityId)}</button></th>
          <td>{row.notes}</td>
          <td><div className="en-type-breakdown">{noteTypes.filter(type => row.types[type] > 0).map(type => { const Icon = ICONS[type]; return <span key={type}><Icon size={14} strokeWidth={1.5} aria-hidden="true" />{NOTE_TYPES[type]} <strong>{row.types[type]}</strong></span>; })}</div></td>
          <td>{row.images}</td>
        </tr>)}</tbody>
      </table></div> : <p className="en-summary-empty">Aún no hay notas guardadas. El resumen se completará mientras documentas la exploración.</p>}
      <div className="en-conclusions"><h3>Conclusiones</h3><button className="en-quiet" disabled={!editable} onClick={() => setEditingConclusions(true)}>{hasMeaningfulEvidenceContent(data.conclusionsHtml) ? 'Editar conclusiones' : 'Agregar conclusiones'}</button>
      {(editingConclusions || hasMeaningfulEvidenceContent(conclusions)) && <div className="en-writing"><EvidenceRichEditor aria-label="Conclusiones" value={conclusions} onChange={setConclusionDraft} disabled={!editable || !editingConclusions} showMarkers={false} showTables minHeightClassName="en-note-height" placeholder="Documenta el alcance, resultados, pendientes y siguientes pasos." />{editingConclusions && <div className="en-actions"><button className="en-quiet" disabled={!editable} onClick={() => { if (hasMeaningfulEvidenceContent(conclusions)) setTemplateOpen(true); else setConclusionDraft(GENERAL_TEMPLATE); }}>Plantilla General</button><button className="en-quiet" disabled={pending} onClick={() => { setConclusionDraft(null); setEditingConclusions(false); }}>Descartar conclusiones</button><button className="en-primary" disabled={!editable || !conclusionDirty} onClick={async () => { const result = await persist({ ...data, conclusionsHtml: conclusions }); if (result) { setConclusionDraft(null); setEditingConclusions(false); } }}>Guardar conclusiones</button></div>}</div>}
    </div></section>
  </section>;
}
