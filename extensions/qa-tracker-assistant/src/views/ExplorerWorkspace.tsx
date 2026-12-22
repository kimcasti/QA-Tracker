import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import type React from 'react';
import {CheckCircleOutlined, PauseOutlined} from '@ant-design/icons';
import {CapturePreview} from '../components/CapturePreview';
import {ConfirmDialog} from '../components/ConfirmDialog';
import {ContextBar} from '../components/ContextBar';
import {NoteEditorForm} from '../components/NoteEditorForm';
import {NoteList} from '../components/NoteList';
import {Notice, type NoticeData} from '../components/Notice';
import {Spinner} from '../components/Spinner';
import EvidenceRichEditor from '../../../../src/components/EvidenceRichEditor';
import {captureScreenshot} from '../capture';
import {sanitizeEvidence} from '../browser';
import {AssistantError, MAX_CONCLUSIONS_LENGTH, sameNoteContent, type Api, type Profile, type Run} from '../core';
import {explainError, isSessionExpired, type ErrorScope} from '../errors';
import {plannedEnvironment, runPhase, runPhaseLabel} from '../format';
import {deriveSaveStatus, useDraftBackup, useNotice, useSaveState} from '../hooks';
import {captureImageTag, hasNewImages, imageIntent, readClipboardImage} from '../image-input';
import {NOTE_TYPE_LIST, type NoteType} from '../note-types';
import {draftKey, readDraft, removeDraft} from '../session-store';
import {t} from '../strings';
import {conclusionHtml, generalTemplate, newNote, noteIsDirty, splitByNotes} from '../../../../src/modules/test-runs/components/exploratoryNotebookModel';
import {hasMeaningfulEvidenceContent} from '../../../../src/utils/evidenceRichText';
import type {ExploratoryNote} from '../../../../src/modules/test-runs/types/exploratory';

type Props = {
  api: Api;
  profile: Profile;
  runId: string;
  onBack: () => void;
  onSessionExpired: () => void;
};

type DraftPayload = {note: ExploratoryNote};
/** Conclusiones escritas en el diálogo de finalizar; `base` son las guardadas cuando se empezó a escribir. */
type ConclusionsDraft = {base: string; html: string};

// La última funcionalidad usada por ejecución, mientras el panel siga abierto.
const lastFunctionality = new Map<string, string>();

const freshNote = (functionalityId: string): ExploratoryNote => newNote(functionalityId, crypto.randomUUID(), new Date().toISOString());
const withCleanHtml = (note: ExploratoryNote): ExploratoryNote => ({...note, contentHtml: sanitizeEvidence(note.contentHtml)});
// TipTap puede añadir párrafos vacíos al final sin que la persona cambie nada.
const trimConclusions = (html: string) => (hasMeaningfulEvidenceContent(html) ? html.replace(/(<p><\/p>)+$/, '') : '');

/** Las conclusiones que hay que enviar al finalizar, o `undefined` si no cambiaron respecto a las guardadas. */
function changedConclusions(draft: ConclusionsDraft | null, saved: string): string | undefined {
  if (!draft) return undefined;
  const next = trimConclusions(draft.html);
  return next === trimConclusions(saved) || next === trimConclusions(sanitizeEvidence(saved)) ? undefined : next;
}

const isClosed = (run: Run) => ['final', 'completed'].includes(run.status) || run.notebook.state === 'completed';

function parseDraftNote(payload: unknown): ExploratoryNote | undefined {
  const note = (payload as DraftPayload | undefined)?.note;
  if (!note || typeof note !== 'object') return undefined;
  const textFields = ['id', 'functionalityId', 'title', 'contentHtml', 'createdAt', 'updatedAt'] as const;
  if (textFields.some(field => typeof note[field] !== 'string')) return undefined;
  if (!NOTE_TYPE_LIST.includes(note.type)) return undefined;
  return note;
}

