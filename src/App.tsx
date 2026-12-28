import { App as AntdApp, Badge, Layout, Menu, Button, Drawer, Typography, Spin, Tooltip } from 'antd';
import {
  CheckCircleOutlined,
  SettingOutlined,
  AppstoreOutlined,
  HistoryOutlined,
  ThunderboltOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  MenuOutlined,
  CloseOutlined,
  LogoutOutlined,
  BarChartOutlined,
  ArrowLeftOutlined,
  InfoCircleOutlined,
  LayoutOutlined,
  CommentOutlined,
  SafetyCertificateOutlined,
  CalendarOutlined,
  EllipsisOutlined,
} from '@ant-design/icons';
import { useQueryClient } from '@tanstack/react-query';
import { Suspense, lazy, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ClipboardList, ListTree } from 'lucide-react';
import { useAuthSession } from './modules/auth/context/AuthSessionProvider';
import { UserMenu } from './components/UserMenu';
import { useExploratoryNavigationGuard } from './modules/test-runs/components/ExploratoryNavigationGuard';
import { WhatsAppSupportButton } from './components/WhatsAppSupportButton';
import { ArchivedProjectBanner } from './modules/projects/components/ArchivedProjectBanner';
import { useProjectArchivedRefresh } from './modules/projects/hooks/useProjectArchivedRefresh';
import { useProjects } from './modules/projects/hooks/useProjects';
import { useUnarchiveProject } from './modules/projects/hooks/useUnarchiveProject';
import { useWorkspaceAccess } from './modules/workspace/hooks/useWorkspaceAccess';
import {
  getEntryWorkspaceView,
  resolveWorkspaceView,
  type WorkspaceViewKey,
} from './modules/workspace/utils/workspaceViews';
import { useRegressionCycleSummaries } from './modules/test-cycles/hooks/useRegressionCycleSummaries';
import { useSmokeCycleSummaries } from './modules/test-cycles/hooks/useSmokeCycleSummaries';
import type { Project } from './types';
import { useTranslation } from 'react-i18next';
import { appBranding } from './assets/branding';
import { qaBrand, qaPalette } from './theme/palette';
import { ObservationsBell } from './modules/observations/components/ObservationsBell';
import { useObservationNotifications } from './modules/observations/hooks/useObservations';
import { getPendingCountForProject } from './modules/observations/utils/observationSummary';
import { observacionesConfig } from './config';
import { useAppLanguage } from './i18n/LanguageProvider';
import { useMediaQuery } from './hooks/useMediaQuery';
import { AccessRestrictedScreen } from './components/system/AccessRestrictedScreen';
import { ServiceUnavailableScreen } from './components/system/ServiceUnavailableScreen';
import { NotFoundScreen } from './components/system/NotFoundScreen';
import { SessionExpiredModal } from './components/system/SessionExpiredModal';

const Dashboard = lazy(() => import('./components/Dashboard'));
const FunctionalityList = lazy(() => import('./components/FunctionalityList'));
const QaPlanningPage = lazy(() => import('./components/QaPlanningPage'));
const TestExecutionView = lazy(() => import('./components/TestExecutionView'));
const RegressionCycles = lazy(() => import('./components/RegressionCycles'));
const SmokeCycles = lazy(() => import('./components/SmokeCycles'));
const TestPlanView = lazy(() => import('./components/TestPlanView'));
const Reports = lazy(() => import('./components/Reports'));
const ProjectManagement = lazy(() => import('./components/ProjectManagement'));
const Settings = lazy(() => import('./components/Settings'));
const AboutView = lazy(() => import('./components/AboutView'));
const CreateProjectModal = lazy(() => import('./components/CreateProjectModal'));
const AuthPage = lazy(() => import('./modules/auth/components/AuthPage'));
const PublicLandingPage = lazy(
  () => import('./modules/public/components/landing/LandingPage'),
);
const PublicUatSessionPage = lazy(
  () => import('./modules/test-runs/components/PublicUatSessionPage'),
);
const TermsPage = lazy(() => import('./modules/legal/components/TermsPage'));
const PrivacyPage = lazy(() => import('./modules/legal/components/PrivacyPage'));
const AIPolicyPage = lazy(() => import('./modules/legal/components/AIPolicyPage'));
const StoryMapPage = lazy(() => import('./modules/storymap/components/StoryMapPage'));
const CanvasWorkspace = lazy(() => import('./modules/canvas/CanvasWorkspace'));
const PersonalNotesPage = lazy(
  () => import('./modules/personal-notes/components/PersonalNotesPage'),
);
const WorkspaceCalendarPage = lazy(
  () => import('./modules/calendar/components/WorkspaceCalendarPage'),
);
const ObservationsPage = lazy(
  () => import('./modules/observations/components/ObservationsPage'),
);
const ObservationWidget = lazy(
  () => import('./modules/observations/embed/ObservationWidget'),
);
const SuperadminView = lazy(() => import('./components/SuperadminView'));
const AutomationConnectionsPage = lazy(() => import('./modules/automation/components/AutomationConnectionsPage'));
const PersonalIntegrationsPage = lazy(() => import('./modules/jira/components/PersonalIntegrationsPage'));
const JiraOAuthCallback = lazy(() => import('./modules/jira/components/JiraOAuthCallback'));

const { Header, Content, Sider } = Layout;
const { Text } = Typography;

type ParsedRoute =
  | { type: 'projects' }
  | { type: 'superadmin' }
  | { type: 'notes' }
  | { type: 'calendar' }
  | { type: 'legacy_edit'; projectId: string }
  | { type: 'workspace'; projectId: string; scene: string }
  | { type: 'legacy_workspace'; scene: string }
  | { type: 'unknown' };

type PublicView = 'terms' | 'privacy' | 'ai-policy' | 'public-uat' | 'auth' | 'landing';

