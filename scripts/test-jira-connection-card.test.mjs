// Offline browser test for the «Mi cuenta de Jira» card: real JiraAccountSettings, hooks and services; every HTTP call is
// answered inside the browser and the Atlassian URL is intercepted, never visited. No Vite, API, dotenv or Jira.
// Run from client: QA_SECURITY_SCRATCH=<owned scratch> [QA_JIRA_EVIDENCE=<dir>] node scripts/test-jira-connection-card.test.mjs
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { chromium, expect } from '@playwright/test';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { compile } from '@tailwindcss/node';
import { Scanner } from '@tailwindcss/oxide';

const scratch = process.env.QA_SECURITY_SCRATCH;
assert.ok(scratch && !resolve(scratch).toLowerCase().startsWith(resolve('.').toLowerCase()), 'Artifacts must stay outside the repository');
const evidence = process.env.QA_JIRA_EVIDENCE || join(scratch, 'evidence');
assert.ok(!resolve(evidence).toLowerCase().startsWith(resolve('.').toLowerCase()), 'Evidence must stay outside the repository');
await mkdir(scratch, { recursive: true });
await mkdir(evidence, { recursive: true });
const ORIGIN = 'https://jira-card.invalid';
const SITE = 'https://clinica-demo.atlassian.net';
const LONG_SITE = `https://${'sitio-de-demostracion-muy-largo-'.repeat(4)}empresa.atlassian.net`;
const AUTH_URL = 'https://auth.atlassian.com/authorize?audience=api.atlassian.com&state=demo';
const checks = [], errors = [], outbound = [], atlassian = [];

const bundle = await build({ stdin: { resolveDir: process.cwd(), loader: 'tsx', contents: `
import React from 'react'; import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {App,ConfigProvider} from 'antd';
import {MemoryRouter} from 'react-router-dom';
import PersonalIntegrationsPage from './src/modules/jira/components/PersonalIntegrationsPage';
import {JiraAccountSettings} from './src/modules/jira/components/JiraAccountSettings';
window.mountPage=()=>{const client=client0=new QueryClient({defaultOptions:{queries:{retry:false},mutations:{retry:false}}});
 root.render(<QueryClientProvider key={++revision} client={client}><ConfigProvider theme={{token:{motion:false}}}><App><MemoryRouter><PersonalIntegrationsPage/></MemoryRouter></App></ConfigProvider></QueryClientProvider>);};
const root=createRoot(document.getElementById('root'));let revision=0;
window.refetchAll=()=>client0.refetchQueries();
let client0;window.mount=()=>{const client=client0=new QueryClient({defaultOptions:{queries:{retry:false},mutations:{retry:false}}});
 root.render(<QueryClientProvider key={++revision} client={client}><ConfigProvider theme={{token:{motion:false}}}><App><main className="min-h-screen bg-qa-bg px-4 py-10"><div className="mx-auto max-w-2xl space-y-5"><div className="mt-6"><JiraAccountSettings/></div></div></main></App></ConfigProvider></QueryClientProvider>);};
` }, bundle: true, write: false, outfile: join(scratch, 'jira-card.js'), platform: 'browser', format: 'iife', jsx: 'automatic', logLevel: 'silent',
  define: { 'import.meta.env': JSON.stringify({ VITE_API_URL: ORIGIN, DEV: false }) } });
const compiler = await compile(await readFile('src/index.css', 'utf8'), { base: resolve('src'), onDependency: () => {} });
const scanner = new Scanner({ sources: [{ base: resolve('src'), pattern: '**/*.{ts,tsx}', negated: false }] });
const css = compiler.build(scanner.scan()) + '\n' + bundle.outputFiles.filter(f => f.path.endsWith('.css')).map(f => f.text).join('\n');
const js = bundle.outputFiles.find(f => f.path.endsWith('.js')).text;

