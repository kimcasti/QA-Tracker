import {useEffect, useMemo, useRef, useState} from 'react';
import type React from 'react';
import {CapturePreview} from '../components/CapturePreview';
import {ConfirmDialog, type DialogAction} from '../components/ConfirmDialog';
import {ContextBar} from '../components/ContextBar';
import {Notice, type NoticeData} from '../components/Notice';
import {RichContent} from '../components/RichContent';
import {UatCaseView} from '../components/UatCaseView';
import {UatClosing} from '../components/UatClosing';
import {UatList, resultOf} from '../components/UatList';
import {captureScreenshot} from '../capture';
import {sanitizeEvidence} from '../browser';
import {PROFILES, type Api, type Profile} from '../core';
import {explainError} from '../errors';
import {countWithResult, formatShortDate, plannedEnvironment} from '../format';
import {deriveSaveStatus, useDraftBackup, useNotice, useSaveState} from '../hooks';
import {captureImageTag, hasNewImages, imageIntent, readClipboardImage, sameImages} from '../image-input';
import {draftKey, readDraft, removeDraft} from '../session-store';
import {t} from '../strings';
import {resolveUatLink} from '../uat-link';
import {evidenceFollowingNotes, isClosed, isExpired, parseUatDraft, sameValues, valuesOf, type UatCase, type UatDetail, type UatValues} from '../uat-types';
import {hasMeaningfulEvidenceContent} from '../../../../src/utils/evidenceRichText';

type Props = {
  api: Api;
  profile: Profile;
  url: string;
  initialData: UatDetail;
  /** Caso que estaba abierto la última vez (si sigue asignado). */
  initialCaseId?: string;
  /** Se llama al abrir un caso (`''` = lista) para recordarlo. */
  onNavigate: (caseId: string) => void;
  onChangeLink: () => void;
};

const EMPTY: UatValues = {result: 'not_executed', notes: '', evidenceImage: ''};