export function ExplorerWorkspace({api, profile, runId, onBack, onSessionExpired}: Props) {
  const [run, setRun] = useState<Run | null>(null);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [names, setNames] = useState<Record<string, string>>({});
  const [draft, setDraft] = useState<ExploratoryNote>(() => freshNote(''));
  const [saved, setSaved] = useState<ExploratoryNote | undefined>();
  const [uncertain, setUncertain] = useState(false);
  const [busy, setBusy] = useState(false);
  const [capture, setCapture] = useState<string | null>(null);
  const [editorVersion, setEditorVersion] = useState(0);
  const [titleOpen, setTitleOpen] = useState(false);
  const [finishOpen, setFinishOpen] = useState(false);
  const [conclusionsDraft, setConclusionsDraft] = useState<ConclusionsDraft | null>(null);
  const [conclusionsVersion, setConclusionsVersion] = useState(0);
  const [conclusionsWarning, setConclusionsWarning] = useState('');
  const [generating, setGenerating] = useState(false);
  const [aiStatus, setAiStatus] = useState('');
  const aiRequest = useRef(0);
  const [pendingDiscard, setPendingDiscard] = useState<(() => void) | null>(null);
  const {notice, show, clear} = useNotice();
  const saveState = useSaveState();
  const editorRef = useRef<HTMLDivElement>(null);
  const importing = useRef(false);
  const generation = useRef(0);
  const stateRef = useRef<{run: Run | null; draft: ExploratoryNote}>({run: null, draft});

  stateRef.current = {run, draft};
  const key = draftKey.explorer(profile.id, runId);
  const dirty = noteIsDirty(draft, saved);
  const readonly = !run || isClosed(run) || run.notebook.state !== 'active';
  const hasContent = !!draft.title.trim() || hasMeaningfulEvidenceContent(draft.contentHtml);
  const locked = busy || !!capture;
  const canSave = !!run && ready && !readonly && !uncertain && !locked && !!draft.functionalityId && hasContent && dirty;

  const functionalityLabel = useCallback(
    (id: string) => {
      const name = Object.hasOwn(names, id) ? names[id] : '';
      return name && name !== id ? `${id} — ${name}` : id;
    },
    [names],
  );
  const savedNotes = run?.notebook.notes;
  const functionalities = useMemo(() => {
    const noteCounts = splitByNotes((run?.selectedFunctionalities ?? []).map(id => ({id})), {notes: savedNotes ?? []}).noteCounts;
    return (run?.selectedFunctionalities ?? []).map(id => ({id, label: functionalityLabel(id), noteCount: noteCounts[id] ?? 0}));
  }, [run?.selectedFunctionalities, savedNotes, functionalityLabel]);

  const backupPayload = useMemo<DraftPayload>(() => ({note: draft}), [draft]);
  const backup = useDraftBackup({
    storageKey: ready && !readonly ? key : undefined,
    payload: backupPayload,
    dirty,
    onFailed: () => show({type: 'warning', text: t('common.savedBackupFailed')}),
  });

  const focusEditor = () =>
    requestAnimationFrame(() => editorRef.current?.querySelector<HTMLElement>('.ProseMirror')?.focus());

  function resetEditor(functionalityId: string) {
    setDraft(freshNote(functionalityId));
    setSaved(undefined);
    setTitleOpen(false);
    setEditorVersion(version => version + 1);
  }

  function fail(error: unknown, scope: ErrorScope) {
    if (isSessionExpired(error, scope)) {
      void backup.flush();
      onSessionExpired();
      return;
    }
    if ((error as {uncertain?: boolean})?.uncertain) {
      setUncertain(true);
      saveState.uncertain();
      clear();
      return;
    }
    saveState.failed();
    const conflict = (error as {status?: number})?.status === 409;
    show({type: 'error', text: explainError(error, scope), ...(conflict ? {actionLabel: t('common.update'), onAction: () => void reload()} : {})});
  }

  // Carga la ejecución y, si hay un borrador respaldado para ella, lo restaura.
  useEffect(() => {
    const epoch = ++generation.current;
    const isCurrent = () => epoch === generation.current;
    setReady(false);
    setRun(null);
    setLoadError('');
    setNames({});
    setConclusionsDraft(null);
    cancelAi();
    (async () => {
      try {
        const current = await api.loadRun(runId);
        if (!isCurrent()) return;
        const remembered = lastFunctionality.get(runId);
        const functionalityId = remembered && current.selectedFunctionalities.includes(remembered) ? remembered : current.selectedFunctionalities[0] || '';
        let nextDraft = freshNote(functionalityId);
        let nextSaved: ExploratoryNote | undefined;
        let recovered = false;
        if (!isClosed(current) && current.notebook.state === 'active') {
          const entry = await readDraft<unknown>(key);
          if (!isCurrent()) return;
          const note = entry ? parseDraftNote(entry.payload) : undefined;
          if (note) {
            const existing = current.notebook.notes.find(item => item.id === note.id);
            const base = existing ? withCleanHtml(existing) : undefined;
            const restored = withCleanHtml(note);
            if (current.selectedFunctionalities.includes(restored.functionalityId) && noteIsDirty(restored, base)) {
              nextDraft = restored;
              nextSaved = base;
              recovered = true;
            } else {
              await removeDraft(key);
            }
          }
        }
        setRun(current);
        setDraft(nextDraft);
        setSaved(nextSaved);
        setTitleOpen(!!nextDraft.title);
        setUncertain(false);
        saveState.reset();
        if (recovered) {
          show({
            type: 'info',
            text: t('common.draftRecovered'),
            actionLabel: t('common.discardDraft'),
            onAction: () => askDiscard(() => discardDraft(current)),
          });
        }
        setReady(true);
        try {
          const found = await api.getFunctionalityNames(current);
          if (isCurrent()) setNames(found);
        } catch {
          if (isCurrent()) show({type: 'warning', text: t('explorer.namesFailed')});
        }
      } catch (error) {
        if (!isCurrent()) return;
        if (isSessionExpired(error, 'run-open')) onSessionExpired();
        else setLoadError(explainError(error, 'run-open'));
      }
    })();
    return () => {
      generation.current++;
      aiRequest.current++;
    };
    // Solo se recarga al cambiar de ejecución; el resto de funciones leen estado vigente por referencia.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, runId]);

  function discardDraft(current: Run) {
    void backup.discard();
    resetEditor(lastFunctionality.get(runId) || current.selectedFunctionalities[0] || '');
    clear();
  }

  function askDiscard(action: () => void) {
    setPendingDiscard(() => action);
  }

  function updateDraft(patch: Partial<ExploratoryNote>) {
    setDraft(current => ({...current, ...patch}));
    saveState.edited();
  }

  function chooseFunctionality(id: string) {
    lastFunctionality.set(runId, id);
    updateDraft({functionalityId: id});
  }

  function changeContent(value: string) {
    const clean = sanitizeEvidence(value);
    if (hasNewImages(draft.contentHtml, clean)) {
      show({type: 'warning', text: t('editor.imagesNotAllowed')});
      setEditorVersion(version => version + 1);
      return;
    }
    updateDraft({contentHtml: clean});
  }

  function openSavedNote(note: ExploratoryNote) {
    const apply = () => {
      const clean = withCleanHtml(note);
      setSaved(clean);
      setDraft(clean);
      setTitleOpen(!!clean.title);
      setEditorVersion(version => version + 1);
      saveState.reset();
      clear();
      focusEditor();
    };
    if (dirty) askDiscard(apply);
    else apply();
  }

  function cancelEdit() {
    const apply = () => {
      void backup.discard();
      resetEditor(draft.functionalityId);
    };
    if (dirty) askDiscard(apply);
    else apply();
  }

  async function saveCurrent(): Promise<boolean> {
    if (!run || !canSave) return false;
    setBusy(true);
    saveState.saving();
    try {
      const notebook = await api.saveNote(run.documentId, {...draft, contentHtml: sanitizeEvidence(draft.contentHtml)}, run.notebook.revision);
      setRun({...run, notebook});
      lastFunctionality.set(runId, draft.functionalityId);
      resetEditor(draft.functionalityId);
      await backup.discard();
      saveState.saved();
      show({type: 'success', text: t('editor.saved')});
      focusEditor();
      return true;
    } catch (error) {
      fail(error, 'note-save');
      return false;
    } finally {
      setBusy(false);
    }
  }

  // «Actualizar» y «Comprobar guardado»: vuelve a leer la ejecución conservando el borrador.
  async function reload() {
    const {run: openRun, draft: currentDraft} = stateRef.current;
    if (!openRun) return;
    setBusy(true);
    try {
      const current = await api.loadRun(openRun.documentId);
      const match = current.notebook.notes.find(item => item.id === currentDraft.id);
      setRun(current);
      if (match && sameNoteContent(match, currentDraft)) {
        resetEditor(currentDraft.functionalityId);
        void backup.discard();
        saveState.saved();
        show({type: 'success', text: t('editor.confirmedSaved')});
      } else {
        setSaved(match ? {...match, contentHtml: sanitizeEvidence(match.contentHtml)} : undefined);
        show({type: 'info', text: match ? t('editor.refreshedConflict') : t('editor.refreshedKeepNote')});
      }
      setUncertain(false);
    } catch (error) {
      fail(error, 'run-open');
    } finally {
      setBusy(false);
    }
  }

  async function transition(target: 'active' | 'paused' | 'completed') {
    if (!run || locked || uncertain || isClosed(run)) return;
    setBusy(true);
    if (dirty) saveState.saving();
    try {
      let current = run;
      if (target !== 'active' && dirty) {
        if (readonly || !draft.functionalityId || !hasContent) throw new AssistantError(t('editor.pendingInvalid'));
        const notebook = await api.saveNote(current.documentId, {...draft, contentHtml: sanitizeEvidence(draft.contentHtml)}, current.notebook.revision);
        current = {...current, notebook};
        setRun(current);
        lastFunctionality.set(runId, draft.functionalityId);
        resetEditor(draft.functionalityId);
        await backup.discard();
        saveState.saved();
      }
      const conclusions =
        target === 'completed' && current.notebook.state === 'active' ? changedConclusions(conclusionsDraft, current.notebook.conclusionsHtml) : undefined;
      const verified =
        conclusions === undefined
          ? await api.transitionRun(current.documentId, target, current.notebook.revision)
          : await api.transitionRun(current.documentId, target, current.notebook.revision, conclusions);
      if (target === 'completed') setConclusionsDraft(null);
      setRun(verified);
      show({type: 'success', text: t(target === 'paused' ? 'session.paused' : target === 'active' ? 'session.resumed' : 'session.finished')});
    } catch (error) {
      fail(error, 'state-change');
    } finally {
      setBusy(false);
    }
  }

  const savedConclusions = run?.notebook.conclusionsHtml ?? '';
  const cleanSavedConclusions = useMemo(() => sanitizeEvidence(savedConclusions), [savedConclusions]);
  const conclusions = conclusionsDraft?.html ?? cleanSavedConclusions;

  function changeConclusions(value: string) {
    const clean = sanitizeEvidence(value);
    if (hasNewImages(conclusions, clean)) {
      setConclusionsWarning(t('finish.conclusionsNoImages'));
      setConclusionsVersion(version => version + 1);
      return;
    }
    setConclusionsWarning('');
    setConclusionsDraft(current => ({base: current?.base ?? savedConclusions, html: clean}));
  }

  function blockConclusionImages(event: React.ClipboardEvent<HTMLElement> | React.DragEvent<HTMLElement>) {
    if (imageIntent(event).kind === 'none') return;
    event.preventDefault();
    event.stopPropagation();
    setConclusionsWarning(t('finish.conclusionsNoImages'));
  }

  // Lo vigente para cuando responde la IA: la persona puede seguir escribiendo mientras tanto.
  const conclusionsRef = useRef(conclusions);
  conclusionsRef.current = conclusions;

  function cancelAi() {
    aiRequest.current++;
    setGenerating(false);
    setAiStatus('');
  }

  async function generateConclusions() {
    if (!run || generating || sessionLocked || readonly || !run.notebook.notes.length) return;
    const request = ++aiRequest.current;
    setGenerating(true);
    setAiStatus('');
    setConclusionsWarning('');
    try {
      const result = await api.generateConclusion(run.documentId);
      if (request !== aiRequest.current) return;
      const html = sanitizeEvidence(conclusionHtml(result));
      const previous = conclusionsRef.current;
      const append = hasMeaningfulEvidenceContent(previous);
      changeConclusions(append ? previous + html : html);
      const partial = result.notesUsed < result.notesTotal ? ` ${t('finish.aiPartial', {used: result.notesUsed, total: result.notesTotal})}` : '';
      setAiStatus(t(append ? 'finish.aiAppended' : 'finish.aiFilled') + partial);
    } catch (error) {
      if (request !== aiRequest.current) return;
      if (isSessionExpired(error, 'ai-conclusion')) {
        void backup.flush();
        onSessionExpired();
        return;
      }
      setConclusionsWarning(explainError(error, 'ai-conclusion'));
    } finally {
      if (request === aiRequest.current) setGenerating(false);
    }
  }

  function closeFinish() {
    cancelAi();
    setFinishOpen(false);
  }

  function openFinish() {
    setConclusionsWarning('');
    setFinishOpen(true);
  }

  async function takeCapture() {
    if (locked || readonly) return;
    const epoch = generation.current;
    setBusy(true);
    try {
      const image = await captureScreenshot();
      if (epoch === generation.current) setCapture(image);
    } catch (error) {
      show({type: 'error', text: explainError(error, 'capture')});
    } finally {
      setBusy(false);
    }
  }

  function includeCapture(image: string) {
    setDraft(current => ({...current, contentHtml: current.contentHtml + captureImageTag(image, t('capture.altText'))}));
    setCapture(null);
    saveState.edited();
    show({type: 'info', text: t('editor.captureAdded')});
  }

  function handleImageInput(event: React.ClipboardEvent<HTMLElement> | React.DragEvent<HTMLElement>) {
    const intent = imageIntent(event);
    if (intent.kind === 'none') return;
    event.preventDefault();
    event.stopPropagation();
    if (locked || readonly || importing.current) return;
    if (intent.kind === 'rejected') {
      show({type: 'warning', text: t('editor.pasteOneImage')});
      return;
    }
    importing.current = true;
    const epoch = generation.current;
    readClipboardImage(intent.file)
      .then(source => {
        if (epoch !== generation.current) return;
        setCapture(source);
        show({type: 'info', text: t('editor.pastedImageReady')});
      })
      .catch(error => show({type: 'error', text: explainError(error, 'capture')}))
      .finally(() => {
        importing.current = false;
      });
  }

  function handleShortcut(event: React.KeyboardEvent<HTMLElement>) {
    if (event.key !== 'Enter' || !(event.ctrlKey || event.metaKey)) return;
    event.preventDefault();
    event.stopPropagation();
    if (canSave) void saveCurrent();
  }

  const phase = run ? runPhase(run) : 'idle';
  const status = deriveSaveStatus(saveState.phase, dirty);
  const subtitle = run ? t('explorer.meta', {project: run.project?.name || run.project?.key || t('picker.noProject'), status: runPhaseLabel(phase)}) : undefined;
  const sessionLocked = locked || uncertain;
  const completed = !!run && isClosed(run);
  const paused = !!run && !completed && run.notebook.state === 'paused';

  return (
    <div className="screen-with-bar">
      <ContextBar
        backLabel={t('explorer.backToList')}
        onBack={onBack}
        title={run?.title ?? t('explorer.loadingRun')}
        subtitle={subtitle}
        environment={run ? plannedEnvironment(run) : undefined}
        saveStatus={run ? status : undefined}
        savedAt={saveState.savedAt}
        focusKey={run?.documentId ?? 'loading'}
      />
      <main className="screen" aria-busy={!ready && !loadError}>
        {!run && !loadError && <Spinner label={t('explorer.loadingRun')} />}
        {loadError && (
          <>
            <Notice type="error" text={loadError} />
            <div className="button-row">
              <button type="button" className="btn btn-secondary" onClick={onBack}>
                {t('explorer.backToList')}
              </button>
            </div>
          </>
        )}
        {notice && <Notice {...notice} onClose={clear} />}
        {uncertain && <Notice type="error" text={t('error.uncertain')} actionLabel={t('common.checkSave')} onAction={() => void reload()} />}
        {paused && <Notice type="info" text={t('explorer.paused')} actionLabel={t('explorer.resume')} onAction={() => void transition('active')} />}
        {completed && <Notice type="info" text={t('explorer.completed')} />}

        {run && (
          <>
            <NoteList
              notes={run.notebook.notes}
              functionalityLabel={functionalityLabel}
              canEdit={!readonly}
              disabled={locked || uncertain}
              onEdit={openSavedNote}
            />
            {!readonly && (
              <NoteEditorForm
                draft={draft}
                editing={!!saved}
                functionalities={functionalities}
                disabled={locked || uncertain}
                captureInReview={!!capture}
                canSave={canSave}
                titleOpen={titleOpen}
                editorVersion={editorVersion}
                editorRef={editorRef}
                capturePreview={capture ? <CapturePreview source={capture} includeLabel={t('capture.include')} onInclude={includeCapture} onCancel={() => setCapture(null)} /> : null}
                onOpenTitle={() => setTitleOpen(true)}
                onFunctionality={chooseFunctionality}
                onType={(type: NoteType) => updateDraft({type})}
                onTitle={title => updateDraft({title})}
                onContent={changeContent}
                onCancelEdit={cancelEdit}
                onCapture={() => void takeCapture()}
                onSave={() => void saveCurrent()}
                onKeyDownCapture={handleShortcut}
                onImageInput={handleImageInput}
              />
            )}
            {!completed && (
              <section className="card" aria-labelledby="session-title">
                <h2 id="session-title">{t('session.title')}</h2>
                {capture && <p className="field-hint">{t('editor.captureFirst')}</p>}
                <div className="button-row">
                  {!paused && (
                    <button type="button" className="btn btn-secondary" disabled={sessionLocked} onClick={() => void transition('paused')}>
                      <PauseOutlined aria-hidden="true" />
                      {t('session.pause')}
                    </button>
                  )}
                  <button type="button" className="btn btn-secondary" disabled={sessionLocked} onClick={openFinish}>
                    <CheckCircleOutlined aria-hidden="true" />
                    {t('session.finish')}
                  </button>
                </div>
                <p className="field-hint">{t('session.help')}</p>
              </section>
            )}
          </>
        )}
      </main>

      <ConfirmDialog
        open={finishOpen}
        title={t('finish.title')}
        wide={!readonly}
        onCancel={closeFinish}
        actions={[
          {key: 'cancel', label: t('common.cancel')},
          {key: 'finish', label: t('session.finish'), variant: 'primary', disabled: generating},
        ]}
        onAction={action => {
          // Se avisa antes de cerrar: así no se guarda la nota pendiente para luego fallar al finalizar.
          if (action === 'finish' && !readonly && (changedConclusions(conclusionsDraft, savedConclusions)?.length ?? 0) > MAX_CONCLUSIONS_LENGTH) {
            setConclusionsWarning(t('finish.conclusionsTooLong'));
            return;
          }
          closeFinish();
          if (action === 'finish') void transition('completed');
        }}
      >
        <p>{t('finish.body')}</p>
        {run && !readonly && (
          <>
            <p className="field-label">{t('finish.conclusionsLabel')}</p>
            {!hasMeaningfulEvidenceContent(conclusions) && <p className="field-hint">{t('finish.conclusionsInvite')}</p>}
            {conclusionsDraft && conclusionsDraft.base !== savedConclusions && <p className="field-hint">{t('finish.conclusionsChanged')}</p>}
            <div className="editor-wrap editor-wrap-explorer" onPasteCapture={blockConclusionImages} onDropCapture={blockConclusionImages}>
              <EvidenceRichEditor
                key={conclusionsVersion}
                aria-label={t('finish.conclusionsLabel')}
                placeholder={t('finish.conclusionsPlaceholder')}
                value={conclusions}
                onChange={changeConclusions}
                disabled={sessionLocked}
                showMarkers={false}
                showImageUpload={false}
                showTables
              />
            </div>
            {conclusionsWarning && (
              <p className="field-error" role="alert">
                {conclusionsWarning}
              </p>
            )}
            {aiStatus && (
              <p className="field-hint" role="status">
                {aiStatus}
              </p>
            )}
            <p className="field-hint">{t('finish.conclusionsHelp')}</p>
            <div className="dialog-tools">
              {!hasMeaningfulEvidenceContent(conclusions) && (
                <button type="button" className="btn btn-secondary" disabled={sessionLocked} onClick={() => changeConclusions(generalTemplate())}>
                  {t('finish.template')}
                </button>
              )}
              <button
                type="button"
                className="btn btn-secondary"
                disabled={sessionLocked || generating || !run.notebook.notes.length}
                aria-busy={generating}
                aria-describedby="finish-ai-help"
                onClick={() => void generateConclusions()}
              >
                {generating && <span className="spinner" aria-hidden="true" />}
                {generating ? t('finish.aiGenerating') : t('finish.ai')}
              </button>
            </div>
            <p className="field-hint" id="finish-ai-help" role="status">
              {t(generating ? 'finish.aiWorking' : run.notebook.notes.length ? 'finish.aiHelp' : 'finish.aiNeedsNotes')}
            </p>
            {dirty && hasContent && <p className="field-hint">{t('finish.aiPendingNote')}</p>}
          </>
        )}
        {paused && (!hasMeaningfulEvidenceContent(savedConclusions) || changedConclusions(conclusionsDraft, savedConclusions) !== undefined) && (
          <p className="field-hint">{t('finish.resumeToWrite')}</p>
        )}
      </ConfirmDialog>

      <ConfirmDialog
        open={!!pendingDiscard}
        title={t('discard.title')}
        onCancel={() => setPendingDiscard(null)}
        actions={[
          {key: 'cancel', label: t('common.cancel')},
          {key: 'discard', label: t('discard.confirm'), variant: 'danger'},
        ]}
        onAction={action => {
          const apply = pendingDiscard;
          setPendingDiscard(null);
          if (action === 'discard') apply?.();
        }}
      >
        <p>{t('discard.body')}</p>
      </ConfirmDialog>
    </div>
  );
}
