// Offline real-component/HTTP regression del «Sistema de diseño» en Bocetos (y capturas de Stitch).
// Sin servidor, dotenv, base de datos ni tráfico a proveedores. Requiere `npm run build` previo (CSS real en dist/assets).
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { chromium, expect as baseExpect } from '@playwright/test';
import { mkdir, readFile, readdir } from 'node:fs/promises';
import { resolve, join } from 'node:path';
const scratch = process.env.QA_SECURITY_SCRATCH;
const expect = baseExpect.configure({ timeout: 15000 });
assert.ok(scratch && !resolve(scratch).startsWith(resolve('.')), 'External QA_SECURITY_SCRATCH required');
await mkdir(scratch, { recursive: true });
const assets = resolve('dist/assets');
const cssFile = (await readdir(assets).catch(() => [])).find(name => /^index-.*\.css$/.test(name));
assert.ok(cssFile, 'Ejecuta `npm run build` antes: falta dist/assets/index-*.css');
const appCss = (await readFile(join(assets, cssFile), 'utf8')).replace(/@font-face\s*\{[^}]*\}/g, '');
const result = await build({ stdin: { contents: `
import React from 'react'; import {createRoot} from 'react-dom/client'; import {flushSync} from 'react-dom';
import {App,ConfigProvider} from 'antd'; import {antdTheme} from './src/theme/antdTheme';
import {ProjectWireframes} from './src/components/about/ProjectWireframes';
import {ProjectSketchWireframes} from './src/components/about/ProjectSketchWireframes';
const root=createRoot(document.getElementById('root')); let key=0;
const theme={...antdTheme,token:{...antdTheme.token,motion:false}};
const wrap=node=>flushSync(()=>root.render(<ConfigProvider theme={theme}><App>{node}</App></ConfigProvider>));
window.mountSketch=(props={})=>wrap(<ProjectSketchWireframes key={++key} projectId="project-a" projectName="Proyecto ficticio" hasBrief canGenerate {...props}/>);
window.mountStitch=(props={})=>wrap(<ProjectWireframes key={++key} projectId="project-a" hasBrief canGenerate {...props}/>);
`, resolveDir: process.cwd(), loader: 'tsx' }, alias: { '@rc-component/motion': resolve('node_modules/@rc-component/motion/es/index.js') },
  loader: { '.css': 'empty', '.woff': 'empty', '.woff2': 'empty', '.webp': 'dataurl', '.png': 'dataurl', '.jpg': 'dataurl', '.svg': 'dataurl' }, bundle: true, write: false, platform: 'browser', format: 'iife', jsx: 'automatic', logLevel: 'silent',
  define: { 'import.meta.env': JSON.stringify({ VITE_API_URL: '/__qa_api', VITE_USE_SERVICE_AUTH: 'false' }) } });
