import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BUTTON_MARGIN,
  clampDrawerWidth,
  clampPoint,
  defaultAnchored,
  DRAWER_DEFAULT_WIDTH,
  DRAWER_MAX_WIDTH,
  DRAWER_MIN_WIDTH,
  drawerWidthBounds,
  exceedsDragThreshold,
  fromAnchored,
  isAnchoredPosition,
  resolveButtonPoint,
  toAnchored,
} from '../src/modules/observations/embed/placement';
import { createUiStore, UI_STORAGE_KEY } from '../src/modules/observations/embed/storage';

const size = { width: 100, height: 48 };
const viewport = { width: 1000, height: 800 };

function fakeStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
}

const throwingStorage = {
  getItem: () => {
    throw new Error('blocked');
  },
  setItem: () => {
    throw new Error('blocked');
  },
  removeItem: () => {
    throw new Error('blocked');
  },
};

test('drawerWidthBounds respeta minimo, maximo y espacio para la app', () => {
  assert.deepEqual(drawerWidthBounds(1920), { min: DRAWER_MIN_WIDTH, max: DRAWER_MAX_WIDTH });
  assert.deepEqual(drawerWidthBounds(1000), { min: 360, max: 680 });
  assert.deepEqual(drawerWidthBounds(600), { min: 360, max: 360 });
  assert.deepEqual(drawerWidthBounds(100), { min: 360, max: 360 });
});

test('clampDrawerWidth redondea, limita y tolera valores no finitos', () => {
  assert.equal(clampDrawerWidth(500.4, 1920), 500);
  assert.equal(clampDrawerWidth(100, 1920), 360);
  assert.equal(clampDrawerWidth(5000, 1920), 760);
  assert.equal(clampDrawerWidth(700, 1000), 680);
  assert.equal(clampDrawerWidth(NaN, 1920), DRAWER_DEFAULT_WIDTH);
  assert.equal(clampDrawerWidth(Infinity, 1920), DRAWER_DEFAULT_WIDTH);
  assert.equal(clampDrawerWidth(NaN, 600), 360);
});

test('exceedsDragThreshold usa distancia euclidea', () => {
  assert.equal(exceedsDragThreshold(0, 0), false);
  assert.equal(exceedsDragThreshold(4, 0), false);
  assert.equal(exceedsDragThreshold(3, 3), false);
  assert.equal(exceedsDragThreshold(3, 4), true);
  assert.equal(exceedsDragThreshold(-5, 0), true);
  assert.equal(exceedsDragThreshold(2, 0, 2), true);
});

test('clampPoint mantiene el rectangulo dentro del viewport', () => {
  assert.deepEqual(clampPoint({ left: 100, top: 100 }, size, viewport), { left: 100, top: 100 });
  assert.deepEqual(clampPoint({ left: -50, top: 100 }, size, viewport), { left: BUTTON_MARGIN, top: 100 });
  assert.deepEqual(clampPoint({ left: 100, top: -50 }, size, viewport), { left: 100, top: BUTTON_MARGIN });
  assert.deepEqual(clampPoint({ left: 5000, top: 100 }, size, viewport), { left: 1000 - 8 - 100, top: 100 });
  assert.deepEqual(clampPoint({ left: 100, top: 5000 }, size, viewport), { left: 100, top: 800 - 8 - 48 });
});

test('clampPoint respeta reservedRight y ventanas diminutas', () => {
  assert.equal(clampPoint({ left: 900, top: 10 }, size, viewport, 436).left, 1000 - 436 - 8 - 100);
  assert.deepEqual(clampPoint({ left: 50, top: 50 }, size, { width: 60, height: 30 }), {
    left: BUTTON_MARGIN,
    top: BUTTON_MARGIN,
  });
  assert.equal(clampPoint({ left: 50, top: 50 }, size, viewport, 5000).left, BUTTON_MARGIN);
  const nan = clampPoint({ left: NaN, top: Infinity }, size, viewport);
  assert.ok(Number.isFinite(nan.left) && Number.isFinite(nan.top));
});

test('toAnchored y fromAnchored hacen ida y vuelta', () => {
  const points = [
    { left: 20, top: 20 },
    { left: 880, top: 20 },
    { left: 20, top: 730 },
    { left: 880, top: 730 },
    { left: 450, top: 380 },
  ];
  for (const p of points) {
    const a = toAnchored(p, size, viewport);
    assert.deepEqual(fromAnchored(a, size, viewport), p);
  }
  assert.deepEqual(toAnchored({ left: 20, top: 20 }, size, viewport), { h: 'left', dx: 20, v: 'top', dy: 20 });
  assert.deepEqual(toAnchored({ left: 876, top: 728 }, size, viewport), { h: 'right', dx: 24, v: 'bottom', dy: 24 });
});

