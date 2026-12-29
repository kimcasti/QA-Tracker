import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { getAccessPermissions, type AccessPermissions } from '../src/modules/workspace/utils/accessPermissions';

// Espejo de api/src/utils/access.ts: ADMIN = owner, qa-lead; ENGINEERING = + qa-engineer; MANAGE = + manager.
// Developer y Designer son colaboradores: no entran en ninguna de las constantes anteriores.
type LegacyPermissions = Omit<
  AccessPermissions,
  | 'isCollaborator'
  | 'canSeeUpgradeOffers'
  | 'canGenerateWireframes'
  | 'canUpdateWireframes'
  | 'canDeleteWireframes'
  | 'canGenerateWireframeBrief'
  | 'canSaveDesignSystem'
  | 'canEditProjectContext'
  | 'canCreateMeetingNotes'
  | 'canCreateEvents'
  | 'canEditEvents'
  | 'canCreateEventsFromGlobalCalendar'
>;
type CollaboratorPermissions = Pick<
  AccessPermissions,
  | 'isCollaborator'
  | 'canSeeUpgradeOffers'
  | 'canGenerateWireframes'
  | 'canUpdateWireframes'
  | 'canDeleteWireframes'
  | 'canGenerateWireframeBrief'
  | 'canSaveDesignSystem'
  | 'canEditProjectContext'
  | 'canCreateMeetingNotes'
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
  canSeeUpgradeOffers: false,
  canGenerateWireframes: false,
  canUpdateWireframes: false,
  canDeleteWireframes: false,
  canGenerateWireframeBrief: false,
  canSaveDesignSystem: false,
  canEditProjectContext: false,
  canCreateMeetingNotes: false,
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
  canSeeUpgradeOffers: true,
};
const engineering = { canRunTests: true, canManageAutomation: true };
const manage = { canRevealEnvironmentAccounts: true, canEditMeetingNotes: true, canExport: true, canUseAiByRole: true };
// Quien gestiona (los cuatro roles de siempre) genera y revisa wireframes, crea minutas y crea/edita eventos.
const manageNew = {
  canGenerateWireframes: true,
  canUpdateWireframes: true,
  canCreateMeetingNotes: true,
  canCreateEvents: true,
  canEditEvents: true,
  canCreateEventsFromGlobalCalendar: true,
};

// Eliminar versiones de wireframes y crear el brief: la UI solo lo ofrece a owner y qa-lead (como antes) y al designer.
const adminWireframes = { canDeleteWireframes: true, canGenerateWireframeBrief: true, canEditProjectContext: true };

const expected: Array<[string, AccessPermissions]> = [
  ['owner', { ...ALL_FALSE, ...admin, ...engineering, ...manage, ...manageNew, ...adminWireframes }],
  ['qa-lead', { ...ALL_FALSE, ...admin, ...engineering, ...manage, ...manageNew, ...adminWireframes }],
  ['qa-engineer', { ...ALL_FALSE, ...engineering, ...manage, ...manageNew }],
  ['manager', { ...ALL_FALSE, ...manage, ...manageNew }],
  ['viewer', { ...ALL_FALSE }],
  // Developer: consulta, programa eventos, crea minutas y revela las cuentas de prueba compartidas.
  ['developer', { ...ALL_FALSE, isCollaborator: true, canCreateEvents: true, canCreateMeetingNotes: true, canRevealEnvironmentAccounts: true }],
  // Designer: lo mismo, y además crea y edita proyectos y sus cuentas de prueba, genera, revisa y elimina
  // wireframes y bocetos, y crea el brief.
  ['designer', {
    ...ALL_FALSE, isCollaborator: true, canCreateEvents: true, canCreateMeetingNotes: true, canRevealEnvironmentAccounts: true,
    canGenerateWireframes: true, canUpdateWireframes: true, canDeleteWireframes: true, canGenerateWireframeBrief: true,
    canSaveDesignSystem: true, canEditProjectContext: true,
    canEditProject: true, canManageEnvironmentAccounts: true,
  }],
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

test('Developer solo gana revelar cuentas de prueba; Designer además escribe proyectos y sus cuentas', () => {
  const granted: Record<string, string[]> = {
    developer: ['canRevealEnvironmentAccounts'],
    designer: ['canRevealEnvironmentAccounts', 'canEditProject', 'canManageEnvironmentAccounts'],
  };
  for (const role of ['developer', 'designer']) {
    const permissions = getAccessPermissions(role) as unknown as Record<string, boolean>;
    for (const key of Object.keys(LEGACY_ALL_FALSE)) {
      assert.equal(permissions[key], granted[role].includes(key), `${role}.${key}`);
    }
    // Minutas: crean pero no editan.
    assert.equal(permissions.canCreateMeetingNotes, true, `${role} crea minutas`);
    assert.equal(permissions.canEditMeetingNotes, false, `${role} edita minutas`);
  }
});

test('el viewer no crea minutas ni revela contraseñas; qa-engineer y manager no ven eliminar wireframes ni el brief nuevo', () => {
  const viewer = getAccessPermissions('viewer');
  assert.equal(viewer.canCreateMeetingNotes, false);
  assert.equal(viewer.canRevealEnvironmentAccounts, false);
  for (const role of ['qa-engineer', 'manager']) {
    const permissions = getAccessPermissions(role);
    assert.equal(permissions.canDeleteWireframes, false, role);
    assert.equal(permissions.canGenerateWireframeBrief, false, role);
    assert.equal(permissions.canCreateMeetingNotes, true, role);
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
  assert.equal(developer.canDeleteWireframes, false);
  assert.equal(developer.canGenerateWireframeBrief, false);
  assert.equal(developer.canCreateEventsFromGlobalCalendar, false);
  // El sistema de diseño solo lo ve.
  assert.equal(developer.canSaveDesignSystem, false);
});

test('Designer crea y edita proyectos y genera wireframes, pero no archiva, no edita eventos ni ve ofertas de plan', () => {
  const designer = getAccessPermissions('designer');
  assert.equal(designer.canGenerateWireframes, true);
  assert.equal(designer.canUpdateWireframes, true);
  assert.equal(designer.canDeleteWireframes, true);
  assert.equal(designer.canGenerateWireframeBrief, true);
  assert.equal(designer.canEditProject, true);
  assert.equal(designer.canArchiveProject, false);
  assert.equal(designer.canSeeUpgradeOffers, false);
  assert.equal(designer.canManageProposals, false);
  assert.equal(designer.canUseAiByRole, false);
  assert.equal(designer.canCreateEvents, true);
  assert.equal(designer.canEditEvents, false);
  assert.equal(designer.canCreateEventsFromGlobalCalendar, false);
  // Guarda el sistema de diseño por su ruta estrecha, sin editar el proyecto.
  assert.equal(designer.canSaveDesignSystem, true);
});

test('solo owner, qa-lead y designer editan el contexto del proyecto', () => {
  for (const role of ['owner', 'qa-lead', 'designer']) assert.equal(getAccessPermissions(role).canEditProjectContext, true, role);
  for (const role of ['qa-engineer', 'manager', 'developer', 'viewer', '']) assert.equal(getAccessPermissions(role).canEditProjectContext, false, role);
  // Editar el proyecto entero: los mismos tres roles.
  for (const role of ['owner', 'qa-lead', 'designer']) assert.equal(getAccessPermissions(role).canEditProject, true, role);
  for (const role of ['qa-engineer', 'manager', 'developer', 'viewer', '']) assert.equal(getAccessPermissions(role).canEditProject, false, role);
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
