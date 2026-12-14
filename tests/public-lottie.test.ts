import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildAnimations, serialize, PALETTE } from '../scripts/generate-public-lottie.mjs';

const files = ['bug-hunt.json', 'test-checklist.json', 'code-fix.json'];
const lottieUrl = (file: string) => new URL(`../src/modules/public/assets/lottie/${file}`, import.meta.url);

type Json = unknown;
type Obj = Record<string, unknown>;

const isObj = (value: Json): value is Obj => typeof value === 'object' && value !== null && !Array.isArray(value);

function walk(value: Json, visit: (node: Obj) => void) {
  if (Array.isArray(value)) {
    value.forEach(item => walk(item, visit));
  } else if (isObj(value)) {
    visit(value);
    Object.values(value).forEach(item => walk(item, visit));
  }
}

const palette = (Object.values(PALETTE) as string[]).map(hex =>
  [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255),
);

for (const file of files) {
  const raw = readFileSync(lottieUrl(file), 'utf8');
  const data = JSON.parse(raw) as Obj;

  test(`${file}: estructura base de la composición`, () => {
    assert.equal(data.w, 400);
    assert.equal(data.h, 300);
    assert.equal(data.fr, 30);
    assert.equal(data.ip, 0);
    assert.equal(data.op, 180);
    assert.equal(typeof data.nm, 'string');
    assert.ok(Array.isArray(data.layers) && data.layers.length > 0, 'debe tener capas');
    for (const layer of data.layers as Obj[]) {
      assert.equal(typeof layer.ip, 'number', `la capa ${String(layer.nm)} necesita ip`);
      assert.equal(typeof layer.op, 'number', `la capa ${String(layer.nm)} necesita op`);
      assert.ok(isObj(layer.ks), `la capa ${String(layer.nm)} necesita transformaciones ks`);
    }
  });

  test(`${file}: fotogramas clave crecientes y dentro del bucle`, () => {
    let animated = 0;
    walk(data, node => {
      if (node.a !== 1) return;
      animated += 1;
      const keys = node.k;
      assert.ok(Array.isArray(keys) && keys.length >= 2, 'una propiedad animada necesita al menos dos claves');
      let previous = -1;
      for (const key of keys as Obj[]) {
        const t = key.t as number;
        assert.equal(typeof t, 'number');
        assert.ok(t > previous, `t debe crecer estrictamente (${previous} -> ${t})`);
        assert.ok(t >= 0 && t <= 180, `t fuera de [0, 180]: ${t}`);
        previous = t;
      }
    });
    assert.ok(animated > 0, 'debe haber propiedades animadas');
  });

  test(`${file}: sin tangentes espaciales (to/ti)`, () => {
    walk(data, node => {
      assert.ok(!('to' in node) && !('ti' in node), 'las tangentes espaciales dejan la posición sin evaluar en lottie-web');
    });
  });

  test(`${file}: solo colores de la paleta`, () => {
    let colors = 0;
    walk(data, node => {
      if (node.ty !== 'fl' && node.ty !== 'st') return;
      colors += 1;
      const c = (node.c as Obj).k as number[];
      const matches = palette.some(rgb => rgb.every((channel, i) => Math.abs(channel - c[i]) <= 0.005));
      assert.ok(matches, `color fuera de la paleta: ${JSON.stringify(c)}`);
    });
    assert.ok(colors > 0);
  });

  test(`${file}: sin expresiones ni recursos externos`, () => {
    assert.deepEqual(data.assets, []);
    walk(data, node => {
      assert.ok(typeof node.x !== 'string', 'no se permiten expresiones');
      assert.ok(!('u' in node && 'p' in node && typeof node.p === 'string'), 'no se permiten imágenes externas');
    });
  });

  test(`${file}: pesa menos de 40 kB`, () => {
    assert.ok(Buffer.byteLength(raw) < 40 * 1024, `${file} pesa ${Buffer.byteLength(raw)} bytes`);
  });
}

test('regenerar con el script produce los mismos archivos guardados', () => {
  const built = buildAnimations() as Record<string, unknown>;
  assert.deepEqual(Object.keys(built).sort(), [...files].sort());
  for (const file of files) {
    const saved = readFileSync(lottieUrl(file), 'utf8').replace(/\r\n/g, '\n');
    assert.equal(saved, serialize(built[file]), `${file} está desactualizado: ejecuta npm run generate:lottie`);
  }
});

test('bug-hunt: en los documentos las líneas van antes (encima) que la tarjeta', () => {
  const data = JSON.parse(readFileSync(lottieUrl('bug-hunt.json'), 'utf8')) as { layers: Array<{ nm: string; shapes: Array<{ nm: string }> }> };
  const docs = data.layers.filter(layer => layer.nm.startsWith('Documento'));
  assert.equal(docs.length, 3);
  for (const doc of docs) {
    const names = doc.shapes.map(shape => shape.nm);
    const cardIndex = names.indexOf('Tarjeta');
    assert.ok(cardIndex > 0, `${doc.nm}: falta la tarjeta`);
    names.forEach((name, index) => {
      if (name.startsWith('Línea')) assert.ok(index < cardIndex, `${doc.nm}: ${name} queda tapada por la tarjeta`);
    });
  }
});
