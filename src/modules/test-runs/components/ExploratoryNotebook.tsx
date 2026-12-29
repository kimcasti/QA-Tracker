import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { message } from 'antd';
import { ThunderboltOutlined } from '@ant-design/icons';
import { currentLanguage, localeFor } from '../../../i18n/format';
import { MessageSquare, Bug, Check, Lightbulb, CircleHelp, Plus } from 'lucide-react';
import { JiraIssueButton } from '../../jira/components/JiraIssueButton';
import { useJiraStatus } from '../../jira/hooks/useJira';
import EvidenceRichEditor from '../../../components/EvidenceRichEditor';
import { hasMeaningfulEvidenceContent, stripHtmlToText } from '../../../utils/evidenceRichText';
import type { Functionality, TestRun } from '../../../types';
import type { ExploratoryNote, ExploratoryNoteType, ExploratoryNotebookData } from '../types/exploratory';
import { emptyNotebook, generalTemplate, labelNoteType, newNote, noteIsDirty, NOTE_TYPES, saveNote, notebookCounts, notebookSummary, splitByNotes, safeReferenceUrl, prepareExploratoryIssue, conclusionHtml, type ExploratoryConclusion } from './exploratoryNotebookModel';
import './ExploratoryNotebook.css';

export interface ExploratoryNotebookProps {
  run: TestRun;
  functionalities: Functionality[];
  canEdit: boolean;
  onSave: (data: ExploratoryNotebookData) => Promise<ExploratoryNotebookData>;
  onReload: () => Promise<void>;
  onDirtyChange?: (dirty: boolean) => void;
  /** Sin esta propiedad (rol sin permiso de envío) no se ofrece enviar el comentario tras guardar una referencia. */
  onSendToJira?: (issueKey: string, restoreFocus: () => void) => void;
  /** Sin esta propiedad (rol sin IA o solo lectura) no se ofrece generar conclusiones. */
  ai?: {
    /** Lo que permite el plan: `false` deja el botón deshabilitado con su explicación. */
    available: boolean;
    /** `null` si no hay nada que aplicar (ya se avisó, p. ej. sin proveedor configurado). */
    generate: (language: 'es' | 'en') => Promise<ExploratoryConclusion | null | undefined>;
  };
}
const ICONS = { 'Observación': MessageSquare, Bug, Correcto: Check, Mejora: Lightbulb, Pregunta: CircleHelp };
const noteTypes = Object.keys(NOTE_TYPES) as ExploratoryNoteType[];
const makeNote = (functionalityId: string) => newNote(functionalityId, crypto.randomUUID(), new Date().toISOString());

export function ExploratoryNotebook(props: ExploratoryNotebookProps) {
  return <Notebook key={props.run.id} {...props} />;
}
export default ExploratoryNotebook;

/** Guardar una referencia no escribe en Jira: aquí solo se ofrece abrir el envío. Se monta únicamente con un ofrecimiento pendiente. */
function JiraSendOffer({ projectKey, issueKey, onAccept, onDismiss }: { projectKey?: string; issueKey: string; onAccept: () => void; onDismiss: () => void }) {
  const { t } = useTranslation();
  const status = useJiraStatus(projectKey);
  if (status.isError || !status.data?.destination) return null;
  return <div className="en-jira"><p className="en-muted">{t('execution.notebook.sendOfferText', { key: issueKey })}</p><div className="en-actions"><button className="en-primary" onClick={onAccept}>{t('execution.notebook.sendOfferAccept', { key: issueKey })}</button><button className="en-quiet" onClick={onDismiss}>{t('execution.notebook.sendOfferDismiss')}</button></div></div>;
}

