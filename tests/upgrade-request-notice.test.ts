import { prepareBundledLocale } from './support/bundleLocale';
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { buildSync } from 'esbuild';

const scratch = process.env.QA_SECURITY_SCRATCH;
assert.ok(scratch, 'QA_SECURITY_SCRATCH required outside Git');
const dir = mkdtempSync(join(scratch, 'upgrade-notice-'));
// antd se sustituye por un doble con `message.success` para observar el aviso sin cargar la librería.
const antdStub = join(dir, 'antd-stub.cjs');
const message = { success: (_notice: { content: string; duration: number; key: string }) => undefined };
(globalThis as any).__qaTestMessage = message;
writeFileSync(antdStub, 'exports.message = globalThis.__qaTestMessage;');
const filename = join(dir, 'billing.cjs');
writeFileSync(filename, buildSync({ stdin: { contents: `export { Http } from './src/config/http'; export * from './src/modules/plans/services/billingService'; export { default as i18n } from './src/i18n/i18n';`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, platform: 'node', format: 'cjs', write: false, logLevel: 'silent', alias: { antd: antdStub }, define: { 'import.meta.env': JSON.stringify({ VITE_API_URL: 'http://upgrade-notice.invalid' }) } }).outputFiles[0].text);
const require = createRequire(import.meta.url);
const billing = require(filename);
prepareBundledLocale(billing.i18n);
test.after(() => rmSync(dir, { recursive: true, force: true }));

const popup = { opener: 'x', document: { title: '', body: { innerHTML: '' } }, location: { replace: mock.fn() }, close: mock.fn() };
(globalThis as any).window = { open: () => popup, location: { href: '' } };

function fixture(fail = false) {
  popup.location.replace.mock.resetCalls();
  popup.close.mock.resetCalls();
  billing.Http.defaults.adapter = async (config: any) => {
    if (fail) throw new Error('synthetic failure');
    return { config, data: { data: { id: 1 } }, status: 200, statusText: 'OK', headers: {} };
  };
}

const input = { requestedPlan: 'growth', contactUrl: 'https://wa.me/test' };

test('el texto cambia entre mejora de plan y renovación', () => {
  const upgrade = billing.getUpgradeRequestNotice('dashboard-billing-banner');
  const renewal = billing.getUpgradeRequestNotice('plan-expiry-notice');
  assert.equal(upgrade.content, 'Solicitud enviada. Te contactaremos para activar el plan.');
  assert.equal(renewal.content, 'Solicitud de renovación enviada. Te contactaremos para renovar el plan.');
  assert.equal(upgrade.duration, 8);
  assert.equal(upgrade.key, renewal.key);
});

test('tras registrarse bien se muestra el aviso de éxito de 8 s y se abre WhatsApp', async () => {
  fixture();
  const success = mock.method(message, 'success', () => undefined);
  await billing.startUpgradeRequestFlow({ ...input, source: 'plan-expiry-notice' });
  assert.equal(success.mock.callCount(), 1);
  const [notice] = success.mock.calls[0].arguments;
  assert.equal(notice.content, 'Solicitud de renovación enviada. Te contactaremos para renovar el plan.');
  assert.equal(notice.duration, 8);
  assert.ok(notice.key);
  assert.equal(popup.location.replace.mock.callCount(), 1);
  success.mock.restore();
});

test('si la solicitud falla no se muestra éxito, se cierra la pestaña y el error sube', async () => {
  fixture(true);
  const success = mock.method(message, 'success', () => undefined);
  await assert.rejects(billing.startUpgradeRequestFlow({ ...input, source: 'dashboard-billing-banner' }), /synthetic failure|Error/);
  assert.equal(success.mock.callCount(), 0);
  assert.equal(popup.close.mock.callCount(), 1);
  assert.equal(popup.location.replace.mock.callCount(), 0);
  success.mock.restore();
});
