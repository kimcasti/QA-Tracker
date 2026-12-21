import './support/spanishI18n';
import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const boardModule = await import('../src/modules/canvas/components/CanvasBoard.tsx').catch(() => null);

const model = await import('../src/modules/canvas/hooks/canvasUiModel.ts').catch(() => null);

test('Canvas serializes writes and publishes only a verified readback', async () => {
  assert.ok(model?.CanvasWriteGate, 'CanvasWriteGate must exist');
  const gate = new model.CanvasWriteGate();
  let release!: () => void;
  let writes = 0;
  const pending = gate.run(async () => { writes++; await new Promise<void>(resolve => { release = resolve; }); return 'verified'; });
  await assert.rejects(gate.run(async () => { writes++; }), /guardado/i);
  assert.equal(gate.pending, true);
  assert.equal(writes, 1);
  release();
  assert.equal(await pending, 'verified');
  assert.equal(gate.pending, false);
});

test('conflicts and uncertain transport lock all writes until explicit refresh', async () => {
  for (const error of [{ response: { status: 409 } }, new Error('transport'), { response: { status: 503 } }]) {
    const gate = new model!.CanvasWriteGate();
    await assert.rejects(gate.run(async () => { throw error; }));
    assert.equal(gate.blocked, true);
    let repeated = false;
    await assert.rejects(gate.run(async () => { repeated = true; }), /recarga/i);
    assert.equal(repeated, false);
    gate.reset();
    assert.equal(await gate.run(async () => 'fresh'), 'fresh');
  }
});

test('disposed project callbacks cannot issue a write', async () => {
  const gate = new model!.CanvasWriteGate();
  gate.dispose();
  let wrote = false;
  await assert.rejects(gate.run(async () => { wrote = true; }), /proyecto/i);
  assert.equal(wrote, false);
});

const catalog: any = { modules: [{ documentId: 'm1', name: 'Accounts' }], functionalities: [{ documentId: 'f1', code: 'F-1', name: 'Register', moduleDocumentId: 'm1' }], cases: [{ documentId: 'c1', title: 'Exact case', functionalityDocumentId: 'f1', functionalityCode: 'F-1' }], sprints: [] };
const state: any = { version: 1, nodes: {}, notes: [], newElementColor: 'default' };
function renderBoard(changes: any = {}) {
  assert.ok(boardModule?.CanvasBoard, 'CanvasBoard must exist');
  return renderToStaticMarkup(React.createElement(boardModule.CanvasBoard, { projectId: 'project-a', catalog, state, canEdit: false, busy: false, expanded: {}, ...changes }));
}
test('real board renders project records with cases initially collapsed', () => {
  const html = renderBoard();
  assert.match(html, /Accounts/);
  assert.match(html, /Register/);
  assert.match(html, /aria-expanded="false"/);
  assert.match(html, /1 caso/);
  assert.doesNotMatch(html, /Exact case/);
  assert.doesNotMatch(html, /Editar funcionalidad|Color de|draggable="true"/);
});
test('expanded case links address the exact project functionality and case', () => {
  const html = renderBoard({ expanded: { f1: true } });
  assert.match(html, /Exact case/);
  assert.match(html, /\/projects\/project-a\/canvas\?case=c1&amp;functionality=F-1/);
});

