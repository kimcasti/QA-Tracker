import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { getAccessPermissions } from '../src/modules/workspace/utils/accessPermissions';
import {
  applyArchivedProjectAccess,
  getRoutedProjectKey,
  type ProjectScopedAccess,
} from '../src/modules/workspace/utils/archivedProjectAccess';

// Lo que el hook calcula hoy para un rol, antes de mirar si el proyecto abierto está archivado.
function accessFor(role: string): ProjectScopedAccess {
  const permissions = getAccessPermissions(role);
  // Developer y Designer cuentan como solo lectura (igual que en useWorkspaceAccess).
  const isViewer = role === 'viewer' || permissions.isCollaborator;
  const isAdmin = role === 'owner' || role === 'qa-lead';
  return {
    ...permissions,
    isViewer,
    canManageCycleConfig: isAdmin,
    canAccessSettings: isAdmin,
    canMutateWorkspace: Boolean(role) && !isViewer,
    canUseAi: permissions.canUseAiByRole,
  };
}

const WRITE_KEYS = [
  'canEditProject',
  'canManageProposals',
  'canManageEnvironmentAccounts',
  'canSeeUpgradeOffers',
  'canRevealEnvironmentAccounts',
  'canRunTests',
  'canDeleteTestRuns',
  'canDeleteObservations',
  'canManageAutomation',
  'canEditMeetingNotes',
  'canCreateMeetingNotes',
  'canUseAiByRole',
  'canUseAi',
  'canManageCycleConfig',
  'canAccessSettings',
  'canMutateWorkspace',
  'canGenerateWireframes',
  'canUpdateWireframes',
  'canDeleteWireframes',
  'canGenerateWireframeBrief',
  'canSaveDesignSystem',
  'canEditProjectContext',
  'canCreateEvents',
  'canEditEvents',
  'canCreateEventsFromGlobalCalendar',
] as const;

for (const role of ['owner', 'qa-lead', 'qa-engineer', 'manager', 'viewer', 'developer', 'designer']) {
  test(`proyecto archivado: el rol ${role} queda en solo lectura`, () => {
    const real = accessFor(role);
    const archived = applyArchivedProjectAccess(real);

    assert.equal(archived.isViewer, true);
    for (const key of WRITE_KEYS) assert.equal(archived[key], false, key);
    // Exportar/imprimir y archivar/recuperar siguen según el rol real.
    assert.equal(archived.canExport, real.canExport);
    assert.equal(archived.canArchiveProject, real.canArchiveProject);
  });
}

test('en un proyecto archivado Owner y QA Lead siguen pudiendo recuperarlo; el resto no', () => {
  assert.equal(applyArchivedProjectAccess(accessFor('owner')).canArchiveProject, true);
  assert.equal(applyArchivedProjectAccess(accessFor('qa-lead')).canArchiveProject, true);
  for (const role of ['qa-engineer', 'manager', 'viewer', 'developer', 'designer']) {
    assert.equal(applyArchivedProjectAccess(accessFor(role)).canArchiveProject, false, role);
  }
});

test('en un proyecto archivado nadie crea eventos ni wireframes, pero la navegación acotada sigue por el rol real', () => {
  for (const role of ['owner', 'qa-lead', 'qa-engineer', 'manager', 'viewer', 'developer', 'designer']) {
    const archived = applyArchivedProjectAccess(accessFor(role));
    assert.equal(archived.canCreateEvents, false, `${role} eventos`);
    assert.equal(archived.canGenerateWireframes, false, `${role} wireframes`);
  }
  assert.equal(applyArchivedProjectAccess(accessFor('developer')).isCollaborator, true);
  assert.equal(applyArchivedProjectAccess(accessFor('designer')).isCollaborator, true);
  // Un Viewer o un Owner archivados no pasan a ser colaboradores.
  for (const role of ['viewer', 'owner', 'qa-lead', 'qa-engineer', 'manager']) {
    assert.equal(applyArchivedProjectAccess(accessFor(role)).isCollaborator, false, role);
  }
});

test('exportar sigue según el rol real también en un archivado', () => {
  assert.equal(applyArchivedProjectAccess(accessFor('manager')).canExport, true);
  assert.equal(applyArchivedProjectAccess(accessFor('qa-engineer')).canExport, true);
  assert.equal(applyArchivedProjectAccess(accessFor('viewer')).canExport, false);
});

test('la función no toca el objeto original', () => {
  const real = accessFor('owner');
  applyArchivedProjectAccess(real);
  assert.equal(real.canEditProject, true);
  assert.equal(real.isViewer, false);
});

test('el proyecto abierto sale de la ruta /projects/:clave/...', () => {
  assert.equal(getRoutedProjectKey('/projects/DEMO/dashboard'), 'DEMO');
  assert.equal(getRoutedProjectKey('/projects/MI%20PROYECTO/testing'), 'MI PROYECTO');
  assert.equal(getRoutedProjectKey('/projects/DEMO'), 'DEMO');
  assert.equal(getRoutedProjectKey('/projects/%E0%A4%A/x'), '%E0%A4%A');
  for (const path of ['/', '', '/notes', '/calendar', '/superadmin', '/automation/connect', '/edit-project/DEMO', '/projects', '/projects/']) {
    assert.equal(getRoutedProjectKey(path), null, path);
  }
});

test('el hook solo restringe dentro de un proyecto archivado y deja reales lo que no es del proyecto', () => {
  const source = readFileSync(new URL('../src/modules/workspace/hooks/useWorkspaceAccess.ts', import.meta.url), 'utf8');
  assert.match(source, /getRoutedProjectKey\(useLocation\(\)\.pathname\)/);
  assert.match(source, /isArchivedProject \? applyArchivedProjectAccess\(baseAccess\) : baseAccess/);
  // Estos salen del rol real, no de `projectAccess`.
  for (const name of ['isOwner', 'isQaLead', 'isManager', 'activeRoleName', 'canManageOrganization', 'canCreateProjectsByRole', 'canUseExports']) {
    const line = source.split('\n').find(row => new RegExp(`^\\s+${name},?$`).test(row));
    assert.ok(line, `${name} se devuelve tal cual`);
  }
  assert.doesNotMatch(source, /applyArchivedProjectAccess\([^)]*isOwner/);
});

test('los componentes que decidían por rol respetan el proyecto archivado', () => {
  const read = (path: string) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8');
  assert.match(read('components/QaPlanningPage.tsx'), /!isArchivedProject && \['owner', 'qa-lead', 'qa-engineer'\]/);
  assert.match(read('modules/project-comments/components/ProjectCommentsDrawer.tsx'), /\(isOwner \|\| isQaLead\) && !isArchivedProject/);
  assert.match(read('modules/canvas/CanvasWorkspace.tsx'), /!access\.isArchivedProject && canManageCanvas/);
  // El editor de casos toma su solo lectura del hook (isViewer) o, desde el Canvas, de su propio canEdit.
  assert.match(read('components/TestCaseManagement.tsx'), /isViewer: workspaceIsViewer/);
  assert.match(read('modules/test-runs/hooks/usePublicUatSession.ts'), /!isArchivedProject && context\.data/);
});

test('App avisa del proyecto archivado, ofrece recuperarlo y filtra Configuración por permisos', () => {
  const source = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
  assert.match(source, /<ArchivedProjectBanner/);
  assert.match(source, /canRestore=\{canArchiveProject\}/);
  assert.match(source, /useProjectArchivedRefresh\(notifyProjectArchived\)/);
  assert.match(source, /workspaceView === 'config' && !canAccessSettings/);
});
