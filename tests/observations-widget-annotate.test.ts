import test from 'node:test';
import assert from 'node:assert/strict';
import {
  arrowHead,
  blurBlockSize,
  buildShape,
  clampMove,
  clampToImage,
  COVER_COLOR,
  findShapeAt,
  hitTest,
  isTooSmall,
  moveShape,
  normalizeRect,
  shapeBounds,
  strokeWidth,
} from '../src/modules/observations/widget/annotate/geometry';
import * as H from '../src/modules/observations/widget/annotate/history';
import { renderAnnotations } from '../src/modules/observations/widget/annotate/render';
import { BASE_TOOLS, toolsFor } from '../src/modules/observations/widget/annotate/tools';
import { widgetMessages } from '../src/modules/observations/widget/messages';
import type { Shape } from '../src/modules/observations/widget/annotate/types';
import { encodeJpeg, EncodeFailure, type EncodeCanvas } from '../src/modules/observations/embed/encode';

const style = { color: '#e11d48', size: 'medium' as const };
const rect = (id: string, x: number, y: number, w: number, h: number): Shape => ({ id, type: 'rect', x, y, w, h, ...style });
const oval = (id: string, x: number, y: number, w: number, h: number): Shape => ({ id, type: 'oval', x, y, w, h, ...style });
const line = (id: string, x1: number, y1: number, x2: number, y2: number): Shape => ({ id, type: 'line', x1, y1, x2, y2, ...style });
const arrow = (id: string, x1: number, y1: number, x2: number, y2: number): Shape => ({ id, type: 'arrow', x1, y1, x2, y2, ...style });
const text = (id: string, x: number, y: number): Shape => ({ id, type: 'text', x, y, w: 50, h: 20, text: 'hola', ...style });
const blur = (id: string, x: number, y: number, w: number, h: number): Shape => ({ id, type: 'blur', x, y, w, h });

test('normalizeRect funciona arrastrando en las cuatro direcciones', () => {
  const expected = { x: 10, y: 20, w: 30, h: 40 };
  assert.deepEqual(normalizeRect({ x: 10, y: 20 }, { x: 40, y: 60 }), expected);
  assert.deepEqual(normalizeRect({ x: 40, y: 20 }, { x: 10, y: 60 }), expected);
  assert.deepEqual(normalizeRect({ x: 10, y: 60 }, { x: 40, y: 20 }), expected);
  assert.deepEqual(normalizeRect({ x: 40, y: 60 }, { x: 10, y: 20 }), expected);
});

test('clampToImage limita el punto a los bordes de la imagen', () => {
  assert.deepEqual(clampToImage({ x: -5, y: 500 }, 100, 200), { x: 0, y: 200 });
  assert.deepEqual(clampToImage({ x: 50, y: 50 }, 100, 200), { x: 50, y: 50 });
});

test('isTooSmall descarta trazos accidentales', () => {
  assert.equal(isTooSmall('rect', { x: 0, y: 0 }, { x: 3, y: 3 }, 6), true);
  assert.equal(isTooSmall('blur', { x: 0, y: 0 }, { x: 100, y: 4 }, 6), true);
  assert.equal(isTooSmall('oval', { x: 0, y: 0 }, { x: 6, y: 6 }, 6), false);
  assert.equal(isTooSmall('line', { x: 0, y: 0 }, { x: 3, y: 4 }, 6), true);
  assert.equal(isTooSmall('arrow', { x: 0, y: 0 }, { x: 30, y: 40 }, 6), false);
});

test('buildShape devuelve null para trazos pequeños y normaliza el resto', () => {
  assert.equal(buildShape('rect', 'a', { x: 0, y: 0 }, { x: 2, y: 2 }, style, 6), null);
  const made = buildShape('rect', 'a', { x: 50, y: 60 }, { x: 10, y: 20 }, style, 6);
  assert.deepEqual(made && shapeBounds(made), { x: 10, y: 20, w: 40, h: 40 });
  const blurred = buildShape('blur', 'b', { x: 0, y: 0 }, { x: 30, y: 30 }, style, 6);
  assert.equal(blurred?.type, 'blur');
  assert.equal(blurred && 'color' in blurred, false);
});

