import { Button, Spin } from 'antd';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiUrl } from '../../../../config';
import type { HostBridge } from '../useHostBridge';
import type { WidgetMessages } from '../messages';
import type { CaptureStatus } from '../ScreenshotField';
import ScreenshotEditor from '../annotate/ScreenshotEditor';
import type { Shape } from '../annotate/types';
import UatEntry from './UatEntry';
import UatSessionView from './UatSessionView';
import { completeUatSession, fetchUatSession, saveUatResult, UatApiError, type UatApiConfig } from './uatApi';
import { canAttachUatCapture, uatCaptureButtonId, uatCaptureImage } from './uatCapture';
import {
  buildUatSaveBody,
  firstPendingCaseId,
  isSessionClosed,
  parseUatSessionCode,
  permissionsOf,
  UAT_FATAL_ERRORS,
  type UatDraft,
  type UatErrorCode,
  type UatSessionData,
} from './uatLogic';
import { clearUatToken, loadUatToken, saveUatToken } from './uatStorage';

type UatBridge = Pick<HostBridge, 'init' | 'openedTick' | 'capture' | 'requestCapture' | 'close' | 'setLayout'>;

interface Props {
  bridge: UatBridge;
  /** El modo UAT está a la vista (el panel se mantiene montado, oculto, al cambiar de modo). */
  active: boolean;
  lang: 'es' | 'en';
  t: WidgetMessages;
  /** Vuelve al formulario de comentario (solo cambia de modo: no cierra ni olvida la sesión). */
  onBack?: () => void;
}

const SAVED_FLASH_MS = 3000;
/** Códigos con los que la API rechaza guardar o finalizar: la sesión pudo cerrarse, caducar o cambiar. */
const REJECTIONS: readonly UatErrorCode[] = ['unavailable', 'expired', 'revoked', 'readOnly', 'notAllowed', 'stale', 'incomplete'];

function errorCode(error: unknown): UatErrorCode {
  return error instanceof UatApiError ? error.code : 'unknown';
}

/**
 * Modo «Sesión UAT». El token vive solo aquí (ref + sessionStorage del iframe): no se guarda en estado de React que
 * se pinte, no se envía al anfitrión, no se escribe en consola y no va en ninguna query string.
 */