test('un boton anclado abajo-derecha sigue en esa esquina al cambiar el viewport', () => {
  const a = toAnchored({ left: 876, top: 728 }, size, viewport);
  const bigger = { width: 1600, height: 900 };
  const p = resolveButtonPoint(a, size, bigger);
  assert.deepEqual(p, { left: 1600 - 100 - 24, top: 900 - 48 - 24 });
  const smaller = { width: 500, height: 400 };
  assert.deepEqual(resolveButtonPoint(a, size, smaller), { left: 500 - 100 - 24, top: 400 - 48 - 24 });
});

test('resolveButtonPoint desplaza el boton a la izquierda del drawer', () => {
  const a = defaultAnchored('bottom-right', { bottom: 24, side: 24 });
  const p = resolveButtonPoint(a, size, viewport, 436);
  assert.equal(p.left, 1000 - 436 - 8 - 100);
});

test('defaultAnchored', () => {
  assert.deepEqual(defaultAnchored('bottom-right', { bottom: 24, side: 30 }), { h: 'right', dx: 30, v: 'bottom', dy: 24 });
  assert.deepEqual(defaultAnchored('bottom-left', { bottom: 10, side: 12 }), { h: 'left', dx: 12, v: 'bottom', dy: 10 });
});

test('isAnchoredPosition valida forma y numeros', () => {
  assert.equal(isAnchoredPosition({ h: 'left', dx: 0, v: 'top', dy: 10 }), true);
  assert.equal(isAnchoredPosition(null), false);
  assert.equal(isAnchoredPosition('x'), false);
  assert.equal(isAnchoredPosition({ h: 'center', dx: 0, v: 'top', dy: 10 }), false);
  assert.equal(isAnchoredPosition({ h: 'left', dx: -1, v: 'top', dy: 10 }), false);
  assert.equal(isAnchoredPosition({ h: 'left', dx: NaN, v: 'top', dy: 10 }), false);
  assert.equal(isAnchoredPosition({ h: 'left', dx: '1', v: 'top', dy: 10 }), false);
  assert.equal(isAnchoredPosition({ h: 'left', dx: 1, v: 'top' }), false);
});

test('createUiStore guarda y lee posicion y ancho', () => {
  const storage = fakeStorage();
  const store = createUiStore(storage);
  assert.deepEqual(store.load(), {});
  store.saveButton({ h: 'right', dx: 24, v: 'bottom', dy: 30 });
  store.saveDrawerWidth(512.4);
  assert.deepEqual(createUiStore(storage).load(), {
    button: { h: 'right', dx: 24, v: 'bottom', dy: 30 },
    drawerWidth: 512,
  });
  assert.deepEqual(Object.keys(JSON.parse(storage.data.get(UI_STORAGE_KEY) ?? '{}')).sort(), ['button', 'drawerWidth']);
});

test('createUiStore: guardar un campo conserva el otro', () => {
  const storage = fakeStorage();
  const store = createUiStore(storage);
  store.saveDrawerWidth(500);
  store.saveButton({ h: 'left', dx: 1, v: 'top', dy: 2 });
  store.saveDrawerWidth(600);
  assert.deepEqual(store.load(), { button: { h: 'left', dx: 1, v: 'top', dy: 2 }, drawerWidth: 600 });
});

test('createUiStore ignora JSON danado y valores invalidos', () => {
  assert.deepEqual(createUiStore(fakeStorage({ [UI_STORAGE_KEY]: '{no json' })).load(), {});
  assert.deepEqual(createUiStore(fakeStorage({ [UI_STORAGE_KEY]: 'null' })).load(), {});
  const mixed = fakeStorage({
    [UI_STORAGE_KEY]: JSON.stringify({ button: { h: 'x', dx: 1, v: 'top', dy: 1 }, drawerWidth: 480 }),
  });
  assert.deepEqual(createUiStore(mixed).load(), { drawerWidth: 480 });
  const mixed2 = fakeStorage({
    [UI_STORAGE_KEY]: JSON.stringify({ button: { h: 'left', dx: 1, v: 'top', dy: 1 }, drawerWidth: 'ancho' }),
  });
  assert.deepEqual(createUiStore(mixed2).load(), { button: { h: 'left', dx: 1, v: 'top', dy: 1 } });
  const store = createUiStore(fakeStorage());
  store.saveDrawerWidth(NaN);
  assert.deepEqual(store.load(), {});
});

test('createUiStore con almacenamiento que lanza usa memoria y no falla', () => {
  const store = createUiStore(throwingStorage);
  assert.deepEqual(store.load(), {});
  store.saveButton({ h: 'right', dx: 5, v: 'bottom', dy: 6 });
  store.saveDrawerWidth(450);
  assert.deepEqual(store.load(), { button: { h: 'right', dx: 5, v: 'bottom', dy: 6 }, drawerWidth: 450 });
  assert.deepEqual(createUiStore(null).load(), {});
});