test('only free notes become cards and related notes expose a count icon', () => {
  const html = renderBoard({ state: { ...state, notes: [{ id: 'n1', html: '<p>Free body</p>' }, { id: 'n2', html: '<p>Hidden body</p>', anchorId: 'functionality:f1' }] } });
  assert.match(html, /Free body/);
  assert.doesNotMatch(html, /Hidden body/);
  assert.match(html, /Notas de Register \(1\)/);
});
test('editor cards retain explicit actions and independent pastel visual headers', () => {
  const html = renderBoard({ canEdit: true, state: { ...state, nodes: { 'module:m1': { x: 40, y: 50, color: 'pink' }, 'functionality:f1': { x: 410, y: 50, color: 'green' } } } });
  assert.match(html, /Editar funcionalidad Register/);
  assert.match(html, /Color de Accounts/);
  assert.match(html, /Agregar casos de prueba/);
  assert.match(html, /data-color="pink"/);
  assert.match(html, /data-color="green"/);
  assert.match(html, /<path/);
});
test('permissions use exact target organization rather than the first membership', () => {
  assert.equal(model!.canManageCanvas('b', [{ organization: { documentId: 'a' }, role: { code: 'owner' } }, { organization: { documentId: 'b' }, role: { code: 'viewer' } }]), false);
  assert.equal(model!.canManageCanvas('b', [{ organization: { documentId: 'a' }, role: { code: 'viewer' } }, { organization: { documentId: 'b' }, role: { code: 'qa-engineer' } }]), true);
});
test('arrange respects measured expanded card heights and module membership', () => {
  const positions = model!.arrangeCanvas(catalog, state, { 'functionality:f1': 600 });
  assert.equal(positions['functionality:f1'].x > positions['module:m1'].x, true);
  const withSecond = { ...catalog, functionalities: [...catalog.functionalities, { documentId: 'f2', name: 'Second', code: 'F-2', moduleDocumentId: 'm1' }] };
  const arranged = model!.arrangeCanvas(withSecond, state, { 'functionality:f1': 600 });
  assert.equal(arranged['functionality:f2'].y >= arranged['functionality:f1'].y + 628, true);
});

const manual = (nodes: Record<string, any>) => ({ ...state, nodes });
test('plan de ordenar: sin posiciones guardadas o ya ordenado no mueve nada', () => {
  assert.equal(model!.planCanvasArrange(catalog, state).changed, 0);
  const arranged = model!.arrangeCanvas(catalog, state);
  assert.equal(model!.planCanvasArrange(catalog, manual(arranged)).changed, 0);
});
test('plan de ordenar: detecta las posiciones puestas a mano y conserva los colores', () => {
  const current = manual({ 'module:m1': { x: 900, y: 900, color: 'pink' }, 'functionality:f1': { x: 410, y: 50, color: 'green' } });
  const plan = model!.planCanvasArrange(catalog, current);
  assert.equal(plan.changed, 1);
  assert.deepEqual(plan.previous, { 'module:m1': { x: 900, y: 900 } });
  assert.equal(plan.nodes['module:m1'].color, 'pink');
  assert.deepEqual([plan.nodes['module:m1'].x, plan.nodes['module:m1'].y], [40, 50]);
});
test('deshacer ordenar restaura solo x/y sobre el estado actual', () => {
  const before = manual({ 'module:m1': { x: 900, y: 900, color: 'pink' }, 'functionality:f1': { x: 410, y: 50, color: 'green' }, 'functionality:gone': { x: 5, y: 5 } });
  const plan = model!.planCanvasArrange(catalog, before);
  const arrangedState = { ...before, nodes: plan.nodes };
  const after = { ...arrangedState, newElementColor: 'blue', nodes: { ...plan.nodes, 'module:m1': { ...plan.nodes['module:m1'], color: 'blue' }, 'note:n1': { x: 1, y: 2 } } };
  const undone = model!.undoCanvasArrange(after, plan);
  assert.deepEqual([undone.nodes['module:m1'].x, undone.nodes['module:m1'].y], [900, 900]);
  assert.equal(undone.nodes['module:m1'].color, 'blue', 'no pisa cambios posteriores de color');
  assert.deepEqual(undone.nodes['note:n1'], { x: 1, y: 2 });
  assert.equal(undone.newElementColor, 'blue');
});
test('deshacer ordenar no revive nodos eliminados ni pisa tarjetas movidas después', () => {
  const before = manual({ 'module:m1': { x: 900, y: 900 }, 'functionality:f1': { x: 0, y: 0 } });
  const plan = model!.planCanvasArrange(catalog, before);
  const { ['module:m1']: _removed, ...rest } = plan.nodes;
  const removed = model!.undoCanvasArrange({ ...before, nodes: rest }, plan);
  assert.equal('module:m1' in removed.nodes, false);
  const moved = model!.undoCanvasArrange({ ...before, nodes: { ...plan.nodes, 'functionality:f1': { x: 7, y: 8 } } }, plan);
  assert.deepEqual([moved.nodes['functionality:f1'].x, moved.nodes['functionality:f1'].y], [7, 8]);
  assert.deepEqual([moved.nodes['module:m1'].x, moved.nodes['module:m1'].y], [900, 900]);
});
