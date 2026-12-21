import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { localeFiles } from './support/i18nFiles';
import { canManageCanvas } from '../src/modules/canvas/hooks/canvasUiModel';

const read = (path: string) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8');
const membership = (code: string) => [{ organization: { documentId: 'org-1' }, role: { code } }];

test('el Canvas solo se edita con los roles de gestión: Developer y Designer lo ven en solo lectura', () => {
  for (const role of ['owner', 'qa-lead', 'qa-engineer', 'manager']) {
    assert.equal(canManageCanvas('org-1', membership(role)), true, role);
  }
  for (const role of ['viewer', 'developer', 'designer', '']) {
    assert.equal(canManageCanvas('org-1', membership(role)), false, role);
  }
  assert.equal(canManageCanvas('org-2', membership('owner')), false);
});

test('en solo lectura el Canvas no crea, mueve, ordena, edita ni guarda', () => {
  const canvas = read('modules/canvas/CanvasWorkspace.tsx');
  assert.match(canvas, /const canEdit = !access\.isError && !access\.isArchivedProject && canManageCanvas\(/);
  // Toda escritura pasa por runWrite, que se niega sin permiso antes de tocar la red.
  assert.match(canvas, /async function runWrite<T,>[^]*?if \(!canEdit\) throw new Error\(t\('workspace\.canvas\.no_permission'\)\)/);
  assert.equal(localeFiles('es').workspace['workspace.canvas.no_permission'], 'No tienes permisos para modificar este proyecto.');
  for (const guard of [
    /function askArrange\(\) \{\s+if \(!canEdit/,
    /async function confirmArrange\(\) \{\s+if \(!catalog \|\| busy \|\| !canEdit\)/,
    /async function saveRecord\(event[^)]*\) \{\s+event\.preventDefault\(\); if \(!editor \|\| busy \|\| !canEdit\)/,
    /function openRecord\([^)]*\) \{\s+if \(!canEdit/,
    /function openNote\([^)]*\) \{\s+if \(!canEdit/,
    /async function saveNote\(\) \{\s+if \(!noteEditor \|\| !bodyRef\.current \|\| busy \|\| !canEdit\)/,
    /function startTool\(kind: Tool\) \{\s+if \(!canEdit/,
    /function dropTool\([^)]*\) \{\s+if \(sourceProjectId !== projectId \|\| !canEdit/,
  ]) assert.match(canvas, guard, String(guard));
  // Sin permiso: sin panel de herramientas ni botón de módulo; el botón de ordenar queda deshabilitado.
  assert.match(canvas, /\{canEdit && <aside className="canvas-toolbox"/);
  assert.match(canvas, /\{canEdit && <Button type="primary" disabled=\{busy\} onClick=\{\(\) => openRecord\('module'\)\}>/);
  assert.match(canvas, /<Button disabled=\{!canEdit \|\| busy\} onClick=\{askArrange\}>/);
  assert.match(canvas, /readOnly=\{!canEdit \|\| busy\}/);
});

test('en solo lectura el tablero no arrastra, no suelta herramientas y los casos se abren como enlace', () => {
  const board = read('modules/canvas/components/CanvasBoard.tsx');
  assert.match(board, /const writable = canEdit && !busy/);
  assert.match(board, /if \(!writable \|\| !props\.onMove/);
  assert.match(board, /if \(!writable \|\| !props\.onDropTool/);
  assert.match(board, /if \(!active\.canEdit \|\| active\.busy \|\| drag\.current\) return/);
  assert.match(board, /const colorButton = \(key: string, name: string\) => canEdit &&/);
  assert.match(board, /if \(!count && !canEdit\) return null/);
  // Desplazamiento y zoom no dependen del permiso.
  const workspace = read('modules/canvas/CanvasWorkspace.tsx');
  assert.match(workspace, /aria-label=\{t\('workspace\.canvas\.zoom\.group'\)\}/);
  assert.doesNotMatch(workspace.match(/aria-label=\{t\('workspace\.canvas\.zoom\.out'\)\}[^>]*>/)?.[0] ?? '', /canEdit/);
  assert.equal(localeFiles('es').workspace['workspace.canvas.zoom.group'], 'Zoom del Canvas');
});

test('abrir un caso desde el Canvas no pide las plantillas, que dan 403 a Developer y Designer', () => {
  const management = read('components/TestCaseManagement.tsx');
  assert.match(management, /useTestCaseTemplates\(isCollaborator \? undefined : projectId, moduleName\)/);
  // El hook de plantillas se desactiva sin proyecto.
  const hook = read('modules/test-case-templates/hooks/useTestCaseTemplates.ts');
  assert.match(hook, /enabled: Boolean\(projectId\)/);
  // El resto de consultas del Canvas son lecturas de recursos permitidos: proyecto, módulos, funcionalidades, casos, sprints.
  const service = read('modules/canvas/services/canvasService.ts');
  for (const endpoint of ["'/api/me/project-contexts'", "'/api/project-modules'", "'/api/functionalities'", "'/api/test-cases'", "'/api/sprints'"]) {
    assert.ok(service.includes(endpoint), endpoint);
  }
  assert.doesNotMatch(service, /personaRoles|deliveryUnit|bugs|meeting-notes|environment-accounts/);
});

test('TestCaseManagement oculta a colaboradores el aviso de plantillas y las exportaciones', () => {
  const management = read('components/TestCaseManagement.tsx');
  assert.match(management, /\{!isCollaborator && \(\s*<div className="mb-4">\s*<Alert[\s\S]*?planning\.cases\.templatesTip\.title/);
  assert.match(management, /!isCaseFormVisible && !isCollaborator && \(isViewer \|\| visibleTestCases\.length <= 5\)/);
  assert.match(management, /!isCaseFormVisible && !isCollaborator && \(\s*<ExportAutomationReferencesButton/);
});
