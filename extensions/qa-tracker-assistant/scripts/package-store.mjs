// Genera el ZIP de la variante de tienda: ejecuta "build.mjs --store" y empaqueta el CONTENIDO de la carpeta de
// salida en la raíz del ZIP. Uso: node scripts/package-store.mjs [carpeta-de-build] [ruta-del-zip]
// Por defecto: build en dist-store/ y ZIP en la carpeta de la extensión (qa-tracker-assistant-<version>-store.zip).
import {execFile} from 'node:child_process';
import {mkdir, readdir, readFile, writeFile} from 'node:fs/promises';
import {dirname, join, relative, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {promisify} from 'node:util';
import {createZip} from './zip.mjs';

const dir = fileURLToPath(new URL('..', import.meta.url));
const [buildArg, zipArg] = process.argv.slice(2);
const buildDir = buildArg ? resolve(buildArg) : join(dir, 'dist-store');
const version = JSON.parse(await readFile(join(dir, 'manifest.json'), 'utf8')).version;
const zipPath = zipArg ? resolve(zipArg) : join(dir, 'qa-tracker-assistant-' + version + '-store.zip');

await promisify(execFile)(process.execPath, [join(dir, 'scripts/build.mjs'), '--store', buildDir]);

async function listFiles(folder) {
  const found = [];
  for (const entry of await readdir(folder, {withFileTypes: true})) {
    const full = join(folder, entry.name);
    if (entry.isDirectory()) found.push(...await listFiles(full));
    else if (entry.isFile()) found.push(full);
  }
  return found;
}

const files = await Promise.all((await listFiles(buildDir)).map(async full => ({
  name: relative(buildDir, full).split('\\').join('/'),
  data: await readFile(full),
})));
const zip = createZip(files);
await mkdir(dirname(zipPath), {recursive: true});
await writeFile(zipPath, zip);
console.log('ZIP de tienda: ' + zipPath);
console.log('Tamaño: ' + zip.length + ' bytes');
console.log('Archivos (' + files.length + '):');
for (const {name} of files.sort((a, b) => (a.name < b.name ? -1 : 1))) console.log('  ' + name);