function Notebook({ run, functionalities, canEdit, onSave, onReload, onDirtyChange, onSendToJira, ai }: ExploratoryNotebookProps) {
  const { t } = useTranslation();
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
  // Texto pendiente de insertar cuando ya hay conclusiones: se pregunta si reemplazar o añadir.
  const [insertion, setInsertion] = useState<{ html: string; source: 'template' | 'ai' } | null>(null);
  const [generating, setGenerating] = useState(false);
  const [partialNotes, setPartialNotes] = useState<{ used: number; total: number } | null>(null);
  const aiRequest = useRef(0);
  const [finishDialog, setFinishDialog] = useState<'dirty' | 'review' | null>(null);
  const [historyExpanded, setHistoryExpanded] = useState(false);
  const [referenceEditing, setReferenceEditing] = useState<string | null>(null);
  const [jiraNoteId, setJiraNoteId] = useState<string | null>(null);
  const [titleFocusRequest, setTitleFocusRequest] = useState(0);
  // Clave de la referencia recién guardada para la que se ofrece «Enviar a Jira».
  const [sendOffer, setSendOffer] = useState('');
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
  // Valores vigentes para cuando responde la IA, que puede tardar más de un minuto.
  const latest = useRef({ conclusions, open: false });
  latest.current = { conclusions, open: canEdit && data.state === 'active' && !blocked && editingConclusions };
  const cancelAi = () => { aiRequest.current += 1; setGenerating(false); };
  useEffect(() => () => { aiRequest.current += 1; }, []);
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
    if (!discardOpen && !insertion && !finishDialog) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    const dialog = document.querySelector<HTMLElement>('.exploratory-notebook .en-dialog');
    const controls = () => Array.from(dialog?.querySelectorAll<HTMLElement>('button:not(:disabled), [tabindex="0"], a[href]') || []);
    controls()[0]?.focus();
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (!pendingRef.current) { setDiscardOpen(false); setInsertion(null); setFinishDialog(null); }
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
  }, [discardOpen, insertion, finishDialog]);
  // Declared after the dialog effect on purpose: its cleanup restores focus first, then the title takes it.
  useEffect(() => { if (titleFocusRequest) titleRef.current?.focus(); }, [titleFocusRequest]);
  const focusTitle = () => setTitleFocusRequest(value => value + 1);
  const update = (changes: Partial<ExploratoryNote>) => setDrafts(previous => {
    const next = { ...previous };
    const updated = { ...note, ...changes };
    // A reverted edit must read future server updates, not shadow them with a clean snapshot.
    if (saved && !noteIsDirty(updated, saved)) delete next[selected];
    else next[selected] = updated;
    return next;
  });
  const featureName = (id: string) => { const feature = functionalities.find(item => item.id === id); return feature ? `${feature.module} / ${feature.name}` : t('execution.notebook.functionality', { id }); };
  const persist = async (next: ExploratoryNotebookData) => {
    if (pendingRef.current || blockedRef.current || !canEdit || data.state === 'completed') return undefined;
    pendingRef.current = true; setPending(true); setError('');
    try { const result = await onSave(next); setData(result); return result; }
    catch (cause) {
      const failure = cause as { uncertain?: boolean; status?: number; response?: { status?: number }; message?: string };
      const conflict = failure.status === 409 || failure.response?.status === 409 || /409|revision|revisión/i.test(failure.message || '');
      if (failure.uncertain || conflict) { setBlocked(true); blockedRef.current = true; }
      setError(failure.uncertain ? t('execution.notebook.errorUncertain') : conflict ? t('execution.notebook.errorConflict') : failure.message || t('execution.notebook.errorSave'));
      return undefined;
    }
    finally { pendingRef.current = false; setPending(false); }
  };
  const reload = async () => {
    if (pendingRef.current) return;
    pendingRef.current = true; setPending(true);
    try { await onReload(); setBlocked(false); blockedRef.current = false; setError(''); }
    catch { setError(t('execution.notebook.errorReload')); }
    finally { pendingRef.current = false; setPending(false); }
  };
  const saveCurrentNote = async () => {
    if (!editable || !dirty || !note.functionalityId || !(note.title.trim() || hasMeaningfulEvidenceContent(note.contentHtml))) return;
    if (note.jiraIssueKey && !/^[A-Z][A-Z0-9_]*-\d+$/.test(note.jiraIssueKey)) { setError(t('execution.notebook.errorTicketKey')); return; }
    if (note.jiraIssueUrl && (!note.jiraIssueKey || !safeReferenceUrl(note.jiraIssueUrl))) { setError(t('execution.notebook.errorTicketUrl')); return; }
    const isNew = selected === 'new';
    const result = await persist(saveNote(data, note, new Date().toISOString()));
    if (!result) return;
    const reference = note.type === 'Bug' ? note.jiraIssueKey || '' : '';
    setSendOffer(onSendToJira && reference !== saved?.jiraIssueKey ? reference : '');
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
  const optionLabel = (id: string) => { const count = grouping.noteCounts[id] || 0; return count ? t('execution.notebook.optionWithNotes', { name: featureName(id), notes: t('execution.notebook.notes', { count }) }) : featureName(id); };
  const writeNoteFor = (functionalityId: string) => {
    if (!editable) return;
    // The review dialog only opens without pending drafts, so reusing the clean new draft loses nothing.
    setDrafts(previous => ({ ...previous, new: { ...(previous.new ?? makeNote(functionalityId)), functionalityId } }));
    setSelected('new'); setTab('notes'); setFinishDialog(null); setTitleFocusRequest(value => value + 1);
  };
  const insert = (html: string, source: 'template' | 'ai') => {
    if (hasMeaningfulEvidenceContent(latest.current.conclusions)) setInsertion({ html, source });
    else setConclusionDraft(html);
  };
  const generateConclusions = async () => {
    if (!ai?.available || !editable || generating || !data.notes.length) return;
    const request = ++aiRequest.current;
    const stale = () => request !== aiRequest.current;
    const fail = (text: string) => void message.error(<span role="alert">{text}</span>);
    setGenerating(true);
    setPartialNotes(null);
    try {
      const result = await ai.generate(currentLanguage() === 'en' ? 'en' : 'es');
      if (stale() || !latest.current.open || result === null) return;
      const html = conclusionHtml(result);
      if (!result || !html) { fail(t('execution.notebook.aiFailed')); return; }
      if (result.notesUsed < result.notesTotal) setPartialNotes({ used: result.notesUsed, total: result.notesTotal });
      insert(html, 'ai');
    } catch (cause) {
      if (stale()) return;
      const failure = cause as { status?: number; code?: string; message?: string };
      // Los códigos propios usan texto de la app. El resto de 403 ya llega traducido (rol, plan o cupo) y lo demás se explica sin detalles del proveedor.
      if (failure.code === 'EXPLORATORY_CONCLUSION_NO_NOTES') fail(t('execution.notebook.aiNoNotes'));
      else if (failure.code === 'EXPLORATORY_CONCLUSION_NOT_ACTIVE') fail(t('execution.notebook.aiNotActive'));
      else if (failure.status === 403 && failure.message) fail(failure.message);
      else fail(t('execution.notebook.aiFailed'));
    } finally {
      if (!stale()) setGenerating(false);
    }
  };
  const aiBlockedReason = !ai ? '' : !ai.available ? t('execution.notebook.aiUnavailable') : !data.notes.length ? t('execution.notebook.aiNeedsNotes') : !editable ? t('execution.notebook.aiLocked') : '';
  const insertionDialog = insertion?.source === 'ai'
    ? { aria: t('execution.notebook.aiDialogAria'), title: t('execution.notebook.aiDialogTitle'), hint: t('execution.notebook.aiDialogHint') }
    : { aria: t('execution.notebook.templateAria'), title: t('execution.notebook.templateTitle'), hint: t('execution.notebook.templateHint') };
  const visibleNotes = data.notes.filter(item => (!featureFilter || item.functionalityId === featureFilter) && (!typeFilter || item.type === typeFilter)).slice().sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  return <section className="exploratory-notebook" aria-label={t('execution.notebook.ariaLabel')}>
    {error && <div className="en-alert" role="alert">{t('execution.notebook.draftKept', { error })} <button className="en-quiet" disabled={pending} onClick={() => void reload()}>{t('execution.notebook.refreshNotebook')}</button></div>}
    {discardOpen && <div className="en-dialog-backdrop"><section className="en-dialog" role="dialog" aria-modal="true" aria-label={t('execution.notebook.discardTitle')}><h2>{t('execution.notebook.discardTitle')}</h2><p>{t('execution.notebook.discardHint')}</p><div className="en-actions"><button className="en-quiet" onClick={() => setDiscardOpen(false)}>{t('execution.notebook.cancel')}</button><button className="en-primary" onClick={() => { setDrafts(previous => { const next = { ...previous }; if (selected === 'new') next.new = makeNote(lastFunctionality); else delete next[selected]; return next; }); setDiscardOpen(false); }}>{t('execution.notebook.discardDraft')}</button></div></section></div>}
    <div className="en-toolbar"><div className="en-tabs" aria-label={t('execution.notebook.sections')}><button aria-pressed={tab === 'notes'} onClick={() => setTab('notes')}>{t('execution.notebook.tabLog')}</button><button aria-pressed={tab === 'summary'} onClick={() => setTab('summary')}>{t('execution.notebook.tabSummary')}</button></div><div className="en-lifecycle">{data.state === 'completed' ? <span className="en-tag">{t('execution.notebook.finishedTag')}</span> : <><span className="en-tag">{data.state === 'paused' ? t('execution.notebook.pausedTag') : t('execution.notebook.activeTag')}</span>{canEdit && <><button className="en-quiet" disabled={pending || blocked} onClick={() => { cancelAi(); void persist({ ...data, state: data.state === 'paused' ? 'active' : 'paused' }); }}>{data.state === 'paused' ? t('execution.notebook.resume') : t('execution.notebook.pause')}</button><button className="en-quiet" disabled={!editable || generating} onClick={() => setFinishDialog(anyDirty ? 'dirty' : 'review')}>{t('execution.notebook.finish')}</button></>}</>}</div></div>
    {!canEdit && <p className="en-muted">{t('execution.notebook.readOnly')}</p>}
    {data.state === 'paused' && <p className="en-alert">{t('execution.notebook.pausedNotice')}</p>}
    {insertion && <div className="en-dialog-backdrop"><section className="en-dialog" role="dialog" aria-modal="true" aria-label={insertionDialog.aria}><h2>{insertionDialog.title}</h2><p>{insertionDialog.hint}</p><div className="en-actions"><button className="en-quiet" onClick={() => setInsertion(null)}>{t('execution.notebook.cancel')}</button><button className="en-quiet" onClick={() => { setConclusionDraft(insertion.html); setInsertion(null); }}>{t('execution.notebook.templateReplace')}</button><button className="en-primary" onClick={() => { setConclusionDraft(conclusions + insertion.html); setInsertion(null); }}>{t('execution.notebook.templateAppend')}</button></div></section></div>}
    {finishDialog && <div className="en-dialog-backdrop"><section className="en-dialog" role="dialog" aria-modal="true" aria-label={finishDialog === 'dirty' ? t('execution.notebook.pendingDraftsAria') : t('execution.notebook.reviewFinish')}><h2>{finishDialog === 'dirty' ? t('execution.notebook.unsavedDrafts') : t('execution.notebook.reviewFinish')}</h2>{finishDialog === 'dirty' ? <><p>{t('execution.notebook.unsavedDraftsHint')}</p><div className="en-actions"><button className="en-primary" onClick={() => setFinishDialog(null)}>{t('execution.notebook.backToNotebook')}</button></div></> : <>{grouping.withoutNotes.length > 0 && <section className="en-alert en-unnoted" aria-label={t('execution.notebook.withoutNotesAria')}><p><strong>{t('execution.notebook.withoutNotesCount', { count: grouping.withoutNotes.length })}</strong></p><ul className="en-unnoted-list">{grouping.withoutNotes.map(item => <li key={item.id}><span>{featureName(item.id)}</span><button className="en-quiet" disabled={!editable} aria-label={t('execution.notebook.writeNoteFor', { name: featureName(item.id) })} onClick={() => writeNoteFor(item.id)}>{t('execution.notebook.writeNote')}</button></li>)}</ul><p className="en-muted">{t('execution.notebook.finishAnyway')}</p></section>}<p className="en-muted">{t('execution.notebook.reviewConclusions')}</p><EvidenceRichEditor aria-label={t('execution.notebook.conclusionsToFinish')} value={conclusions} disabled showMarkers={false} showImageUpload={false} minHeightClassName="en-note-height" /><div className="en-actions"><button className="en-quiet" disabled={pending} onClick={() => setFinishDialog(null)}>{t('execution.notebook.cancel')}</button><button className="en-primary" disabled={!editable} onClick={async () => { const result = await persist({ ...data, conclusionsHtml: conclusions, state: 'completed' }); if (result) { setConclusionDraft(null); setFinishDialog(null); } }}>{t('execution.notebook.confirmFinish')}</button></div></>}</section></div>}
    <div className="en-workspace" hidden={tab !== 'notes'}>
      <aside className={`en-history ${historyExpanded ? '' : 'is-collapsed'}`} aria-label={t('execution.notebook.indexAria')}>
        <div className="en-history-heading"><h2>{t('execution.notebook.tabLog')} <span>{data.notes.length}</span></h2><button className="en-quiet en-mobile-history" aria-expanded={historyExpanded} onClick={() => setHistoryExpanded(value => !value)}>{historyExpanded ? t('execution.notebook.hideHistory') : t('execution.notebook.showHistory')}</button></div>
        <button className="en-primary en-new" disabled={!editable} onClick={selectNew}><Plus size={16} aria-hidden="true" />{t('execution.notebook.newNote')}</button>
        <div className="en-history-body"><div className="en-filters">
          <select aria-label={t('execution.notebook.filterByFunctionality')} value={featureFilter} onChange={event => setFeatureFilter(event.target.value)}><option value="">{t('execution.notebook.allFunctionalities')}</option>{functionalities.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
          <select aria-label={t('execution.notebook.filterByType')} value={typeFilter} onChange={event => setTypeFilter(event.target.value)}><option value="">{t('execution.notebook.allTypes')}</option>{Object.keys(NOTE_TYPES).map(value => <option key={value} value={value}>{labelNoteType(value)}</option>)}</select>
        </div>
        <ol className="en-history-list">{visibleNotes.map(item => { const Icon = ICONS[item.type]; return <li key={item.id}><button className={`en-history-item ${selected === item.id ? 'is-selected' : ''}`} onClick={() => setSelected(item.id)} disabled={pending}>
          <span className={`en-marker en-${item.type}`}><Icon size={16} strokeWidth={1.5} aria-hidden="true" /></span>
          <span className="en-entry"><span className="en-entry-meta"><span>{labelNoteType(item.type)}</span><time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleTimeString(localeFor('es'), { hour: '2-digit', minute: '2-digit' })}</time></span><strong>{item.title || stripHtmlToText(item.contentHtml).slice(0, 80) || t('execution.notebook.noteWithEvidence')}</strong><small>{featureName(item.functionalityId)}</small>{drafts[item.id] && noteIsDirty(drafts[item.id], item) && <small>{t('execution.notebook.unsavedDraft')}</small>}</span>
        </button></li>; })}</ol>
        {!visibleNotes.length && <p className="en-muted">{data.notes.length ? t('execution.notebook.noNotesForFilters') : t('execution.notebook.startsWithNote')}</p>}
        <p className="en-history-help">{t('execution.notebook.historyHelp')}</p></div>
      </aside>
      {selected === 'browse' ? <section className="en-editor en-note-selection" aria-label={t('execution.notebook.selectionAria')}>
        <h2>{t('execution.notebook.notesOf', { name: featureName(featureFilter) })}</h2>
        <p className="en-muted">{t('execution.notebook.selectFromHistory')}</p>
      </section> : <section className="en-editor" aria-label={t('execution.notebook.editorAria')}>
        <header className="en-editor-heading"><div><h2>{selected === 'new' ? t('execution.notebook.newNote') : t('execution.notebook.editNote')}</h2><p className="en-muted">{t('execution.notebook.documentWhileExploring')}</p></div><div className="en-actions">{dirty && canEdit && <button className="en-quiet" disabled={pending} onClick={() => setDiscardOpen(true)}>{t('execution.notebook.discardChanges')}</button>}<span className="en-tag">{dirty ? t('execution.notebook.unsavedDraft') : saved ? t('execution.notebook.savedNote') : t('execution.notebook.draft')}</span></div></header>
        <div className="en-context"><label>{t('execution.notebook.functionalityLabel')}<select aria-label={t('execution.notebook.functionalityOfNote')} value={note.functionalityId} disabled={!editable} onChange={event => update({ functionalityId: event.target.value })}><option value="" disabled>{t('execution.notebook.selectFunctionality')}</option>{grouping.withoutNotes.length > 0 && <optgroup label={t('execution.notebook.groupWithout', { count: grouping.withoutNotes.length })}>{grouping.withoutNotes.map(item => <option key={item.id} value={item.id}>{optionLabel(item.id)}</option>)}</optgroup>}{grouping.withNotes.length > 0 && <optgroup label={t('execution.notebook.groupWith', { count: grouping.withNotes.length })}>{grouping.withNotes.map(item => <option key={item.id} value={item.id}>{optionLabel(item.id)}</option>)}</optgroup>}</select></label><label>{t('execution.notebook.typeLabel')}<select aria-label={t('execution.notebook.noteTypeAria')} value={note.type} disabled={!editable} onChange={event => update({ type: event.target.value as ExploratoryNoteType })}>{Object.keys(NOTE_TYPES).map(value => <option key={value} value={value}>{labelNoteType(value)}</option>)}</select></label></div>
        <div className="en-writing"><input ref={titleRef} className="en-title" aria-label={t('execution.notebook.optionalTitle')} placeholder={t('execution.notebook.optionalTitle')} value={note.title} disabled={!editable} onChange={event => update({ title: event.target.value })} />
          <EvidenceRichEditor key={selected} enableImageEditing aria-label={t('execution.notebook.contentAria')} value={note.contentHtml} onChange={contentHtml => update({ contentHtml })} disabled={!editable} showMarkers={false} showTables minHeightClassName="en-note-height" placeholder={t('execution.notebook.contentPlaceholder')} />
          <p className="en-muted">{t('execution.notebook.attachHint')}</p>
        </div>
        {note.type === 'Bug' && <section className="en-jira" aria-label={t('execution.notebook.jiraAria')}><span className="en-tag">{t('execution.notebook.pendingReview')}</span><p className="en-muted">{t('execution.notebook.jiraNoBug')}</p>{note.jiraIssueKey && <p>{safeReferenceUrl(note.jiraIssueUrl) ? <a className="en-reference" href={safeReferenceUrl(note.jiraIssueUrl)} target="_blank" rel="noopener noreferrer">{note.jiraIssueKey}</a> : <span>{note.jiraIssueKey}</span>} <small className="en-muted">{dirty ? t('execution.notebook.refDraft') : t('execution.notebook.refSaved')}</small></p>}{canEdit && <button className="en-quiet" disabled={!editable} onClick={() => setReferenceEditing(referenceEditing === selected ? null : selected)}>{note.jiraIssueKey ? t('execution.notebook.editReference') : t('execution.notebook.linkReference')}</button>}{referenceEditing === selected && <><p className="en-muted">{t('execution.notebook.referenceHint')}</p><div className="en-link-fields"><label>{t('execution.notebook.ticketKey')}<input aria-label={t('execution.notebook.ticketKey')} placeholder="QA-123" disabled={!editable} value={note.jiraIssueKey || ''} onChange={event => update({ jiraIssueKey: event.target.value })} /></label><label>{t('execution.notebook.ticketUrlOptional')}<input aria-label={t('execution.notebook.ticketUrlOptional')} placeholder="https://…" disabled={!editable} value={note.jiraIssueUrl || ''} onChange={event => update({ jiraIssueUrl: event.target.value })} /></label></div></>}</section>}
        {note.type === 'Bug' && saved && !note.jiraIssueKey && canEdit && <div className="en-jira"><button className="en-quiet" disabled={!editable || dirty} onClick={() => setJiraNoteId(note.id)}>{t('execution.notebook.reportInJira')}</button>{dirty && <p className="en-muted">{t('execution.notebook.saveBeforeReport')}</p>}{jiraNoteId === note.id && <JiraIssueButton key={note.id} projectKey={run.projectId} disabled={!editable || dirty} prepare={async () => { if (!editable || dirty || pendingRef.current || blockedRef.current) throw new Error(t('execution.notebook.saveChangesFirst')); return prepareExploratoryIssue(run.id, note); }} onCreated={() => { setJiraNoteId(null); setBlocked(true); blockedRef.current = true; void reload(); }} />}</div>}
        <div role="status">{sendOffer && onSendToJira && <JiraSendOffer projectKey={run.projectId} issueKey={sendOffer} onAccept={() => { setSendOffer(''); focusTitle(); onSendToJira(sendOffer, focusTitle); }} onDismiss={() => { setSendOffer(''); focusTitle(); }} />}</div>
        <footer className="en-editor-footer"><span className="en-muted">{pending ? t('execution.notebook.saving') : t('execution.notebook.saveToKeep')}</span><button className="en-primary" disabled={!editable || !dirty || !note.functionalityId || !(note.title.trim() || hasMeaningfulEvidenceContent(note.contentHtml))} onClick={() => void saveCurrentNote()}>{selected === 'new' ? t('execution.notebook.saveNote') : t('execution.notebook.saveChanges')}</button></footer>
      </section>}
    </div>
    <section className="en-summary" hidden={tab !== 'summary'} aria-label={t('execution.notebook.summaryAria')}>
      <h2>{t('execution.notebook.summaryTitle')}</h2>
      <div className="en-metrics"><span>{t('execution.notebook.notes', { count: counts.notes })}</span><span>{t('execution.notebook.images', { count: counts.images })}</span></div>
      <h3>{t('execution.notebook.notesByType')}</h3>
      <div className="en-type-counts" aria-label={t('execution.notebook.notesByType')}>{noteTypes.map(type => { const Icon = ICONS[type]; return <span key={type} aria-label={`${labelNoteType(type)}: ${summary.types[type]}`}><Icon size={17} strokeWidth={1.5} aria-hidden="true" />{labelNoteType(type)}<strong>{summary.types[type]}</strong></span>; })}</div>
      <h3>{t('execution.notebook.summaryByFunctionality')}</h3>
      <p className="en-muted">{t('execution.notebook.summaryAuto')}</p>
      {summary.functionalities.length ? <div className="en-summary-scroll"><table className="en-summary-table" aria-label={t('execution.notebook.notesByFunctionality')}>
        <thead><tr><th scope="col">{t('execution.notebook.colFunctionality')}</th><th scope="col">{t('execution.notebook.colNotes')}</th><th scope="col">{t('execution.notebook.colDistribution')}</th><th scope="col">{t('execution.notebook.colEvidence')}</th></tr></thead>
        <tbody>{summary.functionalities.map(row => <tr key={row.functionalityId}>
          <th scope="row"><button className="en-feature-link" disabled={pending} aria-label={t('execution.notebook.viewNotesOf', { name: featureName(row.functionalityId) })} onClick={() => { setFeatureFilter(row.functionalityId); setTypeFilter(''); setSelected('browse'); setTab('notes'); setHistoryExpanded(true); }}>{featureName(row.functionalityId)}</button></th>
          <td>{row.notes}</td>
          <td><div className="en-type-breakdown">{noteTypes.filter(type => row.types[type] > 0).map(type => { const Icon = ICONS[type]; return <span key={type}><Icon size={14} strokeWidth={1.5} aria-hidden="true" />{labelNoteType(type)} <strong>{row.types[type]}</strong></span>; })}</div></td>
          <td>{row.images}</td>
        </tr>)}</tbody>
      </table></div> : <p className="en-summary-empty">{t('execution.notebook.summaryEmpty')}</p>}
      <div className="en-conclusions"><h3>{t('execution.notebook.conclusions')}</h3><button className="en-quiet" disabled={!editable} onClick={() => setEditingConclusions(true)}>{hasMeaningfulEvidenceContent(data.conclusionsHtml) ? t('execution.notebook.editConclusions') : t('execution.notebook.addConclusions')}</button>
      {(editingConclusions || hasMeaningfulEvidenceContent(conclusions)) && <div className="en-writing"><EvidenceRichEditor aria-label={t('execution.notebook.conclusions')} value={conclusions} onChange={setConclusionDraft} disabled={!editable || !editingConclusions} showMarkers={false} showTables minHeightClassName="en-note-height" placeholder={t('execution.notebook.conclusionsPlaceholder')} />{editingConclusions && <div className="en-actions"><button className="en-quiet" disabled={!editable} onClick={() => insert(generalTemplate(), 'template')}>{t('execution.notebook.generalTemplate')}</button>{ai && <button className="en-quiet" disabled={Boolean(aiBlockedReason) || generating} aria-busy={generating} aria-describedby="en-ai-help" title={aiBlockedReason || undefined} onClick={() => void generateConclusions()}><ThunderboltOutlined aria-hidden="true" /> {generating ? t('execution.notebook.aiGenerating') : t('execution.notebook.aiGenerate')}</button>}<button className="en-quiet" disabled={pending} onClick={() => { cancelAi(); setPartialNotes(null); setConclusionDraft(null); setEditingConclusions(false); }}>{t('execution.notebook.discardConclusions')}</button><button className="en-primary" disabled={!editable || !conclusionDirty} onClick={async () => { cancelAi(); const result = await persist({ ...data, conclusionsHtml: conclusions }); if (result) { setPartialNotes(null); setConclusionDraft(null); setEditingConclusions(false); } }}>{t('execution.notebook.saveConclusions')}</button></div>}{editingConclusions && ai && <p className="en-muted" id="en-ai-help" role="status">{aiBlockedReason || (partialNotes ? `${t('execution.notebook.aiPartial', partialNotes)} ${t('execution.notebook.aiHelp')}` : t('execution.notebook.aiHelp'))}</p>}</div>}
    </div></section>
  </section>;
}
