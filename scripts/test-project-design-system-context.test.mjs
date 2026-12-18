// Sistema de diseño en el contexto del proyecto (resumen, modal de edición, «Cambiar en Contexto») en un navegador real. Servidor Vite local en loopback,
// API sintética en memoria; sin base de datos, credenciales ni .env.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { chromium } from 'playwright';

assert.ok(process.env.QA_SECURITY_SCRATCH, 'QA_SECURITY_SCRATCH must explicitly select a local output directory.');
const scratch = process.env.QA_SECURITY_SCRATCH;
const root = fileURLToPath(new URL('../', import.meta.url));
const output = fs.mkdtempSync(path.join(scratch, 'project-design-system-'));
for (const key of Object.keys(process.env)) if (key.startsWith('VITE_')) delete process.env[key];
const projectDocumentId = 'localprojectfixture01';
const rawProject = { documentId: projectDocumentId, key: 'LOCAL-IMPROVEMENTS', name: 'Proyecto de prueba local',
  organization: { documentId: 'localorganization01', name: 'Organización sintética', plan: 'growth' },
  status: 'active', description: 'Fixture sintético', teamMembers: ['Participante base de prueba'] };
const sketchVersion = { id: 'sketchfixture01', createdAt: '2026-10-20T12:00:00.000Z', spec: { version: 1, frame: 'desktop',
  screens: [{ id: 's1', title: 'Inicio', blocks: [{ type: 'heading', text: 'Hola' }, { type: 'buttons', items: [{ label: 'Entrar', primary: true }] }] }] } };
const unexpectedApi = [];
const blockedExternal = [];
const writes = [];
const pageErrors = [];
const consoleErrors = [];
let browser;
const html = '<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,"></head><body><div id="root"></div><script type="module">' +
  "import RefreshRuntime from '/@react-refresh';RefreshRuntime.injectIntoGlobalHook(window);window.$RefreshReg$=()=>{};window.$RefreshSig$=()=>type=>type;window.__vite_plugin_react_preamble_installed__=true;await import('/tests/e2e/support/local-improvements-harness.tsx');" +
  '</script></body></html>';
const server = await createServer({ root, envDir: false, cacheDir: path.join(output, 'vite-cache'),
  define: { 'import.meta.env.VITE_API_URL': JSON.stringify('/__qa_api'),
    'import.meta.env.VITE_USE_SERVICE_AUTH': JSON.stringify('false') },
  server: { host: '127.0.0.1', port: 0, strictPort: true, hmr: false },
  plugins: [{ name: 'qa-isolated-guide-page', enforce: 'pre', configureServer(vite) {
    vite.middlewares.use((req, res, next) => {
      if (req.url?.startsWith('/__qa_local')) { res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.end(html); return; }
      next();
    });
  } }] });
