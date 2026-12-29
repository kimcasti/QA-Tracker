import './support/spanishI18n';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  allProjectsAccessNote,
  assignedProjectsNote,
  COLLABORATOR_ROLE_DESCRIPTIONS,
  getRoleDescription,
  memberHasProjectAccess,
  roleRequiresProjectAssignment,
} from '../src/modules/organization-team/utils/teamRoles';
import { getRoleLimitNote } from '../src/modules/projects/utils/roleLimitNote';

const read = (path: string) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8');

const DEVELOPER =
  'Consulta el contexto, los wireframes y el canvas de los proyectos de la organización. Puede consultar y programar eventos desde cada proyecto.';
const DESIGNER =
  'Crea y edita proyectos y consulta su canvas. Puede crear y generar wireframes, además de programar eventos desde cada proyecto.';

test('las descripciones de Developer y Designer son exactas', () => {
  assert.equal(getRoleDescription('developer'), DEVELOPER);
  assert.equal(getRoleDescription('designer'), DESIGNER);
  assert.deepEqual(COLLABORATOR_ROLE_DESCRIPTIONS, { developer: DEVELOPER, designer: DESIGNER });
});

test('los demás roles no tienen descripción, ni siquiera con claves heredadas del objeto', () => {
  for (const role of ['owner', 'qa-lead', 'qa-engineer', 'manager', 'viewer', '', null, undefined, 'constructor', '__proto__']) {
    assert.equal(getRoleDescription(role), null, String(role));
  }
});

test('Developer y Designer no piden proyectos; Manager y Viewer sí', () => {
  for (const role of ['developer', 'designer', 'owner', 'qa-lead', 'qa-engineer']) {
    assert.equal(roleRequiresProjectAssignment(role), false, role);
  }
  for (const role of ['manager', 'viewer']) assert.equal(roleRequiresProjectAssignment(role), true, role);
});

test('cuentan como miembros con acceso a todos los proyectos, igual que owner, qa-lead y qa-engineer', () => {
  for (const code of ['owner', 'qa-lead', 'qa-engineer', 'developer', 'designer']) {
    assert.equal(memberHasProjectAccess({ role: { code } }, 'project-a'), true, code);
  }
  assert.equal(memberHasProjectAccess({ role: { code: 'manager' }, workspaceProjectDocumentIds: ['project-a'] }, 'project-a'), true);
  assert.equal(memberHasProjectAccess({ role: { code: 'viewer' }, workspaceProjectDocumentIds: ['project-b'] }, 'project-a'), false);
  assert.equal(memberHasProjectAccess({ role: { code: 'viewer' } }, 'project-a'), false);
  assert.equal(memberHasProjectAccess({ role: null }, 'project-a'), false);
  assert.equal(memberHasProjectAccess({ role: { code: 'otro' } }, 'project-a'), false);
});

test('el aviso de la invitación incluye a Developer y Designer y conserva el de Manager y Viewer', () => {
  assert.equal(allProjectsAccessNote(), 'Owner, QA Lead, QA Engineer, Developer y Designer mantienen acceso según su rol organizacional.');
  assert.equal(assignedProjectsNote(), 'Manager y Viewer requieren al menos un proyecto asignado desde la invitacion.');
});

