import test from 'node:test';
import assert from 'node:assert/strict';
import { blockComponent, blockVariants, componentTag, hasComponents, screenComponents, splitComponent, versionComponents } from '../src/components/about/sketch/components';
import type { SketchScreen } from '../src/services/sketchWireframeService';

const screen = (extra: Partial<SketchScreen> = {}): SketchScreen => ({ id: 's1', title: 'P', blocks: [{ type: 'heading', text: 'H' }], ...extra });

test('splitComponent separa por «+», recorta y descarta vacíos', () => {
  assert.deepEqual(splitComponent('Table'), ['Table']);
  assert.deepEqual(splitComponent('Form.Item + DatePicker'), ['Form.Item', 'DatePicker']);
  assert.deepEqual(splitComponent(' A +  B ++ C '), ['A', 'B', 'C']);
  assert.deepEqual(splitComponent(''), []);
});

test('screenComponents: únicos, primero el menú y luego los bloques en orden', () => {
  const s = screen({
    nav: { items: ['Inicio'], active: 0, component: 'Layout.Sider + Menu' },
    blocks: [
      { type: 'heading', text: 'H' },
      { type: 'field', label: 'Fecha', kind: 'date', component: 'Form.Item + DatePicker' },
      { type: 'table', columns: ['A', 'B'], rows: 1, component: 'Table' },
      { type: 'field', label: 'Otra', kind: 'date', component: 'Form.Item + DatePicker' },
      { type: 'buttons', items: [{ label: 'Ok' }], component: 'Button' },
    ],
  });
  assert.deepEqual(screenComponents(s), ['Layout.Sider', 'Menu', 'Form.Item', 'DatePicker', 'Table', 'Button']);
  assert.deepEqual(screenComponents(screen()), []);
});

test('versionComponents une las pantallas sin repetir y hasComponents lo detecta', () => {
  const a = screen({ blocks: [{ type: 'table', columns: ['A', 'B'], rows: 1, component: 'Table' }] });
  const b = screen({ id: 's2', nav: { items: ['Inicio'], active: 0, component: 'Menu' }, blocks: [{ type: 'list', items: ['x'], component: 'Table' }] });
  assert.deepEqual(versionComponents([a, b]), ['Table', 'Menu']);
  assert.equal(hasComponents([a, b]), true);
  assert.equal(hasComponents([screen()]), false);
  assert.equal(hasComponents([]), false);
  assert.deepEqual(versionComponents([]), []);
});

test('componentTag y blockComponent', () => {
  assert.equal(componentTag('Table'), '[Table]');
  assert.equal(componentTag('Form.Item + DatePicker'), '[Form.Item + DatePicker]');
  assert.equal(blockComponent({ type: 'table', columns: ['A', 'B'], rows: 1, component: 'Table' }), 'Table');
  assert.equal(blockComponent({ type: 'heading', text: 'H' }), undefined);
  assert.equal(blockComponent({ type: 'search' }), undefined);
});

test('blockVariants: reglas por componente, sin distinguir mayúsculas y solo para su tipo de bloque', () => {
  const none = { pagination: false, password: false, toggle: false, range: false, stat: false, steps: false };
  assert.deepEqual(blockVariants({ type: 'heading', text: 'H' }), none);
  assert.deepEqual(blockVariants({ type: 'table', columns: ['A', 'B'], rows: 1 }), none);
  assert.equal(blockVariants({ type: 'table', columns: ['A', 'B'], rows: 1, component: 'Table + Pagination' }).pagination, true);
  assert.equal(blockVariants({ type: 'table', columns: ['A', 'B'], rows: 1, component: 'table + PAGINATION' }).pagination, true);
  assert.equal(blockVariants({ type: 'table', columns: ['A', 'B'], rows: 1, component: 'Table' }).pagination, false);
  assert.equal(blockVariants({ type: 'list', items: ['x'], component: 'Pagination' }).pagination, false);
  assert.equal(blockVariants({ type: 'field', label: 'C', kind: 'text', component: 'Input.Password' }).password, true);
  assert.equal(blockVariants({ type: 'field', label: 'C', kind: 'checkbox', component: 'Switch' }).toggle, true);
  assert.equal(blockVariants({ type: 'field', label: 'C', kind: 'radio', component: 'Switch' }).toggle, false);
  assert.equal(blockVariants({ type: 'field', label: 'C', kind: 'date', component: 'DatePicker.RangePicker' }).range, true);
  assert.equal(blockVariants({ type: 'cards', items: ['a'], component: 'Statistic' }).stat, true);
  assert.equal(blockVariants({ type: 'cards', items: ['a'], component: 'Card + Stat' }).stat, true);
  assert.equal(blockVariants({ type: 'cards', items: ['a'], component: 'Card' }).stat, false);
  for (const component of ['Card + Statistic', 'Stat', 'Stat.Root', 'StatGroup', 'StatCard']) assert.equal(blockVariants({ type: 'cards', items: ['a'], component }).stat, true, component);
  for (const component of ['StatusCard', 'StaticList', 'Card + Status']) assert.equal(blockVariants({ type: 'cards', items: ['a'], component }).stat, false, component);
  assert.equal(blockVariants({ type: 'tabs', items: ['a'], active: 0, component: 'Steps' }).steps, true);
  assert.equal(blockVariants({ type: 'tabs', items: ['a'], active: 0, component: 'Stepper' }).steps, true);
  assert.equal(blockVariants({ type: 'tabs', items: ['a'], active: 0, component: 'Tabs' }).steps, false);
});

test('screenComponents incluye el componente del overlay entre el menú y los bloques, y los bloques nuevos son anotables', () => {
  const s = screen({
    nav: { items: ['Inicio'], active: 0, component: 'Menu' }, overlay: { kind: 'modal', component: 'Modal + Form' },
    blocks: [{ type: 'breadcrumb', items: ['A', 'B'], component: 'Breadcrumb' }, { type: 'steps', items: ['A', 'B'], active: 0, component: 'Steps' }, { type: 'stats', items: ['A'], component: 'Statistic' }],
  });
  assert.deepEqual(screenComponents(s), ['Menu', 'Modal', 'Form', 'Breadcrumb', 'Steps', 'Statistic']);
  const onlyOverlay = screen({ overlay: { kind: 'drawer', component: 'Drawer' } });
  assert.deepEqual(screenComponents(onlyOverlay), ['Drawer']);
  assert.equal(hasComponents([onlyOverlay]), true);
  assert.deepEqual(versionComponents([onlyOverlay, s]).slice(0, 2), ['Drawer', 'Menu']);
  assert.equal(blockComponent({ type: 'stats', items: ['A'], component: 'Statistic' }), 'Statistic');
  assert.equal(blockComponent({ type: 'breadcrumb', items: ['A', 'B'], component: 'Breadcrumb' }), 'Breadcrumb');
});

test('blockVariants.pagination: por el campo del contrato o por el nombre del componente', () => {
  assert.equal(blockVariants({ type: 'table', columns: ['A', 'B'], rows: 1, pagination: true }).pagination, true);
  assert.equal(blockVariants({ type: 'table', columns: ['A', 'B'], rows: 1, pagination: true, component: 'Table' }).pagination, true);
  assert.equal(blockVariants({ type: 'table', columns: ['A', 'B'], rows: 1, component: 'Table + Pagination' }).pagination, true);
  assert.equal(blockVariants({ type: 'table', columns: ['A', 'B'], rows: 1, component: 'Table' }).pagination, false);
  assert.equal(blockVariants({ type: 'table', columns: ['A', 'B'], rows: 1 }).pagination, false);
});
