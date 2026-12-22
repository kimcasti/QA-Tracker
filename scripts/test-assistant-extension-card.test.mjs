// Offline browser test for the «Extensión QA Tracker Assistant» card and its place in «Mis integraciones»: real
// components; every HTTP call is answered inside the browser. No Vite, API, dotenv or Jira.
// Run from client: [QA_CARD_SHOTS=<dir outside the repo>] node scripts/test-assistant-extension-card.test.mjs
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { chromium, expect } from '@playwright/test';
import { readFile, mkdir } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { compile } from '@tailwindcss/node';
import { Scanner } from '@tailwindcss/oxide';
import { i18nLocalesPlugin } from './i18n-esbuild-plugin.mjs';

const shots = process.env.QA_CARD_SHOTS;
if (shots) {
  assert.ok(!resolve(shots).toLowerCase().startsWith(resolve('.').toLowerCase()), 'Screenshots must stay outside the repository');
  await mkdir(shots, { recursive: true });
}
const ORIGIN = 'https://assistant-card.invalid';
const version = JSON.parse(await readFile('extensions/qa-tracker-assistant/manifest.json', 'utf8')).version;

// La guía de Jira solo se abre sola con una persona identificada: se fija sin cargar el workspace.
const fixedUser = { name: 'fixed-user', setup(b) { b.onLoad({ filter: /useCurrentUserId\.ts$/ }, () => ({ contents: "export const useCurrentUserId = () => '1';", loader: 'ts' })); } };

const bundle = await build({ stdin: { resolveDir: process.cwd(), loader: 'tsx', contents: `
import React from 'react'; import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {App,ConfigProvider} from 'antd';
import {MemoryRouter} from 'react-router-dom';
import {AssistantExtensionCard} from './src/modules/assistant/components/AssistantExtensionCard';
import PersonalIntegrationsPage from './src/modules/jira/components/PersonalIntegrationsPage';
import {antdTheme} from './src/theme/antdTheme';
const root=createRoot(document.getElementById('root'));
const theme={...antdTheme,token:{...antdTheme.token,motion:false}};
window.mountCard=()=>root.render(<ConfigProvider theme={theme}><App><main className="min-h-screen bg-qa-bg px-4 py-10"><div className="mx-auto max-w-2xl"><AssistantExtensionCard/></div></main></App></ConfigProvider>);
window.mountPage=(search)=>root.render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}><ConfigProvider theme={theme}><App><MemoryRouter initialEntries={['/settings/integrations'+search]}><PersonalIntegrationsPage/></MemoryRouter></App></ConfigProvider></QueryClientProvider>);
` }, bundle: true, write: false, outfile: resolve('..', 'assistant-card.js'), platform: 'browser', format: 'iife', jsx: 'automatic', logLevel: 'silent',
  loader: { '.webp': 'dataurl', '.png': 'dataurl', '.svg': 'dataurl' }, plugins: [i18nLocalesPlugin(), fixedUser],
  define: { 'import.meta.env': JSON.stringify({ VITE_API_URL: ORIGIN, DEV: false }) } });
const compiler = await compile(await readFile('src/index.css', 'utf8'), { base: resolve('src'), onDependency: () => {} });
const scanner = new Scanner({ sources: [{ base: resolve('src'), pattern: '**/*.{ts,tsx}', negated: false }] });
const css = compiler.build(scanner.scan()) + '\n' + bundle.outputFiles.filter(f => f.path.endsWith('.css')).map(f => f.text).join('\n');
const js = bundle.outputFiles.find(f => f.path.endsWith('.js')).text;

const errors = [], outbound = [];
const browser = await chromium.launch({ channel: 'msedge', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce', locale: 'es-CO' });
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    if (request.isNavigationRequest() && request.url() === `${ORIGIN}/`) return route.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div>' });
    if (url.origin === ORIGIN && url.pathname === '/api/jira-oauth') return route.fulfill({ json: { data: { configured: true, connected: false, reconnect: false, site: null, accountName: null, pending: null } } });
    if (url.origin === ORIGIN && url.pathname === '/api/jira-account') return route.fulfill({ json: { data: { connected: false, source: null, canStore: true, site: null, email: null, cloudId: null, accountName: null, validatedAt: null } } });
    if (url.protocol === 'data:') return route.continue();
    outbound.push(`${request.method()} ${request.url()}`); return route.abort();
  });
  const open = async () => { await page.goto(`${ORIGIN}/`); await page.addStyleTag({ content: css }); await page.addScriptTag({ content: js }); };
  const card = page.getByRole('region', { name: 'Extensión QA Tracker Assistant' });
  const noHScroll = async width => {
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    assert.ok(overflow <= 0, `Horizontal scroll ${overflow}px at ${width}px`);
  };

  await open(); await page.evaluate(() => window.mountCard());
  await expect(card.getByRole('heading', { name: 'Extensión QA Tracker Assistant' })).toBeVisible();
  await expect(card.getByText(`v${version}`, { exact: true })).toBeVisible();
  const link = card.getByRole('link', { name: /Descargar extensión \(\.zip\)/ });
  await expect(link).toHaveAttribute('href', `/guias/qa-tracker-assistant.zip?v=${version}`);
  await expect(link).toHaveAttribute('download', `qa-tracker-assistant-${version}.zip`);
  await expect(card.locator('ol > li')).toHaveCount(4);
  await expect(card.getByText('chrome://extensions', { exact: true })).toBeVisible();
  await expect(card.getByText('edge://extensions', { exact: true })).toBeVisible();
  assert.equal(await card.locator('a[href^="chrome:"], a[href^="edge:"]').count(), 0);
  assert.ok(!(await page.locator('#root').innerText()).includes('settings.assistant.'));
  await expect(card.getByRole('button', { name: /Copiar la dirección de/ })).toHaveCount(2);

  for (const width of [320, 375, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await page.waitForTimeout(150);
    await noHScroll(width);
    for (const target of [link, ...await card.getByRole('button').all()]) {
      const box = await target.boundingBox();
      assert.ok(box.height >= 43.5, `Target is ${box.height}px at ${width}px`);
    }
    if (shots) await page.screenshot({ path: join(shots, `tarjeta-${width}.png`), fullPage: true, animations: 'disabled' });
  }

  // En la página: sin parámetro se abre sola la guía de Jira; con «?ver=extension», no, y la tarjeta queda a la vista.
  await page.setViewportSize({ width: 375, height: 667 });
  await open(); await page.evaluate(() => window.mountPage(''));
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.evaluate(() => localStorage.clear());
  await open(); await page.evaluate(() => window.mountPage('?ver=extension'));
  await expect(card).toBeVisible();
  await expect.poll(async () => Math.abs((await page.locator('#assistant-extension').boundingBox()).y)).toBeLessThan(40);
  assert.equal(await page.getByRole('dialog').count(), 0);
  await noHScroll(375);
  if (shots) await page.screenshot({ path: join(shots, 'pagina-ver-extension-375.png'), animations: 'disabled' });
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(); await page.evaluate(() => window.mountPage('?ver=extension'));
  await expect(card).toBeVisible(); await expect(page.getByText('Sin conectar')).toBeVisible();
  if (shots) await page.screenshot({ path: join(shots, 'pagina-ver-extension-1280.png'), animations: 'disabled' });

  assert.deepEqual(outbound, []);
  assert.deepEqual(errors, []);
  console.log('OK: tarjeta de la extensión (320, 375, 1280) y «Mis integraciones» con y sin ?ver=extension');
} finally { await browser.close(); }