const cases = [];
let aiDelayMs = 0;
const shot = (page, name) => page.screenshot({ path: path.join(scratch, name), animations: 'disabled' });
try {
  await server.listen();
  const address = server.httpServer.address();
  assert.ok(address && typeof address === 'object');
  const origin = `http://127.0.0.1:${address.port}`;
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const newPage = async (viewport, { reducedMotion = 'reduce' } = {}) => {
    const context = await browser.newContext({ viewport, reducedMotion });
    await context.addInitScript(() => sessionStorage.setItem('qa_tracker_api_jwt', 'local-synthetic-fixture'));
    await context.route('**/*', async route => {
      const request = route.request(); const url = new URL(request.url());
      if (url.origin !== origin) { blockedExternal.push(url.origin); await route.abort(); return; }
      if (!url.pathname.startsWith('/__qa_api/api/')) { await route.continue(); return; }
      const apiPath = url.pathname.slice('/__qa_api'.length); const method = request.method();
      const reply = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
      let body = null;
      if (method !== 'GET') { try { body = request.postDataJSON(); } catch { body = null; } writes.push({ method, path: apiPath, body }); }
      if (method === 'PUT' && apiPath === `/api/projects/${projectDocumentId}`) { Object.assign(rawProject, body?.data ?? {}); return reply({ data: rawProject }); }
      if (apiPath === `/api/projects/${projectDocumentId}` && method === 'GET') return reply({ data: rawProject });
      if (apiPath === '/api/me/project-contexts') return reply({ projects: [rawProject] });
      if (apiPath === '/api/me/workspace') return reply({ user: { documentId: 'localuser0000001' }, memberships: [{ documentId: 'localmembership01', organization: rawProject.organization, role: { code: 'owner', name: 'owner' } }], projects: [rawProject],
        projectQuota: { plan: 'growth', effectivePlan: 'growth', features: { ai: true, exports: true }, aiUsage: { canUse: true }, exportUsage: { canUse: true } } });
      if (apiPath === '/api/ai/provider-status' && method === 'GET') return reply({ data: { configured: true } });
      if (method === 'POST' && (apiPath === '/api/ai/project/analyze' || apiPath === '/api/ai/project/wireframe-brief')) {
        await new Promise(resolve => setTimeout(resolve, aiDelayMs));
        return reply({ data: apiPath.endsWith('/analyze') ? '# Análisis generado\n\nResumen sintético del análisis.' : '# Brief generado\n\nResumen sintético del brief.' });
      }
      if (apiPath === '/api/pricing') return reply({ data: [] });
      if (apiPath === '/api/participant-directory/members') return reply({ data: [] });
      if (apiPath === '/api/external-participants' && method === 'GET') return reply({ data: [] });
      if (apiPath === '/api/ai/project/wireframes' && method === 'GET') return reply({ data: { configured: true, versions: [] } });
      if (apiPath === '/api/ai/project/wireframe-sketches' && method === 'GET') return reply({ data: { versions: [sketchVersion] } });
      unexpectedApi.push({ method, path: apiPath });
      return reply({ error: { status: 501, message: `Missing synthetic fixture: ${method} ${apiPath}` } }, 501);
    });
    const page = await context.newPage();
    page.on('pageerror', error => pageErrors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') consoleErrors.push({ text: message.text(), url: message.location().url || '' }); });
    return { context, page };
  };
  const noOverflow = page => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  const antd = { library: 'antd', version: '5.x', customLibrary: null };
  const dialog = page => page.getByRole('dialog', { name: 'Editar información del proyecto' });
  const puts = () => writes.filter(write => write.method === 'PUT' && write.path === `/api/projects/${projectDocumentId}`);
  const summary = page => page.getByRole('region', { name: 'Contexto del proyecto' });
  const openContext = async (page, query) => {
    await page.goto(`${origin}/__qa_local?view=about&tab=contexto&ai=1${query}`, { waitUntil: 'networkidle', timeout: 120000 });
    await summary(page).waitFor({ timeout: 45000 });
  };
  const library = page => dialog(page).getByRole('combobox', { name: 'Librería de diseño' });
  const choose = async (page, name) => { await library(page).click(); await page.locator('.ant-select-item-option-content').filter({ hasText: new RegExp(`^${name.replace(/[()]/g, '\\$&')}$`) }).click(); };
  const openEditor = async page => { await summary(page).getByRole('button', { name: 'Editar contexto' }).click(); await dialog(page).waitFor(); await library(page).scrollIntoViewIfNeeded(); };
  const save = page => dialog(page).getByRole('button', { name: 'Guardar cambios' });
  const designSystemSummary = page => summary(page).locator('h4', { hasText: 'Sistema de diseño' }).locator('xpath=..');

  // 1) Resumen: sin librería definida / con librería.
  {
    const { context, page } = await newPage({ width: 1280, height: 1000 });
    await openContext(page, '&ds=none');
    await expect_text(designSystemSummary(page), 'Sin librería definida');
    await context.close();
  }
  {
    const { context, page } = await newPage({ width: 1280, height: 1000 });
    await openContext(page, '&ds=antd');
    await expect_text(designSystemSummary(page), 'Ant Design 5.x');
    await summary(page).screenshot({ path: path.join(scratch, 'ds-contexto-resumen.png'), animations: 'disabled' });
    cases.push('El resumen del contexto muestra «Sistema de diseño» con la librería o «Sin librería definida»');

    // 2) Modal: campo con el valor actual, ayuda y captura a 1280 px.
    await openEditor(page);
    assert.equal(await library(page).evaluate(el => el.closest('.ant-select').querySelector('.ant-select-content')?.textContent), 'Ant Design');
    assert.equal(await dialog(page).getByLabel('Versión (opcional)').inputValue(), '5.x');
    await dialog(page).getByText('Los bocetos, los wireframes y el brief usarán esta librería como referencia.', { exact: true }).waitFor();
    assert.equal(await dialog(page).getByText('Sistema de diseño', { exact: true }).count(), 1);
    await shot(page, 'ds-contexto-modal.png');
    cases.push('El modal de edición trae la librería actual con su ayuda');

    // 3) Inválido: «Otra» sin nombre no guarda y el error se ve en el campo.
    await choose(page, 'Otra');
    await save(page).click();
    await dialog(page).getByText('Escribe el nombre de la librería.', { exact: true }).waitFor();
    await dialog(page).getByText('Corrige la librería de diseño para poder guardar.', { exact: true }).waitFor();
    assert.equal(await dialog(page).getByLabel('Nombre de la librería').getAttribute('aria-invalid'), 'true');
    assert.equal(puts().length, 0, 'Un borrador inválido no se envía');
    assert.equal(await dialog(page).isVisible(), true, 'El modal sigue abierto');
    cases.push('Una librería inválida no permite guardar y el error se ve en el campo');

    // 4) Válido: el PUT lleva el objeto normalizado.
    await dialog(page).getByLabel('Nombre de la librería').fill('  Mi librería ');
    await dialog(page).getByLabel('Versión (opcional)').fill('2.0');
    await save(page).click();
    await expect_hidden(dialog(page));
    assert.equal(puts().length, 1);
    assert.deepEqual(puts()[0].body.data.designSystem, { library: 'custom', version: '2.0', customLibrary: 'Mi librería' });
    cases.push('Guardar envía designSystem normalizado en el PUT del proyecto');

    // 5) «Sin librería» envía null explícito.
    await openEditor(page);
    await choose(page, 'Sin librería');
    await save(page).click();
    await expect_hidden(dialog(page));
    assert.equal(puts().length, 2);
    assert.ok('designSystem' in puts()[1].body.data && puts()[1].body.data.designSystem === null);
    cases.push('«Sin librería» envía null para limpiar la del proyecto');
    await context.close();
  }

  // 6) Solo lectura: se ve la librería, sin edición.
  {
    const { context, page } = await newPage({ width: 1280, height: 1000 });
    await openContext(page, '&ds=antd&role=viewer');
    await expect_text(designSystemSummary(page), 'Ant Design 5.x');
    assert.equal(await summary(page).getByRole('button', { name: 'Editar contexto' }).count(), 0);
    await page.goto(`${origin}/__qa_local?view=about&tab=ia&ai=1&ds=antd&role=viewer`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /Bocetos de pantallas/ }).click();
    await page.getByText('Librería del proyecto:', { exact: false }).first().waitFor();
    assert.equal(await page.getByRole('button', { name: 'Cambiar en Contexto' }).count(), 0, 'Sin permiso de edición no hay enlace');
    cases.push('Sin permiso de edición no hay botón de editar ni «Cambiar en Contexto»');
    await context.close();
  }

  // 7) «Cambiar en Contexto» desde Bocetos: vuelve a la pestaña Contexto, abre el modal y enfoca el campo.
  {
    const { context, page } = await newPage({ width: 1280, height: 1000 });
    await page.goto(`${origin}/__qa_local?view=about&tab=ia&ai=1&ds=none`, { waitUntil: 'networkidle', timeout: 120000 });
    await page.getByText('Insights con IA y brief de wireframe', { exact: true }).first().waitFor({ timeout: 45000 });
    await page.getByRole('button', { name: /Bocetos de pantallas/ }).click();
    const line = page.locator('[data-tour="sketch-design-system"]');
    await expect_text(line, 'Librería del proyecto: Sin librería definida');
    await line.getByRole('button', { name: 'Cambiar en Contexto' }).click();
    await dialog(page).waitFor();
    await page.waitForFunction(() => document.activeElement?.id === 'project-design-system-library', null, { timeout: 5000 });
    assert.ok(!new URL(page.url()).searchParams.has('tab'), 'La pestaña activa es Contexto');
    await context.close();
    cases.push('«Cambiar en Contexto» abre la pestaña Contexto y el modal con foco en la librería');
  }

  // 8) 390 px: el modal con un nombre largo no desborda.
  {
    const { context, page } = await newPage({ width: 390, height: 844 });
    await openContext(page, '&ds=antd');
    await openEditor(page);
    await choose(page, 'Otra');
    await dialog(page).getByLabel('Nombre de la librería').fill('A'.repeat(60));
    await expect_hidden(dialog(page).getByText('Corrige la librería de diseño para poder guardar.', { exact: true })); // el error se retira al corregir
    assert.equal(await noOverflow(page), true, 'Modal sin desbordamiento horizontal');
    const box = await dialog(page).evaluate(el => { const r = el.getBoundingClientRect(); return { left: r.left, right: r.right }; });
    assert.ok(box.left >= 0 && box.right <= 390, `El modal cabe en 390 px: ${JSON.stringify(box)}`);
    await shot(page, 'ds-contexto-movil.png');
    await context.close();
    cases.push('A 390 px el campo no desborda ni sale del viewport');
  }

  // 9) Bugito mientras la IA genera el análisis y el brief: aparece en su columna, con el texto de estado, y desaparece al terminar.
  for (const [viewport, tag] of [[{ width: 1280, height: 1000 }, ''], [{ width: 390, height: 844 }, 'movil']]) {
    const { context, page } = await newPage(viewport, { reducedMotion: 'no-preference' });
    aiDelayMs = 3000;
    await page.goto(`${origin}/__qa_local?view=about&tab=ia&ai=1&ds=antd`, { waitUntil: 'networkidle', timeout: 120000 });
    await page.getByText('Insights con IA y brief de wireframe', { exact: true }).first().waitFor({ timeout: 45000 });
    const expand = page.getByRole('button', { name: 'Expandir Insights con IA y brief de wireframe' });
    if (await expand.count()) await expand.click();
    const column = title => page.locator('div.min-w-0').filter({ has: page.getByText(title, { exact: true }) }).filter({ hasNot: page.locator('div.min-w-0 div.min-w-0 >> text=' + title) }).last();
    const analysisColumn = column('Análisis del proyecto');
    const briefColumn = column('Brief de wireframe');
    const generating = (col, status) => col.locator('[data-testid="ai-generating"]').filter({ has: page.getByRole('status').filter({ hasText: status }) });

    if (!tag) {
      await page.getByRole('button', { name: 'Generar análisis' }).click();
      await generating(analysisColumn, 'Analizando el proyecto… suele tardar menos de un minuto.').waitFor({ timeout: 5000 });
      assert.ok(await analysisColumn.locator('[data-testid="ai-generating"] img').first().isVisible(), 'Bugito visible en el análisis');
      assert.equal(await briefColumn.locator('[data-testid="ai-generating"]').count(), 0, 'El brief no muestra el estado del análisis');
      await shot(page, 'ia-analizando.png');
      await generating(analysisColumn, 'Analizando').waitFor({ state: 'detached', timeout: 15000 });
      await expect_hidden(analysisColumn.locator('[data-testid="ai-generating"]'));
      assert.ok(puts().some(write => String(write.body?.data?.aiProjectInsights ?? '').includes('Análisis generado')), 'El análisis se guarda en el proyecto');
      cases.push('Análisis: Bugito con «Analizando el proyecto…» en su columna mientras responde la IA y desaparece al terminar');
    }

    if (!tag) aiDelayMs = 9500;
    await page.getByRole('button', { name: /(Generar|Regenerar) brief/ }).click();
    await generating(briefColumn, 'Generando el brief… suele tardar menos de un minuto.').waitFor({ timeout: 5000 });
    assert.ok(await briefColumn.locator('[data-testid="ai-generating"] img').first().isVisible(), 'Bugito visible en el brief');
    await expect_text(briefColumn, 'Leyendo el contexto y el análisis…');
    if (!tag) await expect_text(briefColumn, 'Aplicando la librería de diseño…'); // la frase rota cada 4 s y esta es la tercera
    assert.equal(await noOverflow(page), true, `${tag || '1280'}: sin desbordamiento horizontal mientras genera`);
    if (tag) { await briefColumn.scrollIntoViewIfNeeded(); await briefColumn.screenshot({ path: path.join(scratch, 'ia-brief-movil.png'), animations: 'disabled' }); } else await shot(page, 'ia-brief-generando.png');
    await generating(briefColumn, 'Generando el brief').waitFor({ state: 'detached', timeout: 15000 });
    await expect_hidden(briefColumn.locator('[data-testid="ai-generating"]'));
    assert.ok(puts().some(write => String(write.body?.data?.aiWireframeBrief ?? '').includes('Brief generado')), 'El brief se guarda en el proyecto');
    cases.push(`Brief (${tag ? '390 px' : '1280 px'}): Bugito con «Generando el brief…»${tag ? '' : ' y la frase de la librería'}, y desaparece al terminar`);
    aiDelayMs = 0;
    await context.close();
  }

  assert.deepEqual(unexpectedApi, [], 'Cada petición debe tener su fixture.');
  assert.deepEqual(blockedExternal, []);
  assert.deepEqual(pageErrors, [], 'Sin errores de página.');
  const ignorable = entry => entry.text.startsWith('Warning:') || /@fontsource\//.test(entry.url);
  assert.deepEqual(consoleErrors.filter(entry => !ignorable(entry)), [], 'Sin errores de consola.');
  console.log(JSON.stringify({ passed: true, cases, count: cases.length }, null, 2));
} catch (error) {
  console.error(JSON.stringify({ output, error: String(error), writes, unexpectedApi, consoleErrors: consoleErrors.slice(0, 5), pageErrors }, null, 2));
  throw error;
} finally {
  if (browser) await browser.close();
  await server.close();
}

async function expect_text(locator, text) {
  await locator.first().waitFor({ timeout: 10000 });
  const deadline = Date.now() + 10000;
  while (!(await locator.first().innerText()).includes(text)) {
    if (Date.now() > deadline) throw new Error(`No aparece «${text}»: ${await locator.first().innerText()}`);
    await new Promise(resolve => setTimeout(resolve, 100));
  }
}
async function expect_hidden(locator) { await locator.waitFor({ state: 'hidden', timeout: 10000 }); }