const SELECTED_PROJECT_STORAGE_KEY = 'qa_tracker_selected_project_id';
const SELECTED_PROJECT_OWNER_STORAGE_KEY = 'qa_tracker_selected_project_owner';

const WORKSPACE_VIEW_TO_PATH: Record<WorkspaceViewKey, string> = {
  dashboard: 'dashboard',
  functionalities: 'functionalities',
  qa_planning: 'qa-planning',
  storymap: 'story-map',
  canvas: 'canvas',
  observations: 'observations',
  testing: 'testing',
  plans: 'plans',
  regression_cycles: 'regression-cycles',
  smoke_cycles: 'smoke-cycles',
  reports: 'reports',
  config: 'config',
  about: 'about',
};

const SCENE_TO_WORKSPACE_VIEW: Record<string, WorkspaceViewKey> = {
  dashboard: 'dashboard',
  functionalities: 'functionalities',
  qa_planning: 'qa_planning',
  'qa-planning': 'qa_planning',
  storymap: 'storymap',
  'story-map': 'storymap',
  canvas: 'canvas',
  observations: 'observations',
  observaciones: 'observations',
  testing: 'testing',
  plans: 'plans',
  regression_cycles: 'regression_cycles',
  'regression-cycles': 'regression_cycles',
  smoke_cycles: 'smoke_cycles',
  'smoke-cycles': 'smoke_cycles',
  reports: 'reports',
  coverage: 'testing',
  config: 'config',
  about: 'about',
};

/** Vista de una escena de la URL; `undefined` si no existe (sin tomar claves heredadas del objeto). */
function sceneToWorkspaceView(scene: string): WorkspaceViewKey | undefined {
  return Object.prototype.hasOwnProperty.call(SCENE_TO_WORKSPACE_VIEW, scene)
    ? SCENE_TO_WORKSPACE_VIEW[scene]
    : undefined;
}

function routeForProjectWorkspace(projectId: string, view: WorkspaceViewKey) {
  return `/projects/${encodeURIComponent(projectId)}/${WORKSPACE_VIEW_TO_PATH[view]}`;
}

function routeForNotes() {
  return '/notes';
}