test('hitTest: rectángulo, óvalo, texto y desenfoque (dentro, borde, fuera)', () => {
  const r = rect('r', 10, 10, 100, 50);
  assert.equal(hitTest(r, { x: 50, y: 30 }, 4), true);
  assert.equal(hitTest(r, { x: 8, y: 30 }, 4), true);
  assert.equal(hitTest(r, { x: 200, y: 30 }, 4), false);
  const o = oval('o', 0, 0, 100, 50);
  assert.equal(hitTest(o, { x: 50, y: 25 }, 2), true);
  assert.equal(hitTest(o, { x: 101, y: 25 }, 2), true);
  assert.equal(hitTest(o, { x: 2, y: 2 }, 2), false); // esquina de la caja, fuera de la elipse
  assert.equal(hitTest(text('t', 10, 10), { x: 30, y: 20 }, 2), true);
  assert.equal(hitTest(text('t', 10, 10), { x: 300, y: 20 }, 2), false);
  assert.equal(hitTest(blur('b', 0, 0, 40, 40), { x: 20, y: 20 }, 2), true);
  assert.equal(hitTest(blur('b', 0, 0, 40, 40), { x: 60, y: 20 }, 2), false);
});

test('hitTest: línea y flecha por distancia al segmento (también diagonal)', () => {
  const l = line('l', 0, 0, 100, 100);
  assert.equal(hitTest(l, { x: 50, y: 53 }, 5), true);
  assert.equal(hitTest(l, { x: 50, y: 70 }, 5), false);
  assert.equal(hitTest(l, { x: 120, y: 120 }, 5), false); // más allá del extremo
  assert.equal(hitTest(arrow('a', 0, 50, 100, 50), { x: 40, y: 52 }, 3), true);
  assert.equal(hitTest(arrow('a', 0, 50, 100, 50), { x: 40, y: 60 }, 3), false);
  assert.equal(hitTest(line('p', 5, 5, 5, 5), { x: 7, y: 5 }, 3), true); // segmento degenerado
});

test('findShapeAt devuelve la forma más alta del orden de pintado', () => {
  const shapes = [rect('abajo', 0, 0, 100, 100), rect('arriba', 20, 20, 50, 50)];
  assert.equal(findShapeAt(shapes, { x: 30, y: 30 }, 2)?.id, 'arriba');
  assert.equal(findShapeAt(shapes, { x: 5, y: 5 }, 2)?.id, 'abajo');
  assert.equal(findShapeAt(shapes, { x: 500, y: 500 }, 2), undefined);
});

test('moveShape desplaza cada tipo sin mutar el original', () => {
  const r = rect('r', 10, 10, 20, 20);
  assert.deepEqual(moveShape(r, 5, -3), { ...r, x: 15, y: 7 });
  assert.equal(r.type === 'rect' && r.x, 10);
  assert.deepEqual(moveShape(oval('o', 0, 0, 10, 10), 1, 2), { ...oval('o', 0, 0, 10, 10), x: 1, y: 2 });
  assert.deepEqual(moveShape(line('l', 0, 0, 10, 10), 5, 5), line('l', 5, 5, 15, 15));
  assert.deepEqual(moveShape(arrow('a', 0, 0, 10, 10), -1, 1), arrow('a', -1, 1, 9, 11));
  assert.deepEqual(moveShape(text('t', 1, 1), 2, 2), text('t', 3, 3));
  assert.deepEqual(moveShape(blur('b', 1, 1, 5, 5), 2, 2), blur('b', 3, 3, 5, 5));
});

test('clampMove mantiene la caja dentro de la imagen', () => {
  const r = rect('r', 10, 10, 20, 20);
  assert.deepEqual(clampMove(r, -50, 500, 100, 100), { x: -10, y: 70 });
  assert.deepEqual(clampMove(r, 5, 5, 100, 100), { x: 5, y: 5 });
});

test('arrowHead: lados de la longitud pedida y simétricos respecto al eje', () => {
  const head = arrowHead(0, 0, 100, 0, 20);
  assert.deepEqual(head.tip, { x: 100, y: 0 });
  assert.ok(Math.abs(Math.hypot(head.left.x - 100, head.left.y) - 20) < 1e-9);
  assert.ok(Math.abs(Math.hypot(head.right.x - 100, head.right.y) - 20) < 1e-9);
  assert.ok(head.left.x < 100 && head.right.x < 100);
  assert.ok(Math.abs(head.left.y + head.right.y) < 1e-9);
  assert.ok(Math.abs(head.base.y) < 1e-9 && head.base.x < 100);
  const diagonal = arrowHead(0, 0, 50, 50, 10);
  assert.ok(Math.abs(Math.hypot(diagonal.left.x - 50, diagonal.left.y - 50) - 10) < 1e-9);
});