const script = result.outputFiles.find(f => f.path.endsWith('.js'))?.text || result.outputFiles[0].text;
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errors = [], unexpected = [], writes = [];
const antd = { library: 'antd', version: '5.x', customLibrary: null };
const spec = { version: 1, frame: 'desktop', screens: [{ id: 's1', title: 'Inicio', blocks: [{ type: 'heading', text: 'Hola' }, { type: 'buttons', items: [{ label: 'Entrar', primary: true }] }] }] };
let counter = 0;
const sketch = (extra = {}) => ({ id: `old-${++counter}`, createdAt: `2026-01-0${(counter % 8) + 1}T12:00:00.000Z`, spec, ...extra });
let sketches = [], stitchVersions = [], abortNext = false;
page.on('pageerror', e => errors.push(e.message));
await page.route('**/*', async route => {
  const req = route.request(), url = new URL(req.url());
  if (req.isNavigationRequest()) return route.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><div id="root"></div>' });
  if (url.origin === 'https://sketch-fixture.invalid' && url.pathname === '/__qa_api/api/ai/project/wireframe-sketches') {
    if (req.method() === 'POST') {
      const payload = req.postDataJSON(); writes.push(payload);
      if (abortNext) { abortNext = false; return route.abort(); }
      const created = { id: payload.data.requestId, createdAt: new Date(2026, 5, 1, 0, writes.length).toISOString(), spec, ...(payload.data.designSystem ? { designSystem: payload.data.designSystem } : {}) };
      sketches = [created, ...sketches];
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data: created }) });
    }
    return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data: { versions: sketches } }) });
  }
  if (url.origin === 'https://sketch-fixture.invalid' && url.pathname === '/__qa_api/api/ai/project/wireframes' && req.method() === 'GET') {
    return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data: { configured: true, versions: stitchVersions } }) });
  }
  unexpected.push(`${req.method()} ${req.url()}`); return route.abort();
});
const region = () => page.getByRole('region', { name: 'Bocetos de pantallas', exact: true });
const mount = async (props, { versions }) => { sketches = versions; await page.evaluate(p => window.mountSketch(p), props ?? {}); await expect(region()).toBeVisible(); await expect(region().getByRole('button', { name: /Cargando|^$/ })).toHaveCount(0); };
const toggle = () => region().getByRole('button', { name: /Sistema de diseño/ });
const openFields = async () => { if ((await toggle().getAttribute('aria-expanded')) !== 'true') await toggle().click(); await expect(region().getByRole('combobox', { name: 'Librería de diseño' })).toBeVisible(); };
const choose = async name => { await region().getByRole('combobox', { name: 'Librería de diseño' }).click(); await page.locator('.ant-select-item-option-content').filter({ hasText: new RegExp(`^${name.replace(/[()]/g, '\\$&')}$`) }).click(); };
const tagIn = (scope, text) => scope.locator('.ant-tag').filter({ hasText: text });
const shot = name => page.screenshot({ path: join(scratch, name), fullPage: true, animations: 'disabled' });
const noOverflow = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
const regenerate = async () => { await region().getByRole('button', { name: /Regenerar bocetos/ }).click(); await page.getByRole('button', { name: 'Regenerar', exact: true }).click(); };
const wait = n => expect.poll(() => writes.length).toBe(n);
const downloadText = async () => { const [download] = await Promise.all([page.waitForEvent('download'), region().getByRole('button', { name: 'Descargar todo (SVG)' }).first().click()]); return readFile(await download.path(), 'utf8'); };
try {
  await page.goto('https://sketch-fixture.invalid/'); await page.addScriptTag({ content: script }); await page.addStyleTag({ content: appCss });

  // 1) Sin historial: generar sin librería omite la clave.
  await mount({}, { versions: [] });
  await expect(toggle()).toContainText('Sin librería');
  await expect(region().getByRole('combobox', { name: 'Librería de diseño' })).toHaveCount(0);
  await shot('ds-bocetos-cerrado.png');
  await region().getByRole('button', { name: /Generar bocetos/ }).click(); await wait(1);
  assert.deepEqual(Object.keys(writes[0].data).sort(), ['projectId', 'requestId']);
  await expect(region().getByText('1 pantalla', { exact: false })).toBeVisible();

  // 2) Ant Design 5.x: petición exacta y etiqueta en la cabecera.
  await mount({}, { versions: [] });
  await openFields(); await choose('Ant Design');
  await region().getByLabel('Versión (opcional)').fill('5.x');
  await shot('ds-bocetos-abierto.png');
  await region().getByRole('button', { name: /Generar bocetos/ }).click(); await wait(2);
  assert.deepEqual(writes[1].data, { projectId: 'project-a', requestId: writes[1].data.requestId, designSystem: antd });
  await expect(tagIn(region().locator('ol').locator('..'), 'Ant Design 5.x').first()).toBeVisible();
  await expect(tagIn(region(), 'Ant Design 5.x')).toHaveCount(1);
  await expect(region().getByLabel('Versión (opcional)')).toHaveValue('5.x', { timeout: 15000 });

  // 3) Regenerar con versión previa con librería: se recupera y se reenvía; cambiar de librería limpia todo.
  await mount({}, { versions: [sketch({ designSystem: antd })] });
  await expect(toggle()).toContainText('Ant Design 5.x');
  await openFields();
  await expect(region().getByLabel('Versión (opcional)')).toHaveValue('5.x');
  await regenerate(); await wait(3);
  assert.deepEqual(writes[2].data.designSystem, antd);
  await mount({}, { versions: [sketch({ designSystem: antd })] }); await openFields();
  await choose('Material UI (MUI)');
  await expect(region().getByLabel('Versión (opcional)')).toHaveValue('');
  await choose('Otra'); await region().getByLabel('Nombre de la librería').fill('Kit'); await region().getByLabel('Versión (opcional)').fill('9');
  await choose('Chakra UI'); await expect(region().getByLabel('Versión (opcional)')).toHaveValue('');
  await choose('Otra'); await expect(region().getByLabel('Nombre de la librería')).toHaveValue('');

  // 4) «Sin librería» omite la clave.
  await mount({}, { versions: [sketch({ designSystem: antd })] }); await openFields(); await choose('Sin librería');
  await expect(region().getByLabel('Versión (opcional)')).toHaveCount(0);
  await regenerate(); await wait(4);
  assert.equal('designSystem' in writes[3].data, false);

  // 5) «Otra» sin nombre con historial: sin Popconfirm ni petición; el error se ve aunque se pliegue.
  await mount({}, { versions: [sketch()] }); await openFields(); await choose('Otra');
  // Zonas táctiles: Select y Input miden al menos 44 px y el texto del Select queda centrado en vertical.
  const boxHeight = locator => locator.evaluate(el => el.getBoundingClientRect().height);
  const selectRoot = region().locator('.ant-select').first();
  assert.ok(await boxHeight(selectRoot) >= 44, 'Select >= 44 px');
  assert.ok(await boxHeight(region().getByLabel('Nombre de la librería')) >= 44, 'Input del nombre >= 44 px');
  assert.ok(await boxHeight(region().getByLabel('Versión (opcional)')) >= 44, 'Input de versión >= 44 px');
  // El texto del valor es un nodo de texto dentro de .ant-select-content: se mide con un Range.
  const { selectMid, textMid } = await selectRoot.evaluate(root => {
    const range = document.createRange(); range.selectNodeContents(root.querySelector('.ant-select-content'));
    const text = [...range.getClientRects()].find(rect => rect.width > 0 && rect.height > 0), box = root.getBoundingClientRect();
    return { selectMid: box.top + box.height / 2, textMid: text.top + text.height / 2 };
  });
  assert.ok(Math.abs(selectMid - textMid) <= 1.5, 'Texto del Select centrado en vertical');
  await region().getByRole('button', { name: /Regenerar bocetos/ }).click();
  await expect(region().getByText('Escribe el nombre de la librería.', { exact: true })).toBeVisible();
  await expect(page.getByText('Se creará una versión nueva y contará como un uso de IA.')).toHaveCount(0);
  assert.equal(writes.length, 4);
  // Estilo calculado: separación inferior de 16 px y borde de error visible pese al !important global de index.css.
  assert.equal(await region().locator('.ant-collapse').first().evaluate(el=>getComputedStyle(el).marginBottom),'16px');
  assert.equal(await region().getByLabel('Nombre de la librería').evaluate(el=>getComputedStyle(el).borderTopColor),'rgb(226, 90, 95)');
  await shot('ds-bocetos-error.png');
  await toggle().click();
  await region().getByRole('button', { name: /Regenerar bocetos/ }).click();
  await expect(toggle()).toHaveAttribute('aria-expanded', 'true');
  await expect(region().getByText('Escribe el nombre de la librería.', { exact: true })).toBeVisible();
  await expect(page.getByText('Se creará una versión nueva y contará como un uso de IA.')).toHaveCount(0);
  assert.equal(writes.length, 4);
  await region().getByLabel('Nombre de la librería').fill('Kit');
  await expect(toggle()).toHaveAttribute('aria-expanded', 'true');

  // 6) Fallo sin respuesta: campos deshabilitados y reintento idéntico.
  await mount({}, { versions: [] }); await openFields(); await choose('Ant Design'); await region().getByLabel('Versión (opcional)').fill('5.x');
  abortNext = true;
  await region().getByRole('button', { name: /Generar bocetos/ }).click(); await wait(5);
  await expect(page.getByText('No recibimos respuesta del servidor', { exact: false })).toBeVisible();
  await expect(region().getByRole('combobox', { name: 'Librería de diseño' })).toBeDisabled();
  await expect(region().getByLabel('Versión (opcional)')).toBeDisabled();
  await expect(region().getByLabel('Versión (opcional)')).toHaveValue('5.x');
  await region().getByRole('button', { name: 'Reintentar', exact: true }).click(); await wait(6);
  assert.equal(writes[5].data.requestId, writes[4].data.requestId, 'El reintento repite el requestId');
  assert.deepEqual(writes[5].data.designSystem, writes[4].data.designSystem);
  assert.deepEqual(writes[5].data.designSystem, antd);
  await expect(region().getByLabel('Versión (opcional)')).toBeEnabled();
  await expect(region().getByRole('combobox', { name: 'Librería de diseño' })).toBeEnabled();

  // 7) Versión antigua sin designSystem: sin etiqueta y con exportaciones; descarga SVG igual con y sin designSystem.
  await mount({}, { versions: [sketch({ designSystem: antd }), sketch()] });
  await expect(tagIn(region(), 'Ant Design 5.x')).toHaveCount(1);
  await region().getByText('Versiones anteriores (1)', { exact: false }).click();
  const older = region().locator('.ant-collapse-item').filter({ hasText: /^\s*\d/ }).last();
  await region().locator('.ant-collapse .ant-collapse .ant-collapse-header').first().click();
  await expect(region().getByRole('button', { name: 'Copiar para Figma' })).toHaveCount(2);
  await expect(region().getByRole('button', { name: 'Copiar con Auto Layout' })).toHaveCount(2);
  await expect(region().getByRole('button', { name: 'Descargar todo (SVG)' })).toHaveCount(2);
  await expect(tagIn(region().locator('.ant-collapse .ant-collapse .ant-collapse-panel, .ant-collapse .ant-collapse .ant-collapse-content'), /Ant Design/)).toHaveCount(0);
  await expect(tagIn(region().locator('.ant-collapse .ant-collapse .ant-collapse-header'), /Ant Design/)).toHaveCount(0);
  await mount({}, { versions: [sketch({ designSystem: antd })] }); const withDs = await downloadText();
  await mount({}, { versions: [sketch()] }); const withoutDs = await downloadText();
  assert.match(withDs, /<svg/); assert.equal(withDs, withoutDs, 'El SVG exportado no depende del designSystem');

  // 7b) «Copiar con Auto Layout»: copia el JSON del plugin y los avisos de una copia sustituyen a los de la otra.
  await mount({}, { versions: [sketch()] });
  await page.evaluate(() => {
    window.__clip = null; window.__clipFail = false;
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async text => { if (window.__clipFail) throw new Error('denegado'); window.__clip = text; } } });
  });
  const layoutButton = region().getByRole('button', { name: 'Copiar con Auto Layout' }), svgButton = region().getByRole('button', { name: 'Copiar para Figma' });
  const layoutOk = region().getByRole('status').filter({ hasText: 'abre el plugin «QA Tracker · Bocetos» y pega con Ctrl+V.' });
  const svgOk = region().getByRole('status').filter({ hasText: 'Abre tu archivo de Figma y pulsa Ctrl+V' });
  // Nota del plugin: siempre visible, una sola, debajo de la fila de botones y enlazada con aria-describedby.
  const pluginNote = region().getByText('«Copiar con Auto Layout» requiere el plugin «QA Tracker · Bocetos» en Figma de escritorio.', { exact: true });
  const noteChecks = async () => {
    await expect(pluginNote).toHaveCount(1); await expect(pluginNote).toBeVisible();
    const noteId = await layoutButton.getAttribute('aria-describedby');
    assert.ok(noteId, 'El botón tiene aria-describedby');
    assert.equal(await pluginNote.getAttribute('id'), noteId, 'aria-describedby apunta a la nota');
    assert.equal(await page.locator(`[id="${noteId}"]`).count(), 1, 'id único');
    const [row, note] = await Promise.all([layoutButton.evaluate(el => el.parentElement.getBoundingClientRect().toJSON()), pluginNote.evaluate(el => el.getBoundingClientRect().toJSON())]);
    assert.ok(note.top >= row.bottom - 1, 'La nota queda debajo de la fila de botones');
    assert.equal(await noOverflow(), true, 'Nota sin desbordamiento horizontal');
  };
  await noteChecks();
  await page.screenshot({ path: join(scratch, 'nota-plugin-escritorio.png'), animations: 'disabled', clip: await layoutButton.evaluate(el => { const r = el.parentElement.parentElement.getBoundingClientRect(); return { x: 0, y: Math.max(0, r.top - 8), width: innerWidth, height: r.height + 140 }; }) });
  await page.setViewportSize({ width: 390, height: 844 });
  await noteChecks();
  await page.screenshot({ path: join(scratch, 'nota-plugin-movil.png'), animations: 'disabled', clip: await layoutButton.evaluate(el => { const r = el.parentElement.parentElement.getBoundingClientRect(); return { x: 0, y: Math.max(0, r.top - 8), width: innerWidth, height: Math.min(r.height + 140, 400) }; }) });
  await page.setViewportSize({ width: 1280, height: 900 });
  await layoutButton.click(); await expect(layoutOk).toHaveCount(1); await expect(svgOk).toHaveCount(0);
  const copied = JSON.parse(await page.evaluate(() => window.__clip));
  assert.equal(copied.kind, 'qa-tracker/figma-wireframes'); assert.equal(copied.version, 1); assert.equal(copied.project, 'Proyecto ficticio');
  assert.deepEqual(copied.screens.map(screen => [screen.name, screen.width, screen.height]), [['Pantalla: Inicio', 1280, 'hug']]);
  assert.ok(JSON.stringify(copied).includes('Botón: Entrar'));
  await svgButton.click(); await expect(svgOk).toHaveCount(1); await expect(layoutOk).toHaveCount(0);
  assert.match(await page.evaluate(() => window.__clip), /^<svg/, 'Copiar para Figma sigue copiando el SVG');
  await page.evaluate(() => { window.__clipFail = true; });
  await layoutButton.click();
  const failure = region().getByRole('alert').filter({ hasText: 'Copiar con Auto Layout' });
  await expect(failure).toHaveCount(1); await expect(svgOk).toHaveCount(0); await expect(layoutOk).toHaveCount(0);
  assert.equal(/arrastr|SVG/.test(await failure.innerText()), false, 'El aviso de fallo no sugiere arrastrar nada');
  await svgButton.click();
  await expect(region().getByRole('alert').filter({ hasText: 'arrastra el archivo a Figma' })).toHaveCount(1); await expect(failure).toHaveCount(0);

  // 8) Sin canGenerate: sin sección, con etiqueta.
  await mount({ canGenerate: false }, { versions: [sketch({ designSystem: antd })] });
  await expect(region().getByText('Sistema de diseño', { exact: false })).toHaveCount(0);
  await expect(tagIn(region(), 'Ant Design 5.x')).toHaveCount(1);

  // 9) 390 px con nombre personalizado de 60 caracteres sin espacios.
  const longName = 'A'.repeat(60);
  await page.setViewportSize({ width: 390, height: 844 });
  await mount({}, { versions: [sketch({ designSystem: { library: 'custom', version: null, customLibrary: longName } })] });
  assert.equal(await noOverflow(), true, 'Etiqueta larga sin desbordamiento (cerrado)');
  await openFields(); await expect(region().getByLabel('Nombre de la librería')).toHaveValue(longName);
  assert.equal(await noOverflow(), true, 'Campos con nombre largo sin desbordamiento (abierto)');
  await shot('ds-bocetos-movil.png');
  await page.setViewportSize({ width: 1280, height: 900 });

  // 10) Capturas del modal de Stitch.
  stitchVersions = [{ id: 'v1', status: 'completed', createdAt: '2026-01-01T12:00:00Z', designSystem: antd, screens: [{ id: 'a', title: 'Inicio' }] }];
  for (const [width, name] of [[1280, 'ds-stitch-modal.png'], [390, 'ds-stitch-modal-movil.png']]) {
    await page.setViewportSize({ width, height: width > 500 ? 900 : 844 });
    await page.evaluate(() => window.mountStitch());
    const update = page.getByRole('button', { name: 'Actualizar diseño', exact: true }); await expect(update).toBeEnabled(); await update.click();
    const dialog = page.getByRole('dialog'); await expect(dialog.getByText('Ant Design 5.x', { exact: true })).toBeVisible();
    await dialog.getByRole('button', { name: /Sistema de diseño/ }).click();
    await expect(dialog.getByLabel('Versión (opcional)')).toHaveValue('5.x');
    assert.equal(await noOverflow(), true);
    await shot(name);
    await page.getByRole('button', { name: 'Cancelar', exact: true }).click(); await expect(page.getByRole('dialog')).not.toBeVisible();
  }
  assert.deepEqual(errors, []); assert.deepEqual(unexpected, []);
  console.log(JSON.stringify({ passed: true, writes: writes.length, pageErrors: errors, unexpectedRequests: unexpected }));
} catch (error) { console.log(JSON.stringify({ writes, errors, unexpected, body: await page.locator('body').innerText().catch(() => '') }).slice(0, 4000)); throw error; } finally { await browser.close(); }
