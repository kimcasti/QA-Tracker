import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { localeFiles } from './support/i18nFiles';
import { getAccessPermissions } from '../src/modules/workspace/utils/accessPermissions';
import { applyArchivedProjectAccess } from '../src/modules/workspace/utils/archivedProjectAccess';
import { getCalendarAccessNote, isEventModalReadOnly } from '../src/modules/workspace/utils/calendarAccess';

const ROLES = ['owner', 'qa-lead', 'qa-engineer', 'manager', 'viewer', 'developer', 'designer'];

// Lo que TestPlanView recibe del hook: `isViewer` incluye a Developer y Designer.
function access(role: string, archived = false) {
  const permissions = getAccessPermissions(role);
  const base = {
    ...permissions,
    isViewer: role === 'viewer' || permissions.isCollaborator,
    canManageCycleConfig: false,
    canAccessSettings: false,
    canMutateWorkspace: false,
    canUseAi: false,
  };
  return archived ? applyArchivedProjectAccess(base) : base;
}

test('Developer y Designer crean eventos pero no abren los existentes para editarlos', () => {
  for (const role of ['developer', 'designer']) {
    const { canCreateEvents, canEditEvents } = access(role);
    assert.equal(isEventModalReadOnly({ editing: false, canCreateEvents, canEditEvents }), false, `${role} crea`);
    assert.equal(isEventModalReadOnly({ editing: true, canCreateEvents, canEditEvents }), true, `${role} edita`);
    assert.equal(getCalendarAccessNote({ isViewer: true, canCreateEvents, canEditEvents }), 'create-only', role);
  }
});

test('el aviso de solo lectura del Viewer no se muestra a Developer ni Designer', () => {
  assert.equal(getCalendarAccessNote({ isViewer: true, ...pick(access('viewer')) }), 'viewer');
  for (const role of ['developer', 'designer']) {
    assert.notEqual(getCalendarAccessNote({ isViewer: true, ...pick(access(role)) }), 'viewer', role);
  }
});

test('los roles de siempre: crear y editar equivalen a no ser Viewer, sin aviso para quien gestiona', () => {
  for (const role of ['owner', 'qa-lead', 'qa-engineer', 'manager']) {
    const events = pick(access(role));
    assert.equal(isEventModalReadOnly({ editing: false, ...events }), false, `${role} nuevo`);
    assert.equal(isEventModalReadOnly({ editing: true, ...events }), false, `${role} existente`);
    assert.equal(getCalendarAccessNote({ isViewer: false, ...events }), null, role);
  }
  const viewer = pick(access('viewer'));
  assert.equal(isEventModalReadOnly({ editing: false, ...viewer }), true);
  assert.equal(isEventModalReadOnly({ editing: true, ...viewer }), true);
});

test('en un proyecto archivado nadie crea eventos y todo se abre en solo lectura', () => {
  for (const role of ROLES) {
    const events = pick(access(role, true));
    assert.equal(events.canCreateEvents, false, role);
    assert.equal(isEventModalReadOnly({ editing: false, ...events }), true, `${role} nuevo`);
    assert.equal(isEventModalReadOnly({ editing: true, ...events }), true, `${role} existente`);
    assert.equal(getCalendarAccessNote({ isViewer: true, ...events }), 'viewer', role);
  }
});

const readSource = (path: string) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8');

test('TestPlanView pasa al calendario del proyecto los permisos de crear y de editar, sin usar isViewer', () => {
  const view = readSource('components/TestPlanView.tsx');
  assert.match(view, /const \{ canCreateEvents, canEditEvents \} = useWorkspaceAccess\(\)/);
  assert.match(view, /scope="project"/);
  assert.match(view, /canCreateEvents=\{canCreateEvents\}/);
  assert.match(view, /canEditEvents=\{canEditEvents\}/);
  // `isViewer` incluye a los colaboradores: ya no decide nada aquí.
  assert.doesNotMatch(view, /isViewer/);
});