function decodePathSegment(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function parseRoute(pathname: string): ParsedRoute {
  if (pathname === '/' || pathname === '') {
    return { type: 'projects' };
  }

  const normalized = pathname.endsWith('/') && pathname !== '/' ? pathname.slice(0, -1) : pathname;

  if (normalized === '/notes') {
    return { type: 'notes' };
  }

  if (normalized === '/calendar') {
    return { type: 'calendar' };
  }

  if (normalized === '/superadmin') {
    return { type: 'superadmin' };
  }

  const editMatch = normalized.match(/^\/edit-project\/([^/]+)$/);
  if (editMatch) {
    return { type: 'legacy_edit', projectId: decodePathSegment(editMatch[1]) };
  }

  const workspaceMatch = normalized.match(/^\/projects\/([^/]+)\/([^/]+)$/);
  if (workspaceMatch) {
    return {
      type: 'workspace',
      projectId: decodePathSegment(workspaceMatch[1]),
      scene: decodePathSegment(workspaceMatch[2]),
    };
  }

  const singleSegmentMatch = normalized.match(/^\/([^/]+)$/);
  if (singleSegmentMatch) {
    return { type: 'legacy_workspace', scene: decodePathSegment(singleSegmentMatch[1]) };
  }

  return { type: 'unknown' };
}

function renderWorkspaceContent(view: WorkspaceViewKey, currentProject: Project) {
  switch (view) {
    case 'dashboard':
      return <Dashboard projectId={currentProject.id} />;
    case 'regression_cycles':
      return <RegressionCycles projectId={currentProject.id} />;
    case 'smoke_cycles':
      return <SmokeCycles projectId={currentProject.id} />;
    case 'functionalities':
      return <FunctionalityList key="functionalities" projectId={currentProject.id} />;
    case 'qa_planning':
      return <QaPlanningPage projectId={currentProject.id} />;
    case 'storymap':
      return <StoryMapPage projectId={currentProject.id} />;
    case 'canvas':
      return <CanvasWorkspace key={currentProject.id} projectId={currentProject.id} />;
    case 'observations':
      return <ObservationsPage key={currentProject.id} projectId={currentProject.id} />;
    case 'testing':
      return <TestExecutionView projectId={currentProject.id} />;
    case 'plans':
      return <TestPlanView projectId={currentProject.id} />;
    case 'reports':
      return <Reports projectId={currentProject.id} />;
    case 'config':
      return <Settings projectId={currentProject.id} />;
    case 'about':
      return <AboutView project={currentProject} />;
    default:
      return <Dashboard projectId={currentProject.id} />;
  }
}

function PageLoader() {
  const { t } = useTranslation();
  return (
    <div className="flex min-h-[320px] items-center justify-center">
      <div className="flex flex-col items-center gap-3 rounded-3xl border border-slate-100 bg-white px-8 py-10 shadow-sm">
        <Spin size="large" />
        <Text type="secondary">{t('admin.app.loadingView')}</Text>
      </div>
    </div>
  );
}

function getPersistedProjectId() {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem(SELECTED_PROJECT_STORAGE_KEY);
}

function normalizePublicPathname(pathname: string) {
  return pathname.endsWith('/') && pathname !== '/' ? pathname.slice(0, -1) : pathname;
}

/** Jira y automatización quedan fuera de Developer y Designer: sin rol conocido se espera, y luego se redirige. */
function HiddenFromCollaborators({ children }: { children: ReactNode }) {
  const { isCollaborator, isLoading, activeRoleCode } = useWorkspaceAccess();
  if (isLoading && !activeRoleCode) return <PageLoader />;
  if (isCollaborator) return <Navigate to="/" replace />;
  return <Suspense fallback={<PageLoader />}>{children}</Suspense>;
}

export default function App() {
  const { t } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const { status, isAuthenticated, user, logout, sessionNotice, dismissSessionNotice, retrySession } =
    useAuthSession();
  const hideWhatsAppSupportButton = location.pathname === '/superadmin';
  const hasInvitationFlow = Boolean(new URLSearchParams(location.search).get('invitation'));
  const hasPasswordRecoveryFlow = location.pathname === '/reset-password' ||
    (location.pathname === '/auth' && new URLSearchParams(location.search).get('mode') === 'forgot-password');
  const publicView = useMemo<PublicView>(() => {
    const normalizedPath = normalizePublicPathname(location.pathname);

    if (normalizedPath === '/terminos') return 'terms';
    if (normalizedPath === '/privacidad') return 'privacy';
    if (normalizedPath === '/uso-ia') return 'ai-policy';
    if (/^\/uat\/[^/]+$/.test(normalizedPath)) return 'public-uat';
    if (normalizedPath !== '/') return 'auth';

    const searchParams = new URLSearchParams(location.search);
    const requestedMode = searchParams.get('mode');
    const hasAuthMode =
      requestedMode === 'login' ||
      requestedMode === 'signup' ||
      requestedMode === 'forgot-password';
    const hasResetCode = Boolean(searchParams.get('code'));

    return !hasInvitationFlow && !hasAuthMode && !hasResetCode ? 'landing' : 'auth';
  }, [location.pathname, location.search, hasInvitationFlow]);

  if (status === 'loading') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center gap-4">
          <img
            src={appBranding.logoUrl}
            alt={qaBrand.name}
            className="h-14 w-14 rounded-2xl object-cover shadow-lg"
          />
          <Spin size="large" />
          <Text type="secondary">{t('admin.app.loadingWorkspace')}</Text>
        </div>
      </div>
    );
  }

  if (publicView === 'public-uat') {
    return (
      <Suspense fallback={<PageLoader />}>
        <PublicUatSessionPage />
      </Suspense>
    );
  }

  if (
    status === 'unavailable' &&
    publicView !== 'terms' &&
    publicView !== 'privacy' &&
    publicView !== 'ai-policy'
  ) {
    return <ServiceUnavailableScreen onRetry={retrySession} onLogout={logout} />;
  }

  if (
    !isAuthenticated &&
    !hasInvitationFlow &&
    !hasPasswordRecoveryFlow &&
    (sessionNotice === 'inactive_organization' || sessionNotice === 'inactive_membership') &&
    publicView !== 'terms' &&
    publicView !== 'privacy' &&
    publicView !== 'ai-policy'
  ) {
    return (
      <AccessRestrictedScreen
        reason={sessionNotice}
        onBackToLogin={() => {
          dismissSessionNotice();
          navigate('/auth?mode=login', { replace: true });
        }}
      />
    );
  }

  // Las páginas legales se ven igual con y sin sesión: sin cerrar sesión y sin pasar por el
  // espacio de trabajo (que redirigiría a `/`). El proyecto elegido sigue guardado en localStorage.
  if (isAuthenticated && user && (publicView === 'terms' || publicView === 'privacy' || publicView === 'ai-policy')) {
    return (
      <Suspense fallback={<PageLoader />}>
        {publicView === 'terms' ? <TermsPage /> : null}
        {publicView === 'privacy' ? <PrivacyPage /> : null}
        {publicView === 'ai-policy' ? <AIPolicyPage /> : null}
      </Suspense>
    );
  }

  if (!isAuthenticated || !user || (publicView === 'auth' && (hasInvitationFlow || hasPasswordRecoveryFlow))) {
    return (
      <>
        <Suspense fallback={<PageLoader />}>
          {publicView === 'landing' ? <PublicLandingPage /> : null}
          {publicView === 'terms' ? <TermsPage /> : null}
          {publicView === 'privacy' ? <PrivacyPage /> : null}
          {publicView === 'ai-policy' ? <AIPolicyPage /> : null}
          {publicView === 'auth' ? <AuthPage /> : null}
        </Suspense>
        <SessionExpiredModal
          open={sessionNotice === 'expired'}
          onClose={dismissSessionNotice}
          onLogin={() => {
            dismissSessionNotice();
            if (publicView === 'landing') navigate('/auth?mode=login');
          }}
        />
      </>
    );
  }

  return (
    <>
      {location.pathname === '/settings/integrations/jira/callback' ? <HiddenFromCollaborators><JiraOAuthCallback /></HiddenFromCollaborators> : location.pathname === '/settings/integrations' ? <HiddenFromCollaborators><PersonalIntegrationsPage /></HiddenFromCollaborators> : location.pathname === '/automation/connect' ? <HiddenFromCollaborators><AutomationConnectionsPage /></HiddenFromCollaborators> : <WorkspaceApp currentUser={user} onLogout={logout} />}
      {hideWhatsAppSupportButton ? null : <WhatsAppSupportButton />}
      {observacionesConfig.enabled ? <ObservationsWidgetMount user={user} /> : null}
    </>
  );
}

const OBSERVATION_WIDGET_OFFSET = { bottom: 88 };
const OBSERVATION_WIDGET_APP = { name: 'QA Tracker' };

/** Módulo de la observación: la escena de /projects/:projectId/:scene o, si no, el primer segmento. */
function getObservationModule(path: string) {
  const segments = path.split('?')[0].split('#')[0].split('/').filter(Boolean);
  if (segments[0] === 'projects' && segments[2]) return decodePathSegment(segments[2]);
  return segments[0] ? decodePathSegment(segments[0]) : undefined;
}

