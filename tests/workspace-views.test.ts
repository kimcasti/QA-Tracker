import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import {
  COLLABORATOR_VIEWS,
  getAllowedWorkspaceViews,
  getEntryWorkspaceView,
  isCollaboratorRole,
  isWorkspaceViewAllowed,
  resolveWorkspaceView,
  type WorkspaceViewKey,
} from '../src/modules/workspace/utils/workspaceViews';

const source = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');
const ast = ts.createSourceFile('App.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
function declaration(name: string): string {
  let result = '';
  function visit(node: ts.Node) {
    if (ts.isFunctionDeclaration(node) && node.name?.text === name) result = node.getText(ast);
    if (ts.isVariableDeclaration(node) && node.name.getText(ast) === name) result = `const ${node.getText(ast)};`;
    ts.forEachChild(node, visit);
  }
  visit(ast);
  assert.ok(result, `Missing actual App declaration ${name}`);
  return result;
}
function run(code: string, context: Record<string, unknown> = {}) {
  const javascript = ts.transpileModule(code, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React },
  }).outputText;
  return vm.runInNewContext(javascript, context);
}

// Escenas reales de App (con todos sus alias), tal cual están en el código.
const scenes = run(`${declaration('SCENE_TO_WORKSPACE_VIEW')}\nSCENE_TO_WORKSPACE_VIEW`) as Record<string, WorkspaceViewKey>;
const viewPaths = run(`${declaration('WORKSPACE_VIEW_TO_PATH')}\nWORKSPACE_VIEW_TO_PATH`) as Record<WorkspaceViewKey, string>;
const sceneToView = (scene: string) =>
  Object.prototype.hasOwnProperty.call(scenes, scene) ? scenes[scene] : undefined;

const CURRENT_ROLES = ['owner', 'qa-lead', 'qa-engineer', 'manager', 'viewer'];
const COLLABORATORS = ['developer', 'designer'];

test('Developer y Designer solo tienen Acerca de, Calendario y Canvas, y entran por Acerca de', () => {
  for (const role of COLLABORATORS) {
    assert.equal(isCollaboratorRole(role), true, role);
    assert.deepEqual([...(getAllowedWorkspaceViews(role) ?? [])], ['about', 'plans', 'canvas'], role);
    assert.equal(getEntryWorkspaceView(role), 'about', role);
  }
  assert.deepEqual([...COLLABORATOR_VIEWS], ['about', 'plans', 'canvas']);
});

test('los cinco roles de siempre no tienen restricción de vistas y entran por el panel', () => {
  for (const role of [...CURRENT_ROLES, '', null, undefined, 'superadmin']) {
    assert.equal(isCollaboratorRole(role), false, String(role));
    assert.equal(getAllowedWorkspaceViews(role), null, String(role));
    assert.equal(getEntryWorkspaceView(role), 'dashboard', String(role));
    for (const view of Object.keys(viewPaths) as WorkspaceViewKey[]) {
      assert.equal(isWorkspaceViewAllowed(role, view), true, `${role}:${view}`);
    }
  }
});

test('URL directa: un colaborador va a about desde cualquier escena prohibida, alias incluidos', () => {
  const allowed = new Set<WorkspaceViewKey>(['about', 'plans', 'canvas']);
  const sceneNames = Object.keys(scenes);
  assert.ok(sceneNames.length >= 15, 'se recorren todas las escenas y alias de App');
  for (const role of COLLABORATORS) {
    for (const scene of sceneNames) {
      const view = scenes[scene];
      const result = resolveWorkspaceView(role, sceneToView(scene));
      if (allowed.has(view)) assert.deepEqual(result, { kind: 'show', view }, `${role}:${scene}`);
      else assert.deepEqual(result, { kind: 'redirect', view: 'about' }, `${role}:${scene}`);
    }
  }
});

test('URL directa: escenas desconocidas y claves heredadas del objeto también redirigen a about', () => {
  for (const role of COLLABORATORS) {
    for (const scene of ['nada', '', 'Dashboard', 'constructor', '__proto__', 'toString', 'hasOwnProperty']) {
      assert.deepEqual(resolveWorkspaceView(role, sceneToView(scene)), { kind: 'redirect', view: 'about' }, `${role}:${scene}`);
    }
  }
});

test('los cinco roles de siempre resuelven las escenas como hasta ahora', () => {
  for (const role of CURRENT_ROLES) {
    for (const scene of Object.keys(scenes)) {
      assert.deepEqual(resolveWorkspaceView(role, sceneToView(scene)), { kind: 'show', view: scenes[scene] }, `${role}:${scene}`);
    }
    assert.deepEqual(resolveWorkspaceView(role, sceneToView('nada')), { kind: 'unknown' }, role);
    assert.deepEqual(resolveWorkspaceView(role, sceneToView('constructor')), { kind: 'unknown' }, role);
  }
});

test('un proyecto archivado no cambia la navegación: se decide por el rol real', () => {
  // El hook conserva `isCollaborator` en un archivado (ver archived-project-access.test.ts) y la
  // resolución solo mira el código de rol: nunca el estado del proyecto.
  assert.equal(resolveWorkspaceView('developer', 'dashboard').kind, 'redirect');
  assert.equal(resolveWorkspaceView('designer', 'canvas').kind, 'show');
  assert.equal(resolveWorkspaceView('viewer', 'dashboard').kind, 'show');
});

