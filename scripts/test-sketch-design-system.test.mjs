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
// i18next: `import.meta.glob` solo existe en Vite, así que aquí se cargan a mano los textos en español (como hace la app) y se activa ese idioma.
const localesDir = resolve('src/i18n/locales/es');
const esMessages = {};
for (const file of (await readdir(localesDir)).filter(name => name.endsWith('.json')).sort()) Object.assign(esMessages, JSON.parse(await readFile(join(localesDir, file), 'utf8')));
const result = await build({ stdin: { contents: `
import i18n from './src/i18n/i18n';
i18n.addResourceBundle('es', 'translation', __QA_ES_MESSAGES__, true, true); i18n.changeLanguage('es');
import React from 'react'; import {createRoot} from 'react-dom/client'; import {flushSync} from 'react-dom';
import {App,ConfigProvider} from 'antd'; import {antdTheme} from './src/theme/antdTheme';
import {ProjectSketchWireframes} from './src/components/about/ProjectSketchWireframes';
const root=createRoot(document.getElementById('root')); let key=0;
const theme={...antdTheme,token:{...antdTheme.token,motion:false}};
const wrap=node=>flushSync(()=>root.render(<ConfigProvider theme={theme}><App>{node}</App></ConfigProvider>));
const sketchProps=({withChange,...props})=>({projectId:'project-a',projectName:'Proyecto ficticio',hasBrief:true,canGenerate:true,onChangeDesignSystem:withChange?()=>{window.__changed=(window.__changed||0)+1;}:undefined,...props});
window.mountSketch=(props={})=>wrap(<ProjectSketchWireframes key={++key} {...sketchProps(props)}/>);
window.updateSketch=(props={})=>wrap(<ProjectSketchWireframes key={key} {...sketchProps(props)}/>);
`, resolveDir: process.cwd(), loader: 'tsx' }, alias: { '@rc-component/motion': resolve('node_modules/@rc-component/motion/es/index.js') },
  loader: { '.css': 'empty', '.woff': 'empty', '.woff2': 'empty', '.webp': 'dataurl', '.png': 'dataurl', '.jpg': 'dataurl', '.svg': 'dataurl' }, bundle: true, write: false, platform: 'browser', format: 'iife', jsx: 'automatic', logLevel: 'silent',
  define: { 'import.meta.env': JSON.stringify({ VITE_API_URL: '/__qa_api', VITE_USE_SERVICE_AUTH: 'false' }), __QA_ES_MESSAGES__: JSON.stringify(esMessages) } });
