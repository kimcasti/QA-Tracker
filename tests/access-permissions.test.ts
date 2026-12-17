import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { getAccessPermissions, type AccessPermissions } from '../src/modules/workspace/utils/accessPermissions';

// Espejo de api/src/utils/access.ts: ADMIN = owner, qa-lead; ENGINEERING = + qa-engineer; MANAGE = + manager.
// Developer y Designer son colaboradores: no entran en ninguna de las constantes anteriores.
type LegacyPermissions = Omit<
  AccessPermissions,
  | 'isCollaborator'
  | 'canGenerateWireframes'
  | 'canUpdateWireframes'
  | 'canCreateEvents'
  | 'canEditEvents'
  | 'canCreateEventsFromGlobalCalendar'
>;
type CollaboratorPermissions = Pick<
  AccessPermissions,
  | 'isCollaborator'
  | 'canGenerateWireframes'
  | 'canUpdateWireframes'
  | 'canCreateEvents'
  | 'canEditEvents'
  | 'canCreateEventsFromGlobalCalendar'
>;

// Los 12 permisos que ya existían, tal cual estaban antes de añadir los roles nuevos.
const LEGACY_ALL_FALSE: LegacyPermissions = {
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
const NEW_ALL_FALSE: CollaboratorPermissions = {
  isCollaborator: false,
  canGenerateWireframes: false,
  canUpdateWireframes: false,
  canCreateEvents: false,
  canEditEvents: false,
  canCreateEventsFromGlobalCalendar: false,
};
const ALL_FALSE: AccessPermissions = { ...LEGACY_ALL_FALSE, ...NEW_ALL_FALSE };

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
// Quien gestiona (los cuatro roles de siempre) genera, revisa wireframes y crea/edita eventos.
const manageNew = {
  canGenerateWireframes: true,
  canUpdateWireframes: true,
  canCreateEvents: true,
  canEditEvents: true,
  canCreateEventsFromGlobalCalendar: true,
};

const expected: Array<[string, AccessPermissions]> = [
  ['owner', { ...ALL_FALSE, ...admin, ...engineering, ...manage, ...manageNew }],
  ['qa-lead', { ...ALL_FALSE, ...admin, ...engineering, ...manage, ...manageNew }],
  ['qa-engineer', { ...ALL_FALSE, ...engineering, ...manage, ...manageNew }],
  ['manager', { ...ALL_FALSE, ...manage, ...manageNew }],
  ['viewer', { ...ALL_FALSE }],
  // Developer: consulta y programa eventos. Todo lo existente es false.
  ['developer', { ...ALL_FALSE, isCollaborator: true, canCreateEvents: true }],
  // Designer: además genera wireframes nuevos (pero no revisa los existentes).
  ['designer', { ...ALL_FALSE, isCollaborator: true, canCreateEvents: true, canGenerateWireframes: true }],
];

for (const [role, permissions] of expected) {
  test(`tabla de permisos del rol ${role}`, () => {
    assert.deepEqual(getAccessPermissions(role), permissions);
  });
}

// Comprobación literal: los doce permisos de los cinco roles de siempre no cambian con los roles nuevos.
const legacyLiteral: Array<[string, LegacyPermissions]> = [
  ['owner', {
    canEditProject: true, canArchiveProject: true, canManageProposals: true, canManageEnvironmentAccounts: true,
    canRevealEnvironmentAccounts: true, canRunTests: true, canDeleteTestRuns: true, canDeleteObservations: true,
    canManageAutomation: true, canEditMeetingNotes: true, canExport: true, canUseAiByRole: true,
  }],
  ['qa-lead', {
    canEditProject: true, canArchiveProject: true, canManageProposals: true, canManageEnvironmentAccounts: true,
    canRevealEnvironmentAccounts: true, canRunTests: true, canDeleteTestRuns: true, canDeleteObservations: true,
    canManageAutomation: true, canEditMeetingNotes: true, canExport: true, canUseAiByRole: true,
  }],
  ['qa-engineer', {
    canEditProject: false, canArchiveProject: false, canManageProposals: false, canManageEnvironmentAccounts: false,
    canRevealEnvironmentAccounts: true, canRunTests: true, canDeleteTestRuns: false, canDeleteObservations: false,
    canManageAutomation: true, canEditMeetingNotes: true, canExport: true, canUseAiByRole: true,
  }],
  ['manager', {
    canEditProject: false, canArchiveProject: false, canManageProposals: false, canManageEnvironmentAccounts: false,
    canRevealEnvironmentAccounts: true, canRunTests: false, canDeleteTestRuns: false, canDeleteObservations: false,
    canManageAutomation: false, canEditMeetingNotes: true, canExport: true, canUseAiByRole: true,
  }],
  ['viewer', { ...LEGACY_ALL_FALSE }],
];

for (const [role, literal] of legacyLiteral) {
  test(`los permisos anteriores del rol ${role} siguen siendo los de antes`, () => {
    const permissions = getAccessPermissions(role) as unknown as Record<string, boolean>;
    for (const [key, value] of Object.entries(literal)) assert.equal(permissions[key], value, `${role}.${key}`);
  });
}

test('Developer y Designer tienen false en todos los permisos anteriores', () => {
  for (const role of ['developer', 'designer']) {
    const permissions = getAccessPermissions(role) as unknown as Record<string, boolean>;
    for (const key of Object.keys(LEGACY_ALL_FALSE)) assert.equal(permissions[key], false, `${role}.${key}`);
  }
});

test('sin rol o con un rol desconocido todo es false', () => {
  for (const role of ['', 'superadmin', 'OWNER', ' owner', 'qa_lead', 'Developer', 'DESIGNER', ' designer', null, undefined]) {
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

test('Developer crea eventos pero no genera ni revisa wireframes ni edita eventos', () => {
  const developer = getAccessPermissions('developer');
  assert.equal(developer.canCreateEvents, true);
  assert.equal(developer.canEditEvents, false);
  assert.equal(developer.canGenerateWireframes, false);
  assert.equal(developer.canUpdateWireframes, false);
  assert.equal(developer.canCreateEventsFromGlobalCalendar, false);
});

test('Designer genera wireframes nuevos pero no los revisa, ni edita eventos', () => {
  const designer = getAccessPermissions('designer');
  assert.equal(designer.canGenerateWireframes, true);
  assert.equal(designer.canUpdateWireframes, false);
  assert.equal(designer.canCreateEvents, true);
  assert.equal(designer.canEditEvents, false);
  assert.equal(designer.canCreateEventsFromGlobalCalendar, false);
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

test('useWorkspaceAccess trata a Developer y Designer como solo lectura y les da nombre de respaldo', () => {
  const source = readFileSync(new URL('../src/modules/workspace/hooks/useWorkspaceAccess.ts', import.meta.url), 'utf8');
  assert.match(source, /isReadOnlyRole = isRoleViewer \|\| permissions\.isCollaborator/);
  assert.match(source, /isViewer: isReadOnlyRole/);
  assert.match(source, /canMutateWorkspace = Boolean\(activeRoleCode\) && !isReadOnlyRole/);
  assert.match(source, /developer: 'Developer'/);
  assert.match(source, /designer: 'Designer'/);
});
