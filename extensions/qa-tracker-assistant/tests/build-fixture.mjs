// Construye la extensión en una carpeta temporal propia. Los archivos de pruebas que cargan la extensión en un
// navegador real la usan en lugar de dist/, así no compiten entre sí (ni con un build manual) por esa carpeta.
import {execFile} from 'node:child_process';
import {mkdir, mkdtemp, rm} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {promisify} from 'node:util';

const dir = fileURLToPath(new URL('..', import.meta.url));
const scratch = join(process.env.LOCALAPPDATA, 'hermes', 'cache', 'scratch');

export async function buildExtension(prefix = 'qa-ext-', {store = false} = {}) {
  await mkdir(scratch, {recursive: true});
  const out = await mkdtemp(join(scratch, prefix));
  await promisify(execFile)(process.execPath, [join(dir, 'scripts/build.mjs'), ...(store ? ['--store'] : []), out]);
  return {out, cleanup: () => rm(out, {recursive: true, force: true, maxRetries: 8, retryDelay: 250})};
}