test('grosor y bloque de desenfoque escalan con el ancho de la imagen', () => {
  assert.equal(strokeWidth('medium', 1600), 5);
  assert.ok(strokeWidth('thin', 1600) < strokeWidth('medium', 1600));
  assert.ok(strokeWidth('medium', 1600) < strokeWidth('thick', 1600));
  assert.ok(strokeWidth('thin', 200) >= 2);
  assert.ok(blurBlockSize(1600) >= 16);
  assert.equal(blurBlockSize(300), 16);
  assert.ok(blurBlockSize(3200) > blurBlockSize(1600));
});

test('history: add, undo y redo', () => {
  let h = H.createHistory();
  h = H.add(h, rect('a', 0, 0, 10, 10));
  h = H.add(h, rect('b', 0, 0, 10, 10));
  assert.deepEqual(h.present.map(s => s.id), ['a', 'b']);
  h = H.undo(h);
  assert.deepEqual(h.present.map(s => s.id), ['a']);
  h = H.redo(h);
  assert.deepEqual(h.present.map(s => s.id), ['a', 'b']);
});

test('history: add tras undo vacía future', () => {
  let h = H.add(H.createHistory(), rect('a', 0, 0, 10, 10));
  h = H.undo(h);
  assert.equal(h.future.length, 1);
  h = H.add(h, rect('c', 0, 0, 10, 10));
  assert.equal(h.future.length, 0);
  assert.equal(H.redo(h), h);
});

test('history: update y remove son un paso cada uno', () => {
  let h = H.add(H.createHistory(), rect('a', 0, 0, 10, 10));
  h = H.update(h, moveShape(h.present[0], 5, 5));
  assert.equal(h.past.length, 2);
  assert.equal((h.present[0] as { x: number }).x, 5);
  assert.equal(H.update(h, rect('zzz', 0, 0, 1, 1)), h);
  h = H.remove(h, 'a');
  assert.equal(h.present.length, 0);
  assert.equal(H.remove(h, 'a'), h);
  h = H.undo(h);
  assert.equal(h.present.length, 1);
});

test('history: clear es deshacible', () => {
  let h = H.add(H.add(H.createHistory(), rect('a', 0, 0, 1, 1)), rect('b', 0, 0, 1, 1));
  h = H.clear(h);
  assert.equal(h.present.length, 0);
  assert.equal(H.clear(h), h);
  h = H.undo(h);
  assert.equal(h.present.length, 2);
});

test('history: límite de 50 pasos', () => {
  let h = H.createHistory();
  for (let i = 0; i < 60; i += 1) h = H.add(h, rect(`s${i}`, 0, 0, 1, 1));
  assert.equal(h.past.length, H.HISTORY_LIMIT);
  for (let i = 0; i < 100; i += 1) h = H.undo(h);
  assert.equal(h.present.length, 10); // 60 - 50 pasos deshechos
});

test('history: undo y redo sin historial no rompen', () => {
  const h = H.createHistory([rect('a', 0, 0, 1, 1)]);
  assert.equal(H.undo(h), h);
  assert.equal(H.redo(h), h);
});

// ---- encodeJpeg con un canvas simulado ----
function fakeCanvasFactory(sizeFor: (width: number, quality: number) => number) {
  const created: { width: number; height: number }[] = [];
  const createCanvas = (): EncodeCanvas => {
    const canvas = {
      width: 0,
      height: 0,
      getContext: () => ({ drawImage() {} }),
      toDataURL: (_type: string, quality = 1) => 'x'.repeat(sizeFor(canvas.width, quality)),
    };
    created.push(canvas);
    return canvas;
  };
  return { createCanvas, created };
}

test('encodeJpeg baja la calidad antes de reducir el ancho', () => {
  const { createCanvas, created } = fakeCanvasFactory((_w, q) => (q > 0.6 ? 5000 : 900));
  const out = encodeJpeg({} as never, 2000, 1000, { createCanvas, limit: 1000, qualities: [0.9, 0.7, 0.5] });
  assert.equal(out.length, 900);
  assert.equal(created.length, 1);
  assert.equal(created[0].width, 1600); // tope de ancho
  assert.equal(created[0].height, 800);
});