// ---- Simulated server -------------------------------------------------------------------------
const oauthBase = () => ({ configured: true, connected: false, reconnect: false, site: null, accountName: null, pending: null });
const accountBase = () => ({ connected: false, source: null, canStore: true, site: null, email: null, cloudId: null, accountName: null, validatedAt: null });
let oauth, account, startUrl, fail, hold, calls;
const reset = () => { oauth = oauthBase(); account = accountBase(); startUrl = AUTH_URL; fail = { oauth: false, account: false }; hold = null; calls = { start: 0, select: [], del: 0, oauthGets: 0, accountGets: 0 }; };
const connect = (site = SITE) => { oauth = { ...oauthBase(), connected: true, site, accountName: 'Ana Prueba' }; account = { ...accountBase(), connected: true, source: 'oauth', site, accountName: 'Ana Prueba', validatedAt: '2026-12-10T15:30:00.000Z' }; };
const pendingSites = [{ id: 'c1', name: 'Clínica Demo', url: SITE }];
const twoSites = [...pendingSites, { id: 'c2', name: 'Laboratorio Demo', url: 'https://laboratorio-demo.atlassian.net' }];
const states = {
  conectada: () => connect(),
  'sin-conectar': () => {},
  vencida: () => { oauth.reconnect = true; account = { ...accountBase(), source: 'oauth', site: SITE }; },
  'elegir-sitio': () => { connect(); oauth.pending = { selectionId: 9, sites: pendingSites }; },
  'elegir-sitio-sin-cuenta': () => { oauth.pending = { selectionId: 9, sites: twoSites }; },
  'vencida-y-pendiente': () => { oauth.reconnect = true; oauth.pending = { selectionId: 9, sites: twoSites }; account = { ...accountBase(), source: 'oauth', site: SITE }; },
  servidor: () => { account = { ...accountBase(), connected: true, source: 'environment', site: SITE, email: 'servidor@demo.test' }; },
  token: () => { account = { ...accountBase(), connected: true, source: 'saved', site: SITE, email: 'ana@demo.test' }; },
  'oauth-sin-configurar': () => { oauth.configured = false; },
  'conectada-oauth-sin-configurar': () => { connect(); oauth.configured = false; },
  'sin-cifrado': () => { account.canStore = false; },
  'sitio-largo': () => connect(LONG_SITE),
};

