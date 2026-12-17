import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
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

test('TestPlanView usa los permisos de crear y editar para el botón, el formulario y el guardado', () => {
  const view = readFileSync(new URL('../src/components/TestPlanView.tsx', import.meta.url), 'utf8');
  assert.match(view, /const \{ isViewer, canCreateEvents, canEditEvents \} = useWorkspaceAccess\(\)/);
  assert.match(view, /\{canCreateEvents && \(\s+<Button\s+type="primary"\s+icon=\{<PlusOutlined \/>\}\s+onClick=\{\(\) => openNewEventModal\(\)\}/);
  assert.match(view, /onAdd=\{canCreateEvents && !isYearMode/);
  assert.match(view, /isModalReadOnly\s+\? \[\s+<Button key="close"/);
  assert.match(view, /<Form form=\{planForm\} layout="vertical" className="mt-4" disabled=\{isModalReadOnly\}>/);
  // Aunque se fuerce desde fuera, ni guardar ni eliminar actúan sin permiso.
  assert.match(view, /if \(isSaving \|\| isModalReadOnly\) return/);
  assert.match(view, /if \(!editingPlan \|\| !canEditEvents\) return/);
  // Ya no se decide por `isViewer` (que incluye a los colaboradores).
  assert.doesNotMatch(view, /disabled=\{isViewer\}|\{!isViewer &&|isViewer\s+\? \[/);
});

function pick(value: { canCreateEvents: boolean; canEditEvents: boolean }) {
  return { canCreateEvents: value.canCreateEvents, canEditEvents: value.canEditEvents };
}

test('el modal de eventos se titula «Detalle del evento» en solo lectura', () => {
  const view = readFileSync(new URL('../src/components/TestPlanView.tsx', import.meta.url), 'utf8');
  assert.match(view, /isModalReadOnly \? 'Detalle del evento' : editingPlan \? 'Editar evento' : 'Crear nuevo evento'/);
});
