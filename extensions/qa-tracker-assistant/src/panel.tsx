// Primero: registra los textos en español que usa el código compartido con la web.
import './i18n-setup';
import {useCallback, useEffect, useState} from 'react';
import {createRoot} from 'react-dom/client';
import {ConfigProvider} from 'antd';
import {connect, permissionOrigins} from './browser';
import {Spinner} from './components/Spinner';
import type {NoticeData} from './components/Notice';
import {AssistantError, PROFILES, makeApi, type Api, type Profile} from './core';
import {explainError} from './errors';
import {useFontScale} from './components/FontSizeControl';
import {initFontScale} from './font-scale';
import {clearConnection, clearLast, readConnection, readLast, writeLast} from './session-store';
import {t} from './strings';
import {describeActiveTab, watchActiveTab, type TabContext} from './tab-context';
import {resolveUatLink} from './uat-link';
import type {UatDetail} from './uat-types';
import {ExplorerWorkspace} from './views/ExplorerWorkspace';
import {Home} from './views/Home';
import {RunPicker} from './views/RunPicker';
import {UatWorkspace} from './views/UatWorkspace';
import './panel.css';
declare const chrome: any;

type View =
  | {name: 'loading'}
  | {name: 'home'}
  | {name: 'picker'}
  | {name: 'explorer'; runId: string}
  | {name: 'uat'; profile: Profile; api: Api; url: string; data: UatDetail; caseId?: string};

type Connection = {profile: Profile; api: Api};

const uatOrigins = (profile: Profile) => ({origins: permissionOrigins({...profile, web: profile.api})});

function appVersion(): string {
  try {
    return chrome.runtime?.getManifest?.()?.version ?? '';
  } catch {
    return '';
  }
}

