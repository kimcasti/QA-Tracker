import test from 'node:test';
import assert from 'node:assert/strict';
import { BUGITO_MOTION_PADDING, buildBugitoAnimation } from '../src/components/bugito/bugitoMotion';
import type { BugitoPose } from '../src/components/bugito/poses';
import { qaPalette } from '../src/theme/palette';

const IMAGES: Record<BugitoPose, { width: number; height: number }> = {
  explorando: { width: 263, height: 320 },
  'casos-de-prueba': { width: 187, height: 320 },
  dormido: { width: 208, height: 320 },
  pensando: { width: 161, height: 320 },
  sorpresa: { width: 154, height: 320 },
  gracias: { width: 165, height: 320 },
  computadora: { width: 201, height: 320 },
  bienvenida: { width: 186, height: 320 },
  celebrando: { width: 218, height: 320 },
  reconocimiento: { width: 265, height: 320 },
  despliegue: { width: 234, height: 320 },
  cafe: { width: 167, height: 320 },
  mantenimiento: { width: 197, height: 320 },
  ninja: { width: 238, height: 320 },
  owner: { width: 240, height: 320 },
  disenador: { width: 219, height: 320 },
  agradecido: { width: 197, height: 320 },
};

interface Keyframe {
  t: number;
  s: number[];
}
interface Prop {
  a: 0 | 1;
  k: number | number[] | Keyframe[];
}
interface Layer {
  ty: number;
  refId?: string;
  ip: number;
  op: number;
  ks: Record<'o' | 'r' | 'p' | 'a' | 's', Prop>;
  shapes?: unknown[];
}
interface Animation {
  fr: number;
  ip: number;
  op: number;
  w: number;
  h: number;
  assets: { id: string; w: number; h: number; p: string; e: number }[];
  layers: Layer[];
}

const poses = Object.keys(IMAGES) as BugitoPose[];
const build = (pose: BugitoPose) =>
  buildBugitoAnimation(pose, { src: 'x.webp', ...IMAGES[pose] }) as Animation;

const asArray = (value: number | number[]) => (Array.isArray(value) ? value : [value]);

test('hay una animación para cada una de las 17 poses', () => {
  assert.equal(poses.length, 17);
});

for (const pose of poses) {
  const { width, height } = IMAGES[pose];
  const pad = BUGITO_MOTION_PADDING;

  test(`${pose}: composición y recurso de imagen`, () => {
    const data = build(pose);
    assert.equal(data.fr, 30);
    assert.equal(data.ip, 0);
    assert.ok(data.op > 0);
    assert.equal(data.w, width + 80);
    assert.equal(data.h, height + 80);
    assert.equal(data.assets.length, 1);
    const [asset] = data.assets;
    assert.equal(asset.p, 'x.webp');
    assert.equal(asset.e, 1);
    assert.equal(asset.w, width);
    assert.equal(asset.h, height);
  });

  test(`${pose}: las capas cubren el bucle`, () => {
    const data = build(pose);
    for (const layer of data.layers) {
      assert.ok(layer.ip <= 0);
      assert.ok(layer.op >= data.op);
    }
  });

  test(`${pose}: la capa de imagen parte del reposo, cierra el bucle y no se aleja más de 40`, () => {
    const data = build(pose);
    const layer = data.layers.find(item => item.ty === 2);
    assert.ok(layer, 'falta la capa de imagen');
    assert.equal(layer.refId, 'bugito');
    const rest = { p: [pad + width / 2, pad + height, 0], s: [100, 100, 100], r: [0], o: [100] };

    for (const key of ['p', 's', 'r', 'o'] as const) {
      const prop = layer.ks[key];
      if (!prop.a) {
        assert.deepEqual(asArray(prop.k as number | number[]), rest[key], `${key} estático distinto del reposo`);
        continue;
      }
      const frames = prop.k as Keyframe[];
      assert.equal(frames[0].t, 0);
      assert.equal(frames[frames.length - 1].t, data.op);
      assert.deepEqual(frames[0].s, frames[frames.length - 1].s, `${key} no cierra el bucle`);
      assert.deepEqual(frames[0].s, rest[key], `${key} no parte del reposo`);
      if (key === 'p') {
        for (const frame of frames) {
          assert.ok(Math.abs(frame.s[0] - rest.p[0]) <= 40, `x se aleja ${frame.s[0] - rest.p[0]}`);
          assert.ok(Math.abs(frame.s[1] - rest.p[1]) <= 40, `y se aleja ${frame.s[1] - rest.p[1]}`);
        }
      }
    }
    assert.deepEqual(layer.ks.a.k, [width / 2, height, 0]);
  });

  test(`${pose}: los detalles vectoriales usan solo el acento y caben en la composición`, () => {
    const data = build(pose);
    const accent = qaPalette.accent.toUpperCase();
    const toHex = (color: number[]) =>
      `#${color
        .slice(0, 3)
        .map(channel => Math.round(channel * 255).toString(16).padStart(2, '0'))
        .join('')}`.toUpperCase();

    const visit = (items: unknown[]) => {
      for (const item of items as Record<string, unknown>[]) {
        if (item.ty === 'fl' || item.ty === 'st') {
          const color = (item.c as { k: number[] }).k;
          assert.equal(toHex(color), accent);
        }
        if (Array.isArray(item.it)) visit(item.it);
      }
    };
    for (const layer of data.layers.filter(item => item.ty === 4)) {
      visit(layer.shapes ?? []);
      const position = layer.ks.p;
      const points = position.a ? (position.k as Keyframe[]).map(frame => frame.s) : [position.k as number[]];
      for (const [x, y] of points) {
        assert.ok(x >= 14 && x <= data.w - 14, `x fuera: ${x}`);
        assert.ok(y >= 14 && y <= data.h - 14, `y fuera: ${y}`);
      }
    }
  });

  test(`${pose}: la función es pura`, () => {
    const first = build(pose);
    const second = build(pose);
    assert.notEqual(first, second);
    assert.deepEqual(first, second);
  });
}
