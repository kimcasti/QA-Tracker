import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  ABOUT_TAB_KEYS,
  COLLABORATOR_ABOUT_TABS,
  getAvailableAboutTabs,
  getIaTabLabel,
  resolveAboutTab,
} from '../src/components/about/aboutTabs';
import { getAccessPermissions } from '../src/modules/workspace/utils/accessPermissions';
import { applyArchivedProjectAccess } from '../src/modules/workspace/utils/archivedProjectAccess';
import { DESIGNER_BRIEF_HINT, getWireframeAccess } from '../src/modules/workspace/utils/wireframeAccess';

const read = (path: string) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8');

test('Acerca de de Developer y Designer: solo contexto e ia, con la etiqueta «Wireframes»', () => {
  for (const showAccountsTab of [true, false]) {
    assert.deepEqual(getAvailableAboutTabs({ showAccountsTab, isCollaborator: true }), ['contexto', 'ia']);
  }
  assert.deepEqual([...COLLABORATOR_ABOUT_TABS], ['contexto', 'ia']);
  assert.equal(getIaTabLabel(true), 'Wireframes');
});

test('los demás roles conservan las pestañas y la etiqueta de siempre', () => {
  assert.deepEqual(getAvailableAboutTabs({ showAccountsTab: true, isCollaborator: false }), ['contexto', 'ia', 'cuentas', 'acceso']);
  assert.deepEqual(getAvailableAboutTabs({ showAccountsTab: false, isCollaborator: false }), ['contexto', 'ia', 'acceso']);
  assert.equal(getIaTabLabel(false), 'IA y wireframes');
});

test('?tab=cuentas y ?tab=acceso caen en contexto para Developer y Designer', () => {
  const available = getAvailableAboutTabs({ showAccountsTab: true, isCollaborator: true });
  assert.equal(resolveAboutTab('cuentas', available), 'contexto');
  assert.equal(resolveAboutTab('acceso', available), 'contexto');
  assert.equal(resolveAboutTab('ia', available), 'ia');
  for (const key of ABOUT_TAB_KEYS) {
    assert.equal(resolveAboutTab(key, getAvailableAboutTabs({ showAccountsTab: true, isCollaborator: false })), key);
  }
});