export default function UatPanel({ bridge, active, lang, t, onBack }: Props) {
  const config = useMemo<UatApiConfig>(() => ({ baseUrl: apiUrl }), []);
  const tokenRef = useRef<string | null>(null);
  const retryToken = useRef<string | null>(null);
  const mounted = useRef(true);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const activeRef = useRef(active);
  activeRef.current = active;
  const savedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [initialToken] = useState(() => loadUatToken());
  const [phase, setPhase] = useState<'entry' | 'loading' | 'session'>(initialToken ? 'loading' : 'entry');
  const [restoring, setRestoring] = useState(Boolean(initialToken));
  const [entryError, setEntryError] = useState<UatErrorCode | 'format' | null>(null);
  const [canRetry, setCanRetry] = useState(false);
  const [data, setData] = useState<UatSessionData | null>(null);
  const [drafts, setDrafts] = useState<Record<string, UatDraft | undefined>>({});
  const [activeKey, setActiveKey] = useState<string | undefined>(undefined);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [caseErrors, setCaseErrors] = useState<Record<string, UatErrorCode | undefined>>({});
  const [notice, setNotice] = useState<UatErrorCode | null>(null);
  const [finishing, setFinishing] = useState(false);
  const [finishError, setFinishError] = useState<UatErrorCode | null>(null);
  const [capture, setCapture] = useState<{ caseId: string; status: CaptureStatus } | null>(null);
  const [imageRequest, setImageRequest] = useState<{ caseId: string; id: number; dataUrl: string; onHandled: () => void } | null>(null);
  // Captura recibida que aún no se ha insertado: está en el editor.
  const [pendingCapture, setPendingCapture] = useState<{ caseId: string; seq: number; original: string } | null>(null);
  const returnFocusCase = useRef<string | null>(null);
  const [focusTick, setFocusTick] = useState(0);
  const captureTarget = useRef<string | null>(null);
  const lastCapture = useRef(0);

  const requestFocus = useCallback(() => setFocusTick(n => n + 1), []);

  const endSession = useCallback(
    (error: UatErrorCode | null) => {
      clearUatToken();
      tokenRef.current = null;
      retryToken.current = null;
      setData(null);
      setDrafts({});
      setCaseErrors({});
      setNotice(null);
      setFinishError(null);
      setCapture(null);
      setImageRequest(null);
      setPendingCapture(null);
      captureTarget.current = null;
      setEntryError(error);
      setCanRetry(false);
      setRestoring(false);
      setPhase('entry');
      requestFocus();
    },
    [requestFocus],
  );

  const openToken = useCallback(
    async (token: string, isRestore: boolean) => {
      setPhase('loading');
      setRestoring(isRestore);
      setEntryError(null);
      setCanRetry(false);
      try {
        const session = await fetchUatSession(config, token);
        if (!mounted.current) return;
        tokenRef.current = token;
        retryToken.current = null;
        saveUatToken(token);
        setData(session);
        setDrafts({});
        setCaseErrors({});
        setNotice(null);
        setFinishError(null);
        setActiveKey(firstPendingCaseId(session.cases));
        setPhase('session');
        requestFocus();
      } catch (error) {
        if (!mounted.current) return;
        const code = errorCode(error);
        const fatal = UAT_FATAL_ERRORS.includes(code);
        // Si la API rechaza el token, no se vuelve a ofrecer; un fallo de red al restaurar conserva el token y deja reintentar.
        if (fatal) {
          clearUatToken();
          tokenRef.current = null;
          retryToken.current = null;
        } else if (isRestore) {
          retryToken.current = token;
        }
        setEntryError(code);
        setCanRetry(isRestore && !fatal);
        setRestoring(false);
        setPhase('entry');
        requestFocus();
      }
    },
    [config, requestFocus],
  );

  useEffect(() => {
    mounted.current = true;
    if (initialToken) void openToken(initialToken, true);
    return () => {
      mounted.current = false;
      if (savedTimer.current) clearTimeout(savedTimer.current);
    };
    // Solo al montar: restaura la sesión guardada.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Foco a la cabecera de la pantalla nueva (tras una acción de la persona, no al cambiar de modo).
  useEffect(() => {
    if (!focusTick) return;
    const timer = setTimeout(() => {
      if (activeRef.current) headingRef.current?.focus();
    }, 60);
    return () => clearTimeout(timer);
  }, [focusTick]);

  // Al volver a este modo desde «Comentario», el foco va a la cabecera (no se pierde en body).
  const wasActive = useRef(active);
  useEffect(() => {
    if (active && !wasActive.current) requestFocus();
    wasActive.current = active;
  }, [active, requestFocus]);

  // Al abrir el panel estando en este modo, el foco vuelve a la cabecera.
  useEffect(() => {
    if (active && bridge.openedTick) requestFocus();
  }, [bridge.openedTick, active, requestFocus]);

  // Resultado de la captura pedida desde este modo (el enrutado ya descarta las del otro).
  useEffect(() => {
    const outcome = bridge.capture;
    if (!outcome || outcome.seq === lastCapture.current) return;
    lastCapture.current = outcome.seq;
    const caseId = captureTarget.current;
    if (!caseId) return;
    captureTarget.current = null;
    if ('dataUrl' in outcome) {
      setCapture(null);
      // No se inserta todavía: primero pasa por el editor (p. ej. para difuminar datos sensibles).
      setPendingCapture({ caseId, seq: outcome.seq, original: outcome.dataUrl });
    } else {
      setCapture({ caseId, status: outcome.error });
    }
  }, [bridge.capture]);

  // El editor solo vive mientras el modo está a la vista y el caso sigue admitiendo la imagen; si no, se descarta.
  const editorCapture =
    pendingCapture && active && phase === 'session' && data && canAttachUatCapture(data, pendingCapture.caseId) ? pendingCapture : null;
  const editing = editorCapture !== null;
  const editingCaseId = editorCapture?.caseId;
  useEffect(() => {
    if (pendingCapture && !editing) setPendingCapture(null);
  }, [pendingCapture, editing]);

  // El caso queda abierto detrás del editor, aunque se hubiera cambiado de caso mientras se tomaba la foto.
  useEffect(() => {
    if (editingCaseId) setActiveKey(editingCaseId);
  }, [editingCaseId]);

  // El editor necesita más espacio: pide al anfitrión ampliar el panel y lo devuelve al cerrar o desmontar.
  const { setLayout } = bridge;
  useEffect(() => {
    if (!editing) return;
    setLayout('expanded');
    return () => setLayout('normal');
  }, [editing, setLayout]);

  // Si el panel se cierra y se vuelve a abrir con el editor abierto, el anfitrión lo recoloca en tamaño normal.
  const editingRef = useRef(false);
  editingRef.current = editing;
  useEffect(() => {
    if (bridge.openedTick && editingRef.current) setLayout('expanded');
  }, [bridge.openedTick, setLayout]);

  // Al guardar o cancelar en el editor, el foco vuelve al botón de captura del caso.
  useEffect(() => {
    const caseId = returnFocusCase.current;
    if (editing || !caseId) return;
    returnFocusCase.current = null;
    document.getElementById(uatCaptureButtonId(caseId))?.querySelector('button')?.focus();
  }, [editing]);

  const closeEditor = () => {
    returnFocusCase.current = editorCapture?.caseId ?? null;
    setPendingCapture(null);
  };

  const onEditorSave = (result: { dataUrl: string; shapes: Shape[] }) => {
    if (!editorCapture) return;
    const { caseId, seq, original } = editorCapture;
    setImageRequest({
      caseId,
      id: seq,
      dataUrl: uatCaptureImage(original, result),
      onHandled: () => setImageRequest(current => (current?.id === seq ? null : current)),
    });
    closeEditor();
  };

  /** Vuelve a pedir la sesión. Si ya no existe (403/404), sale a la entrada con el aviso unificado de «no disponible». */
  const reload = useCallback(async (): Promise<UatSessionData | null> => {
    const token = tokenRef.current;
    if (!token) return null;
    try {
      const session = await fetchUatSession(config, token);
      if (mounted.current) setData(session);
      return session;
    } catch (error) {
      const code = errorCode(error);
      if (!mounted.current) return null;
      if (UAT_FATAL_ERRORS.includes(code)) endSession('unavailable');
      else setNotice(code);
      return null;
    }
  }, [config, endSession]);

  /**
   * Un rechazo al guardar o finalizar (la API real manda 403 «Forbidden» sin motivo): se recarga la sesión para saber
   * qué pasó. Cerrada → vista finalizada con aviso; sigue activa → aviso, conservando los borradores.
   */
  const recoverFromRejection = useCallback(
    async (code: UatErrorCode): Promise<boolean> => {
      if (code === 'invalid') {
        endSession('unavailable');
        return true;
      }
      if (!REJECTIONS.includes(code)) return false;
      setCaseErrors({});
      const session = await reload();
      if (session && mounted.current) {
        setNotice(isSessionClosed(session.session) ? 'readOnly' : code === 'stale' || code === 'incomplete' ? code : 'notAllowed');
      }
      return true;
    },
    [reload, endSession],
  );

  const onOpen = (code: string) => {
    const token = parseUatSessionCode(code);
    if (!token) {
      setEntryError('format');
      setCanRetry(false);
      return;
    }
    void openToken(token, false);
  };

  const updateDraft = (caseId: string, patch: UatDraft) => {
    setDrafts(current => ({ ...current, [caseId]: { ...current[caseId], ...patch } }));
    setCaseErrors(current => (current[caseId] ? { ...current, [caseId]: undefined } : current));
    setSavedId(current => (current === caseId ? null : current));
  };

  const save = async (caseId: string) => {
    const token = tokenRef.current;
    const item = data?.cases.find(candidate => candidate.documentId === caseId);
    if (!token || !data || !item || savingId) return;
    const body = buildUatSaveBody(item, drafts[caseId], permissionsOf(data.session));
    if (!Object.keys(body).length) return;
    setSavingId(caseId);
    setCaseErrors(current => ({ ...current, [caseId]: undefined }));
    try {
      const update = await saveUatResult(config, token, caseId, body);
      if (!mounted.current) return;
      setData(current =>
        current ? { ...current, cases: current.cases.map(c => (c.documentId === caseId ? { ...c, ...update } : c)) } : current,
      );
      setDrafts(current => {
        const next = { ...current };
        delete next[caseId];
        return next;
      });
      setSavedId(caseId);
      if (savedTimer.current) clearTimeout(savedTimer.current);
      savedTimer.current = setTimeout(() => setSavedId(current => (current === caseId ? null : current)), SAVED_FLASH_MS);
    } catch (error) {
      if (!mounted.current) return;
      const code = errorCode(error);
      if (await recoverFromRejection(code)) return;
      setCaseErrors(current => ({ ...current, [caseId]: code }));
    } finally {
      if (mounted.current) setSavingId(null);
    }
  };

  const finish = async () => {
    const token = tokenRef.current;
    if (!token || !data || finishing) return;
    setFinishing(true);
    setFinishError(null);
    setNotice(null);
    try {
      const session = await completeUatSession(config, token);
      if (!mounted.current) return;
      setData(session);
      setDrafts({});
    } catch (error) {
      if (!mounted.current) return;
      const code = errorCode(error);
      if (!(await recoverFromRejection(code))) setFinishError(code);
    } finally {
      if (mounted.current) setFinishing(false);
    }
  };

  const requestCapture = (caseId: string) => {
    captureTarget.current = caseId;
    setCapture({ caseId, status: 'capturing' });
    bridge.requestCapture();
  };

  if (phase === 'session' && data) {
    return (
      <div className="relative h-full">
        <div className="h-full" inert={editing}>
          <UatSessionView
            data={data}
            drafts={drafts}
            t={t}
            lang={lang}
            headingRef={headingRef}
            activeKey={activeKey}
            savingId={savingId}
            savedId={savedId}
            caseErrors={caseErrors}
            notice={notice}
            finishing={finishing}
            finishError={finishError}
            captureSupported={bridge.init?.captureSupported ?? false}
            capture={capture}
            // Con el caso guardándose el editor de texto está deshabilitado y descartaría la imagen: se entrega al terminar.
            imageRequest={imageRequest?.caseId === savingId ? null : imageRequest}
            onActiveKey={setActiveKey}
            onDraft={updateDraft}
            onSave={caseId => void save(caseId)}
            onCapture={requestCapture}
            onFinish={() => void finish()}
            onLeave={() => endSession(null)}
            onClose={bridge.close}
            onBack={onBack}
          />
        </div>
        {editorCapture && (
          <ScreenshotEditor
            key={editorCapture.seq}
            original={editorCapture.original}
            initialShapes={[]}
            t={t}
            onSave={onEditorSave}
            onCancel={closeEditor}
          />
        )}
      </div>
    );
  }

  if (phase === 'loading' && restoring) {
    return (
      <div className="flex h-full min-h-0 flex-col bg-white">
        <div role="status" className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
          <Spin />
          <h1 ref={headingRef} tabIndex={-1} className="m-0 text-sm font-normal text-qa-secondary outline-none">
            {t.uat.loading}
          </h1>
        </div>
        <footer className="shrink-0 border-t border-qa-border bg-white px-4 py-3">
          <Button htmlType="button" size="large" block className="!h-11" onClick={bridge.close}>
            {t.close}
          </Button>
        </footer>
      </div>
    );
  }

  return (
    <UatEntry
      t={t}
      headingRef={headingRef}
      loading={phase === 'loading'}
      error={entryError}
      canRetry={canRetry}
      onOpen={onOpen}
      onRetry={() => retryToken.current && void openToken(retryToken.current, true)}
      onClose={bridge.close}
      onBack={onBack}
    />
  );
}