test('encodeJpeg reduce el ancho ×0.8 cuando ninguna calidad cabe y falla al llegar al mínimo', () => {
  const widths: number[] = [];
  const fits = fakeCanvasFactory(w => {
    widths.push(w);
    return w <= 1024 ? 10 : 5000;
  });
  const out = encodeJpeg({} as never, 1600, 1600, { createCanvas: fits.createCanvas, limit: 100, qualities: [0.5] });
  assert.equal(out.length, 10);
  assert.deepEqual(fits.created.map(c => c.width), [1600, 1280, 1024]);

  const never = fakeCanvasFactory(() => 5000);
  assert.throws(() => encodeJpeg({} as never, 1600, 800, { createCanvas: never.createCanvas, limit: 100, qualities: [0.5] }), EncodeFailure);
  assert.equal(never.created[never.created.length - 1].width, 480);
});

test('encodeJpeg falla si no hay contexto 2D', () => {
  const createCanvas = (): EncodeCanvas => ({ width: 0, height: 0, getContext: () => null, toDataURL: () => '' });
  assert.throws(() => encodeJpeg({} as never, 100, 100, { createCanvas }), EncodeFailure);
});

// ---- zoom ----
import { fitWidthScale, nextZoom, scrollForZoom, ZOOM_LEVELS } from '../src/modules/observations/widget/annotate/zoom';

test('nextZoom avanza y retrocede por los niveles y se queda en los extremos', () => {
  assert.equal(nextZoom(1, 'in'), 1.5);
  assert.equal(nextZoom(1, 'out'), 0.75);
  assert.equal(nextZoom(5, 'in'), 5);
  assert.equal(nextZoom(0.5, 'out'), 0.5);
  assert.equal(nextZoom(ZOOM_LEVELS[0], 'in'), 0.75);
});

test('nextZoom salta al nivel contiguo si el valor no es un nivel exacto', () => {
  assert.equal(nextZoom(1.2, 'in'), 1.5);
  assert.equal(nextZoom(1.2, 'out'), 1);
  assert.equal(nextZoom(0.1, 'in'), 0.5);
  assert.equal(nextZoom(9, 'out'), 5);
  assert.equal(nextZoom(Number.NaN, 'in'), 1);
});

test('fitWidthScale ajusta al ancho útil con tope de 2x y mínimo positivo', () => {
  assert.equal(fitWidthScale(1616, 8, 1600), 1);
  assert.equal(fitWidthScale(416, 8, 1600), 0.25);
  assert.equal(fitWidthScale(5000, 8, 800), 2);
  assert.ok(fitWidthScale(0, 8, 1600) > 0);
  assert.ok(fitWidthScale(10, 8, 1600) > 0);
  assert.equal(fitWidthScale(500, 8, 0), 1);
});

test('scrollForZoom conserva el punto de anclaje y se limita a los bordes', () => {
  const base = { padding: 8, viewportSize: 400 };
  // Imagen 1000 -> 2000, anclaje en el centro de la vista, sin scroll previo: imagen en 500 -> 1000.
  const s = scrollForZoom({ ...base, scroll: 100, anchor: 200, oldSize: 1000, newSize: 2000 });
  assert.equal(s, (100 + 200 - 8) * 2 + 8 - 200);
  // Alejar hasta que cabe: sin scroll.
  assert.equal(scrollForZoom({ ...base, scroll: 300, anchor: 200, oldSize: 1000, newSize: 200 }), 0);
  // Nunca negativo ni más allá del final.
  assert.equal(scrollForZoom({ ...base, scroll: 0, anchor: 8, oldSize: 1000, newSize: 2000 }), 0);
  assert.equal(scrollForZoom({ ...base, scroll: 600, anchor: 400, oldSize: 1000, newSize: 2000 }), (600 + 400 - 8) * 2 + 8 - 400);
  assert.equal(scrollForZoom({ ...base, scroll: 5, anchor: 5, oldSize: 0, newSize: 10 }), 0);
});

// ---- Herramienta «Tapar» (cover) ----
const cover = (id: string, x: number, y: number, w: number, h: number): Shape => ({ id, type: 'cover', x, y, w, h });

test('cover: buildShape crea un rectángulo sin color ni grosor y descarta los trazos pequeños', () => {
  assert.equal(buildShape('cover', 'c', { x: 0, y: 0 }, { x: 3, y: 40 }, style, 6), null);
  assert.equal(isTooSmall('cover', { x: 0, y: 0 }, { x: 100, y: 4 }, 6), true);
  const made = buildShape('cover', 'c', { x: 50, y: 60 }, { x: 10, y: 20 }, style, 6);
  assert.deepEqual(made, { id: 'c', type: 'cover', x: 10, y: 20, w: 40, h: 40 });
  assert.equal(made && ('color' in made || 'size' in made), false);
});