function App() {
  const [view, setView] = useState<View>({name: 'loading'});
  const [connection, setConnection] = useState<Connection | null>(null);
  const [homeNotice, setHomeNotice] = useState<NoticeData | null>(null);
  const [tab, setTab] = useState<TabContext>({kind: 'other'});
  const version = appVersion();
  const clearNotice = useCallback(() => setHomeNotice(null), []);

  // Mantiene al día qué hay en la pestaña activa (sin leer credenciales).
  useEffect(() => {
    let counter = 0;
    const refresh = () => {
      const mine = ++counter;
      void describeActiveTab(PROFILES).then(next => {
        if (mine === counter) setTab(next);
      });
    };
    refresh();
    const stop = watchActiveTab(refresh);
    return () => {
      counter++;
      stop();
    };
  }, []);

  // Al abrir el panel: vuelve a donde estaba la persona, o muestra Inicio explicando por qué.
  useEffect(() => {
    let alive = true;
    (async () => {
      const [last, stored] = await Promise.all([readLast(), readConnection()]);
      if (!alive) return;
      const storedProfile = stored ? PROFILES.find(profile => profile.id === stored.profileId) : undefined;
      const restoredConnection = stored && storedProfile ? {profile: storedProfile, api: makeApi(storedProfile.id, stored.jwt)} : null;

      if (last?.mode === 'uat' && last.uatUrl) {
        const link = resolveUatLink(last.uatUrl, PROFILES);
        let granted = false;
        try {
          granted = !!link && !!(await chrome.permissions.contains(uatOrigins(link.profile)));
        } catch {
          granted = false;
        }
        if (link && granted) {
          try {
            const api = makeApi(link.profile.id);
            const data = (await api.loadUat(link.url)) as UatDetail;
            if (!alive) return;
            if (restoredConnection) setConnection(restoredConnection);
            setView({name: 'uat', profile: link.profile, api, url: link.url, data, caseId: last.caseId});
          } catch (error) {
            if (!alive) return;
            if (restoredConnection) setConnection(restoredConnection);
            setHomeNotice({type: 'error', text: explainError(error, 'uat-open')});
            setView({name: 'home'});
          }
          return;
        }
      }

      if (restoredConnection) {
        setConnection(restoredConnection);
        const sameProfile = last?.mode === 'explorer' && last.profileId === restoredConnection.profile.id;
        setView(sameProfile && last?.runId ? {name: 'explorer', runId: last.runId} : {name: 'picker'});
        return;
      }
      setView({name: 'home'});
    })().catch(() => alive && setView({name: 'home'}));
    return () => {
      alive = false;
    };
  }, []);

  async function openUat(url: string): Promise<void> {
    const link = resolveUatLink(url, PROFILES);
    if (!link) return;
    setHomeNotice(null);
    try {
      // El permiso se pide en el mismo clic de la persona, antes de cualquier otra espera.
      const granted = await chrome.permissions.request(uatOrigins(link.profile));
      if (!granted) throw new AssistantError(t('uat.permissionDenied'));
      const api = makeApi(link.profile.id);
      const data = (await api.loadUat(link.url)) as UatDetail;
      setView({name: 'uat', profile: link.profile, api, url: link.url, data});
      void writeLast({v: 1, mode: 'uat', profileId: link.profile.id, uatUrl: link.url});
    } catch (error) {
      setHomeNotice({type: 'error', text: explainError(error, 'uat-open')});
    }
  }

  async function connectToQaTracker(profile: Profile, acknowledged: boolean): Promise<void> {
    setHomeNotice(null);
    try {
      const jwt = await connect(profile, acknowledged);
      setConnection({profile, api: makeApi(profile.id, jwt)});
      setView({name: 'picker'});
      void writeLast({v: 1, mode: 'explorer', profileId: profile.id});
    } catch (error) {
      setHomeNotice({type: 'error', text: explainError(error, 'connect')});
    }
  }

  async function disconnect(): Promise<void> {
    const removed = await clearConnection();
    await clearLast();
    setConnection(null);
    setView({name: 'home'});
    setHomeNotice(removed ? null : {type: 'warning', text: t('app.disconnectFailed')});
  }

  const handleSessionExpired = useCallback(() => {
    void clearConnection();
    void clearLast();
    setConnection(null);
    setHomeNotice({type: 'error', text: t('error.sessionExpired')});
    setView({name: 'home'});
  }, []);

  function openRun(runId: string) {
    if (!connection) return;
    setView({name: 'explorer', runId});
    void writeLast({v: 1, mode: 'explorer', profileId: connection.profile.id, runId});
  }

  function backToPicker() {
    setView({name: 'picker'});
    if (connection) void writeLast({v: 1, mode: 'explorer', profileId: connection.profile.id});
  }

  function leaveUat() {
    void clearLast();
    setView({name: 'home'});
  }

  const goHome = () => setView({name: 'home'});
  const goPicker = () => (connection ? setView({name: 'picker'}) : goHome());

  if (view.name === 'loading') {
    return (
      <main className="screen">
        <Spinner label={t('app.opening')} />
      </main>
    );
  }
  if (view.name === 'picker' && connection) {
    return <RunPicker api={connection.api} profile={connection.profile} tab={tab} onHome={goHome} onOpenRun={openRun} onSessionExpired={handleSessionExpired} />;
  }
  if (view.name === 'explorer' && connection) {
    return (
      <ExplorerWorkspace
        key={view.runId}
        api={connection.api}
        profile={connection.profile}
        runId={view.runId}
        onBack={backToPicker}
        onSessionExpired={handleSessionExpired}
      />
    );
  }
  if (view.name === 'uat') {
    const current = view;
    return (
      <UatWorkspace
        key={current.url}
        api={current.api}
        profile={current.profile}
        url={current.url}
        initialData={current.data}
        initialCaseId={current.caseId}
        onNavigate={caseId => void writeLast({v: 1, mode: 'uat', profileId: current.profile.id, uatUrl: current.url, ...(caseId ? {caseId} : {})})}
        onChangeLink={leaveUat}
      />
    );
  }
  return (
    <Home
      tab={tab}
      connectedProfile={connection?.profile}
      notice={homeNotice}
      onCloseNotice={clearNotice}
      onOpenUat={openUat}
      onConnect={connectToQaTracker}
      onChooseRun={goPicker}
      onDisconnect={() => void disconnect()}
      version={version}
    />
  );
}

/** Los diálogos y tooltips de antd escalan con el tamaño de letra elegido (14 px es su tamaño base a 100 %). */
function Root() {
  const scale = useFontScale();
  return (
    <ConfigProvider theme={{token: {colorPrimary: '#123F68', borderRadius: 8, fontSize: 14 * scale}}}>
      <App />
    </ConfigProvider>
  );
}

// Antes de pintar nada: la preferencia de tamaño de letra se aplica de forma síncrona (sin parpadeo).
initFontScale();
const rootElement = document.getElementById('root')!;
createRoot(rootElement).render(<Root />);