test('el menú de Developer y Designer lista solo las tres vistas, a la vista y sin «Más»', () => {
  const React = { createElement: () => ({}) };
  const icons = Object.fromEntries(['InfoCircleOutlined', 'CalendarOutlined', 'LayoutOutlined'].map(name => [name, () => null]));
  const menu = run(`${declaration('collaboratorMenuItems')}\ncollaboratorMenuItems`, {
    React, useMemo: (callback: () => unknown) => callback(), t: (key: string) => key, ...icons,
  }) as Array<{ key: string; children?: unknown }>;
  // `Array.from` pasa las claves al contexto de la prueba (el vm crea sus propios Array).
  assert.deepEqual(Array.from(menu, item => item.key), ['about', 'plans', 'canvas']);
  assert.ok(menu.every(item => !item.children), 'ninguna entrada es un desplegable');
});

test('App usa el menú acotado, la vista de entrada y el cargador sin rol conocido', () => {
  assert.match(source, /const navigationItems = isCollaborator \? collaboratorMenuItems : workspaceMenuItems/);
  assert.match(source, /items=\{navigationItems\}/);
  assert.match(source, /navigate\(routeForProjectWorkspace\(project\.id, getEntryWorkspaceView\(activeRoleCode\)\)\)/);
  assert.match(source, /const isRoleUnknown = isWorkspaceLoading && !activeRoleCode/);
});

test('App no monta ninguna vista antes de conocer el rol ni de resolver la redirección', () => {
  const body = source.slice(source.indexOf("if (parsedRoute.type === 'workspace') {"));
  const loader = body.indexOf('if (isRoleUnknown) return <PageLoader />');
  const resolve = body.indexOf('resolveWorkspaceView(activeRoleCode');
  const redirect = body.indexOf("resolution.kind === 'redirect'");
  const layout = body.indexOf('const renderNavigation');
  const content = body.indexOf('renderWorkspaceContent(workspaceView, routedProject)');
  assert.ok(loader >= 0 && loader < resolve, 'el cargador va antes de decidir');
  assert.ok(resolve < redirect && redirect < layout && layout < content, 'la redirección va antes del layout y del contenido');
  // Las escenas legacy `/:scene` pasan por la misma resolución.
  const legacy = source.slice(source.indexOf("if (parsedRoute.type === 'legacy_workspace') {"), source.indexOf("if (parsedRoute.type === 'workspace') {"));
  assert.match(legacy, /isRoleUnknown\) return <PageLoader \/>/);
  assert.match(legacy, /resolveWorkspaceView\(activeRoleCode, sceneToWorkspaceView\(parsedRoute\.scene\)\)/);
  assert.match(legacy, /resolution\.view/);
});

test('App no lanza las consultas de ciclos del shell para colaboradores ni sin rol conocido', () => {
  assert.match(source, /const cycleSummariesProjectId = isRoleUnknown \|\| isCollaborator \? undefined : currentProject\?\.id/);
  assert.match(source, /useRegressionCycleSummaries\(cycleSummariesProjectId\)/);
  assert.match(source, /useSmokeCycleSummaries\(cycleSummariesProjectId\)/);
});

test('/notes, Mis integraciones y automatización quedan fuera de su alcance', () => {
  const notes = source.slice(source.indexOf("if (parsedRoute.type === 'notes' || parsedRoute.type === 'calendar') {"), source.indexOf("if (parsedRoute.type === 'legacy_workspace') {"));
  // Las notas redirigen a los colaboradores; el calendario global (solo consulta) no.
  assert.match(notes, /if \(isRoleUnknown\) return <PageLoader \/>;\s+\/\/[^\n]*\s+if \(!isCalendarRoute && isCollaborator\) return <Navigate to="\/" replace \/>/);
  for (const page of ['JiraOAuthCallback', 'PersonalIntegrationsPage', 'AutomationConnectionsPage']) {
    assert.match(source, new RegExp(`<HiddenFromCollaborators><${page} /></HiddenFromCollaborators>`), page);
  }
  const guard = declaration('HiddenFromCollaborators');
  assert.match(guard, /isLoading && !activeRoleCode\) return <PageLoader \/>/);
  assert.match(guard, /if \(isCollaborator\) return <Navigate to="\/" replace \/>/);
  // El menú de usuario recibe `isCollaborator` en sus cuatro usos, sin tocar `isViewer`.
  assert.equal(source.match(/isViewer=\{isViewer\} isCollaborator=\{isCollaborator\}/g)?.length, 4);
});

test('UserMenu oculta integraciones, automatización y notas solo para colaboradores', () => {
  const menu = fs.readFileSync(path.resolve('src/components/UserMenu.tsx'), 'utf8');
  assert.match(menu, /\.\.\.\(isCollaborator \? \[\] : workspaceTools\)/);
  for (const key of ["key: 'integrations'", "key: 'automation'", "key: 'notes'"]) {
    assert.ok(menu.indexOf(key) < menu.indexOf('const items'), `${key} solo está dentro de workspaceTools`);
  }
  // Para el Viewer actual nada cambia: `isViewer` sigue sin usarse en el menú.
  assert.doesNotMatch(menu.replace(/isViewer\?: boolean;|isViewer = false,/g, ''), /isViewer/);
});