test('el formulario del equipo muestra la descripción al invitar y al cambiar el rol de un miembro', () => {
  const modal = read('modules/organization-team/components/OrganizationTeamModal.tsx');
  assert.match(modal, /developer: \{ label: 'Developer'/);
  assert.match(modal, /designer: \{ label: 'Designer'/);
  // Invitación: el aviso lleva la descripción del rol elegido.
  assert.match(modal, /const selectedRoleDescription = getRoleDescription\(selectedRole\?\.code\)/);
  assert.match(modal, /title=\{requiresProjectAssignment \? assignedProjectsNote\(\) : allProjectsAccessNote\(\)\}/);
  assert.match(modal, /description=\{selectedRoleDescription \?\? undefined\}/);
  // Cambio de rol: las opciones del selector y el rol actual explican lo que pueden hacer.
  assert.match(modal, /optionRender=\{option => \{\s+const description = getRoleDescription\(/);
  assert.match(modal, /\{getRoleDescription\(member\.role\?\.code\) \? \(/);
  // Developer y Designer no piden proyectos: solo Manager y Viewer.
  assert.match(modal, /const requiresProjectAssignment = roleRequiresProjectAssignment\(selectedRole\?\.code\)/);
  // El tipo de rol los incluye.
  assert.match(read('modules/organization-team/types/model.ts'), /\| 'developer'\s+\| 'designer'/);
});

test('los conteos de acceso de «Acerca de» y de la lista de proyectos cuentan a Developer y Designer', () => {
  assert.match(read('components/AboutView.tsx'), /memberHasProjectAccess\(member, project\.documentId as string\)/);
  assert.match(read('components/ProjectManagement.tsx'), /memberHasProjectAccess\(member, project\.documentId as string\)/);
});

test('la nota de rol de la lista de proyectos usa el nombre del colaborador y no habla de Viewer', () => {
  const developer = getRoleLimitNote({ isCollaborator: true, isViewer: true, activeRoleCode: 'developer', activeRoleName: 'Developer', canEditProject: false });
  const designer = getRoleLimitNote({ isCollaborator: true, isViewer: true, activeRoleCode: 'designer', activeRoleName: 'Designer', canEditProject: true });
  assert.match(developer?.text ?? '', /^Tu rol Developer /);
  assert.match(designer?.text ?? '', /^Tu rol Designer /);
  assert.match(designer?.text ?? '', /generar y editar wireframes/);
  assert.doesNotMatch(developer?.text ?? '', /Viewer/);
  assert.doesNotMatch(designer?.text ?? '', /Viewer/);
  // Con el rol aún sin nombre cae al de respaldo.
  assert.match(getRoleLimitNote({ isCollaborator: true, isViewer: true, activeRoleCode: 'designer', canEditProject: false })?.text ?? '', /^Tu rol Designer /);
});

test('las notas de rol de los cinco roles de siempre son las de antes', () => {
  const viewer = getRoleLimitNote({ isCollaborator: false, isViewer: true, activeRoleCode: 'viewer', canEditProject: false });
  assert.deepEqual(viewer, { tag: 'Solo lectura', text: 'Tu rol Viewer puede consultar proyectos y métricas, pero no crear ni editar.' });
  const limited = { tag: 'Edición limitada', text: 'Tu rol puede abrir los proyectos y trabajar en ellos, pero la configuración del proyecto la edita el Owner o el QA Lead.' };
  for (const role of ['qa-engineer', 'manager']) {
    assert.deepEqual(getRoleLimitNote({ isCollaborator: false, isViewer: false, activeRoleCode: role, canEditProject: false }), limited, role);
  }
  for (const role of ['owner', 'qa-lead']) {
    assert.equal(getRoleLimitNote({ isCollaborator: false, isViewer: false, activeRoleCode: role, canEditProject: true }), null, role);
  }
  assert.equal(getRoleLimitNote({ isCollaborator: false, isViewer: false, activeRoleCode: '', canEditProject: false }), null);
});

test('la lista de proyectos oculta lo prohibido y desactiva las consultas de equipo y uso', () => {
  const projects = read('components/ProjectManagement.tsx');
  assert.match(projects, /enabled: hasActiveOrganization && !isCollaborator/);
  assert.match(projects, /useOrganizationUsage\(hasActiveOrganization && !isCollaborator\)/);
  // Ocultos (no deshabilitados): editar organización, planes, facturación, límites y equipo. Crear depende del permiso.
  for (const hidden of [
    /\{showNewProjectButton \? \(\s+<Button\s+type="primary"\s+icon=\{<PlusOutlined \/>\}\s+onClick=\{onOpenCreateModal\}/,
    /\{!isCollaborator \? \(\s+<Button\s+type="text"\s+icon=\{<EditOutlined \/>\}\s+onClick=\{\(\) => setIsEditOrganizationModalOpen\(true\)\}/,
    /\{!isCollaborator \? \(\s+<PlanBillingBanner/,
    /\{!isCollaborator \? \(\s+<PlanCenterSection/,
    /\{!isCollaborator \? \(\s+<UpgradeModal/,
    /\{!isCollaborator \? \(\s+<OrganizationTeamModal/,
    /\{showProjectUpgradeBox && !isCollaborator \? \(/,
    /\{!isCollaborator &&\s+canCreateProjectsByRole &&\s+projectLimitReached/,
    /\{!isCollaborator &&\s+canCreateProjectsByRole &&\s+!projectLimitReached/,
  ]) assert.match(projects, hidden, String(hidden));
  // «Gestionar equipo» ya estaba oculto para solo lectura (isViewer incluye a los colaboradores).
  assert.match(projects, /\{!isViewer \? \(\s+<Button\s+icon=\{<TeamOutlined \/>\}/);
  // El conteo de miembros de cada tarjeta sale del equipo: se omite en vez de mostrar 0.
  assert.match(projects, /\{!isCollaborator \? \(\s+<span className="inline-flex items-center gap-1\.5">\s+<TeamOutlined/);
});

test('la nota de rol redacta bien la lista de cada colaborador', () => {
  const text = (code: string) => getRoleLimitNote({ isCollaborator: true, isViewer: true, activeRoleCode: code, canEditProject: false })?.text;
  assert.equal(
    text('developer'),
    'Tu rol Developer puede abrir todos los proyectos de la organización, consultar su contexto, wireframes, canvas, cuentas de prueba y acceso, y crear eventos y minutas. No puede crear ni editar proyectos.',
  );
  assert.equal(
    text('designer'),
    'Tu rol Designer puede abrir todos los proyectos de la organización, crear y editar proyectos, consultar su contexto, canvas, cuentas de prueba y acceso, crear eventos y minutas, y generar y editar wireframes, bocetos y el brief. No puede archivar proyectos.',
  );
});