const browser = await chromium.launch({ channel: 'msedge', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
  page.on('console', m => { if (m.type() === 'error' && !/status of 500/.test(m.text())) console.error('console:', m.text().slice(0, 300)); });
  page.on('pageerror', error => { errors.push(error.message); console.error('Browser error:', error.message); });
  await page.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url()), method = request.method();
    if (url.origin === 'https://auth.atlassian.com') { atlassian.push(request.url()); return route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>interceptada</title>Atlassian interceptada' }); }
    if (request.isNavigationRequest() && request.url() === `${ORIGIN}/`) return route.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div>' });
    if (url.origin === ORIGIN) {
      const reply = (status, json) => route.fulfill({ status, json });
      const p = url.pathname;
      if (p === '/api/jira-oauth' && method === 'GET') { calls.oauthGets++; if (hold) await hold; return fail.oauth ? reply(500, { error: { status: 500, message: 'Fallo simulado' } }) : reply(200, { data: oauth }); }
      if (p === '/api/jira-account' && method === 'GET') { calls.accountGets++; return fail.account ? reply(500, { error: { status: 500, message: 'No se pudo leer la cuenta de Jira' } }) : reply(200, { data: account }); }
      if (p === '/api/jira-oauth/start' && method === 'POST') { calls.start++; return reply(200, { data: { authorizationUrl: startUrl } }); }
      if (p === '/api/jira-oauth/select-site' && method === 'POST') { const body = request.postDataJSON().data; calls.select.push(body); connect(oauth.pending.sites.find(s => s.id === body.cloudId).url); return reply(200, { data: {} }); }
      if (p === '/api/jira-account' && method === 'DELETE') { calls.del++; oauth = oauthBase(); account = accountBase(); return reply(200, { data: {} }); }
    }
    outbound.push(`${method} ${request.url()}`); return route.abort();
  });

  const card = () => page.getByRole('region', { name: 'Mi cuenta de Jira' });
  const tag = () => card().locator('[role="status"]');
  const primaries = () => card().locator('.ant-btn-primary');
  const btn = name => card().getByRole('button', { name, exact: true });
  const load = async (state, width = 1280) => {
    reset(); states[state](); await page.setViewportSize({ width, height: 900 });
    await page.goto(`${ORIGIN}/`); await page.addStyleTag({ content: css }); await page.addScriptTag({ content: js });
    await page.evaluate(() => window.mount());
    await expect(card()).toBeVisible();
  };
  const settled = async label => { await expect(tag()).toHaveText(label); };
  const noHScroll = async width => {
    await page.setViewportSize({ width, height: 800 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    assert.ok(overflow <= 0, `Horizontal scroll ${overflow}px at ${width}px`);
  };
  const touchTargets = async width => {
    await page.setViewportSize({ width, height: 800 });
    const boxes = await card().locator('button:visible, .ant-select-selector:visible').evaluateAll(els => els.map(e => ({ name: e.textContent || e.className, h: e.getBoundingClientRect().height })));
    for (const box of boxes) assert.ok(box.h >= 43.5, `Target "${box.name}" is ${box.h}px at ${width}px`);
    return boxes.length;
  };
  const shoot = async name => {
    for (const [label, width, height] of [['1280', 1280, 800], ['375', 375, 900]]) {
      await page.setViewportSize({ width, height }); await page.waitForTimeout(150);
      await page.screenshot({ path: join(evidence, `${name}-${label}.png`), animations: 'disabled' });
    }
    await page.setViewportSize({ width: 1280, height: 900 });
  };

  // 1. Loading: no tag and no buttons until both answers arrive, then a single stable state.
  reset(); states.conectada(); let release; hold = new Promise(r => { release = r; });
  await page.goto(`${ORIGIN}/`); await page.addStyleTag({ content: css }); await page.addScriptTag({ content: js });
  await page.evaluate(() => window.mount()); await expect(card()).toBeVisible();
  await expect(card().getByText('Consultando la conexión…')).toBeVisible();
  assert.equal(await card().getByRole('button').count(), 0);
  assert.equal(((await tag().textContent()) || '').trim(), '');
  await page.evaluate(() => { window.tagSeen = []; new MutationObserver(() => window.tagSeen.push(document.querySelector('[role="status"]').textContent)).observe(document.querySelector('[role="status"]'), { childList: true, subtree: true, characterData: true }); });
  release(); await settled('Conectada');
  assert.deepEqual([...new Set(await page.evaluate(() => window.tagSeen))], ['Conectada']);
  checks.push('loading shows no tag or buttons; the tag then appears once, already in its final state');

  // 2. Connected
  await load('conectada'); await settled('Conectada');
  await expect(card().getByText('Ana Prueba')).toHaveCSS('font-weight', '700');
  await expect(card().getByText('clinica-demo.atlassian.net', { exact: true })).toBeVisible();
  assert.ok(!(await card().innerText()).includes('https://'));
  await expect(card().getByText('Todo listo. Puedes enviar reportes a Jira desde los proyectos que usen este sitio.')).toBeVisible();
  await expect(card().getByText(/Validada:/)).toBeVisible();
  assert.equal(await primaries().count(), 0);
  await expect(btn('Cambiar cuenta o sitio')).toBeVisible(); await expect(btn('Desconectar')).toBeVisible();
  assert.equal(await btn('Reconectar con Jira').count(), 0);
  await expect(card().locator('[role="status"] .anticon')).toBeVisible();
  await shoot('conectada');
  checks.push('connected: status tag with icon, bold name, site without https, no primary button, change + disconnect');

  // Keyboard focus is visible
  await btn('Cambiar cuenta o sitio').focus(); await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Tab');
  await expect(btn('Cambiar cuenta o sitio')).toBeFocused();
  assert.notEqual(await btn('Cambiar cuenta o sitio').evaluate(el => getComputedStyle(el).outlineStyle), 'none');
  checks.push('keyboard focus on the change button shows an outline');

  // Change account starts the OAuth flow; the Atlassian URL is intercepted
  await btn('Cambiar cuenta o sitio').click();
  await expect.poll(() => atlassian.length).toBe(1);
  assert.equal(calls.start, 1); assert.ok(atlassian[0].startsWith('https://auth.atlassian.com/authorize'));
  checks.push('«Cambiar cuenta o sitio» starts the OAuth flow and navigates to the (intercepted) Atlassian authorize URL');

  // Invalid authorization URLs are rejected
  for (const bad of ['https://auth.atlassian.com.evil.test/authorize', 'https://auth.atlassian.com/other', 'http://auth.atlassian.com/authorize']) {
    await load('conectada'); startUrl = bad; const before = atlassian.length;
    await btn('Cambiar cuenta o sitio').click();
    await expect(page.getByText('La URL de autorización no es válida.')).toBeVisible();
    assert.equal(atlassian.length, before);
  }
  checks.push('invalid authorization URLs are rejected with the error message and never navigated');

  // Disconnect: cancel then confirm
  await load('conectada'); await settled('Conectada');
  await btn('Desconectar').click();
  const pop = page.locator('.ant-popover');
  await expect(pop.getByText('¿Desconectar tu cuenta de Jira?')).toBeVisible();
  await expect(pop.getByText('Se eliminarán las credenciales guardadas en QA Tracker. Los tickets se conservan. Puedes retirar también el acceso desde tu cuenta de Atlassian.')).toBeVisible();
  await pop.getByRole('button', { name: 'Cancel' }).or(pop.getByRole('button', { name: 'Cancelar' })).click();
  assert.equal(calls.del, 0); await settled('Conectada');
  await btn('Desconectar').click();
  await pop.getByRole('button', { name: 'OK' }).or(pop.getByRole('button', { name: 'Aceptar' })).click();
  await settled('Sin conectar');
  assert.equal(calls.del, 1);
  await expect(page.getByText('Cuenta de Jira desconectada')).toBeVisible();
  await expect(btn('Conectar con Jira')).toBeVisible();
  checks.push('disconnect: cancelling sends nothing; confirming deletes, shows the success message and the card turns to «Sin conectar»');

  // 3. Not connected
  await load('sin-conectar'); await settled('Sin conectar');
  await expect(card().getByText('Conéctala para crear tickets y comentar en Jira con tu nombre. Nada se envía sin que lo confirmes.')).toBeVisible();
  assert.equal(await primaries().count(), 1); await expect(primaries().first()).toHaveText('Conectar con Jira');
  assert.equal(await btn('Desconectar').count(), 0);
  await shoot('sin-conectar');
  await btn('Conectar con Jira').click(); await expect.poll(() => atlassian.length).toBe(2);
  checks.push('not connected: neutral tag, one primary «Conectar con Jira», which starts OAuth');

  // 4. Expired
  await load('vencida'); await settled('Necesita reconexión');
  await expect(card().getByText('El acceso a Jira venció o se retiró. Vuelve a autorizar tu cuenta para seguir enviando reportes.')).toBeVisible();
  assert.equal(await primaries().count(), 1); await expect(primaries().first()).toHaveText('Reconectar con Jira');
  await expect(btn('Desconectar')).toBeVisible();
  await shoot('vencida');
  checks.push('expired access: warning tag, one primary «Reconectar con Jira», disconnect kept');

  // 5. Pending site
  await load('elegir-sitio'); await settled('Falta elegir el sitio');
  await expect(card().getByText('Elige el sitio de Jira donde están tus proyectos.')).toBeVisible();
  await expect(card().getByText('La conexión actual con clinica-demo.atlassian.net sigue activa hasta que guardes.')).toBeVisible();
  await expect(card().getByLabel('Sitio de Jira')).toBeVisible();
  await expect(card().locator('.ant-select-content').first()).toContainText('Clínica Demo');
  assert.equal(await primaries().count(), 1); await expect(primaries().first()).toHaveText('Guardar sitio de Jira');
  await expect(btn('Volver a autorizar')).toBeVisible();
  await shoot('elegir-sitio');
  assert.deepEqual(calls.select, []);
  await primaries().first().click(); await settled('Conectada');
  assert.deepEqual(calls.select, [{ selectionId: 9, cloudId: 'c1' }]);
  await expect(page.getByText('Sitio de Jira conectado')).toBeVisible();
  checks.push('pending site: single preselected site is saved only on click; shows that the current connection stays active; then Conectada');

  await load('elegir-sitio-sin-cuenta'); await settled('Falta elegir el sitio');
  assert.equal(await card().getByText(/sigue activa/).count(), 0);
  await primaries().first().click();
  await expect(card().getByText('Elige un sitio para continuar.')).toBeVisible(); assert.deepEqual(calls.select, []);
  await card().locator('.ant-select').click(); await page.getByTitle('Laboratorio Demo · laboratorio-demo.atlassian.net').click();
  await primaries().first().click(); await settled('Conectada');
  assert.deepEqual(calls.select, [{ selectionId: 9, cloudId: 'c2' }]);
  await load('elegir-sitio-sin-cuenta'); await btn('Volver a autorizar').click(); await expect.poll(() => atlassian.length).toBeGreaterThan(2);
  checks.push('pending with several sites and no account: nothing preselected, empty save asks to choose, chosen site is sent, «Volver a autorizar» restarts OAuth');

  await load('vencida-y-pendiente'); await settled('Falta elegir el sitio');
  assert.equal(await card().getByText(/sigue activa/).count(), 0); assert.equal(await primaries().count(), 1);
  checks.push('expired + pending: the pending step wins, no claim of an active connection, one primary');

  // 6. Server connection and saved token
  for (const [state, name] of [['servidor', 'servidor@demo.test'], ['token', 'ana@demo.test']]) {
    await load(state); await settled('Conectada'); assert.equal(await primaries().count(), 0);
    await expect(card().getByText(name)).toBeVisible(); await expect(btn('Desconectar')).toBeVisible();
  }
  await load('servidor'); await expect(card().getByText('Conexión actual configurada en el servidor')).toBeVisible();
  await expect(btn('Conectar mi cuenta de Jira')).toBeVisible();
  await load('token'); await expect(btn('Cambiar cuenta o sitio')).toBeVisible();
  checks.push('server connection and saved token keep their information and actions; OAuth is optional (no primary)');

  // 7. Technical cases
  await load('oauth-sin-configurar'); await settled('Sin conectar');
  await expect(card().getByText('OAuth pendiente de configuración')).toBeVisible(); assert.equal(await card().getByRole('button').count(), 0);
  await load('conectada-oauth-sin-configurar'); await settled('Conectada');
  await expect(btn('Desconectar')).toBeVisible(); assert.equal(await btn('Cambiar cuenta o sitio').count(), 0);
  await load('sin-cifrado'); await expect(card().getByText('Falta configurar el cifrado en el servidor')).toBeVisible();
  checks.push('OAuth not configured: notice and no dead button (connected keeps Desconectar); missing encryption keeps its warning');

  await load('conectada'); fail.oauth = true; await page.evaluate(() => window.mount());
  await expect(card().getByText('No se pudo consultar la conexión OAuth')).toBeVisible();
  assert.equal(((await tag().textContent()) || '').trim(), ''); assert.equal(await card().getByRole('button').count(), 1);
  fail.oauth = false; await btn('Reintentar').click(); await settled('Conectada');
  await load('conectada'); fail.account = true; await page.evaluate(() => window.mount());
  await expect(card().getByText('No se pudo leer la cuenta de Jira')).toBeVisible();
  fail.account = false; await btn('Reintentar').click(); await settled('Conectada');
  checks.push('query errors of both endpoints show their alert with «Reintentar», no tag, and recover');

  // 7b. Background refresh failure keeps the connected state and shows the retry notice above it
  await load('conectada'); await settled('Conectada');
  fail.oauth = true; await page.evaluate(() => window.refetchAll());
  await expect(card().getByText('No se pudo consultar la conexión OAuth')).toBeVisible();
  await expect(card().getByText('Ana Prueba')).toBeVisible(); await expect(card().getByText('clinica-demo.atlassian.net', { exact: true })).toBeVisible();
  await expect(btn('Cambiar cuenta o sitio')).toBeVisible(); await expect(btn('Desconectar')).toBeVisible(); await settled('Conectada');
  fail.oauth = false; await btn('Reintentar').click();
  await expect(card().getByText('No se pudo consultar la conexión OAuth')).toHaveCount(0);
  await expect(card().getByText('Ana Prueba')).toBeVisible(); await settled('Conectada');
  checks.push('connected, then a refresh returns 500: name, site, tag and actions stay, the error notice shows with «Reintentar», and retrying removes it');

  // 7c. The personal integrations page
  reset(); states.conectada(); await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`${ORIGIN}/`); await page.addStyleTag({ content: css }); await page.addScriptTag({ content: js });
  await page.evaluate(() => window.mountPage());
  await expect(page.getByRole('link', { name: '← Volver a proyectos' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Mis integraciones' })).toBeVisible();
  await settled('Conectada');
  await expect(page.getByText('El proyecto de Jira donde se crean los tickets se elige en Configuración → Integraciones de cada proyecto. Lo hace un Owner o QA Lead.', { exact: true })).toBeVisible();
  await noHScroll(320); await touchTargets(320);
  for (const [label, width, height] of [['1280', 1280, 800], ['375', 375, 900]]) {
    await page.setViewportSize({ width, height }); await page.waitForTimeout(150);
    await page.screenshot({ path: join(evidence, `pagina-${label}.png`), animations: 'disabled' });
  }
  checks.push('PersonalIntegrationsPage (MemoryRouter): back link, title, card and new footer; no horizontal scroll at 320 px; screenshots saved');

  // 8. Layout: 320 px with a very long site, touch targets, in every state
  for (const state of Object.keys(states)) {
    await load(state);
    await expect(card().locator('[role="status"]')).toBeAttached(); await expect(card().getByText('Consultando la conexión…')).toHaveCount(0);
    for (const width of [320, 375]) { await noHScroll(width); await touchTargets(width); }
    assert.ok(await primaries().count() <= 1, `${state}: more than one primary`);
  }
  await load('sitio-largo', 320); await noHScroll(320);
  await btn('Desconectar').click(); await noHScroll(320);
  for (const b of await page.locator('.ant-popover button').all()) assert.ok((await b.boundingBox()).height >= 43.5, 'popconfirm buttons >= 44 px on mobile');
  checks.push('every state, plus a very long site: no horizontal scroll at 320 and 375 px, buttons and selector >= 44 px, at most one primary; popconfirm buttons >= 44 px');

  // 9. No em dashes in the card
  await load('elegir-sitio');
  assert.ok(!(await card().innerText()).includes('\u2014'));

  assert.deepEqual(outbound, []);
  assert.deepEqual(errors, []);
  await writeFile(join(scratch, 'jira-connection-card-results.json'), JSON.stringify({ passed: true, checks, errors, outbound }, null, 2));
  console.log(JSON.stringify({ passed: true, checks, errors, outbound }, null, 2));
} finally { await browser.close(); }
