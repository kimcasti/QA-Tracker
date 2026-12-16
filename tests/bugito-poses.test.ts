import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';

const assetsDir = new URL('../src/assets/bugito/', import.meta.url);
const posesSource = readFileSync(new URL('../src/components/bugito/poses.ts', import.meta.url), 'utf8');

// Los import de .webp no se pueden resolver desde Node: se leen como texto.
const referenced = [...posesSource.matchAll(/from\s+'\.\.\/\.\.\/assets\/bugito\/([^']+\.webp)'/g)].map(match => match[1]);
const onDisk = readdirSync(assetsDir).filter(file => file.endsWith('.webp'));

test('poses.ts referencia al menos una imagen', () => {
  assert.ok(referenced.length > 0);
});

test('cada pose apunta a un archivo que existe en src/assets/bugito', () => {
  for (const file of referenced) {
    assert.ok(existsSync(new URL(file, assetsDir)), `${file} no existe`);
  }
});

test('no hay .webp en src/assets/bugito sin pose asociada', () => {
  const orphans = onDisk.filter(file => !referenced.includes(file));
  assert.deepEqual(orphans, [], `sin pose: ${orphans.join(', ')}`);
});

test('ningún archivo pesa más de 40 KB', () => {
  for (const file of onDisk) {
    const size = statSync(new URL(file, assetsDir)).size;
    assert.ok(size <= 40 * 1024, `${file} pesa ${size} bytes`);
  }
});
