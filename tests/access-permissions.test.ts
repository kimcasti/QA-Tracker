import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { getAccessPermissions, type AccessPermissions } from '../src/modules/workspace/utils/accessPermissions';

// Espejo de api/src/utils/access.ts: ADMIN = owner, qa-lead; ENGINEERING = + qa-engineer; MANAGE = + manager.
const ALL_FALSE: AccessPermissions = {
  canEditProject: false,
  canArchiveProject: false,
  canManageProposals: false,
  canManageEnvironmentAccounts: false,
  canRevealEnvironmentAccounts: false,
  canRunTests: false,
  canDeleteTestRuns: false,
  canDeleteObservations: false,
  canManageAutomation: false,
  canEditMeetingNotes: false,
  canExport: false,
  canUseAiByRole: false,
};

const admin = {
  canEditProject: true,
  canArchiveProject: true,
  canManageProposals: true,
  canManageEnvironmentAccounts: true,
  canDeleteTestRuns: true,
  canDeleteObservations: true,
};
const engineering = { canRunTests: true, canManageAutomation: true };
const manage = { canRevealEnvironmentAccounts: true, canEditMeetingNotes: true, canExport: true, canUseAiByRole: true };

const expected: Array<[string, AccessPermissions]> = [
  ['owner', { ...ALL_FALSE, ...admin, ...engineering, ...manage }],
  ['qa-lead', { ...ALL_FALSE, ...admin, ...engineering, ...manage }],
  ['qa-engineer', { ...ALL_FALSE, ...engineering, ...manage }],
  ['manager', { ...ALL_FALSE, ...manage }],
  ['viewer', { ...ALL_FALSE }],
];

for (const [role, permissions] of expected) {
  test(`tabla de permisos del rol ${role}`, () => {
    assert.deepEqual(getAccessPermissions(role), permissions);
  });
}

test('sin rol o con un rol desconocido todo es false', () => {
  for (const role of ['', 'superadmin', 'OWNER', ' owner', 'qa_lead', null, undefined]) {
    assert.deepEqual(getAccessPermissions(role as string | null | undefined), ALL_FALSE, String(role));
  }
});

test('el Manager no puede editar el proyecto ni registrar resultados, pero sí exportar y usar IA', () => {
  const manager = getAccessPermissions('manager');
  assert.equal(manager.canEditProject, false);
  assert.equal(manager.canRunTests, false);
  assert.equal(manager.canExport, true);
  assert.equal(manager.canUseAiByRole, true);
});

test('el QA Engineer ejecuta pero no elimina ejecuciones ni edita el proyecto', () => {
  const engineer = getAccessPermissions('qa-engineer');
  assert.equal(engineer.canRunTests, true);
  assert.equal(engineer.canDeleteTestRuns, false);
  assert.equal(engineer.canEditProject, false);
});

test('useWorkspaceAccess expone la tabla y conserva lo anterior', () => {
  const source = readFileSync(new URL('../src/modules/workspace/hooks/useWorkspaceAccess.ts', import.meta.url), 'utf8');
  assert.match(source, /\.\.\.permissions/);
  for (const name of ['isViewer', 'canMutateWorkspace', 'canManageCycleConfig', 'canUseAi', 'canUseExports', 'canUseAdvancedReports']) {
    assert.match(source, new RegExp(`\\b${name}\\b`), name);
  }
  // Plan Y rol: el Viewer no consume cupo aunque el plan lo incluya.
  assert.match(source, /canUseAi = canUseAiByPlan && permissions\.canUseAiByRole/);
  assert.match(source, /canUseExports = canUseExportsByPlan && permissions\.canExport/);
});
