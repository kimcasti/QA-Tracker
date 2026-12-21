import { prepareBundledLocale } from './support/bundleLocale';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { buildSync } from 'esbuild';

const scratch = process.env.QA_SECURITY_SCRATCH;
assert.ok(scratch, 'QA_SECURITY_SCRATCH required outside Git');
const dir = mkdtempSync(join(scratch, 'env-accounts-'));
const filename = join(dir, 'service.cjs');
writeFileSync(filename, buildSync({ stdin: { contents: `export * from './src/modules/projects/services/environmentAccountsService'; export * from './src/modules/projects/utils/environmentAccounts'; export { Http } from './src/config/http'; export { default as i18n } from './src/i18n/i18n';`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, platform: 'node', format: 'cjs', write: false, logLevel: 'silent', define: { 'import.meta.env': JSON.stringify({ VITE_API_URL: 'http://env-accounts.invalid' }) } }).outputFiles[0].text);
const lib = createRequire(import.meta.url)(filename);
prepareBundledLocale(lib.i18n);
test.after(() => rmSync(dir, { recursive: true, force: true }));

type Call = { method: string; url: string; body?: any };

function fixture(respond: (call: Call) => { status?: number; body: unknown }) {
  const calls: Call[] = [];
  lib.Http.defaults.adapter = async (config: any) => {
    const call: Call = { method: config.method, url: config.url, body: config.data ? JSON.parse(config.data) : undefined };
    calls.push(call);
    const { status = 200, body } = respond(call);
    const response = { config, data: body, status, statusText: String(status), headers: {} };
    if (status >= 400) {
      const error: any = new Error(`Request failed with status code ${status}`);
      error.isAxiosError = true;
      error.config = config;
      error.response = response;
      throw error;
    }
    return response;
  };
  return calls;
}

test('getEnvironmentAccounts: ruta exacta con encodeURIComponent y lectura tolerante', async () => {
  const calls = fixture(() => ({
    body: {
      data: [
        { documentId: 'acc1', environmentId: 'env-test-0001', role: 'Administrador', username: 'admin@ejemplo.test', hasPassword: true },
        { documentId: 'acc2', environmentId: 'env-test-0001', role: 'Invitado', username: 'guest', hasPassword: 'si' },
        null,
        7,
        { documentId: '', environmentId: 'e', role: 'x', username: 'y', hasPassword: false },
        { documentId: 'acc3', role: 'x', username: 'y' },
        { documentId: 'acc4', environmentId: 'e', role: 5, username: 'y' },
        { documentId: 'acc5', environmentId: 'e', role: 'x', username: null },
      ],
    },
  }));
  const accounts = await lib.getEnvironmentAccounts('proj/a b?');
  assert.equal(calls[0].method, 'get');
  assert.equal(calls[0].url, '/api/projects/proj%2Fa%20b%3F/environment-accounts');
  assert.deepEqual(accounts, [
    { documentId: 'acc1', environmentId: 'env-test-0001', role: 'Administrador', username: 'admin@ejemplo.test', hasPassword: true },
    { documentId: 'acc2', environmentId: 'env-test-0001', role: 'Invitado', username: 'guest', hasPassword: false },
  ]);
});

test('getEnvironmentAccounts: una respuesta sin lista da []', async () => {
  fixture(() => ({ body: { data: null } }));
  assert.deepEqual(await lib.getEnvironmentAccounts('p1'), []);
  fixture(() => ({ body: {} }));
  assert.deepEqual(await lib.getEnvironmentAccounts('p1'), []);
});

test('saveEnvironmentAccounts: PUT con { data: { accounts } } y devuelve la lista leida', async () => {
  const accounts = [
    { documentId: 'acc1', environmentId: 'env-test-0001', role: 'Administrador', username: 'admin@ejemplo.test' },
    { environmentId: 'env-test-0001', role: 'Invitado', username: 'guest', password: '  con espacios  ' },
  ];
  const calls = fixture(() => ({
    body: { data: [{ documentId: 'acc1', environmentId: 'env-test-0001', role: 'Administrador', username: 'admin@ejemplo.test', hasPassword: true }] },
  }));
  const saved = await lib.saveEnvironmentAccounts('proj a', accounts);
  assert.equal(calls[0].method, 'put');
  assert.equal(calls[0].url, '/api/projects/proj%20a/environment-accounts');
  assert.deepEqual(calls[0].body, { data: { accounts } });
  assert.equal(saved.length, 1);
  assert.equal(saved[0].hasPassword, true);
});

test('revealEnvironmentAccountPassword: POST a la ruta exacta y devuelve el string', async () => {
  const calls = fixture(() => ({ body: { data: { password: '  Secreta ficticia  ' } } }));
  const password = await lib.revealEnvironmentAccountPassword('proj/a', 'acc/1');
  assert.equal(calls[0].method, 'post');
  assert.equal(calls[0].url, '/api/projects/proj%2Fa/environment-accounts/acc%2F1/reveal');
  assert.equal(password, '  Secreta ficticia  ');
});

test('revealEnvironmentAccountPassword: una respuesta sin string falla sin filtrar nada', async () => {
  fixture(() => ({ body: { data: { password: 123 } } }));
  await assert.rejects(() => lib.revealEnvironmentAccountPassword('p', 'a'), /No pudimos mostrar la contraseña/);
});

test('serverErrorMessage: usa el mensaje del servidor y devuelve vacio si no hay', async () => {
  fixture(() => ({ status: 429, body: { error: { message: 'Demasiadas solicitudes. Espera un momento.' } } }));
  await assert.rejects(
    () => lib.revealEnvironmentAccountPassword('p', 'a'),
    (error: unknown) => lib.serverErrorMessage(error) === 'Demasiadas solicitudes. Espera un momento.',
  );
  assert.equal(lib.serverErrorMessage(new Error('boom')), '');
  assert.equal(lib.serverErrorMessage(null), '');
});

const environments = [
  { id: 'env-test-0001', name: 'Test', url: 'https://test.ejemplo.test' },
  { id: 'env-prod-0001', name: 'Producción', url: 'https://www.ejemplo.test' },
];

test('constantes de limites', () => {
  assert.equal(lib.ENVIRONMENT_ACCOUNTS_MAX, 10);
  assert.equal(lib.ENVIRONMENT_ACCOUNT_ROLE_MAX, 60);
  assert.equal(lib.ENVIRONMENT_ACCOUNT_USERNAME_MAX, 120);
  assert.equal(lib.ENVIRONMENT_ACCOUNT_PASSWORD_MAX, 200);
});

test('mergeEnvironmentsWithAccounts: agrupa por entorno e ignora cuentas huerfanas', () => {
  const rows = lib.mergeEnvironmentsWithAccounts(environments, [
    { documentId: 'a1', environmentId: 'env-test-0001', role: 'Admin', username: 'admin', hasPassword: true },
    { documentId: 'a2', environmentId: 'env-prod-0001', role: 'Lectura', username: 'lee', hasPassword: false },
    { documentId: 'a3', environmentId: 'env-test-0001', role: 'Invitado', username: 'guest', hasPassword: false },
    { documentId: 'a4', environmentId: 'env-borrado', role: 'Huerfana', username: 'x', hasPassword: true },
  ]);
  assert.equal(rows.length, 2);
  assert.deepEqual(rows[0], {
    id: 'env-test-0001', name: 'Test', url: 'https://test.ejemplo.test',
    accounts: [
      { documentId: 'a1', role: 'Admin', username: 'admin', password: '', hasPassword: true },
      { documentId: 'a3', role: 'Invitado', username: 'guest', password: '', hasPassword: false },
    ],
  });
  assert.deepEqual(rows[1].accounts.map((account: any) => account.documentId), ['a2']);
  assert.deepEqual(lib.mergeEnvironmentsWithAccounts(undefined, undefined), []);
  assert.deepEqual(lib.mergeEnvironmentsWithAccounts(environments, undefined).map((row: any) => row.accounts), [[], []]);
});

test('buildEnvironmentAccountsPayload: omite password vacio, envia el texto sin recortar y normaliza rol y usuario', () => {
  const payload = lib.buildEnvironmentAccountsPayload([
    {
      id: 'env-test-0001',
      accounts: [
        { documentId: 'a1', role: '  Admin   global ', username: '  admin@ejemplo.test ', password: '', hasPassword: true },
        { role: 'Invitado', username: 'guest', password: '  con espacios  ' },
        { role: 'Sin clave', username: 'sinclave', hasPassword: false },
      ],
    },
  ]);
  assert.deepEqual(payload, [
    { documentId: 'a1', environmentId: 'env-test-0001', role: 'Admin global', username: 'admin@ejemplo.test' },
    { environmentId: 'env-test-0001', role: 'Invitado', username: 'guest', password: '  con espacios  ' },
    { environmentId: 'env-test-0001', role: 'Sin clave', username: 'sinclave' },
  ]);
  assert.equal('password' in payload[0], false, 'password vacio no debe enviarse (conserva la guardada)');
  assert.equal('password' in payload[2], false);
  assert.equal('hasPassword' in payload[0], false);
});

test('buildEnvironmentAccountsPayload: descarta filas vacias, entornos no guardados y entradas basura', () => {
  const payload = lib.buildEnvironmentAccountsPayload(
    [
      {
        id: 'env-test-0001',
        accounts: [
          { role: '', username: '', password: '' },
          { role: '   ', username: '\t', password: undefined },
          undefined,
          { role: 'Admin', username: 'admin' },
          { role: 'Sin usuario', username: ' ' },
        ],
      },
      { id: 'env-prod-0001', accounts: [{ role: 'Lectura', username: 'lee' }] },
      { id: '', accounts: [{ role: 'Sin id', username: 'x' }] },
      { id: 'env-vacio-001' },
      null,
    ],
    new Set(['env-test-0001']),
  );
  assert.deepEqual(payload, [{ environmentId: 'env-test-0001', role: 'Admin', username: 'admin' }]);
  assert.deepEqual(lib.buildEnvironmentAccountsPayload(undefined), []);
  assert.deepEqual(lib.buildEnvironmentAccountsPayload('x'), []);
});

test('isEmptyAccountRow: un password con solo espacios cuenta como dato', () => {
  assert.equal(lib.isEmptyAccountRow({ role: '', username: '', password: '' }), true);
  assert.equal(lib.isEmptyAccountRow(undefined), true);
  assert.equal(lib.isEmptyAccountRow({ role: '', username: '', password: ' ' }), false);
  assert.equal(lib.isEmptyAccountRow({ role: 'a' }), false);
});

test('isPayloadUnchanged: solo es true si no cambia nada ni hay contrasena nueva', () => {
  const loaded = [
    { documentId: 'a1', environmentId: 'env-test-0001', role: 'Admin', username: 'admin', hasPassword: true },
  ];
  const same = [{ documentId: 'a1', environmentId: 'env-test-0001', role: 'Admin', username: 'admin' }];
  assert.equal(lib.isPayloadUnchanged(same, loaded), true);
  assert.equal(lib.isPayloadUnchanged([{ ...same[0], password: 'nueva' }], loaded), false);
  assert.equal(lib.isPayloadUnchanged([{ ...same[0], username: 'otro' }], loaded), false);
  assert.equal(lib.isPayloadUnchanged([], loaded), false);
  assert.equal(lib.isPayloadUnchanged([{ environmentId: 'env-test-0001', role: 'Admin', username: 'admin' }], loaded), false);
  assert.equal(lib.isPayloadUnchanged([], []), true);
});

test('serverErrorMessage: en inglés traduce los códigos conocidos y deja el resto tal cual', async () => {
  try {
    prepareBundledLocale(lib.i18n, 'en');
    fixture(() => ({ status: 403, body: { error: { message: 'Has alcanzado el límite de exportaciones de tu plan', details: { code: 'EXPORT_LIMIT_REACHED' } } } }));
    await assert.rejects(
      () => lib.revealEnvironmentAccountPassword('p', 'a'),
      (error: unknown) => /export/i.test(lib.serverErrorMessage(error)) && !/Has alcanzado/.test(lib.serverErrorMessage(error)),
    );
    fixture(() => ({ status: 429, body: { error: { message: 'Demasiadas solicitudes. Espera un momento.' } } }));
    await assert.rejects(
      () => lib.revealEnvironmentAccountPassword('p', 'a'),
      (error: unknown) => lib.serverErrorMessage(error) === 'Demasiadas solicitudes. Espera un momento.',
    );
    assert.equal(lib.serverErrorMessage(null), '');
  } finally {
    prepareBundledLocale(lib.i18n, 'es');
  }
});