test('cover: hitTest, mover, límites y orden de pintado como las demás formas', () => {
  const c = cover('c', 10, 10, 40, 40);
  assert.equal(hitTest(c, { x: 30, y: 30 }, 2), true);
  assert.equal(hitTest(c, { x: 8, y: 30 }, 2), true);
  assert.equal(hitTest(c, { x: 80, y: 30 }, 2), false);
  assert.deepEqual(shapeBounds(c), { x: 10, y: 10, w: 40, h: 40 });
  assert.deepEqual(moveShape(c, 5, -3), cover('c', 15, 7, 40, 40));
  assert.deepEqual(clampMove(c, -50, 500, 100, 100), { x: -10, y: 50 });
  assert.equal(findShapeAt([rect('r', 0, 0, 100, 100), c], { x: 30, y: 30 }, 2)?.id, 'c');
});

test('cover: añadir, seleccionar-borrar y deshacer pasan por el historial', () => {
  let h = H.add(H.createHistory(), cover('c', 0, 0, 20, 20));
  assert.equal(h.present.length, 1);
  h = H.update(h, moveShape(h.present[0], 4, 4));
  assert.deepEqual(h.present[0], cover('c', 4, 4, 20, 20));
  h = H.remove(h, 'c');
  assert.equal(h.present.length, 0);
  h = H.undo(H.undo(h));
  assert.deepEqual(h.present, [cover('c', 0, 0, 20, 20)]);
  assert.deepEqual(H.redo(h).present[0], cover('c', 4, 4, 20, 20));
});

test('cover: se pinta opaco (también en exportación) y cubre píxeles parciales hacia fuera', () => {
  const calls: { fillStyle: string; alpha: number; rect: number[] }[] = [];
  const state = { fillStyle: '', globalAlpha: 1 };
  const ctx = {
    canvas: { width: 200, height: 100 },
    clearRect() {},
    drawImage() {},
    save() {},
    restore() {},
    set fillStyle(value: string) {
      state.fillStyle = value;
    },
    get fillStyle() {
      return state.fillStyle;
    },
    set globalAlpha(value: number) {
      state.globalAlpha = value;
    },
    get globalAlpha() {
      return state.globalAlpha;
    },
    globalCompositeOperation: 'source-over',
    fillRect(x: number, y: number, w: number, h: number) {
      calls.push({ fillStyle: state.fillStyle, alpha: state.globalAlpha, rect: [x, y, w, h] });
    },
  } as unknown as CanvasRenderingContext2D;
  renderAnnotations(ctx, {} as CanvasImageSource, [cover('c', 10.4, 20.6, 30.2, 10.1)], { forExport: true });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].fillStyle, COVER_COLOR);
  assert.equal(COVER_COLOR, '#111827');
  assert.equal(calls[0].alpha, 1);
  assert.deepEqual(calls[0].rect, [10, 20, 31, 11]); // x: 10..41, y: 20..31 (redondeo hacia fuera)
});

test('cover: oculta por defecto; la barra del widget no cambia y con enableCover añade «Tapar» con la tecla C', () => {
  const base = ['select', 'rect', 'oval', 'line', 'arrow', 'text', 'blur'];
  assert.deepEqual(toolsFor().map(item => item.tool), base);
  assert.deepEqual(toolsFor(false).map(item => item.tool), base);
  assert.equal(toolsFor(false), BASE_TOOLS);
  assert.deepEqual(toolsFor(true).map(item => item.tool), [...base, 'cover']);
  const keys = toolsFor(true).map(item => item.key);
  assert.equal(new Set(keys).size, keys.length, 'sin atajos repetidos');
  assert.equal(toolsFor(true).find(item => item.tool === 'cover')?.key, 'C');
  // Teclas que usa el editor para otra cosa (zoom) no se pisan.
  assert.ok(!keys.some(key => ['+', '=', '-', '0'].includes(key)));
});

test('cover: hay texto de herramienta y de ayuda en español e inglés', () => {
  for (const lang of ['es', 'en']) {
    const editor = widgetMessages(lang).editor;
    assert.ok(editor.tools.cover.length > 0);
    assert.ok(editor.help.cover.length > 0);
  }
  assert.equal(widgetMessages('es').editor.tools.cover, 'Tapar');
  assert.equal(widgetMessages('en').editor.tools.cover, 'Cover');
});
