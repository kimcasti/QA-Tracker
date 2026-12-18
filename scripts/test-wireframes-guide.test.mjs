// Guía paso a paso de «IA y wireframes» en un navegador real. Servidor Vite local en loopback,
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
const output = fs.mkdtempSync(path.join(scratch, 'wireframes-guide-'));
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
      if (method !== 'GET') { writes.push({ method, path: apiPath }); }
      if (apiPath === `/api/projects/${projectDocumentId}` && method === 'GET') return reply({ data: rawProject });
      if (apiPath === '/api/me/project-contexts') return reply({ projects: [rawProject] });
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
  const url = ai => `${origin}/__qa_local?view=about&tab=ia&ai=${ai ? 1 : 0}`;
  const open = async (page, ai) => {
    await page.goto(url(ai), { waitUntil: 'networkidle', timeout: 120000 });
    await page.getByText('Insights con IA y brief de wireframe', { exact: true }).first().waitFor({ timeout: 45000 });
  };
  const tour = page => page.locator('.ant-tour:not(.ant-tour-hidden)').first();
  const noOverflow = page => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  // La máscara oscura debe cubrir todo el viewport (en los pasos sin objetivo no hay hueco).
  const maskCoversViewport = page => page.evaluate(() => {
    const mask = document.querySelector('.ant-tour-mask');
    if (!mask) return { ok: false, reason: 'sin máscara' };
    const box = mask.getBoundingClientRect();
    return { ok: box.left <= 0 && box.top <= 0 && box.width >= innerWidth && box.height >= innerHeight, box: [box.left, box.top, box.width, box.height], viewport: [innerWidth, innerHeight] };
  });
  const storedSections = page => page.evaluate(() => localStorage.getItem('qa-tracker:about-ia-sections'));
  const seen = page => page.evaluate(() => localStorage.getItem('qa-tracker:guia-wireframes:v1'));
  // Rectángulo del hueco del Tour (el resaltado) frente al del elemento al que debe apuntar.
  const highlightMatches = (page, target) => page.evaluate(selector => {
    const element = document.querySelector(`[data-tour="${selector}"]`);
    const hole = document.querySelector('.ant-tour-mask rect[fill="black"]');
    if (!element || !hole) return { ok: false, reason: element ? 'sin hueco' : 'sin elemento' };
    const a = element.getBoundingClientRect();
    const b = { left: +hole.getAttribute('x'), top: +hole.getAttribute('y'), width: +hole.getAttribute('width'), height: +hole.getAttribute('height') };
    // El hueco lleva 6 px de margen por lado.
    const near = (x, y) => Math.abs(x - y) <= 14;
    return { ok: near(a.left, b.left) && near(a.top, b.top) && near(a.width, b.width) && near(a.height, b.height),
      element: [a.left, a.top, a.width, a.height], hole: [b.left, b.top, b.width, b.height] };
  }, target);

  // 1) Primera vez: invitación; «Ahora no» la oculta y no vuelve tras recargar.
  {
    const { context, page } = await newPage({ width: 1280, height: 1000 });
    await open(page, true);
    const invitation = page.getByRole('region', { name: 'Invitación a la guía paso a paso' });
    await invitation.waitFor();
    assert.match(await invitation.innerText(), /¿Primera vez por aquí\? Te enseño en qué orden usar esta sección\./);
    assert.equal(await page.getByRole('button', { name: 'Guía paso a paso' }).count(), 0);
    assert.equal(await tour(page).count(), 0, 'La guía nunca se abre sola.');
    await shot(page, 'guia-invitacion.png');
    cases.push('Invitación visible la primera vez, sin abrir la guía');
    await invitation.getByRole('button', { name: 'Ahora no' }).click();
    await invitation.waitFor({ state: 'detached' });
    assert.equal(await seen(page), '1');
    await page.reload({ waitUntil: 'networkidle' });
    await page.getByText('Insights con IA y brief de wireframe', { exact: true }).first().waitFor();
    assert.equal(await page.getByRole('region', { name: 'Invitación a la guía paso a paso' }).count(), 0);
    const reopen = page.getByRole('button', { name: 'Guía paso a paso' });
    assert.equal(await reopen.count(), 1);
    assert.equal(await tour(page).count(), 0);
    cases.push('«Ahora no» la marca como vista y tras recargar queda solo el botón «Guía paso a paso»');
    // El botón reabre la guía incluso estando vista.
    await reopen.click();
    await tour(page).waitFor();
    await page.keyboard.press('Escape');
    await tour(page).waitFor({ state: 'hidden' });
    cases.push('Esc cierra la guía');
    await context.close();
  }

  // 2) Recorrido completo con IA: cada paso apunta a su elemento; secciones plegadas se despliegan sin persistir.
  {
    const { context, page } = await newPage({ width: 1280, height: 1000 });
    await open(page, true);
    const sketchToggle = page.getByRole('button', { name: /Bocetos de pantallas/ });
    assert.equal(await sketchToggle.getAttribute('aria-expanded'), 'false');
    assert.equal(await page.locator('[data-tour="sketch-export"]:visible').count(), 0, 'Antes de la guía el export está plegado.');
    await page.getByRole('button', { name: 'Empezar guía' }).click();
    await tour(page).waitFor();
    const expected = [
      { title: 'Te enseño el camino', target: null },
      { title: 'Antes de empezar: completa el contexto', target: 'about-context' },
      { title: 'Primero, el análisis (opcional)', target: 'ai-analysis' },
      { title: 'Ahora, el brief', target: 'ai-brief' },
      { title: 'Librería de diseño (opcional)', target: 'sketch-design-system' },
      { title: 'Genera los bocetos', target: 'sketch-generate' },
      { title: 'Añade pantallas', target: 'sketch-expand' },
      { title: 'Llévalos a Figma', target: 'sketch-export' },
      { title: 'Alternativa con imágenes', target: 'stitch-generate' },
      { title: '¡Listo!', target: null },
    ];
    assert.equal(await seen(page), '1', 'Empezar la guía la marca como vista.');
    assert.equal(await storedSections(page), null, 'Desplegar para la guía no debe persistirse.');
    for (const [index, step] of expected.entries()) {
      await expect_title(page, tour(page), step.title);
      assert.match(await tour(page).innerText(), new RegExp(`${index + 1} de ${expected.length}`));
      if (step.target) {
        await page.waitForTimeout(150);
        const match = await highlightMatches(page, step.target);
        assert.ok(match.ok, `El paso «${step.title}» debe resaltar [data-tour=${step.target}]: ${JSON.stringify(match)}`);
      }
      if (index === 1) assert.match(await tour(page).innerText(), /la librería de diseño/, 'El paso de contexto menciona la librería');
      if (step.target === 'sketch-design-system') assert.match(await tour(page).innerText(), /Contexto del proyecto/, 'El paso de librería remite al Contexto');
      if (index === 1) await shot(page, 'guia-contexto.png');
      if (index === 2) await shot(page, 'guia-analisis.png');
      if (index === 3) await shot(page, 'guia-brief.png');
      if (index === 3) await shot(page, 'guia-paso-brief.png');
      if (index === 7) await shot(page, 'guia-paso-exportar.png');
      if (index === 7) await shot(page, 'guia-grande-figma.png');
      if (index === 0) await shot(page, 'guia-grande-bienvenida.png');
      if (index === expected.length - 1) await shot(page, 'guia-grande-cierre.png');
      if (!step.target) {
        const cover = await maskCoversViewport(page);
        assert.ok(cover.ok, `La máscara cubre todo el viewport en «${step.title}»: ${JSON.stringify(cover)}`);
        const box = await tour(page).boundingBox();
        assert.ok(box && box.width > 640 && box.width <= 721, `Paso centrado de unos 720 px: ${JSON.stringify(box)}`);
      } else {
        const box = await tour(page).boundingBox();
        assert.ok(box && box.width > 560 && box.width <= 601, `Paso anclado de unos 600 px: ${JSON.stringify(box)}`);
      }
      if (index === 0) {
        const text = await tour(page).innerText();
        assert.ok(!text.includes('para generar necesitas un rol'));
        assert.ok(await tour(page).getByRole('button', { name: 'Anterior' }).count() === 0);
        await page.locator('[data-tour="ai-brief"]').first().waitFor({ state: 'visible' });
        assert.equal(await sketchToggle.getAttribute('aria-expanded'), 'true');
        assert.equal(await storedSections(page), null);
      }
      if (index < expected.length - 1) {
        const next = tour(page).getByRole('button', { name: 'Siguiente' });
        assert.equal(await next.count(), 1);
        await next.click();
      }
    }
    assert.equal(await tour(page).getByRole('button', { name: 'Terminar' }).count(), 1);
    assert.equal(await tour(page).getByRole('button', { name: 'Anterior' }).count(), 1);
    await tour(page).getByRole('button', { name: 'Terminar' }).click();
    await tour(page).waitFor({ state: 'hidden' });
    assert.equal(await sketchToggle.getAttribute('aria-expanded'), 'false', 'Al terminar vuelven a plegarse las secciones.');
    assert.equal(await storedSections(page), null, 'Ni durante ni después de la guía se guarda el estado de las secciones.');
    cases.push('Recorrido completo (10 pasos) con cada paso resaltando su elemento y contador N de M');
    cases.push('Las secciones plegadas se despliegan solo en memoria y no se persisten');
    // Anterior vuelve atrás y la X cierra.
    await page.getByRole('button', { name: 'Guía paso a paso' }).click();
    await tour(page).waitFor();
    await tour(page).getByRole('button', { name: 'Siguiente' }).click();
    await tour(page).getByRole('button', { name: 'Anterior' }).click();
    await expect_title(page, tour(page), 'Te enseño el camino');
    await tour(page).locator('.ant-tour-close').click();
    await tour(page).waitFor({ state: 'hidden' });
    cases.push('«Anterior» y la X funcionan');
    await context.close();
  }

  // 3) Sin IA: se omiten los pasos sin objetivo y la bienvenida avisa de los permisos.
  {
    const { context, page } = await newPage({ width: 1280, height: 1000 });
    await open(page, false);
    await page.getByRole('button', { name: 'Empezar guía' }).click();
    await tour(page).waitFor();
    const welcome = await tour(page).innerText();
    assert.match(welcome, /Puedes ver y descargar lo generado; para generar necesitas un rol con permisos y un plan con IA\./);
    const titles = [];
    for (let guard = 0; guard < 10; guard++) {
      titles.push((await tour(page).locator('.ant-tour-title').innerText()).trim());
      const next = tour(page).getByRole('button', { name: 'Siguiente' });
      if (!(await next.count())) break;
      await next.click();
    }
    assert.deepEqual(titles, ['Te enseño el camino', 'Llévalos a Figma', '¡Listo!'],
      `Sin IA solo quedan los pasos con objetivo presente: ${titles.join(' | ')}`);
    await shot(page, 'guia-sin-ia.png');
    await tour(page).getByRole('button', { name: 'Terminar' }).click();
    cases.push('Sin IA: se saltan los pasos sin objetivo y la bienvenida añade el aviso de permisos/plan');
    await context.close();
  }

  // 3b) El trozo diferido de los bocetos tarda en llegar: el paso «Llévalos a Figma» debe aparecer igualmente.
  for (const ai of [true, false]) {
    const { context, page } = await newPage({ width: 1280, height: 1000 });
    let delayed = 0;
    await page.route(/ProjectSketchWireframes/, async route => {
      delayed++;
      await new Promise(resolve => setTimeout(resolve, 600));
      await route.continue();
    });
    await page.goto(url(ai), { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page.getByRole('button', { name: /Empezar guía|Guía paso a paso/ }).first().waitFor({ timeout: 45000 });
    await page.getByRole('button', { name: 'Empezar guía' }).click();
    await tour(page).waitFor({ timeout: 10000 });
    const titles = [];
    for (let guard = 0; guard < 10; guard++) {
      titles.push((await tour(page).locator('.ant-tour-title').innerText()).trim());
      const next = tour(page).getByRole('button', { name: 'Siguiente' });
      if (!(await next.count())) break;
      await next.click();
    }
    assert.ok(titles.includes('Llévalos a Figma'), `Con el trozo diferido lento (${ai ? 'con' : 'sin'} IA) aparece «Llévalos a Figma»: ${titles.join(' | ')} (peticiones retrasadas: ${delayed})`);
    await page.keyboard.press('Escape');
    cases.push(`Trozo diferido lento (600 ms), ${ai ? 'con' : 'sin'} IA: el paso «Llévalos a Figma» aparece (${delayed} petición/es retrasada/s)`);
    await context.close();
  }

  // 4) Móvil 390 px: sin desbordamiento, con la guía abierta y movimiento normal.
  {
    const { context, page } = await newPage({ width: 390, height: 800 }, { reducedMotion: 'no-preference' });
    await open(page, true);
    assert.ok(await noOverflow(page), 'Invitación en 390 px sin scroll horizontal');
    await shot(page, 'guia-invitacion-movil.png');
    await page.getByRole('button', { name: 'Empezar guía' }).click();
    await tour(page).waitFor();
    for (let step = 0; step < 10; step++) {
      await page.waitForTimeout(250);
      assert.ok(await noOverflow(page), `Paso ${step + 1} en 390 px sin scroll horizontal`);
      const box = await tour(page).boundingBox();
      assert.ok(box && box.x >= -1 && box.x + box.width <= 391, `El Tour cabe en 390 px (paso ${step + 1}): ${JSON.stringify(box)}`);
      if (step === 7) await shot(page, 'guia-movil.png');
      if (step === 0 || step === 9) {
        const cover = await maskCoversViewport(page);
        assert.ok(cover.ok, `390 px: la máscara cubre todo el viewport (paso ${step + 1}): ${JSON.stringify(cover)}`);
      }
      if (step === 0) await shot(page, 'guia-grande-movil-bienvenida.png');
      if (step === 1) await shot(page, 'guia-contexto-movil.png');
      if (step === 7) await shot(page, 'guia-grande-movil.png');
      const next = tour(page).getByRole('button', { name: 'Siguiente' });
      if (!(await next.count())) break;
      await next.click();
    }
    await page.keyboard.press('Escape');
    cases.push('390 px: invitación y guía sin desbordamiento');
    await context.close();
  }

  // 5) La figura sola.
  {
    const { context, page } = await newPage({ width: 600, height: 500 });
    await open(page, true);
    const figure = page.getByRole('region', { name: 'Invitación a la guía paso a paso' }).locator('img').first();
    await figure.waitFor();
    await page.evaluate(() => document.querySelector('section[aria-label="Invitación a la guía paso a paso"] img').scrollIntoView());
    const bytes = await page.evaluate(async () => {
      const src = document.querySelector('section[aria-label="Invitación a la guía paso a paso"] img').src;
      const canvas = document.createElement('canvas'); canvas.width = 219 * 2; canvas.height = 320 * 2;
      const image = new Image(); image.src = src; await image.decode();
      const ctx = canvas.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height); return canvas.toDataURL('image/png');
    });
    fs.writeFileSync(path.join(scratch, 'bugito-disenador.png'), Buffer.from(bytes.split(',')[1], 'base64'));
    await context.close();
  }

  assert.deepEqual(writes, [], 'La guía no escribe en la API.');
  assert.deepEqual(unexpectedApi, [], 'Cada petición debe tener su fixture.');
  assert.deepEqual(blockedExternal, []);
  assert.deepEqual(pageErrors, [], 'Sin errores de página.');
  // Las fuentes @fontsource quedan fuera de la raíz permitida del servidor Vite aislado (403): no es de la guía.
  const ignorable = entry => entry.text.startsWith('Warning:') || /@fontsource\//.test(entry.url);
  assert.deepEqual(consoleErrors.filter(entry => !ignorable(entry)), [], 'Sin errores de consola.');
  console.log(JSON.stringify({ passed: true, cases, count: cases.length, warnings: consoleErrors.filter(ignorable).map(e => e.text.slice(0, 160)) }, null, 2));
} catch (error) {
  console.error(JSON.stringify({ output, error: String(error), unexpectedApi, consoleErrors: consoleErrors.slice(0, 5), pageErrors }, null, 2));
  throw error;
} finally {
  if (browser) await browser.close();
  await server.close();
}

async function expect_title(page, scope, title) {
  await scope.locator('.ant-tour-title', { hasText: title }).first().waitFor({ timeout: 10000 });
}
