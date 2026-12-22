import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

// Comprueba las imágenes versionadas de la ficha de tienda (store-assets/), sin navegador. Se generan con
// scripts/make-store-images.mjs; aquí solo se leen sus cabeceras PNG.
const dir = join(fileURLToPath(new URL('..', import.meta.url)), 'store-assets');
const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const RGB = 2;
const RGBA = 6;

// `rgb`: debe ser PNG RGB de 8 bits sin canal alfa (lo exigen las tiendas). El logo admite alfa.
const IMAGES = [
  ['captura-1-inicio.png', 1280, 800, true],
  ['captura-2-uat-lista.png', 1280, 800, true],
  ['captura-3-uat-prueba.png', 1280, 800, true],
  ['captura-4-marcar-tapar.png', 1280, 800, true],
  ['captura-5-exploratoria.png', 1280, 800, true],
  ['promo-440x280.png', 440, 280, true],
  ['logo-300.png', 300, 300, false],
];

for (const [name, width, height, rgb] of IMAGES) {
  test(`${name}: PNG de ${width} x ${height}${rgb ? ' RGB de 8 bits sin alfa' : ''} y menos de 1 MB`, async () => {
    const file = await readFile(join(dir, name)).catch(() => assert.fail(`Falta store-assets/${name}: ejecuta scripts/make-store-images.mjs.`));
    assert.ok(file.subarray(0, 8).equals(SIGNATURE), 'firma PNG válida');
    assert.equal(file.toString('latin1', 12, 16), 'IHDR', 'la primera sección es IHDR');
    assert.deepEqual([file.readUInt32BE(16), file.readUInt32BE(20)], [width, height], 'dimensiones exactas');
    assert.equal(file[24], 8, 'profundidad de 8 bits');
    if (rgb) assert.equal(file[25], RGB, 'tipo de color 2 (RGB, sin canal alfa)');
    else assert.ok([RGB, RGBA].includes(file[25]), 'logo en RGB o RGBA');
    assert.ok(file.length < 1024 * 1024, `pesa ${file.length} bytes y debe ser menos de 1 MB`);
  });
}