/** Monta el widget flotante "Enviar comentario" apilado encima del botón de WhatsApp. */
function ObservationsWidgetMount({
  user,
}: {
  user: { id: string | number; username: string; email: string };
}) {
  const { language } = useAppLanguage();
  const widgetConfig = useMemo(
    () => ({
      apiUrl: observacionesConfig.apiUrl,
      projectKey: observacionesConfig.key,
      widgetUrl: observacionesConfig.widgetUrl,
      profile: observacionesConfig.profile,
    }),
    [],
  );
  const reporter = useMemo(
    () => ({ name: user.username, email: user.email, externalId: String(user.id) }),
    [user.username, user.email, user.id],
  );

  return (
    <Suspense fallback={null}>
      <ObservationWidget
        {...widgetConfig}
        app={OBSERVATION_WIDGET_APP}
        lang={language}
        reporter={reporter}
        offset={OBSERVATION_WIDGET_OFFSET}
        getModule={getObservationModule}
      />
    </Suspense>
  );
}

function WorkspaceApp({
  currentUser,
  onLogout,
}: {
  currentUser: { username: string; email: string; isSuperAdmin?: boolean };
  onLogout: () => void;
}) {
  const { t } = useTranslation();
  const { message } = AntdApp.useApp();
  const { guardAction } = useExploratoryNavigationGuard();
  const {
    isViewer,
    isCollaborator,
    activeRoleCode,
    activeRoleName,
    isSuperAdmin,
    canAccessSettings,
    canArchiveProject,
    activeMembership,
    isLoading: isWorkspaceLoading,
  } = useWorkspaceAccess();
  // Mientras no se sabe el rol no se monta ninguna vista ni se lanzan sus consultas.
  const isRoleUnknown = isWorkspaceLoading && !activeRoleCode;
  const navigate = useNavigate();
  const location = useLocation();
  // Otra persona archivó el proyecto mientras se editaba: aviso del servidor y espacio de trabajo al día.
  const notifyProjectArchived = useCallback(
    (text: string) => message.warning({ key: 'project-archived', content: text }),
    [message],
  );
  useProjectArchivedRefresh(notifyProjectArchived);
  const { restore: restoreProject, isRestoring } = useUnarchiveProject({
    // Sin cupo, el flujo de ampliar el plan vive en la lista de proyectos (igual que al crear uno).
    onViewPlans: () => navigate('/'),
    viewPlansLabel: t('project.archived.go_to_projects'),
  });
  const { data: projects = [], isLoading: isProjectsLoading } = useProjects();
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(getPersistedProjectId);
  const [collapsed, setCollapsed] = useState(false);
  const isDesktop = useMediaQuery('(min-width: 1024px)');
  const [navDrawerOpen, setNavDrawerOpen] = useState(false);
  const [isCreateProjectModalOpen, setIsCreateProjectModalOpen] = useState(false);
  const queryClient = useQueryClient();
  // Una sola consulta para la campana, las tarjetas y el menú lateral.
  const observationSummary = useObservationNotifications();
  const userInitial = currentUser.username.slice(0, 1).toUpperCase();
  const userDisplayName = currentUser.username?.trim() || currentUser.email.split('@')[0] || 'User';
  const globalRoleLabel = isSuperAdmin ? 'Superadmin' : undefined;
  const tenantRoleLabel = activeRoleName || undefined;

  const currentProject = useMemo(
    () => projects.find(project => project.id === selectedProjectId) || null,
    [projects, selectedProjectId],
  );
  // Developer y Designer no consultan ciclos (403): sin rol conocido tampoco se lanzan.
  const cycleSummariesProjectId = isRoleUnknown || isCollaborator ? undefined : currentProject?.id;
  const { data: regressionCycleSummaries = [] } = useRegressionCycleSummaries(cycleSummariesProjectId);
  const { data: smokeCycleSummaries = [] } = useSmokeCycleSummaries(cycleSummariesProjectId);
  const hasRegressionLegacy = regressionCycleSummaries.length > 0;
  const hasSmokeLegacy = smokeCycleSummaries.length > 0;

  const parsedRoute = useMemo(() => parseRoute(location.pathname), [location.pathname]);
  const pendingObservations = getPendingCountForProject(
    observationSummary,
    parsedRoute.type === 'workspace' ? parsedRoute.projectId : undefined,
  );
  // El menú móvil (Drawer) nunca se pliega: solo el lateral de escritorio.
  const isSidebarCollapsed = isDesktop && collapsed;

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const currentOwner = currentUser.email.trim().toLowerCase();
    const persistedOwner = window.localStorage.getItem(SELECTED_PROJECT_OWNER_STORAGE_KEY);

    if (persistedOwner && persistedOwner !== currentOwner) {
      window.localStorage.removeItem(SELECTED_PROJECT_STORAGE_KEY);
      window.localStorage.removeItem(SELECTED_PROJECT_OWNER_STORAGE_KEY);
      setSelectedProjectId(null);
    }

    window.localStorage.setItem(SELECTED_PROJECT_OWNER_STORAGE_KEY, currentOwner);
  }, [currentUser.email]);

  useEffect(() => {
    if (!selectedProjectId || projects.length === 0) return;
    const projectExists = projects.some(project => project.id === selectedProjectId);
    if (!projectExists) {
      setSelectedProjectId(null);
    }
  }, [projects, selectedProjectId]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!selectedProjectId) {
      window.localStorage.removeItem(SELECTED_PROJECT_STORAGE_KEY);
      return;
    }
    window.localStorage.setItem(SELECTED_PROJECT_STORAGE_KEY, selectedProjectId);
  }, [selectedProjectId]);

  useEffect(() => {
    if (parsedRoute.type !== 'workspace') return;
    if (!parsedRoute.projectId) return;
    if (selectedProjectId === parsedRoute.projectId) return;
    setSelectedProjectId(parsedRoute.projectId);
  }, [parsedRoute, selectedProjectId]);

  useEffect(() => {
    setNavDrawerOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (isDesktop) setNavDrawerOpen(false);
  }, [isDesktop]);

  useEffect(() => {
    if (typeof document === 'undefined') return;

    const title = qaBrand.name;
    document.title = title;

    const ensureLink = (rel: string) => {
      let link = document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
      if (!link) {
        link = document.createElement('link');
        link.rel = rel;
        document.head.appendChild(link);
      }
      return link;
    };

    ensureLink('icon').href = appBranding.faviconUrl;
    ensureLink('apple-touch-icon').href = appBranding.appleTouchIconUrl;
  }, []);

  const workspaceMenuItems = useMemo(
    () =>
      [
        { key: 'dashboard', icon: <AppstoreOutlined />, label: t('nav.dashboard') },
        {
          key: 'qa_planning',
          icon: <ClipboardList size={16} strokeWidth={1.8} />,
          label: t('admin.app.navStrategy'),
        },
        {
          key: 'testing',
          icon: <CheckCircleOutlined />,
          label: t('nav.testing'),
          className: 'testing-menu-item',
        },
        {
          key: 'functionalities',
          icon: <ListTree size={16} strokeWidth={1.8} />,
          label: t('nav.functionalities'),
        },
        { key: 'reports', icon: <BarChartOutlined />, label: t('nav.reports') },
        {
          key: 'more',
          // Plegado solo se ven iconos: el punto pasa de la etiqueta al icono.
          icon: isSidebarCollapsed && pendingObservations > 0
            ? <Badge dot color={qaPalette.primary}><EllipsisOutlined /></Badge>
            : <EllipsisOutlined />,
          label: pendingObservations > 0
            ? (
              <span className="inline-flex items-center gap-2">
                {t('admin.app.navMore')}
                <Badge dot color={qaPalette.primary} />
              </span>
            )
            : t('admin.app.navMore'),
          children: [
            { key: 'plans', icon: <CalendarOutlined />, label: t('nav.plans') },
            hasRegressionLegacy
              ? {
                  key: 'regression_cycles',
                  className: 'legacy-menu-item',
                  icon: <HistoryOutlined />,
                  label: (
                    <span className="flex flex-col items-start gap-0.5">
                      <span>{t('nav.regression')}</span>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase leading-none tracking-wide text-slate-500">
                        Legacy
                      </span>
                    </span>
                  ),
                }
              : null,
            hasSmokeLegacy
              ? {
                  key: 'smoke_cycles',
                  className: 'legacy-menu-item',
                  icon: <ThunderboltOutlined />,
                  label: (
                    <span className="flex flex-col items-start gap-0.5">
                      <span>{t('nav.smoke')}</span>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase leading-none tracking-wide text-slate-500">
                        Legacy
                      </span>
                    </span>
                  ),
                }
              : null,
            canAccessSettings
              ? { key: 'config', icon: <SettingOutlined />, label: t('nav.config') }
              : null,
            { key: 'about', icon: <InfoCircleOutlined />, label: t('nav.about') },
            { key: 'canvas', icon: <LayoutOutlined />, label: 'Canvas' },
            {
              key: 'observations',
              icon: <CommentOutlined />,
              label: pendingObservations > 0
                ? (
                  <span className="flex items-center justify-between gap-2">
                    <span className="truncate">{t('nav.observations')}</span>
                    <Badge
                      count={pendingObservations}
                      size="small"
                      color={qaPalette.primary}
                      title={t('observations.notifications.cardPillAria', { count: pendingObservations })}
                    />
                  </span>
                )
                : t('nav.observations'),
            },
          ].filter(Boolean),
        },
      ].filter(Boolean),
    [canAccessSettings, hasRegressionLegacy, hasSmokeLegacy, isSidebarCollapsed, pendingObservations, t],
  );

  // Developer y Designer: solo Acerca de, Calendario y Canvas, a la vista (sin «Más»).
  const collaboratorMenuItems = useMemo(
    () => [
      { key: 'about', icon: <InfoCircleOutlined />, label: t('nav.about') },
      { key: 'plans', icon: <CalendarOutlined />, label: t('nav.plans') },
      { key: 'canvas', icon: <LayoutOutlined />, label: 'Canvas' },
    ],
    [t],
  );
  const navigationItems = isCollaborator ? collaboratorMenuItems : workspaceMenuItems;

  const selectProject = (project: Project) => {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(SELECTED_PROJECT_STORAGE_KEY, project.id);
    }
    flushSync(() => {
      setSelectedProjectId(project.id);
    });
  };

  const handleViewProject = (project: Project) => {
    selectProject(project);
    navigate(routeForProjectWorkspace(project.id, getEntryWorkspaceView(activeRoleCode)));
  };

  const handleViewProjectAbout = (project: Project) => {
    selectProject(project);
    navigate(routeForProjectWorkspace(project.id, 'about'));
  };

  const handleOpenObservations = (projectKey: string, projectDocumentId?: string) => {
    // La lista puede estar en caché sin la observación recién llegada.
    void queryClient.invalidateQueries({ queryKey: ['observations', projectDocumentId] });
    navigate(routeForProjectWorkspace(projectKey, 'observations'), {
      state: { observationStatus: 'pending' },
    });
  };

  // Tras crear un proyecto: ábrelo directamente en Configuración (o en Acerca de si no puede configurarlo).
  const handleOpenCreatedProject = (project: Project, destination: 'config' | 'about') => {
    selectProject(project);
    navigate(
      destination === 'config'
        ? `${routeForProjectWorkspace(project.id, 'config')}?section=sprints`
        : `${routeForProjectWorkspace(project.id, 'about')}?tab=contexto`,
    );
  };

  const handleBackToProjects = () => guardAction(() => {
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(SELECTED_PROJECT_STORAGE_KEY);
    }
    flushSync(() => {
      setSelectedProjectId(null);
    });
    navigate('/');
  });

  const handleLogout = () => guardAction(() => {
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(SELECTED_PROJECT_STORAGE_KEY);
      window.localStorage.removeItem(SELECTED_PROJECT_OWNER_STORAGE_KEY);
    }
    flushSync(() => {
      setSelectedProjectId(null);
    });
    navigate('/');
    onLogout();
  });

  const handleOpenNotes = () => {
    navigate(routeForNotes());
  };

  const handleReturnFromNotes = () => {
    if (window.history.length > 1) {
      navigate(-1);
      return;
    }

    navigate('/');
  };

  const observationsBell = (
    <ObservationsBell summary={observationSummary} onOpenProject={handleOpenObservations} />
  );

  const projectsScreen = (
    <Layout className="qa-workspace-shell min-h-screen">
      <Header className="bg-white !px-3 sm:!px-6 h-16 gap-2 border-b border-slate-100 flex items-center justify-between sticky top-0 z-10">
        <div className="flex min-w-0 items-center gap-2 sm:gap-4">
          <img
            src={appBranding.logoUrl}
            alt={qaBrand.name}
            className="h-10 w-10 shrink-0 rounded-xl object-cover shadow-md"
          />
          <div className="flex min-w-0 flex-col leading-none">
            <span className="truncate font-bold text-slate-800">{qaBrand.name}</span>
            <span className="hidden truncate text-[11px] text-slate-500 sm:block">{qaBrand.tagline}</span>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2 sm:gap-4">
          {isSuperAdmin ? (
            <Button
              icon={<SafetyCertificateOutlined />}
              onClick={() => navigate('/superadmin')}
              aria-label="Superadmin"
              className="rounded-xl"
            >
              <span className="hidden md:inline">Superadmin</span>
            </Button>
          ) : null}
          {observationsBell}
          <UserMenu
            email={currentUser.email}
            userDisplayName={userDisplayName}
            userInitial={userInitial}
            globalRoleLabel={globalRoleLabel}
            roleLabel={tenantRoleLabel}
            onLogout={handleLogout}
            onOpenNotes={handleOpenNotes}
            isViewer={isViewer} isCollaborator={isCollaborator}
          />
        </div>
      </Header>
      <Content className="qa-workspace-content min-h-[calc(100dvh-64px)] overflow-auto">
        <Suspense fallback={<PageLoader />}>
          <ProjectManagement
            onViewDetails={handleViewProject}
            // Si «Abrir proyecto» ya entra por «Acerca de», la opción sería un duplicado.
            onViewAbout={
              getEntryWorkspaceView(activeRoleCode) !== 'about' ? handleViewProjectAbout : undefined
            }
            onOpenCreateModal={() => setIsCreateProjectModalOpen(true)}
            observationSummary={observationSummary}
            onOpenObservations={handleOpenObservations}
          />
        </Suspense>
      </Content>
      <Suspense fallback={null}>
        <CreateProjectModal
          open={isCreateProjectModalOpen}
          onCancel={() => setIsCreateProjectModalOpen(false)}
          onOpenCreatedProject={handleOpenCreatedProject}
        />
      </Suspense>
    </Layout>
  );

  if (parsedRoute.type === 'projects') {
    return projectsScreen;
  }

  if (parsedRoute.type === 'superadmin') {
    if (!isSuperAdmin) {
      return <Navigate to="/" replace />;
    }

    return (
      <Layout className="qa-workspace-shell min-h-screen">
        <Header className="bg-white !px-3 sm:!px-6 h-16 gap-2 border-b border-slate-100 flex items-center justify-between sticky top-0 z-10">
          <div className="flex min-w-0 items-center gap-2 sm:gap-4">
            <img
              src={appBranding.logoUrl}
              alt={qaBrand.name}
              className="h-10 w-10 shrink-0 rounded-xl object-cover shadow-md"
            />
            <div className="flex min-w-0 flex-col leading-none">
              <span className="truncate font-bold text-slate-800">{qaBrand.name}</span>
              <span className="truncate text-[11px] text-slate-500">{t('admin.app.superadminSubtitle')}</span>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2 sm:gap-4">
            <UserMenu
              email={currentUser.email}
              userDisplayName={userDisplayName}
              userInitial={userInitial}
              globalRoleLabel={globalRoleLabel}
              roleLabel={tenantRoleLabel}
              onLogout={handleLogout}
              onOpenNotes={handleOpenNotes}
              isViewer={isViewer} isCollaborator={isCollaborator}
            />
          </div>
        </Header>
        <Content className="qa-workspace-content min-h-[calc(100dvh-64px)] overflow-auto p-4 sm:p-6 lg:p-8">
          <div className="qa-workspace-canvas w-full">
            <Suspense fallback={<PageLoader />}>
              <SuperadminView onBack={() => navigate('/')} />
            </Suspense>
          </div>
        </Content>
      </Layout>
    );
  }

  if (parsedRoute.type === 'legacy_edit') {
    // La antigua página de edición ya no existe: los enlaces guardados van a «Acerca de».
    return <Navigate to={routeForProjectWorkspace(parsedRoute.projectId, 'about')} replace />;
  }

  if (parsedRoute.type === 'notes' || parsedRoute.type === 'calendar') {
    const isCalendarRoute = parsedRoute.type === 'calendar';
    if (isRoleUnknown) return <PageLoader />;
    // Las notas personales están fuera del alcance de Developer y Designer; el calendario global, no.
    if (!isCalendarRoute && isCollaborator) return <Navigate to="/" replace />;
    return (
      <Layout className="qa-workspace-shell min-h-screen">
        <Header className="bg-white !px-3 sm:!px-6 h-16 gap-2 border-b border-slate-100 flex items-center justify-between sticky top-0 z-10">
          <div className="flex min-w-0 items-center gap-2 sm:gap-4">
            <Button
              icon={<ArrowLeftOutlined />}
              onClick={isCalendarRoute ? () => navigate('/') : handleReturnFromNotes}
              aria-label={isCalendarRoute ? t('admin.app.backToProjects') : t('common.back')}
              className="shrink-0 border-none hover:bg-gray-100 rounded-lg"
            />
            <div className="mx-2 hidden h-6 w-[1px] bg-gray-200 sm:block" />
            <div className="flex min-w-0 items-center gap-3">
              <img
                src={appBranding.logoUrl}
                alt={qaBrand.name}
                className="h-10 w-10 shrink-0 rounded-xl object-cover shadow-md"
              />
              <div className="flex min-w-0 flex-col leading-none">
                <span className="truncate font-bold text-slate-800">
                  {isCalendarRoute ? t('admin.app.globalCalendar') : t('admin.app.notes')}
                </span>
                <span className="truncate text-[11px] text-slate-500">
                  {isCalendarRoute
                    ? activeMembership?.organization?.name || t('admin.app.currentOrganization')
                    : t('admin.app.personalNotes')}
                </span>
              </div>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2 sm:gap-4">
            {observationsBell}
            <UserMenu
              email={currentUser.email}
              userDisplayName={userDisplayName}
              userInitial={userInitial}
              globalRoleLabel={globalRoleLabel}
              roleLabel={tenantRoleLabel}
              onLogout={handleLogout}
              onOpenNotes={isCalendarRoute ? handleOpenNotes : () => message.info(t('admin.app.alreadyInNotes'))}
              notesActive={!isCalendarRoute}
              isViewer={isViewer} isCollaborator={isCollaborator}
            />
          </div>
        </Header>
        <Content className="qa-workspace-content min-h-[calc(100dvh-64px)] overflow-auto p-4 sm:p-6 lg:p-8">
          <div className="qa-workspace-canvas w-full">
            <Suspense fallback={<PageLoader />}>
              {isCalendarRoute ? <WorkspaceCalendarPage /> : <PersonalNotesPage />}
            </Suspense>
          </div>
        </Content>
      </Layout>
    );
  }

  if (parsedRoute.type === 'legacy_workspace') {
    // Sin rol conocido no se decide a dónde ir (un colaborador no puede abrir casi ninguna vista).
    if (isRoleUnknown) return <PageLoader />;
    const resolution = resolveWorkspaceView(activeRoleCode, sceneToWorkspaceView(parsedRoute.scene));
    if (resolution.kind === 'unknown') return <Navigate to="/" replace />;
    if (!currentProject && isProjectsLoading) return null;
    if (!currentProject) return <Navigate to="/" replace />;
    return <Navigate to={routeForProjectWorkspace(currentProject.id, resolution.view)} replace />;
  }

  if (parsedRoute.type === 'workspace') {
    // No se monta ninguna vista hasta conocer el rol: evita consultas prohibidas un instante.
    if (isRoleUnknown) return <PageLoader />;
    const resolution = resolveWorkspaceView(activeRoleCode, sceneToWorkspaceView(parsedRoute.scene));
    const routedProject = projects.find(project => project.id === parsedRoute.projectId) || null;

    if (resolution.kind === 'unknown') {
      return (
        <Navigate
          to={routedProject ? routeForProjectWorkspace(routedProject.id, 'dashboard') : '/'}
          replace
        />
      );
    }

    if (!routedProject && isProjectsLoading) return null;
    if (!routedProject) return <Navigate to="/" replace />;
    // Vista prohibida para el rol (colaborador): redirige sin montarla.
    if (resolution.kind === 'redirect') {
      return <Navigate to={routeForProjectWorkspace(routedProject.id, resolution.view)} replace />;
    }
    const workspaceView = resolution.view;
    if (workspaceView === 'config' && !canAccessSettings) {
      return <Navigate to={routeForProjectWorkspace(routedProject.id, 'dashboard')} replace />;
    }

    const isStoryMapView = workspaceView === 'storymap' || workspaceView === 'canvas';

    const renderNavigation = (isCollapsed: boolean, onAfterNavigate?: () => void) => (
      <>
        <div
          className={`px-4 py-6 flex shrink-0 items-center ${isCollapsed ? 'flex-col justify-center' : 'justify-between'} gap-3`}
        >
          <div className="flex min-w-0 items-center gap-3">
            <img
              src={routedProject.logo || appBranding.logoUrl}
              alt={t('admin.app.projectLogo', { name: routedProject.name })}
              className="h-10 w-10 min-w-[40px] rounded-lg bg-white object-contain shadow-md"
            />
            {!isCollapsed && (
              <div className="flex flex-col overflow-hidden">
                <span className="font-bold text-slate-800 leading-none truncate">
                  {qaBrand.workspaceLabel}
                </span>
                <span className="text-[10px] text-slate-400 font-medium truncate">
                  {routedProject.name}
                </span>
                {tenantRoleLabel && (
                  <span className="mt-1 inline-flex w-fit rounded-full bg-qa-accent-soft px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-qa-primary">
                    {tenantRoleLabel}
                  </span>
                )}
              </div>
            )}
          </div>
          {isDesktop ? (
            <Button
              type="text"
              icon={isCollapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
              onClick={() => setCollapsed(!collapsed)}
              className="shrink-0 text-slate-400 hover:!text-qa-primary hover:!bg-qa-accent-soft rounded-lg flex items-center justify-center"
            />
          ) : (
            <Button
              type="text"
              icon={<CloseOutlined />}
              aria-label={t('app.close_menu')}
              onClick={() => setNavDrawerOpen(false)}
              className="shrink-0 !h-11 !w-11 text-slate-400 hover:!text-qa-primary hover:!bg-qa-accent-soft rounded-lg flex items-center justify-center"
            />
          )}
        </div>

        <div className="py-2 flex flex-1 flex-col justify-between">
          <Menu
            mode="inline"
            selectedKeys={[workspaceView]}
            items={navigationItems}
            onClick={({ key }) => {
              const view = key as WorkspaceViewKey;
              navigate(routeForProjectWorkspace(routedProject.id, view));
              onAfterNavigate?.();
            }}
            className="bg-transparent border-none executive-menu"
          />

          {isCollapsed ? (
            <div className="mx-2 flex justify-center border-t border-slate-100 py-6">
              <Tooltip title={t('app.exit_project')} placement="right">
                <Button
                  type="text"
                  danger
                  icon={<LogoutOutlined />}
                  aria-label={t('app.exit_project')}
                  onClick={handleBackToProjects}
                  className="!h-11 !w-11 flex items-center justify-center rounded-xl hover:bg-red-50"
                />
              </Tooltip>
            </div>
          ) : (
            <div className="px-4 py-6 border-t border-slate-100 mx-2 space-y-4">
              <Button
                type="text"
                danger
                icon={<LogoutOutlined />}
                onClick={handleBackToProjects}
                className="w-full flex items-center justify-start h-10 rounded-xl font-medium hover:bg-red-50"
              >
                {t('app.exit_project')}
              </Button>
            </div>
          )}
        </div>
      </>
    );

    return (
      <>
        <Layout className="min-h-screen bg-slate-50">
          <Header className="relative sticky top-0 z-10 flex h-16 items-center justify-between gap-2 border-b border-slate-100 bg-white !px-3 sm:!px-6">
            <div className="flex min-w-0 items-center gap-2 sm:gap-4">
              {!isDesktop ? (
                <Button
                  type="text"
                  icon={<MenuOutlined />}
                  aria-label={t('app.open_menu')}
                  onClick={() => setNavDrawerOpen(true)}
                  className="shrink-0 !h-11 !w-11 rounded-lg"
                />
              ) : null}
              <Button
                icon={<ArrowLeftOutlined />}
                onClick={handleBackToProjects}
                aria-label={t('common.back')}
                className="shrink-0 border-none hover:bg-gray-100 rounded-lg"
              />
              <div className="mx-2 hidden h-6 w-[1px] bg-gray-200 sm:block" />
              <div className="flex min-w-0 items-center gap-3">
                <img
                  src={appBranding.logoUrl}
                  alt={qaBrand.name}
                  className="h-10 w-10 shrink-0 rounded-xl object-cover shadow-md max-[359px]:hidden"
                />
                <div className="flex min-w-0 flex-col leading-none">
                  <span className="truncate font-bold text-slate-800">{qaBrand.name}</span>
                  <span className="max-w-[38vw] truncate text-[11px] text-slate-500 sm:max-w-[220px] lg:hidden">
                    {routedProject.name} - {routedProject.version}
                  </span>
                </div>
              </div>
            </div>

            <div className="pointer-events-none absolute left-1/2 top-1/2 hidden w-[22vw] max-w-[620px] -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center text-center leading-none lg:flex xl:w-[28vw] 2xl:w-[36vw]">
              <span
                className="w-full truncate text-[18px] font-semibold leading-5 tracking-[-0.01em] text-slate-700"
                title={routedProject.name}
              >
                {routedProject.name}
              </span>
              <span className="mt-1 text-[10px] font-medium uppercase leading-3 tracking-[0.14em] text-slate-400">
                {routedProject.version}
              </span>
            </div>

            <div className="relative z-10 flex shrink-0 items-center gap-2 sm:gap-4">
              {observationsBell}
              <UserMenu
                email={currentUser.email}
                userDisplayName={userDisplayName}
                userInitial={userInitial}
                globalRoleLabel={globalRoleLabel}
                roleLabel={tenantRoleLabel}
                onLogout={handleLogout}
                onOpenNotes={handleOpenNotes}
                isViewer={isViewer} isCollaborator={isCollaborator}
              />
            </div>
          </Header>

          <Layout className="qa-workspace-stage">
            {isDesktop ? (
              <Sider
                width={260}
                collapsible
                collapsed={collapsed}
                onCollapse={value => setCollapsed(value)}
                trigger={null}
                theme="light"
                className="qa-workspace-sider bg-white border-r border-slate-100"
              >
                {renderNavigation(collapsed)}
              </Sider>
            ) : null}
            <Content
              className={`qa-workspace-content ${isStoryMapView ? 'p-2 sm:p-4' : 'p-4 sm:p-6 lg:p-8'} overflow-auto`}
            >
              {routedProject.archivedAt ? (
                <ArchivedProjectBanner
                  archivedAt={routedProject.archivedAt}
                  canRestore={canArchiveProject}
                  restoring={isRestoring}
                  onRestore={() => void restoreProject(routedProject)}
                />
              ) : null}
              <div className="qa-workspace-canvas w-full">
                <Suspense fallback={<PageLoader />}>
                  {renderWorkspaceContent(workspaceView, routedProject)}
                </Suspense>
              </div>
            </Content>
          </Layout>
        </Layout>
        {!isDesktop ? (
          <Drawer
            open={navDrawerOpen}
            placement="left"
            size="min(300px, 86vw)"
            closable={false}
            title={null}
            onClose={() => setNavDrawerOpen(false)}
            aria-label={t('app.nav_menu')}
            styles={{ body: { padding: 0 } }}
          >
            <div className="flex min-h-full flex-col">
              {renderNavigation(false, () => setNavDrawerOpen(false))}
            </div>
          </Drawer>
        ) : null}
        <Suspense fallback={null}>
          <CreateProjectModal
            open={isCreateProjectModalOpen}
            onCancel={() => setIsCreateProjectModalOpen(false)}
            onOpenCreatedProject={handleOpenCreatedProject}
          />
        </Suspense>
      </>
    );
  }

  return <NotFoundScreen onGoHome={() => navigate('/')} />;
}
