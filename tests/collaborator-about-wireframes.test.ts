import './support/spanishI18n';
import { mergedLocale } from './support/i18nFiles';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  ABOUT_TAB_KEYS,
  getAvailableAboutTabs,
  getIaTabLabel,
  resolveAboutTab,
} from '../src/components/about/aboutTabs';
import { getAccessPermissions } from '../src/modules/workspace/utils/accessPermissions';
import { applyArchivedProjectAccess } from '../src/modules/workspace/utils/archivedProjectAccess';
import { getWireframeAccess } from '../src/modules/workspace/utils/wireframeAccess';

const read = (path: string) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8');

test('Acerca de de Developer y Designer: las mismas pestañas que el resto, con la etiqueta «Wireframes»', () => {
  assert.deepEqual(getAvailableAboutTabs({ showAccountsTab: true }), ['contexto', 'ia', 'cuentas', 'acceso']);
  assert.deepEqual(getAvailableAboutTabs({ showAccountsTab: false }), ['contexto', 'ia', 'acceso']);
  assert.equal(getIaTabLabel(true), 'Wireframes');
});

test('los demás roles conservan las pestañas y la etiqueta de siempre', () => {
  assert.deepEqual(getAvailableAboutTabs({ showAccountsTab: true }), ['contexto', 'ia', 'cuentas', 'acceso']);
  assert.deepEqual(getAvailableAboutTabs({ showAccountsTab: false }), ['contexto', 'ia', 'acceso']);
  assert.equal(getIaTabLabel(false), 'IA y wireframes');
});

test('?tab=cuentas y ?tab=acceso abren su pestaña para Developer y Designer; sin entornos, cuentas cae en contexto', () => {
  const available = getAvailableAboutTabs({ showAccountsTab: true });
  assert.equal(resolveAboutTab('cuentas', available), 'cuentas');
  assert.equal(resolveAboutTab('acceso', available), 'acceso');
  assert.equal(resolveAboutTab('cuentas', getAvailableAboutTabs({ showAccountsTab: false })), 'contexto');
  for (const key of ABOUT_TAB_KEYS) assert.equal(resolveAboutTab(key, available), key);
});