const script = result.outputFiles.find(f => f.path.endsWith('.js'))?.text || result.outputFiles[0].text;
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errors = [], unexpected = [], writes = [];
const antd = { library: 'antd', version: '5.x', customLibrary: null };
const spec = { version: 1, frame: 'desktop', screens: [{ id: 's1', title: 'Inicio', blocks: [{ type: 'heading', text: 'Hola' }, { type: 'buttons', items: [{ label: 'Entrar', primary: true }] }] }] };
let counter = 0;
// Ampliación: sin la clave el servidor hereda la librería de la versión fuente.
const inheritedDs = (source, data) => data.designSystem !== undefined ? data.designSystem : source.designSystem;
const sketch = (extra = {}) => ({ id: `old-${++counter}`, createdAt: `2026-01-0${(counter % 8) + 1}T12:00:00.000Z`, spec, ...extra });
let sketches = [], projectDs = null, abortNext = false, expandFail = '', postDelay = 0;
page.on('pageerror', e => errors.push(e.message));
await page.route('**/*', async route => {
  const req = route.request(), url = new URL(req.url());
  if (req.isNavigationRequest()) return route.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><div id="root"></div>' });
  if (url.origin === 'https://sketch-fixture.invalid' && url.pathname === '/__qa_api/api/ai/project/wireframe-sketches') {
    if (req.method() === 'POST') {
      const payload = req.postDataJSON(); writes.push(payload);
      if (postDelay) await new Promise(resolve => setTimeout(resolve, postDelay));
      if (abortNext) { abortNext = false; return route.abort(); }
      if (payload.data.sourceVersionId) {
        // Ampliación simulada: copia la fuente y añade una pantalla; o responde 400 si se pide fallar.
        if (expandFail) return route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ error: { status: 400, name: 'BadRequestError', message: expandFail } }) });
        const source = sketches.find(item => item.id === payload.data.sourceVersionId);
        if (!source) return route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ error: { status: 404, message: 'No existe la versión.' } }) });
        const added = [{ id: `n${writes.length}`, title: 'Pantalla añadida', blocks: [{ type: 'heading', text: 'Nueva' }] }];
        const expanded = { id: payload.data.requestId, createdAt: new Date(2026, 5, 1, 0, writes.length).toISOString(), spec: { version: 1, frame: 'desktop', screens: [...source.spec.screens, ...added], expansion: { sourceVersionId: source.id, request: payload.data.request, addedScreens: added.length } }, ...(inheritedDs(source, payload.data) ? { designSystem: inheritedDs(source, payload.data) } : {}) };
        sketches = [expanded, ...sketches];
        return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data: expanded }) });
      }
      const created = { id: payload.data.requestId, createdAt: new Date(2026, 5, 1, 0, writes.length).toISOString(), spec, ...((payload.data.designSystem ?? projectDs) ? { designSystem: payload.data.designSystem ?? projectDs } : {}) };
      sketches = [created, ...sketches];
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data: created }) });
    }
    return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data: { versions: sketches } }) });
  }
  unexpected.push(`${req.method()} ${req.url()}`); return route.abort();
});
const region = () => page.getByRole('region', { name: 'Bocetos de pantallas', exact: true });
const mount = async (props, { versions }) => { sketches = versions; projectDs = props?.designSystem ?? null; await page.evaluate(p => window.mountSketch(p), props ?? {}); await expect(region()).toBeVisible(); await expect(region().getByRole('button', { name: /Cargando|^$/ })).toHaveCount(0); };
const line = () => region().locator('[data-tour="sketch-design-system"]');
const mismatch = () => region().getByTestId('sketch-design-system-mismatch');
const tagIn = (scope, text) => scope.locator('.ant-tag').filter({ hasText: text });
const shot = name => page.screenshot({ path: join(scratch, name), fullPage: true, animations: 'disabled' });
const noOverflow = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
const boxHeight = locator => locator.evaluate(el => el.getBoundingClientRect().height);
const regenerate = async () => { await region().getByRole('button', { name: /Regenerar bocetos/ }).first().click(); await page.getByRole('button', { name: 'Regenerar', exact: true }).click(); };
const wait = n => expect.poll(() => writes.length).toBe(n);
// Menú «Exportar»: «Descargar todo (SVG)», «Copiar para Figma» y «Copiar con Auto Layout» viven dentro de él (el primero de la sección es el de la versión actual).
const exportButtons = () => region().getByRole('button', { name: /Exportar/ });
const menuItem = title => page.getByRole('menuitem').filter({ has: page.getByText(title, { exact: true }) });
const exportAction = async title => { await exportButtons().first().click(); await menuItem(title).click(); };
const downloadText = async () => { const [download] = await Promise.all([page.waitForEvent('download'), exportAction('Descargar todo (SVG)')]); return readFile(await download.path(), 'utf8'); };
try {
  await page.goto('https://sketch-fixture.invalid/'); await page.addScriptTag({ content: script }); await page.addStyleTag({ content: appCss });

  // 1) Sin historial y sin librería en el proyecto: la línea lo dice, no hay selector y generar omite la clave.
  await mount({}, { versions: [] });
  await expect(line()).toContainText('Librería del proyecto: Sin librería definida');
  await expect(region().getByRole('combobox')).toHaveCount(0);
  await expect(region().getByRole('button', { name: /Sistema de diseño/ })).toHaveCount(0);
  await expect(region().getByRole('button', { name: 'Cambiar en Contexto' })).toHaveCount(0);
  await expect(mismatch()).toHaveCount(0);
  await shot('ds-bocetos-cerrado.png');
  await region().getByRole('button', { name: /Generar bocetos/ }).click(); await wait(1);
  assert.deepEqual(Object.keys(writes[0].data).sort(), ['projectId', 'requestId']);
  await expect(region().getByText('1 pantalla', { exact: false })).toBeVisible();

  // 2) Proyecto con Ant Design 5.x: la línea lo muestra, «Cambiar en Contexto» avisa a la vista y la petición NO lleva designSystem.
  await mount({ designSystem: antd, withChange: true }, { versions: [] });
  await expect(line()).toContainText('Librería del proyecto: Ant Design 5.x');
  const changeLink = region().getByRole('button', { name: 'Cambiar en Contexto', exact: true });
  assert.ok(await changeLink.evaluate(el => el.getBoundingClientRect().height) >= 44, 'Enlace >= 44 px');
  await changeLink.click(); assert.equal(await page.evaluate(() => window.__changed), 1, '«Cambiar en Contexto» avisa a la vista');
  await region().getByRole('button', { name: /Generar bocetos/ }).click(); await wait(2);
  assert.deepEqual(Object.keys(writes[1].data).sort(), ['projectId', 'requestId']);
  await expect(tagIn(region(), 'Ant Design 5.x')).toHaveCount(1);
  await expect(mismatch()).toHaveCount(0);

  // 3) Desajuste: versión sin librería y proyecto con Ant Design. Aviso con botón; regenerar no envía la clave.
  await mount({ designSystem: antd, withChange: true }, { versions: [sketch()] });
  await expect(mismatch()).toContainText('Esta versión se generó sin librería. Regenera los bocetos para aplicar Ant Design 5.x.');
  await shot('ds-bocetos-desajuste.png');
  await mismatch().getByRole('button', { name: 'Regenerar bocetos' }).click();
  await expect(page.getByText('Se creará una versión nueva y contará como un uso de IA.')).toBeVisible();
  assert.equal(writes.length, 2, 'Sin confirmar no se envía nada');
  await page.getByRole('button', { name: 'Regenerar', exact: true }).click(); await wait(3);
  assert.equal('designSystem' in writes[2].data, false);
  await expect(mismatch()).toHaveCount(0); await expect(tagIn(region(), 'Ant Design 5.x')).toHaveCount(1);
  // La cabecera también regenera, sin la clave.
  await mount({ designSystem: antd }, { versions: [sketch()] });
  await regenerate(); await wait(4);
  assert.equal('designSystem' in writes[3].data, false);
  // Versión con MUI y proyecto con Ant Design: el aviso nombra la de la versión.
  await mount({ designSystem: antd }, { versions: [sketch({ designSystem: { library: 'mui', version: '5.x', customLibrary: null } })] });
  await expect(mismatch()).toContainText('Esta versión se generó con Material UI 5.x. Regenera los bocetos para aplicar Ant Design 5.x.');
  // Proyecto sin librería y versión con ella: «quitar la librería» y la nueva versión sale sin librería.
  await mount({}, { versions: [sketch({ designSystem: antd })] });
  await expect(mismatch()).toContainText('Esta versión se generó con Ant Design 5.x. Regenera los bocetos para quitar la librería.');
  await mismatch().getByRole('button', { name: 'Regenerar bocetos' }).click(); await page.getByRole('button', { name: 'Regenerar', exact: true }).click(); await wait(5);
  assert.equal('designSystem' in writes[4].data, false);
  await expect(mismatch()).toHaveCount(0); await expect(tagIn(region(), /Ant Design/)).toHaveCount(0);
  // Misma librería (también escrita con espacios): sin aviso.
  await mount({ designSystem: { library: 'antd', version: ' 5.x ', customLibrary: null } }, { versions: [sketch({ designSystem: antd })] });
  await expect(mismatch()).toHaveCount(0);
  // Sin permiso para generar: se ve el aviso, sin botón; sin permiso para editar: sin enlace.
  await mount({ designSystem: antd, canGenerate: false }, { versions: [sketch()] });
  await expect(mismatch()).toContainText('Regenera los bocetos para aplicar Ant Design 5.x.');
  await expect(mismatch().getByRole('button')).toHaveCount(0);
  await expect(region().getByRole('button', { name: 'Cambiar en Contexto' })).toHaveCount(0);
  assert.equal(writes.length, 5);

  // 4) Fallo sin respuesta: el reintento repite el requestId mientras la librería del proyecto no cambie.
  await mount({ designSystem: antd }, { versions: [] });
  abortNext = true;
  await region().getByRole('button', { name: /Generar bocetos/ }).click(); await wait(6);
  await expect(page.getByText('No recibimos respuesta del servidor', { exact: false })).toBeVisible();
  await region().getByRole('button', { name: 'Reintentar', exact: true }).click(); await wait(7);
  assert.equal(writes[6].data.requestId, writes[5].data.requestId, 'El reintento repite el requestId');
  assert.equal('designSystem' in writes[6].data, false);
  // Si el contexto del proyecto cambia entre el fallo y el reintento, la petición ya no es la misma.
  await mount({ designSystem: antd }, { versions: [] });
  abortNext = true;
  await region().getByRole('button', { name: /Generar bocetos/ }).click(); await wait(8);
  await expect(page.getByText('No recibimos respuesta del servidor', { exact: false })).toBeVisible();
  await page.evaluate(p => window.updateSketch(p), { designSystem: { library: 'mui', version: null, customLibrary: null } });
  await region().getByRole('button', { name: 'Reintentar', exact: true }).click(); await wait(9);
  assert.notEqual(writes[8].data.requestId, writes[7].data.requestId, 'Con otra librería del proyecto se usa un requestId nuevo');

  // 7) Versión antigua sin designSystem: sin etiqueta y con exportaciones; descarga SVG igual con y sin designSystem.
  await mount({}, { versions: [sketch({ designSystem: antd }), sketch()] });
  await expect(tagIn(region(), 'Ant Design 5.x')).toHaveCount(1);
  await region().getByText('Versiones anteriores (1)', { exact: false }).click();
  const older = region().locator('.ant-collapse-item').filter({ hasText: /^\s*\d/ }).last();
  await region().locator('.ant-collapse .ant-collapse .ant-collapse-header').first().click();
  // Una acción «Exportar» por versión visible (la actual y la antigua abierta), con las tres opciones dentro del menú.
  await expect(exportButtons()).toHaveCount(2);
  await exportButtons().last().click();
  for (const title of ['Descargar todo (SVG)', 'Copiar para Figma', 'Copiar con Auto Layout']) await expect(menuItem(title)).toHaveCount(1);
  await page.keyboard.press('Escape'); await expect(menuItem('Copiar para Figma')).toBeHidden();
  await expect(tagIn(region().locator('.ant-collapse .ant-collapse .ant-collapse-panel, .ant-collapse .ant-collapse .ant-collapse-content'), /Ant Design/)).toHaveCount(0);
  await expect(tagIn(region().locator('.ant-collapse .ant-collapse .ant-collapse-header'), /Ant Design/)).toHaveCount(0);
  // Desde que el estilo «Librería» es el de por defecto, una versión con librería se dibuja con ella; con «A mano alzada» el SVG es el mismo con y sin designSystem.
  await mount({}, { versions: [sketch({ designSystem: antd })] }); const withDsLibrary = await downloadText();
  await region().getByTestId('sketch-view-bar').getByText('A mano alzada', { exact: true }).click(); const withDs = await downloadText();
  await mount({}, { versions: [sketch()] }); const withoutDs = await downloadText();
  assert.match(withDs, /<svg/); assert.equal(withDs, withoutDs, 'El SVG exportado a mano alzada no depende del designSystem');
  assert.match(withDsLibrary, /<svg/); assert.notEqual(withDsLibrary, withDs, 'El estilo Librería dibuja distinto que a mano alzada');

  // 7b) «Copiar con Auto Layout»: copia el JSON del plugin y los avisos de una copia sustituyen a los de la otra.
  await mount({}, { versions: [sketch()] });
  await page.evaluate(() => {
    window.__clip = null; window.__clipFail = false;
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async text => { if (window.__clipFail) throw new Error('denegado'); window.__clip = text; } } });
  });
  const layoutOk = region().getByRole('status').filter({ hasText: 'abre el plugin «QA Tracker · Bocetos» y pega con Ctrl+V.' });
  const svgOk = region().getByRole('status').filter({ hasText: 'Abre tu archivo de Figma y pulsa Ctrl+V' });
  // La nota del plugin ya no es un párrafo fijo con aria-describedby: es la descripción de la opción dentro del menú «Exportar».
  // El menú se abre con la descripción visible, opciones >= 44 px y sin salirse de la pantalla ni desbordar la página.
  const noteChecks = async () => {
    await exportButtons().first().click();
    const item = menuItem('Copiar con Auto Layout');
    await expect(item).toBeVisible();
    await expect(item).toContainText('Capas editables. Requiere el plugin «QA Tracker · Bocetos».');
    for (const title of ['Descargar todo (SVG)', 'Copiar para Figma', 'Copiar con Auto Layout']) assert.ok(await boxHeight(menuItem(title)) >= 44, `Opción «${title}» >= 44 px`);
    const box = await page.locator('.ant-dropdown:visible').evaluate(el => el.getBoundingClientRect().toJSON());
    assert.ok(box.left >= 0 && box.right <= await page.evaluate(() => innerWidth), 'El menú Exportar cabe en la pantalla');
    assert.equal(await noOverflow(), true, 'Menú Exportar sin desbordamiento horizontal');
    return box;
  };
  const closeMenu = async () => { await page.keyboard.press('Escape'); await expect(page.locator('.ant-dropdown:visible')).toHaveCount(0); };
  await noteChecks();
  await page.screenshot({ path: join(scratch, 'nota-plugin-escritorio.png'), animations: 'disabled' });
  await closeMenu();
  await page.setViewportSize({ width: 390, height: 844 });
  await noteChecks();
  await page.screenshot({ path: join(scratch, 'nota-plugin-movil.png'), animations: 'disabled' });
  await closeMenu();
  await page.setViewportSize({ width: 1280, height: 900 });
  await exportAction('Copiar con Auto Layout'); await expect(layoutOk).toHaveCount(1); await expect(svgOk).toHaveCount(0);
  const copied = JSON.parse(await page.evaluate(() => window.__clip));
  // Sin librería el boceto siempre es a mano alzada: formato 1 y sin `font`.
  assert.equal(copied.kind, 'qa-tracker/figma-wireframes'); assert.equal(copied.version, 1); assert.equal('font' in copied, false); assert.equal(copied.project, 'Proyecto ficticio');
  assert.deepEqual(copied.screens.map(screen => [screen.name, screen.width, screen.height]), [['Pantalla: Inicio', 1280, 'hug']]);
  assert.ok(JSON.stringify(copied).includes('Botón: Entrar'));
  await exportAction('Copiar para Figma'); await expect(svgOk).toHaveCount(1); await expect(layoutOk).toHaveCount(0);
  assert.match(await page.evaluate(() => window.__clip), /^<svg/, 'Copiar para Figma sigue copiando el SVG');
  await page.evaluate(() => { window.__clipFail = true; });
  await exportAction('Copiar con Auto Layout');
  const failure = region().getByRole('alert').filter({ hasText: 'Copiar con Auto Layout' });
  await expect(failure).toHaveCount(1); await expect(svgOk).toHaveCount(0); await expect(layoutOk).toHaveCount(0);
  assert.equal(/arrastr|SVG/.test(await failure.innerText()), false, 'El aviso de fallo no sugiere arrastrar nada');
  await exportAction('Copiar para Figma');
  await expect(region().getByRole('alert').filter({ hasText: 'arrastra el archivo a Figma' })).toHaveCount(1); await expect(failure).toHaveCount(0);
  await page.evaluate(() => { window.__clipFail = false; });
  // Con librería: el estilo por defecto es «Librería» (formato 2, fuente sans) y «A mano alzada» vuelve al formato 1 sin `font`.
  await mount({ designSystem: antd }, { versions: [sketch({ designSystem: antd })] });
  await exportAction('Copiar con Auto Layout'); await expect(layoutOk).toHaveCount(1);
  const libraryCopy = JSON.parse(await page.evaluate(() => window.__clip));
  assert.equal(libraryCopy.version, 2); assert.equal(libraryCopy.font, 'sans'); assert.equal(libraryCopy.kind, 'qa-tracker/figma-wireframes');
  await region().getByTestId('sketch-view-bar').getByText('A mano alzada', { exact: true }).click();
  await exportAction('Copiar con Auto Layout'); await expect(layoutOk).toHaveCount(1);
  const handCopy = JSON.parse(await page.evaluate(() => window.__clip));
  assert.equal(handCopy.version, 1); assert.equal('font' in handCopy, false);

  // 7c) Ayuda: descripción de las tres acciones y descargas de la guía del plugin.
  await mount({}, { versions: [sketch()] });
  const pdfLink = region().getByRole('link', { name: 'Guía de instalación (PDF)' }), zipLink = region().getByRole('link', { name: 'Descargar plugin (ZIP)' });
  await expect(pdfLink).toHaveAttribute('href', '/guias/instalar-plugin-figma.pdf'); await expect(pdfLink).toHaveAttribute('download', '');
  await expect(zipLink).toHaveAttribute('href', '/guias/qa-tracker-bocetos-plugin.zip'); await expect(zipLink).toHaveAttribute('download', '');
  assert.ok(await boxHeight(pdfLink) >= 44 && await boxHeight(zipLink) >= 44, 'Enlaces de descarga >= 44 px');
  await expect(region().getByText('Una pantalla por módulo del proyecto', { exact: false })).toBeVisible();
  await expect(region().getByText('Llevarlos a Figma', { exact: true })).toBeVisible();
  await expect(region().getByText('Si el plugin pide actualizarse, descárgalo de nuevo aquí y sustituye la carpeta anterior.', { exact: true })).toBeVisible();
  await noteChecks(); await closeMenu();
  await region().screenshot({ path: join(scratch, 'bocetos-ayuda.png'), animations: 'disabled' });
  // Plegar: contenido oculto, nota para lectores aún en el DOM, y el estado sobrevive a una recarga del componente.
  const helpToggle = region().getByRole('button', { name: 'Cómo usar los bocetos' });
  await expect(helpToggle).toHaveAttribute('aria-expanded', 'true');
  assert.ok(await boxHeight(helpToggle) >= 44, 'Cabecera de ayuda >= 44 px');
  await helpToggle.click();
  await expect(helpToggle).toHaveAttribute('aria-expanded', 'false');
  await expect(pdfLink).toBeHidden();
  await noteChecks(); await closeMenu();
  await mount({}, { versions: [sketch()] });
  await expect(region().getByRole('button', { name: 'Cómo usar los bocetos' })).toHaveAttribute('aria-expanded', 'false');
  await expect(pdfLink).toBeHidden();
  await region().getByRole('button', { name: 'Cómo usar los bocetos' }).click();
  await expect(pdfLink).toBeVisible();
  await mount({}, { versions: [sketch()] });
  await expect(region().getByRole('button', { name: 'Cómo usar los bocetos' })).toHaveAttribute('aria-expanded', 'true');
  await page.setViewportSize({ width: 390, height: 844 });
  await noteChecks(); await closeMenu(); await expect(pdfLink).toBeVisible();
  await region().screenshot({ path: join(scratch, 'bocetos-ayuda-movil.png'), animations: 'disabled' });
  await page.setViewportSize({ width: 1280, height: 900 });

  // 8) Sin canGenerate: la línea sigue visible, sin botones de generar.
  await mount({ canGenerate: false, designSystem: antd }, { versions: [sketch({ designSystem: antd })] });
  await expect(region().getByText('Librería del proyecto:', { exact: false })).toContainText('Ant Design 5.x');
  await expect(page.locator('[data-tour="sketch-design-system"]')).toHaveCount(0); // la guía solo apunta aquí si se puede generar
  await expect(region().getByRole('button', { name: /Regenerar bocetos|Generar bocetos/ })).toHaveCount(0);
  await expect(tagIn(region(), 'Ant Design 5.x')).toHaveCount(1);

  // 9) 390 px con nombre personalizado de 60 caracteres sin espacios, en la línea y en el aviso de desajuste.
  const longName = 'A'.repeat(60);
  await page.setViewportSize({ width: 390, height: 844 });
  await mount({ designSystem: { library: 'custom', version: null, customLibrary: longName }, withChange: true }, { versions: [sketch({ designSystem: antd })] });
  await expect(line()).toContainText(longName); await expect(mismatch()).toContainText(longName);
  assert.equal(await noOverflow(), true, 'Línea y aviso con nombre largo sin desbordamiento');
  await shot('ds-bocetos-movil.png');
  await page.setViewportSize({ width: 1280, height: 900 });

  // 9b) Ampliar un boceto: modal, validación, pendientes, resultado, máximo, error 400 y móvil.
  const pendingSpec = { ...spec, pending: ['Módulo de reportes', 'Gestión de usuarios'] };
  const dialog = () => page.getByRole('dialog', { name: 'Añadir pantallas al boceto' });
  const openExpand = async () => { await region().getByRole('button', { name: /Añadir pantallas$/ }).click(); await expect(dialog()).toBeVisible(); };
  const textbox = () => dialog().getByLabel('¿Qué pantalla o módulo quieres añadir?');
  const send = () => dialog().getByRole('button', { name: /Añadir pantallas$/ }).click();
  const base = writes.length;
  await page.setViewportSize({ width: 1280, height: 900 });
  await mount({}, { versions: [sketch({ spec: pendingSpec })] });
  for (const tour of ['sketch-section', 'sketch-generate', 'sketch-export', 'sketch-design-system', 'sketch-expand']) await expect(page.locator(`[data-tour="${tour}"]`)).toHaveCount(1);
  await expect(region().getByRole('button', { name: 'Regenerar bocetos' })).toBeVisible();
  await openExpand();
  await expect(dialog().getByTestId('expand-design-system-note')).toHaveCount(0);
  await expect(dialog().getByText('Las pantallas actuales no cambian. Se crea una versión nueva y cuenta como un uso de IA.')).toBeVisible();
  await expect(dialog().getByText('Detalle de un caso de prueba', { exact: false })).toBeVisible();
  await expect(dialog().getByText('0/500', { exact: true })).toBeVisible();
  await shot('ampliar-modal.png');
  // Vacío y demasiado corto: error accesible y sin petición.
  await send();
  await expect(dialog().getByRole('alert').filter({ hasText: 'Escribe qué pantalla o módulo quieres añadir.' })).toBeVisible();
  await expect(textbox()).toHaveAttribute('aria-invalid', 'true');
  await textbox().fill('ab'); await expect(dialog().getByRole('alert')).toContainText('al menos 3');
  await expect(dialog().getByText('2/500', { exact: true })).toBeVisible();
  assert.equal(writes.length, base, 'La validación no envía nada');
  // Relleno desde un pendiente y envío.
  await dialog().getByRole('button', { name: 'Módulo de reportes', exact: true }).click();
  await expect(textbox()).toHaveValue('Módulo de reportes');
  await send(); await wait(base + 1);
  assert.deepEqual(Object.keys(writes[base].data).sort(), ['projectId', 'request', 'requestId', 'sourceVersionId']);
  assert.equal(writes[base].data.request, 'Módulo de reportes'); assert.equal('designSystem' in writes[base].data, false); assert.equal(writes[base].data.sourceVersionId, 'old-' + counter);
  await expect(dialog()).toHaveCount(0);
  await expect(region().getByText('2 pantallas', { exact: false })).toBeVisible();
  await expect(region().locator('ol > li')).toHaveCount(2);
  await expect(region().locator('ol > li .ant-tag').filter({ hasText: 'Nueva' })).toHaveCount(1);
  await expect(region().locator('ol > li').nth(1).locator('.ant-tag').filter({ hasText: 'Nueva' })).toHaveCount(1);
  await expect(region().getByText('Se añadió 1 pantalla nueva: Pantalla añadida.', { exact: false })).toBeVisible();
  await expect(region().getByText('Ampliado: «', { exact: false })).toHaveCount(0);
  await expect(region().getByText('Módulos sin boceto', { exact: false })).toHaveCount(0);
  await expect(region().getByRole('button', { name: /^Añadir pantalla:/ })).toHaveCount(0);
  await openExpand();
  await expect(dialog().getByText('Última ampliación: «Módulo de reportes»', { exact: true })).toBeVisible();
  await dialog().getByRole('button', { name: 'Cancelar', exact: true }).click(); await expect(dialog()).toHaveCount(0);
  await region().screenshot({ path: join(scratch, 'bocetos-resumen.png'), animations: 'disabled' });
  await expect(region().getByText('Versiones anteriores (1)', { exact: false })).toBeVisible();
  await shot('ampliar-resultado.png');
  // Los pendientes ya no salen en la sección: solo como atajos dentro del modal.
  await mount({}, { versions: [sketch({ spec: pendingSpec })] });
  await expect(region().getByText('Gestión de usuarios', { exact: false })).toHaveCount(0);
  await expect(region().getByText('Última ampliación', { exact: false })).toHaveCount(0);
  await openExpand();
  await dialog().getByRole('button', { name: 'Gestión de usuarios', exact: true }).click();
  await expect(textbox()).toHaveValue('Gestión de usuarios');
  await dialog().getByRole('button', { name: 'Cancelar', exact: true }).click(); await expect(dialog()).toHaveCount(0);
  await mount({ canGenerate: false }, { versions: [sketch({ spec: pendingSpec })] });
  await expect(region().getByRole('button', { name: /Añadir pantallas$/ })).toHaveCount(0);
  // Con desajuste, el modal avisa de que las pantallas nuevas mantienen la librería de la versión, y la petición no lleva designSystem.
  await mount({ designSystem: antd }, { versions: [sketch({ spec: pendingSpec })] });
  const noteBase = writes.length;
  await openExpand();
  await expect(dialog().getByTestId('expand-design-system-note')).toHaveText('Las pantallas nuevas mantienen la librería de esta versión (sin librería) para que combinen con las actuales.');
  await shot('ds-ampliar-nota.png');
  await textbox().fill('Detalle de un caso de prueba'); await send(); await wait(noteBase + 1);
  assert.equal('designSystem' in writes[noteBase].data, false);
  await expect(dialog()).toHaveCount(0);
  // El resultado conserva la de la fuente (sin librería): el desajuste sigue.
  await expect(mismatch()).toContainText('Esta versión se generó sin librería.');
  await mount({ designSystem: antd }, { versions: [sketch({ designSystem: { library: 'mui', version: null, customLibrary: null }, spec: pendingSpec })] });
  await openExpand();
  await expect(dialog().getByTestId('expand-design-system-note')).toContainText('(Material UI)');
  await dialog().getByRole('button', { name: 'Cancelar', exact: true }).click(); await expect(dialog()).toHaveCount(0);
  await mount({ designSystem: antd }, { versions: [sketch({ designSystem: antd, spec: pendingSpec })] });
  await openExpand(); await expect(dialog().getByTestId('expand-design-system-note')).toHaveCount(0);
  await dialog().getByRole('button', { name: 'Cancelar', exact: true }).click(); await expect(dialog()).toHaveCount(0);
  // Con 20 pantallas el botón está deshabilitado y se explica.
  const twenty = Array.from({ length: 20 }, (_, i) => ({ ...spec.screens[0], id: `s${i + 1}`, title: `Pantalla ${i + 1}` }));
  await mount({}, { versions: [sketch({ spec: { ...spec, screens: twenty } })] });
  await expect(region().getByRole('button', { name: /Añadir pantallas$/ })).toBeDisabled();
  await expect(region().getByText('ya tiene 20 pantallas', { exact: false })).toBeVisible();
  await expect(region().locator('ol > li')).toHaveCount(20);
  // Error 400: se ve en el modal y se conserva el texto.
  await mount({}, { versions: [sketch({ spec: pendingSpec })] });
  expandFail = 'Esta versión ya tiene 20 pantallas.';
  const before = writes.length;
  await openExpand(); await textbox().fill('Detalle de un caso de prueba'); await send(); await wait(before + 1);
  await expect(dialog().getByRole('alert').filter({ hasText: 'Esta versión ya tiene 20 pantallas.' })).toBeVisible();
  await expect(textbox()).toHaveValue('Detalle de un caso de prueba');
  await expect(region().locator('ol > li')).toHaveCount(1);
  expandFail = '';
  // Fallo de red sin respuesta: el reintento repite el requestId.
  abortNext = true; await send(); await wait(before + 2);
  await expect(dialog().getByText('No recibimos respuesta del servidor', { exact: false })).toBeVisible();
  await send(); await wait(before + 3);
  assert.equal(writes[before + 2].data.requestId, writes[before + 1].data.requestId, 'El reintento de ampliar repite el requestId');
  assert.notEqual(writes[before + 1].data.requestId, writes[before].data.requestId, 'Tras un error con respuesta se usa un requestId nuevo');
  await expect(dialog()).toHaveCount(0);
  // 390 px sin desbordamiento.
  await page.setViewportSize({ width: 390, height: 844 });
  await mount({}, { versions: [sketch({ spec: { ...pendingSpec, pending: ['Módulo de reportes con filtros por fecha y exportación a distintos formatos', 'Gestión de usuarios'] } })] });
  assert.equal(await noOverflow(), true, 'Sección con botón Añadir sin desbordamiento a 390 px');
  await openExpand(); await textbox().fill('x'.repeat(40));
  assert.equal(await noOverflow(), true, 'Modal sin desbordamiento a 390 px');
  const box = await dialog().evaluate(el => { const r = el.getBoundingClientRect(); return { left: r.left, right: r.right }; });
  assert.ok(box.left >= 0 && box.right <= 390, 'El modal cabe en 390 px');
  await shot('ampliar-movil.png');
  await dialog().getByRole('button', { name: 'Cancelar', exact: true }).click(); await expect(dialog()).toHaveCount(0);
  await page.setViewportSize({ width: 1280, height: 900 });

  // 9c) Bugito mientras se generan o amplían los bocetos (respuesta simulada con retraso).
  postDelay = 4000;
  await page.setViewportSize({ width: 1280, height: 900 });
  await mount({}, { versions: [sketch({ spec: pendingSpec })] });
  const genBase = writes.length;
  await openExpand(); await textbox().fill('Detalle de un caso de prueba'); await send(); await wait(genBase + 1);
  const generating = dialog().getByTestId('sketch-generating');
  await expect(generating).toBeVisible();
  await expect(generating.locator('img').first()).toBeVisible();
  await expect(dialog().getByRole('status').filter({ hasText: 'Generando bocetos…' })).toHaveCount(1);
  await expect(generating.getByText('Generando bocetos… puede tardar hasta dos minutos.', { exact: true })).toBeVisible();
  await expect(dialog().getByRole('button', { name: 'Cancelar', exact: true })).toBeVisible();
  await expect(dialog().getByRole('button', { name: /Añadir pantallas$/ })).toBeVisible();
  await shot('bugito-generando-modal.png');
  await expect(dialog()).toHaveCount(0, { timeout: 20000 });
  // Sección: regenerar.
  await mount({}, { versions: [sketch()] });
  const secBase = writes.length;
  await regenerate(); await wait(secBase + 1);
  await expect(region().getByTestId('sketch-generating')).toBeVisible();
  await expect(region().getByTestId('sketch-generating').locator('img').first()).toBeVisible();
  await expect(region().getByRole('status').filter({ hasText: 'Generando bocetos…' })).toHaveCount(1);
  await shot('bugito-generando-seccion.png');
  await expect(region().getByTestId('sketch-generating')).toHaveCount(0, { timeout: 20000 });
  // Sin versiones: mientras se genera solo hay un Bugito (el de carga); no convive con el estado vacío.
  postDelay = 3000;
  await mount({}, { versions: [] });
  await expect(region().getByText('Aún no has generado bocetos de pantallas.')).toBeVisible();
  const emptyBase = writes.length;
  await region().getByRole('button', { name: /Generar bocetos/ }).click(); await wait(emptyBase + 1);
  await expect(region().getByTestId('sketch-generating')).toBeVisible();
  await expect(region().getByText('Aún no has generado bocetos de pantallas.')).toHaveCount(0);
  await expect(region().locator('img')).toHaveCount(1);
  await expect(region().getByTestId('sketch-generating').locator('img')).toHaveCount(1);
  await shot('bocetos-generando-sin-versiones.png');
  await expect(region().getByTestId('sketch-generating')).toHaveCount(0, { timeout: 20000 });
  await expect(region().getByText('Aún no has generado bocetos de pantallas.')).toHaveCount(0);
  postDelay = 4000;
  // 390 px: el modal cabe y los botones siguen visibles.
  await page.setViewportSize({ width: 390, height: 844 });
  await mount({}, { versions: [sketch({ spec: pendingSpec })] });
  const mobBase = writes.length;
  await openExpand(); await textbox().fill('Detalle de un caso de prueba'); await send(); await wait(mobBase + 1);
  await expect(dialog().getByTestId('sketch-generating')).toBeVisible();
  assert.equal(await noOverflow(), true, 'Modal generando sin desbordamiento a 390 px');
  const mobBox = await dialog().evaluate(el => { const r = el.getBoundingClientRect(); return { left: r.left, right: r.right }; });
  assert.ok(mobBox.left >= 0 && mobBox.right <= 390, 'El modal generando cabe en 390 px');
  await expect(dialog().getByRole('button', { name: /Añadir pantallas$/ })).toBeVisible();
  await shot('bugito-generando-movil.png');
  await expect(dialog()).toHaveCount(0, { timeout: 20000 });
  postDelay = 0;
  await page.setViewportSize({ width: 1280, height: 900 });

  assert.deepEqual(errors, []); assert.deepEqual(unexpected, []);
  console.log(JSON.stringify({ passed: true, writes: writes.length, pageErrors: errors, unexpectedRequests: unexpected }));
} catch (error) { console.log(JSON.stringify({ writes, errors, unexpected, body: await page.locator('body').innerText().catch(() => '') }).slice(0, 4000)); throw error; } finally { await browser.close(); }