export function UatWorkspace({api, profile, url, initialData, initialCaseId, onNavigate, onChangeLink}: Props) {
  const [data, setData] = useState<UatDetail>(initialData);
  const [caseId, setCaseId] = useState('');
  const [snapshot, setSnapshot] = useState<UatCase | undefined>();
  const [baseline, setBaseline] = useState<UatValues | null>(null);
  const [draft, setDraft] = useState<UatValues>(EMPTY);
  const [uncertain, setUncertain] = useState(false);
  const [busy, setBusy] = useState(false);
  const [capture, setCapture] = useState<string | null>(null);
  const [editorVersion, setEditorVersion] = useState(0);
  const [listDrafts, setListDrafts] = useState<ReadonlySet<string>>(new Set());
  const [draftsChecked, setDraftsChecked] = useState(false);
  const [finishUncertain, setFinishUncertain] = useState(false);
  const [focusClosing, setFocusClosing] = useState(0);
  const [pendingNav, setPendingNav] = useState<(() => void) | null>(null);
  const {notice, show, clear} = useNotice();
  const saveState = useSaveState();
  const editorRef = useRef<HTMLDivElement>(null);
  const importing = useRef(false);
  const dirtyRef = useRef(false);
  const finishing = useRef(false);

  const {session} = data;
  const results = data.testRun.results;
  const token = useMemo(() => resolveUatLink(url, [profile])?.token, [url, profile]);
  const selected = results.find(item => item.documentId === caseId);
  const shown = selected ?? snapshot;
  const index = results.findIndex(item => item.documentId === caseId);
  const closed = isClosed(data);
  const expired = isExpired(session);
  const canEdit = !closed && !expired && !!selected;
  const dirty = !!baseline && !sameValues(draft, baseline);
  const locked = busy || !!capture;
  const canSave = canEdit && !!baseline && dirty && !uncertain && !locked;
  const inList = caseId === '';
  dirtyRef.current = dirty;

  const backup = useDraftBackup({
    storageKey: token && caseId && baseline ? draftKey.uat(profile.id, token, caseId) : undefined,
    payload: draft,
    dirty,
    onFailed: () => show({type: 'warning', text: t('common.savedBackupFailed')}),
  });

  // Casos con borrador respaldado que difiere de lo guardado, para marcarlos en la lista.
  // Un respaldo idéntico a los valores del servidor no aporta nada: se elimina.
  useEffect(() => {
    if (!inList || !token) return undefined;
    let current = true;
    setDraftsChecked(false);
    (async () => {
      const found = new Set<string>();
      for (const item of results) {
        const key = draftKey.uat(profile.id, token, item.documentId);
        const entry = await readDraft<unknown>(key);
        if (!entry) continue;
        const stored = parseUatDraft(entry.payload);
        if (stored && !sameValues(stored, valuesOf(item))) found.add(item.documentId);
        else await removeDraft(key);
      }
      if (current) {
        setListDrafts(found);
        setDraftsChecked(true);
      }
    })();
    return () => {
      current = false;
    };
  }, [inList, token, profile.id, results]);

  // Al abrir otra prueba, la página vuelve arriba y el foco va al título de la prueba nueva.
  useEffect(() => {
    if (!caseId) return;
    window.scrollTo(0, 0);
    document.getElementById('case-title')?.focus({preventScroll: true});
  }, [caseId]);

  // Tras finalizar, el foco pasa al título de la tarjeta de cierre.
  useEffect(() => {
    if (!focusClosing) return undefined;
    const frame = requestAnimationFrame(() => document.getElementById('uat-close-title')?.focus({preventScroll: false}));
    return () => cancelAnimationFrame(frame);
  }, [focusClosing]);

  useEffect(() => {
    if (initialCaseId && results.some(item => item.documentId === initialCaseId)) void openCase(initialCaseId);
    // Solo al abrir el enlace.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const focusEditor = () => requestAnimationFrame(() => editorRef.current?.querySelector<HTMLElement>('.ProseMirror')?.focus());

  /** `afterSave`: venimos de guardar con éxito; se conserva el aviso y el «Guardado a las…». */
  async function openCase(id: string, afterSave = false) {
    await backup.flush();
    const item = results.find(entry => entry.documentId === id);
    const serverValues = item ? valuesOf(item) : null;
    let values = serverValues ?? EMPTY;
    let recovered = false;
    if (item && token) {
      const entry = await readDraft<unknown>(draftKey.uat(profile.id, token, id));
      const stored = entry ? parseUatDraft(entry.payload) : undefined;
      if (stored && serverValues && !sameValues(stored, serverValues)) {
        values = stored;
        recovered = true;
      } else if (entry) {
        await removeDraft(draftKey.uat(profile.id, token, id));
      }
    }
    setCaseId(id);
    setSnapshot(item);
    setBaseline(serverValues);
    setDraft(values);
    setUncertain(false);
    setCapture(null);
    setEditorVersion(version => version + 1);
    if (!afterSave) saveState.reset();
    onNavigate(id);
    if (recovered) {
      show({type: 'info', text: t('common.draftRecovered'), actionLabel: t('common.discardDraft'), onAction: () => askBeforeLeaving(() => discardDraft(serverValues))});
    } else if (!afterSave) {
      clear();
    }
  }

  function discardDraft(serverValues: UatValues | null) {
    void backup.discard();
    setDraft(serverValues ?? EMPTY);
    setEditorVersion(version => version + 1);
    saveState.reset();
    clear();
  }

  async function backToList(afterSave = false) {
    await backup.flush();
    setCaseId('');
    setBaseline(null);
    setSnapshot(undefined);
    setUncertain(false);
    setCapture(null);
    if (!afterSave) saveState.reset();
    onNavigate('');
    // El aviso de «borrador recuperado» pertenece a la prueba que se cierra; el de «Resultado guardado.» se conserva.
    if (!afterSave) clear();
  }

  /** Si hay cambios sin guardar, pregunta antes de seguir. */
  function askBeforeLeaving(proceed: () => void) {
    if (dirtyRef.current) setPendingNav(() => proceed);
    else proceed();
  }

  function fail(error: unknown) {
    if ((error as {uncertain?: boolean})?.uncertain) {
      setUncertain(true);
      saveState.uncertain();
      clear();
      return;
    }
    saveState.failed();
    show({type: 'error', text: explainError(error, 'uat-save')});
  }

  async function saveCurrent(): Promise<boolean> {
    if (!canSave || !baseline) return false;
    const patch: {result?: string; notes?: string; evidenceImage?: string} = {};
    if (session.allowResultEditing && draft.result !== baseline.result) patch.result = draft.result;
    if (session.allowCommentEditing && draft.notes !== baseline.notes) patch.notes = sanitizeEvidence(draft.notes);
    if (session.allowEvidenceUpload && draft.evidenceImage !== baseline.evidenceImage) patch.evidenceImage = draft.evidenceImage;
    if (!Object.keys(patch).length) {
      show({type: 'info', text: t('uat.case.noChanges')});
      return false;
    }
    setBusy(true);
    saveState.saving();
    try {
      const next = (await api.saveUat(url, caseId, patch)) as UatDetail;
      const verified = next.testRun.results.find(item => item.documentId === caseId);
      const values = verified ? valuesOf(verified) : draft;
      setData(next);
      setSnapshot(verified ?? snapshot);
      setBaseline(values);
      setDraft(values);
      await backup.discard();
      saveState.saved();
      show({type: 'success', text: t('uat.case.saved')});
      return true;
    } catch (error) {
      fail(error);
      return false;
    } finally {
      setBusy(false);
    }
  }

  // «Actualizar» y «Comprobar guardado»: vuelve a leer el enlace sin perder el borrador.
  // `silent`: no pisa el aviso que ya se mostró (p. ej. el error de «Finalizar evaluación»).
  async function reload(silent = false) {
    const say = (next: NoticeData) => {
      if (!silent) show(next);
    };
    setBusy(true);
    try {
      const next = (await api.loadUat(url)) as UatDetail;
      if (finishUncertain && next.session.status === 'completed') {
        await finishedOk(next);
        return;
      }
      if (finishUncertain) {
        setFinishUncertain(false);
        saveState.reset();
      }
      setData(next);
      const current = next.testRun.results.find(item => item.documentId === caseId);
      if (current) {
        const server = valuesOf(current);
        const matches = sameValues(draft, server);
        setSnapshot(current);
        setBaseline(server);
        // Una recarga no convierte cambios remotos en cambios locales: lo que la persona no tocó sigue
        // al servidor y solo lo que cambió ella queda en el borrador (y es lo único que se enviará).
        const merged: UatValues =
          dirty && baseline
            ? {
                result: draft.result === baseline.result ? server.result : draft.result,
                notes: draft.notes === baseline.notes ? server.notes : draft.notes,
                evidenceImage: draft.evidenceImage === baseline.evidenceImage ? server.evidenceImage : draft.evidenceImage,
              }
            : server;
        setDraft(merged);
        if (merged.notes !== draft.notes) setEditorVersion(version => version + 1);
        if (uncertain && matches) {
          saveState.saved();
          say({type: 'success', text: t('uat.case.confirmedSaved')});
        } else {
          say({type: 'info', text: dirty ? t('uat.case.reloaded') : t('uat.list.refreshed')});
        }
      } else {
        say({type: 'info', text: caseId ? t('uat.case.unassigned') : t('uat.list.refreshed')});
      }
      setUncertain(false);
    } catch (error) {
      show({type: 'error', text: explainError(error, 'uat-open')});
    } finally {
      setBusy(false);
    }
  }

  /** La evaluación quedó finalizada: se borran los borradores del enlace y el foco va a la tarjeta de cierre. */
  async function finishedOk(next: UatDetail) {
    if (token) {
      for (const item of next.testRun.results) await removeDraft(draftKey.uat(profile.id, token, item.documentId));
    }
    setListDrafts(new Set());
    setData(next);
    setFinishUncertain(false);
    saveState.saved();
    show({type: 'success', text: t('uat.close.success')});
    setFocusClosing(count => count + 1);
  }

  async function finishEvaluation() {
    if (finishing.current || busy || !inList) return;
    finishing.current = true;
    let refresh = false;
    setBusy(true);
    saveState.saving();
    try {
      await finishedOk((await api.completeUat(url)) as UatDetail);
    } catch (error) {
      if ((error as {uncertain?: boolean})?.uncertain) {
        setFinishUncertain(true);
        saveState.uncertain();
        clear();
      } else {
        saveState.reset();
        show({type: 'error', text: explainError(error, 'uat-complete')});
        const status = (error as {status?: number})?.status;
        refresh = status === 400 || status === 403;
      }
    } finally {
      setBusy(false);
      finishing.current = false;
    }
    if (refresh) await reload(true);
  }

  async function goToNext(afterSave = false) {
    const next = results[index + 1];
    if (next) await openCase(next.documentId, afterSave);
    else await backToList(afterSave);
  }

  async function saveAndNext() {
    if (dirty && !(await saveCurrent())) return;
    await goToNext(true);
  }

  async function takeCapture() {
    if (!canEdit || locked) return;
    setBusy(true);
    try {
      setCapture(await captureScreenshot());
    } catch (error) {
      show({type: 'error', text: explainError(error, 'capture')});
    } finally {
      setBusy(false);
    }
  }

  function includeCapture(image: string) {
    const saved = baseline?.evidenceImage ?? '';
    setDraft(current => {
      // Sin permiso para comentar, la captura es solo evidencia. Con permiso, queda dentro del comentario y la evidencia
      // es la primera imagen del comentario (la misma regla que aplica la web al guardar).
      if (!session.allowCommentEditing) return {...current, evidenceImage: image};
      const notes = current.notes + captureImageTag(image, t('capture.altText'));
      return {...current, notes, evidenceImage: evidenceFollowingNotes(notes, saved)};
    });
    setCapture(null);
    saveState.edited();
    show({type: 'info', text: t('uat.case.captureAdded')});
  }

  function changeNotes(value: string) {
    const clean = sanitizeEvidence(value);
    const imagesLocked = !session.allowEvidenceUpload && !sameImages(draft.notes, clean);
    if (hasNewImages(draft.notes, clean) || imagesLocked) {
      show({type: 'warning', text: session.allowEvidenceUpload ? t('editor.imagesNotAllowed') : t('uat.case.imagesLocked')});
      setEditorVersion(version => version + 1);
      return;
    }
    const notes = hasMeaningfulEvidenceContent(clean) ? clean : '';
    const saved = baseline?.evidenceImage ?? '';
    // Solo si cambiaron las imágenes del comentario se recalcula la evidencia: escribir texto nunca la toca.
    const followsNotes = session.allowCommentEditing && session.allowEvidenceUpload && !sameImages(draft.notes, clean);
    setDraft(current => ({...current, notes, ...(followsNotes ? {evidenceImage: evidenceFollowingNotes(notes, saved)} : {})}));
    saveState.edited();
  }

  function handleImageInput(event: React.ClipboardEvent<HTMLElement> | React.DragEvent<HTMLElement>) {
    const intent = imageIntent(event);
    if (intent.kind === 'none') return;
    event.preventDefault();
    event.stopPropagation();
    if (!canEdit || !session.allowEvidenceUpload) {
      show({type: 'warning', text: t('uat.case.imagesLocked')});
      return;
    }
    if (locked || importing.current) return;
    if (intent.kind === 'rejected') {
      show({type: 'warning', text: t('editor.pasteOneImage')});
      return;
    }
    importing.current = true;
    readClipboardImage(intent.file)
      .then(source => {
        setCapture(source);
        show({type: 'info', text: t('uat.case.pastedImageReady')});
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

  const goTo = (target?: UatCase) => (target ? () => askBeforeLeaving(() => void openCase(target.documentId)) : undefined);
  const done = countWithResult(results);
  const allDone = results.length > 0 && results.every(item => resultOf(item) !== 'not_executed');
  const notices: NoticeData[] = [];
  if (finishUncertain) {
    notices.push({type: 'warning', text: t('error.uatComplete.uncertain'), actionLabel: t('common.update'), onAction: () => void reload()});
  }
  if (uncertain) notices.push({type: 'error', text: t('error.uncertain'), actionLabel: t('common.checkSave'), onAction: () => void reload()});
  const completed = session.status === 'completed';
  // La tarjeta de cierre ya explica que la evaluación terminó: no se repite el aviso de solo lectura en la lista.
  if (closed && !(inList && completed)) notices.push({type: 'info', text: t('uat.readOnly')});
  else if (expired) {
    const date = formatShortDate(session.expiresAt);
    notices.push({type: 'warning', text: date ? t('uat.expired', {date}) : t('uat.expiredNoDate')});
  }
  if (caseId && !selected) notices.push({type: 'warning', text: t('uat.case.unassigned')});
  if (inList && allDone && !closed && !expired && !finishUncertain) notices.push({type: 'success', text: t('uat.list.allDone')});

  const dialogActions: DialogAction[] = [
    ...(canSave ? [{key: 'save', label: t('uat.unsaved.save'), variant: 'primary' as const}] : []),
    {key: 'discard', label: t('uat.unsaved.discard'), variant: 'danger'},
    {key: 'keep', label: t('uat.unsaved.keep')},
  ];

  async function answerDialog(action: string) {
    const proceed = pendingNav;
    setPendingNav(null);
    if (!proceed) return;
    if (action === 'discard') {
      await backup.discard();
      setBaseline(null);
      proceed();
    } else if (action === 'save' && (await saveCurrent())) {
      proceed();
    }
  }

  const status = deriveSaveStatus(saveState.phase, dirty);
  const subtitle = t('uat.progress', {participant: session.participantName || '', done, total: results.length}).replace(/^ · /, '');

  return (
    <div className="screen-with-bar">
      <ContextBar
        backLabel={t('uat.changeLink')}
        onBack={() => askBeforeLeaving(onChangeLink)}
        title={data.testRun.title}
        subtitle={subtitle}
        environment={plannedEnvironment(data.testRun)}
        saveStatus={status}
        savedAt={saveState.savedAt}
        focusKey={caseId || 'list'}
      >
        {completed ? (
          <span className="chip tone-green">{t('uat.finished')}</span>
        ) : (
          session.expiresAt && formatShortDate(session.expiresAt) && <p className="context-subtitle">{t('uat.expires', {date: formatShortDate(session.expiresAt)})}</p>
        )}
      </ContextBar>
      <main className="screen" aria-busy={busy}>
        {notice && <Notice {...notice} onClose={clear} />}
        {notices.map(item => (
          <Notice key={item.text} {...item} />
        ))}
        {inList && session.deliveryNotes && hasMeaningfulEvidenceContent(session.deliveryNotes) && (
          <details className="card delivery-notes" open>
            <summary>{t('uat.notes')}</summary>
            <RichContent html={session.deliveryNotes} />
          </details>
        )}
        {inList ? (
          <>
            <UatList results={results} drafts={listDrafts} disabled={busy} onOpen={id => void openCase(id)} onRefresh={() => void reload()} />
            <UatClosing
              results={results}
              session={session}
              canFinalize={!closed && !expired}
              completed={completed}
              draftCount={listDrafts.size}
              checkingDrafts={!draftsChecked}
              busy={busy}
              uncertain={uncertain || finishUncertain}
              onConfirm={() => void finishEvaluation()}
            />
          </>
        ) : (
          shown && (
            <UatCaseView
              item={shown}
              position={Math.max(index, 0) + 1}
              total={results.length}
              session={session}
              draft={draft}
              savedEvidence={baseline?.evidenceImage ?? ''}
              canEdit={canEdit}
              locked={locked}
              dirty={dirty}
              canSave={canSave}
              captureInReview={!!capture}
              editorVersion={editorVersion}
              editorRef={editorRef}
              capturePreview={capture ? <CapturePreview source={capture} includeLabel={t('capture.includeUat')} onInclude={includeCapture} onCancel={() => setCapture(null)} /> : null}
              onBackToList={() => askBeforeLeaving(() => void backToList())}
              onPrevious={index > 0 ? goTo(results[index - 1]) : undefined}
              onNext={index >= 0 && index < results.length - 1 ? goTo(results[index + 1]) : undefined}
              onResult={value => {
                setDraft(current => ({...current, result: value}));
                saveState.edited();
              }}
              onNotes={changeNotes}
              onCapture={() => void takeCapture()}
              onSave={() => void saveCurrent().then(saved => saved && focusEditor())}
              onSaveAndNext={() => void saveAndNext()}
              onSkip={() => void goToNext()}
              onKeyDownCapture={handleShortcut}
              onImageInput={handleImageInput}
            />
          )
        )}
      </main>
      <ConfirmDialog open={!!pendingNav} title={t('uat.unsaved.title')} actions={dialogActions} onAction={key => void answerDialog(key)} onCancel={() => setPendingNav(null)} />
    </div>
  );
}