test('el modal de eventos se titula «Detalle del evento» y solo ofrece «Cerrar» en solo lectura', () => {
  const modal = readSource('modules/calendar/components/EventFormModal.tsx');
  assert.match(modal, /access\.readOnly \? t\('workspace\.calendar\.form\.title_detail'\) : editingPlan \? t\('workspace\.calendar\.form\.title_edit'\) : t\('workspace\.calendar\.form\.title_create'\)/);
  const es = localeFiles('es').workspace;
  assert.equal(es['workspace.calendar.form.title_detail'], 'Detalle del evento');
  assert.equal(es['workspace.calendar.form.title_edit'], 'Editar evento');
  assert.equal(es['workspace.calendar.form.title_create'], 'Crear nuevo evento');
  assert.match(modal, /access\.readOnly\s+\? \[\s+<Button key="close"/);
});

test('el calendario global es de consulta para Developer y Designer: no crean y nunca editan', () => {
  for (const role of ['developer', 'designer']) {
    const permissions = getAccessPermissions(role);
    assert.equal(permissions.canCreateEventsFromGlobalCalendar, false, role);
    assert.equal(permissions.canEditEvents, false, role);
    // En el calendario de cada proyecto sí crean.
    assert.equal(permissions.canCreateEvents, true, role);
  }
  for (const role of ['owner', 'qa-lead', 'qa-engineer', 'manager']) {
    const permissions = getAccessPermissions(role);
    assert.equal(permissions.canCreateEventsFromGlobalCalendar, true, role);
    assert.equal(permissions.canEditEvents, true, role);
  }
  assert.equal(getAccessPermissions('viewer').canCreateEventsFromGlobalCalendar, false);
  const page = readSource('modules/calendar/components/WorkspaceCalendarPage.tsx');
  assert.match(page, /const \{ canCreateEventsFromGlobalCalendar, canEditEvents \} = useWorkspaceAccess\(\)/);
  assert.match(page, /canCreateEvents=\{canCreateEventsFromGlobalCalendar\}/);
  assert.match(page, /canEditEvents=\{canEditEvents\}/);
});

test('en el calendario global, quien solo consulta ve «Solo lectura»; en un proyecto, el colaborador ve «Solo crear»', () => {
  const global = pick({ canCreateEvents: false, canEditEvents: false });
  assert.equal(getCalendarAccessNote({ isViewer: true, ...global }), 'viewer');
  const project = pick(access('designer'));
  assert.equal(getCalendarAccessNote({ isViewer: true, ...project }), 'create-only');
  const note = readSource('modules/calendar/components/ReadOnlyNote.tsx');
  assert.match(note, /getCalendarAccessNote/);
  assert.match(note, /workspace\.calendar\.note\.create_only'/);
  assert.match(note, /workspace\.calendar\.note\.read_only'/);
  const es = localeFiles('es').workspace;
  assert.equal(es['workspace.calendar.note.create_only'], 'Solo crear');
  assert.equal(es['workspace.calendar.note.read_only'], 'Solo lectura');
});

test('el botón «Calendario global» lo ven todos los roles y la ruta /calendar solo se oculta a las notas', () => {
  const management = readSource('components/ProjectManagement.tsx');
  const labelKey = "t('admin.app.globalCalendar')";
  assert.equal(localeFiles('es').admin['admin.app.globalCalendar'], 'Calendario global');
  const button = management.slice(management.indexOf(labelKey) - 250, management.indexOf(labelKey));
  assert.match(button, /navigate\('\/calendar'\)/);
  assert.doesNotMatch(button, /isCollaborator|isViewer/);
  const app = readSource('App.tsx');
  assert.match(app, /if \(!isCalendarRoute && isCollaborator\) return <Navigate to="\/" replace \/>/);
});

function pick(value: { canCreateEvents: boolean; canEditEvents: boolean }) {
  return { canCreateEvents: value.canCreateEvents, canEditEvents: value.canEditEvents };
}