test('AboutView oculta para colaboradores el botón y el panel de minutas, las métricas y la salud', () => {
  const about = read('components/AboutView.tsx');
  assert.match(about, /\{!isCollaborator \? \(\s+<HeaderSquareButton\s+label="Abrir minutas de reunión"/);
  assert.match(about, /\{!isCollaborator \? \(\s+<ProjectHeaderMetrics/);
  assert.match(about, /\{!isCollaborator \? \(\s+<ProjectProgressHealth/);
  assert.match(about, /\{isCollaborator \? null : <MeetingNotesDrawer/);
  assert.match(about, /\{isCollaborator \? null : <UpgradeModal/);
  assert.match(about, /\{isCollaborator \? null : <ProjectEditModal/);
  assert.match(about, /\.\.\.\(showAccountsTab && !isCollaborator/);
  assert.match(about, /\.\.\.\(isCollaborator \? \[\] : \[\{\s+key: 'acceso'/);
  assert.match(about, /label: getIaTabLabel\(isCollaborator\)/);
});

test('AboutView desactiva las consultas que dan 403 a Developer y Designer', () => {
  const about = read('components/AboutView.tsx');
  assert.match(about, /const dataProjectId = isCollaborator \? undefined : project\.id/);
  for (const hook of ['useFunctionalities', 'useTestCases', 'useBugs', 'useMeetingNotes']) {
    assert.match(about, new RegExp(`${hook}\\(\\s*dataProjectId`), hook);
  }
  assert.match(about, /useParticipantDirectoryMembers\(!isCollaborator\)/);
  assert.match(about, /enabled: Boolean\(activeMembership\?\.organization\?\.documentId\) && !isCollaborator/);
  assert.match(about, /showAccountsTab && !isCollaborator/);
  // Ningún hook de datos sigue recibiendo `project.id` sin pasar por el filtro.
  assert.doesNotMatch(about, /use(Functionalities|TestCases|Bugs|MeetingNotes)\(\s*project\.id/);
});

test('AboutView no ofrece generar, regenerar ni borrar salidas de IA a colaboradores', () => {
  const about = read('components/AboutView.tsx');
  // Los botones de generar exigen editar el proyecto y la IA por rol; borrar exige canManageAiOutputs.
  assert.match(about, /iaSections\.insights && canEditProject && canUseAi/);
  assert.match(about, /const canManageAiOutputs = canEditProject && canUseAiByRole/);
  const permissions = getAccessPermissions('designer');
  assert.equal(permissions.canEditProject, false);
  assert.equal(permissions.canUseAiByRole, false);
  // Solo un texto informativo para Designer si el plan no incluye IA; sin banner de ampliar plan.
  assert.match(about, /isDesigner && !canUseAiByPlan/);
  assert.match(about, /canEditProject && !canUseAiByPlan/);
});

test('AboutView pasa a wireframes y bocetos el permiso de rol, plan y proyecto', () => {
  const about = read('components/AboutView.tsx');
  assert.equal(about.match(/canGenerate=\{wireframeAccess\.canGenerate\}/g)?.length, 2);
  assert.match(about, /canUpdate=\{wireframeAccess\.canUpdate\}/);
  assert.equal(about.match(/briefHint=\{isDesigner \? DESIGNER_BRIEF_HINT : undefined\}/g)?.length, 2);
  assert.doesNotMatch(about, /canGenerate=\{canUseAi\}/);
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

test('Developer no genera; Designer genera sin actualizar ni eliminar; sin IA en el plan nadie genera', () => {
  const base = (role: string, plan: boolean, archived = false) => {
    const permissions = getAccessPermissions(role);
    return getWireframeAccess({ ...permissions, canUseAiByPlan: plan, isArchivedProject: archived });
  };
  assert.deepEqual(base('developer', true), { canGenerate: false, canUpdate: false });
  assert.deepEqual(base('designer', true), { canGenerate: true, canUpdate: false });
  assert.deepEqual(base('designer', false), { canGenerate: false, canUpdate: false });
  assert.deepEqual(base('owner', true), { canGenerate: true, canUpdate: true });
  assert.deepEqual(base('qa-engineer', true), { canGenerate: true, canUpdate: true });
  // Eliminar sigue oculto: depende de canEditProject y canUseAiByRole, que Designer no tiene.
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
  assert.match(component, /'Generar nueva versión'/);
  assert.match(component, /'Generar una nueva versión del diseño'/);
  assert.match(component, /'Sí, generar nueva versión'/);
  // Eliminar sigue dependiendo solo de canDelete.
  assert.match(component, /const deleteVersion = canDelete && !busy \? removeVersion : undefined/);
});

test('sin brief, a Designer se le pide que lo solicite a un Owner o QA Lead (wireframes y bocetos)', () => {
  assert.equal(DESIGNER_BRIEF_HINT, 'Pide a un Owner o QA Lead que genere el brief del proyecto.');
  const wireframes = read('components/about/ProjectWireframes.tsx');
  const sketches = read('components/about/ProjectSketchWireframes.tsx');
  assert.match(wireframes, /briefHint \?\? 'Genera el brief del proyecto para habilitar esta acción\.'/);
  assert.match(sketches, /briefHint \?\? 'Genera el brief del proyecto para habilitar esta acción\.'/);
});

test('AboutView cambia para colaboradores la frase del brief por una de consulta', () => {
  const about = read('components/AboutView.tsx');
  assert.match(about, /isCollaborator\s*\? 'Consulta el análisis y el brief guardados del proyecto\.'\s*: 'Genera el brief desde el objetivo/);
});
