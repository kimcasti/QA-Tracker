import {test} from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';

const dir = fileURLToPath(new URL('..', import.meta.url)).replaceAll('\\', '/');
async function subject() {
  const result = await build({
    stdin: {contents: `export * from './src/mic-permission';`, resolveDir: dir, loader: 'ts'},
    bundle: true,
    platform: 'browser',
    format: 'esm',
    write: false,
  });
  return import('data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].text).toString('base64'));
}

const fakePermissions = state => {
  const status = Object.assign(new EventTarget(), {state});
  const calls = [];
  return {status, calls, permissions: {query: async descriptor => (calls.push(descriptor), status)}};
};

test('consulta el permiso del micrófono y lo devuelve tal cual (granted, prompt, denied)', async () => {
  const {queryMicPermission} = await subject();
  for (const state of ['granted', 'prompt', 'denied']) {
    const fake = fakePermissions(state);
    assert.equal((await queryMicPermission(fake.permissions)).state, state);
    assert.deepEqual(fake.calls, [{name: 'microphone'}]);
  }
});

test('si el navegador no sabe consultar el permiso (o falla) el estado es unavailable y nunca se asume concedido', async () => {
  const {queryMicPermission} = await subject();
  assert.equal((await queryMicPermission(undefined)).state, 'unavailable');
  assert.equal((await queryMicPermission({})).state, 'unavailable');
  assert.equal((await queryMicPermission({query: async () => { throw new TypeError('no'); }})).state, 'unavailable');
  assert.equal((await queryMicPermission({query: async () => ({state: 'otra-cosa'})})).state, 'prompt');
});

test('watch avisa de los cambios del permiso y deja de avisar al cancelarse', async () => {
  const {queryMicPermission} = await subject();
  const fake = fakePermissions('prompt');
  const status = await queryMicPermission(fake.permissions);
  const seen = [];
  const stop = status.watch(state => seen.push(state));
  fake.status.state = 'granted';
  fake.status.dispatchEvent(new Event('change'));
  stop();
  fake.status.state = 'denied';
  fake.status.dispatchEvent(new Event('change'));
  assert.deepEqual(seen, ['granted']);
});

test('abre la página de permiso en una pestaña nueva y avisa si no se pudo', async () => {
  const {openMicPermissionPage, MIC_PERMISSION_PAGE} = await subject();
  const created = [];
  const browser = {runtime: {getURL: path => 'chrome-extension://abc/' + path}, tabs: {create: async options => void created.push(options)}};
  assert.equal(await openMicPermissionPage(browser), true);
  assert.deepEqual(created, [{url: 'chrome-extension://abc/mic-permission.html'}]);
  assert.equal(MIC_PERMISSION_PAGE, 'mic-permission.html');
  assert.equal(await openMicPermissionPage({}), false);
  assert.equal(await openMicPermissionPage({runtime: browser.runtime, tabs: {create: async () => { throw new Error('x'); }}}), false);
});

test('los fallos de getUserMedia se clasifican para decirle a la persona qué hacer', async () => {
  const {classifyMicError} = await subject();
  assert.equal(classifyMicError({name: 'NotAllowedError'}), 'not-allowed');
  assert.equal(classifyMicError({name: 'NotFoundError'}), 'no-device');
  assert.equal(classifyMicError({name: 'NotReadableError'}), 'failed');
  assert.equal(classifyMicError(null), 'failed');
});
