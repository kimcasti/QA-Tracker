import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { PLUGIN_FILES, ZIP_FOLDER, crc32 } from '../scripts/build-figma-plugin-zip.mjs';

const REGENERAR = 'Ejecuta `npm run build:figma-plugin-zip` y vuelve a incluir public/guias/qa-tracker-bocetos-plugin.zip.';
const zip = readFileSync(new URL('../public/guias/qa-tracker-bocetos-plugin.zip', import.meta.url));

// Lector mínimo del directorio central; no depende de ninguna librería de ZIP.
function readZip(buffer: Buffer) {
  const eocd = buffer.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  assert.ok(eocd >= 0, 'El ZIP no tiene registro de fin de directorio');
  const count = buffer.readUInt16LE(eocd + 10);
  let pos = buffer.readUInt32LE(eocd + 16);
  const files = new Map<string, Buffer>();
  for (let i = 0; i < count; i++) {
    assert.equal(buffer.readUInt32LE(pos), 0x02014b50, 'Entrada del directorio central inválida');
    const method = buffer.readUInt16LE(pos + 10);
    const crc = buffer.readUInt32LE(pos + 16);
    const compressed = buffer.readUInt32LE(pos + 20);
    const size = buffer.readUInt32LE(pos + 24);
    const nameLength = buffer.readUInt16LE(pos + 28);
    const extraLength = buffer.readUInt16LE(pos + 30);
    const commentLength = buffer.readUInt16LE(pos + 32);
    const local = buffer.readUInt32LE(pos + 42);
    const name = buffer.toString('utf8', pos + 46, pos + 46 + nameLength);
    const dataStart = local + 30 + buffer.readUInt16LE(local + 26) + buffer.readUInt16LE(local + 28);
    const raw = buffer.subarray(dataStart, dataStart + compressed);
    const data = method === 8 ? inflateRawSync(raw) : raw;
    assert.ok(method === 0 || method === 8, `Método de compresión no soportado en ${name}`);
    assert.equal(data.length, size, `Tamaño incorrecto de ${name}`);
    assert.equal(crc32(data), crc, `CRC incorrecto de ${name}`);
    files.set(name, Buffer.from(data));
    pos += 46 + nameLength + extraLength + commentLength;
  }
  return files;
}

test('el ZIP del plugin de Figma contiene los archivos de figma-plugin/ sin cambios', () => {
  const files = readZip(zip);
  assert.deepEqual([...files.keys()].sort(), PLUGIN_FILES.map(f => `${ZIP_FOLDER}/${f}`).sort(), `Lista de archivos distinta. ${REGENERAR}`);
  for (const file of PLUGIN_FILES) {
    const source = readFileSync(new URL(`../figma-plugin/${file}`, import.meta.url));
    const packed = files.get(`${ZIP_FOLDER}/${file}`);
    assert.ok(packed && source.equals(packed), `${file} del ZIP no coincide con figma-plugin/${file}. ${REGENERAR}`);
  }
});

test('el ZIP incluye lo que el README del plugin menciona', () => {
  const readme = readFileSync(new URL('../figma-plugin/README.md', import.meta.url), 'utf8');
  for (const file of PLUGIN_FILES.filter(f => readme.includes(f))) assert.ok(readZip(zip).has(`${ZIP_FOLDER}/${file}`), file);
  assert.ok(readme.includes('ejemplo-bocetos.json') ? PLUGIN_FILES.includes('ejemplo-bocetos.json') : true, 'El README cita un archivo que el ZIP no incluye');
});
