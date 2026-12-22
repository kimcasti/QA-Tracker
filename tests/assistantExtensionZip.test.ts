import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { ASSISTANT_EXTENSION_VERSION, ASSISTANT_EXTENSION_ZIP_PATH } from '../src/modules/assistant/extensionRelease';

const REGENERAR = 'Ejecuta `npm run build:extension-zip` y vuelve a incluir public/guias/qa-tracker-assistant.zip.';
const zipUrl = new URL(`../public${ASSISTANT_EXTENSION_ZIP_PATH}`, import.meta.url);

// Lector mínimo del directorio central; no depende de ninguna librería de ZIP.
function readZip(buffer: Buffer) {
  const eocd = buffer.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  assert.ok(eocd >= 0, `El ZIP no tiene registro de fin de directorio. ${REGENERAR}`);
  const count = buffer.readUInt16LE(eocd + 10);
  let pos = buffer.readUInt32LE(eocd + 16);
  const files = new Map<string, Buffer>();
  for (let i = 0; i < count; i++) {
    assert.equal(buffer.readUInt32LE(pos), 0x02014b50, `Entrada del directorio central inválida. ${REGENERAR}`);
    const method = buffer.readUInt16LE(pos + 10);
    const compressed = buffer.readUInt32LE(pos + 20);
    const nameLength = buffer.readUInt16LE(pos + 28);
    const extraLength = buffer.readUInt16LE(pos + 30);
    const commentLength = buffer.readUInt16LE(pos + 32);
    const local = buffer.readUInt32LE(pos + 42);
    const name = buffer.toString('utf8', pos + 46, pos + 46 + nameLength);
    const dataStart = local + 30 + buffer.readUInt16LE(local + 26) + buffer.readUInt16LE(local + 28);
    const raw = buffer.subarray(dataStart, dataStart + compressed);
    assert.ok(method === 0 || method === 8, `Método de compresión no soportado en ${name}`);
    files.set(name, method === 8 ? inflateRawSync(raw) : Buffer.from(raw));
    pos += 46 + nameLength + extraLength + commentLength;
  }
  return files;
}

function readPackage() {
  assert.ok(existsSync(zipUrl), `No existe el ZIP de la extensión. ${REGENERAR}`);
  const files = readZip(readFileSync(zipUrl));
  assert.ok(files.has('manifest.json'), `manifest.json no está en la raíz del ZIP. ${REGENERAR}`);
  const manifestText = files.get('manifest.json')!.toString('utf8');
  return { files, manifestText, manifest: JSON.parse(manifestText) };
}

test('la versión del ZIP, la del manifiesto y la de la web coinciden', () => {
  const source = JSON.parse(readFileSync(new URL('../extensions/qa-tracker-assistant/manifest.json', import.meta.url), 'utf8'));
  assert.equal(ASSISTANT_EXTENSION_VERSION, source.version, 'ASSISTANT_EXTENSION_VERSION no coincide con manifest.json');
  assert.equal(readPackage().manifest.version, source.version, `El ZIP es de otra versión. ${REGENERAR}`);
});

test('el manifiesto del ZIP no incluye entornos locales ni HTTP sin cifrar', () => {
  const { manifestText } = readPackage();
  for (const forbidden of ['localhost', '127.0.0.1', 'http://']) {
    assert.ok(!manifestText.includes(forbidden), `El manifiesto del ZIP contiene "${forbidden}". ${REGENERAR}`);
  }
});

test('el ZIP contiene lo necesario para instalar y usar la extensión', () => {
  const { files, manifest } = readPackage();
  const icons = [...Object.values(manifest.icons), ...Object.values(manifest.action.default_icon)] as string[];
  assert.ok(icons.length > 0, 'El manifiesto no declara iconos');
  for (const file of ['panel.js', 'panel.html', 'background.js', 'LEEME.txt', ...icons]) {
    assert.ok(files.has(file), `Falta ${file} en el ZIP. ${REGENERAR}`);
  }
  const panel = files.get('panel.js')!.toString('utf8');
  assert.ok(panel.includes('Iniciar dictado'), `panel.js no lleva los textos en español. ${REGENERAR}`);
  assert.ok(!panel.includes('localhost:3002'), `panel.js incluye un entorno local. ${REGENERAR}`);
});