test('AboutView muestra a colaboradores el botón y el panel de minutas, las cuentas y el acceso; sigue ocultando métricas y salud', () => {
  const about = read('components/AboutView.tsx');
  assert.match(about, /<HeaderSquareButton\s+label=\{t\('project\.about\.view\.open_meetings'\)\}/);
  assert.equal(mergedLocale('es')['project.about.view.open_meetings'], 'Abrir minutas de reunión');
  assert.doesNotMatch(about, /\{!isCollaborator \? \(\s+<HeaderSquareButton\s+label=\{t\('project\.about\.view\.open_meetings'\)\}/);
  assert.match(about, /\{!isCollaborator \? \(\s+<ProjectHeaderMetrics/);
  assert.match(about, /\{!isCollaborator \? \(\s+<ProjectProgressHealth/);
  assert.doesNotMatch(about, /isCollaborator \? null : <MeetingNotesDrawer/);
  assert.match(about, /<MeetingNotesDrawer/);
  assert.match(about, /\{isCollaborator \? null : <UpgradeModal/);
  // El developer no monta el modal; el designer lo monta completo (también edita el proyecto).
  assert.match(about, /\{isCollaborator && !canEditProjectContext \? null : <ProjectEditModal/);
  assert.equal(getAccessPermissions('developer').canEditProjectContext, false);
  assert.match(about, /\.\.\.\(showAccountsTab\s+\? \[/);
  assert.match(about, /key: 'acceso'/);
  assert.doesNotMatch(about, /isCollaborator \? \[\] : \[\{\s+key: 'acceso'/);
  assert.match(about, /label: getIaTabLabel\(isCollaborator\)/);
});

test('AboutView desactiva las consultas que dan 403 a Developer y Designer, y activa las que ya pueden', () => {
  const about = read('components/AboutView.tsx');
  assert.match(about, /const dataProjectId = isCollaborator \? undefined : project\.id/);
  for (const hook of ['useFunctionalities', 'useTestCases', 'useBugs']) {
    assert.match(about, new RegExp(`${hook}\\(\\s*dataProjectId`), hook);
  }
  // Minutas, directorio de participantes y cuentas de prueba: se consultan también para colaboradores.
  assert.match(about, /useMeetingNotes\(project\.id\)/);
  assert.match(about, /useParticipantDirectoryMembers\(\)/);
  assert.match(about, /useEnvironmentAccounts\(project\.documentId, showAccountsTab\)/);
  // El equipo de la organización (expone correos) sigue desactivado para ellos.
  assert.match(about, /enabled: Boolean\(activeMembership\?\.organization\?\.documentId\) && !isCollaborator/);
  // Los hooks de datos con 403 no reciben `project.id` sin pasar por el filtro.
  assert.doesNotMatch(about, /use(Functionalities|TestCases|Bugs)\(\s*project\.id/);
});

test('minutas: los colaboradores crean pero no editan, no eliminan ni usan la IA', () => {
  const about = read('components/AboutView.tsx');
  assert.match(about, /canCreate=\{canCreateMeetingNotes\}/);
  // Una minuta existente nunca se abre sin permiso de editar.
  assert.match(about, /if \(note && !canEditMeetingNotes\) return;/);
  // Editar, eliminar y la IA siguen dependiendo de sus permisos de siempre.
  assert.match(about, /canEdit=\{canEditMeetingNotes\}\s+onEdit=\{startMeetingForm\}/);
  assert.match(about, /editingMeetingNote && canEditMeetingNotes/);
  assert.match(about, /\{canUseAi \? \(\s+<Button\s+type="default"\s+icon=\{<RobotOutlined \/>\}\s+onClick=\{\(\) => void handleImproveMeetingNotes/);
  const drawer = read('components/about/MeetingNotesDrawer.tsx');
  assert.match(drawer, /\.\.\.\(canEdit \|\| canCreate/);
  const designer = getAccessPermissions('designer');
  assert.equal(designer.canUseAiByRole, false);
  assert.equal(designer.canEditMeetingNotes, false);
});

test('Acceso para colaboradores: nombres del directorio del proyecto (sin correos), sin el equipo de la organización', () => {
  const about = read('components/AboutView.tsx');
  assert.match(about, /useProjectDirectoryMembers\(project\.documentId, isCollaborator\)/);
  assert.match(about, /if \(isCollaborator\) \{\s+return projectDirectoryMembers\s+\.filter\(member => !member\.isExternal\)\s+\.map\(member => \(\{ documentId: member\.id, name: member\.fullName \}\)\);/);
});

test('AboutView no ofrece generar análisis ni borrar análisis y brief a colaboradores', () => {
  const about = read('components/AboutView.tsx');
  // «Generar análisis» exige editar el proyecto y la IA por rol; borrar análisis y brief, canManageAiOutputs.
  assert.match(about, /iaOpen\.insights && canEditProject && canUseAi/);
  assert.match(about, /const canManageAiOutputs = canEditProject && canUseAiByRole/);
  // El brief tiene su propio permiso (rol, plan y no archivado), distinto del de editar el proyecto.
  assert.match(about, /iaOpen\.insights && wireframeAccess\.canGenerateBrief/);
  const permissions = getAccessPermissions('designer');
  // Edita el proyecto, pero sin rol de IA no genera ni borra el análisis.
  assert.equal(permissions.canEditProject, true);
  assert.equal(permissions.canUseAiByRole, false);
  // Solo un texto informativo para Designer si el plan no incluye IA; sin banner de ampliar plan.
  assert.match(about, /isDesigner && !canUseAiByPlan/);
  assert.match(about, /canSeeUpgradeOffers && !canUseAiByPlan/);
  assert.equal(permissions.canSeeUpgradeOffers, false);
});

test('AboutView pasa a wireframes y bocetos el permiso de rol, plan y proyecto', () => {
  const about = read('components/AboutView.tsx');
  assert.equal(about.match(/canGenerate=\{wireframeAccess\.canGenerate\}/g)?.length, 2);
  assert.match(about, /canUpdate=\{wireframeAccess\.canUpdate\}/);
  // Eliminar versiones tiene su permiso propio, separado de gestionar las salidas de IA.
  assert.equal(about.match(/canDelete=\{wireframeAccess\.canDelete\}/g)?.length, 2);
  assert.doesNotMatch(about, /canDelete=\{canManageAiOutputs\}/);
  assert.doesNotMatch(about, /briefHint=/);
  assert.doesNotMatch(about, /canGenerate=\{canUseAi\}/);
});

test('AboutView: quien edita el proyecto (también el designer) cambia la librería en el contexto; si no, por la ruta estrecha', () => {
  const about = read('components/AboutView.tsx');
  // Quien edita el proyecto usa «Cambiar en Contexto»; sin ese permiso, un modal que usa saveDesignSystem.
  assert.match(about, /const onChangeDesignSystem = canEditProject\s+\? handleChangeDesignSystem\s+: canSaveDesignSystem && project\.documentId/);
  assert.equal(about.match(/onChangeDesignSystem=\{onChangeDesignSystem\}/g)?.length, 2);
  assert.match(about, /saveDesignSystem\(\{ documentId: project\.documentId as string, designSystem \}\)/);
  // El modal solo se monta para quien no puede editar el proyecto.
  assert.match(about, /canSaveDesignSystem && !canEditProject \? <DesignSystemModal/);
  assert.equal(getAccessPermissions('designer').canSaveDesignSystem, true);
  for (const role of ['developer', 'viewer']) assert.equal(getAccessPermissions(role).canSaveDesignSystem, false, role);
});

test('canGenerate de los roles de siempre es idéntico al canUseAi de antes, también en archivado', () => {
  for (const role of ['owner', 'qa-lead', 'qa-engineer', 'manager', 'viewer', '']) {
    for (const plan of [true, false]) {
      const permissions = getAccessPermissions(role);
      // Antes: canUseAi = plan && rol de gestión; en un archivado canUseAi era false.
      const before = { open: plan && permissions.canUseAiByRole, archived: false };
      const open = getWireframeAccess({ ...permissions, canUseAiByPlan: plan, isArchivedProject: false });
      assert.equal(open.canGenerate, before.open, `${role} plan=${plan}`);

      const base = { ...permissions, isViewer: role === 'viewer', canManageCycleConfig: false, canAccessSettings: false, canMutateWorkspace: false, canUseAi: before.open };
      const archivedPermissions = applyArchivedProjectAccess(base);
      const archived = getWireframeAccess({ ...archivedPermissions, canUseAiByPlan: plan, isArchivedProject: true });
      assert.equal(archived.canGenerate, before.archived, `${role} archivado`);
      assert.equal(archived.canUpdate, false, `${role} archivado actualizar`);
    }
  }
});

test('Developer no hace nada; Designer genera, revisa, elimina y crea el brief; sin IA en el plan no se genera pero sí se elimina', () => {
  const base = (role: string, plan: boolean, archived = false) => {
    const permissions = getAccessPermissions(role);
    return getWireframeAccess({ ...permissions, canUseAiByPlan: plan, isArchivedProject: archived });
  };
  const none = { canGenerate: false, canUpdate: false, canDelete: false, canGenerateBrief: false };
  const all = { canGenerate: true, canUpdate: true, canDelete: true, canGenerateBrief: true };
  assert.deepEqual(base('developer', true), none);
  assert.deepEqual(base('developer', false), none);
  assert.deepEqual(base('viewer', true), none);
  assert.deepEqual(base('designer', true), all);
  // Sin IA en el plan: no se genera, ni se revisa, ni se crea el brief; eliminar no exige IA.
  assert.deepEqual(base('designer', false), { ...none, canDelete: true });
  assert.deepEqual(base('owner', true), all);
  // qa-engineer y manager ven lo mismo que antes: generan y revisan, pero no eliminan ni crean el brief.
  for (const role of ['qa-engineer', 'manager']) {
    assert.deepEqual(base(role, true), { ...all, canDelete: false, canGenerateBrief: false }, role);
    assert.deepEqual(base(role, false), none, role);
  }
  assert.deepEqual(base('qa-lead', true), all);
  assert.deepEqual(base('owner', false), { ...none, canDelete: true });
  // Proyecto archivado: nadie genera, revisa, elimina ni crea el brief.
  for (const role of ['owner', 'qa-lead', 'qa-engineer', 'manager', 'viewer', 'developer', 'designer']) {
    for (const plan of [true, false]) assert.deepEqual(base(role, plan, true), none, `${role} archivado plan=${plan}`);
  }
  // Con los permisos que deja applyArchivedProjectAccess también queda todo cerrado.
  const archivedAccess = applyArchivedProjectAccess({
    ...getAccessPermissions('designer'), isViewer: true, canManageCycleConfig: false, canAccessSettings: false, canMutateWorkspace: false, canUseAi: false,
  });
  assert.deepEqual(getWireframeAccess({ ...archivedAccess, canUseAiByPlan: true, isArchivedProject: true }), none);
  assert.equal(archivedAccess.canDeleteWireframes, false);
  assert.equal(archivedAccess.canGenerateWireframeBrief, false);
  // Designer no gestiona las salidas de IA (borrar análisis o brief): le falta el rol de IA.
  const designer = getAccessPermissions('designer');
  assert.equal(designer.canEditProject && designer.canUseAiByRole, false);
});

test('ProjectWireframes nunca llama a updateWireframe sin permiso de actualizar', () => {
  const component = read('components/about/ProjectWireframes.tsx');
  assert.match(component, /canUpdate = canGenerate/);
  // La fuente de la revisión solo se fija con permiso, y la llamada vuelve a comprobarlo al confirmar.
  assert.match(component, /sourceVersionId: canUpdate \? source\?\.id : undefined/);
  assert.match(component, /snapshot\.sourceVersionId && allowedUpdate\.current\s+\? await updateWireframe/);
  assert.equal(component.match(/updateWireframe\(/g)?.length, 1);
  // Con historial y sin permiso de actualizar: botón «Generar nueva versión» (exige brief) y diálogo propio.
  assert.match(component, /const revising = hasHistory && canUpdate/);
  assert.match(component, /const needsBrief = !revising/);
  const es = mergedLocale('es');
  for (const [key, text] of [['generate_new_version', 'Generar nueva versión'], ['modal_new_version', 'Generar una nueva versión del diseño'], ['ok_new_version', 'Sí, generar nueva versión']]) {
    assert.match(component, new RegExp(`t\\('project\\.about\\.wireframes\\.${key}'\\)`));
    assert.equal(es[`project.about.wireframes.${key}`], text);
  }
  // Eliminar sigue dependiendo solo de canDelete.
  assert.match(component, /const deleteVersion = canDelete && !busy \? removeVersion : undefined/);
});

test('sin brief, wireframes y bocetos piden generarlo (ya no se remite a un Owner)', () => {
  const wireframes = read('components/about/ProjectWireframes.tsx');
  const sketches = read('components/about/ProjectSketchWireframes.tsx');
  assert.match(wireframes, /briefHint \?\? t\('project\.about\.wireframes\.brief_needed'\)/);
  assert.match(sketches, /briefHint \?\? t\('project\.about\.wireframes\.brief_needed'\)/);
  assert.equal(mergedLocale('es')['project.about.wireframes.brief_needed'], 'Genera el brief del proyecto para habilitar esta acción.');
});

test('AboutView cambia la frase del brief: consulta para Developer, consulta y genera para Designer', () => {
  const about = read('components/AboutView.tsx');
  assert.match(about, /isDesigner\s*\? t\('project\.about\.view\.insights_hint_designer'\)\s*: isCollaborator\s*\? t\('project\.about\.view\.insights_hint_collaborator'\)\s*: t\('project\.about\.view\.insights_hint'\)/);
  const es = mergedLocale('es');
  assert.equal(es['project.about.view.insights_hint_designer'], 'Consulta el análisis guardado y genera el brief del proyecto.');
  assert.equal(es['project.about.view.insights_hint_collaborator'], 'Consulta el análisis y el brief guardados del proyecto.');
  assert.match(es['project.about.view.insights_hint'], /^Genera el brief desde el objetivo/);
});

test('el brief lo guarda con saveProject quien edita el proyecto; sin ese permiso, con su endpoint propio', () => {
  const about = read('components/AboutView.tsx');
  assert.match(about, /if \(canEditProject\) \{\s+await saveProject\(\{ \.\.\.project, aiWireframeBrief, aiWireframeBriefContextHash \}\);\s+\} else \{[\s\S]*?await saveWireframeBrief\(\{ documentId: project\.documentId/);
  // El brief no pasa por canUseAi (que el Designer no tiene): valida con su propio permiso.
  assert.match(about, /ensureAiProvider\(wireframeAccess\.canGenerateBrief\)/);
  assert.doesNotMatch(about, /DESIGNER_BRIEF_HINT/);
});
