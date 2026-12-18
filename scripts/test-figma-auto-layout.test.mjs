// Prueba en Chromium del plugin local de Figma («figma-plugin/»), sin Figma real ni red.
// 1) Ejecuta `code.js` con el doble ESTRICTO de la API (scripts/figma-plugin-double.mjs).
// 2) Convierte el árbol RESULTANTE de nodos (modos hug/fill/fixed, min/max, wrap, bordes por lado) en flexbox
//    y lo mide: textos dentro de su caja, barra lateral hasta el fondo, botones que crecen con su etiqueta.
// 3) Guarda capturas en QA_SECURITY_SCRATCH (figma-pantalla-N.png, svg-pantalla-N.png, figma-plugin-ui.png).
// Esto valida NUESTRA traducción a flexbox, no el motor de Auto Layout de Figma: no sustituye a probarlo en Figma.
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { chromium } from '@playwright/test';
import { mkdir, readFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { createFigmaDouble, dumpNode, loadPlugin } from './figma-plugin-double.mjs';

const scratch = process.env.QA_SECURITY_SCRATCH;
assert.ok(scratch && !resolve(scratch).startsWith(resolve('.')), 'External QA_SECURITY_SCRATCH required');
await mkdir(scratch, { recursive: true });

// El exportador y el SVG son TypeScript: se empaquetan para Node en memoria (sin escribir nada).
const bundled = await build({
  stdin: { contents: `export * from './src/components/about/sketch/figmaLayout'; export { buildBoardSvg, buildScreenSvg, serializeSvg } from './src/components/about/sketch/sketchSvg'; export * from './tests/figmaSamples';`, resolveDir: process.cwd(), loader: 'ts' },
  bundle: true, write: false, platform: 'node', format: 'esm', logLevel: 'silent',
});
const lib = await import(`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString('base64')}`);
const code = await readFile('figma-plugin/code.js', 'utf8');
const uiHtml = await readFile('figma-plugin/ui.html', 'utf8');
const example = JSON.parse(await readFile('figma-plugin/ejemplo-bocetos.json', 'utf8'));
const fontFile = await readFile('node_modules/@fontsource/patrick-hand/files/patrick-hand-latin-400-normal.woff2');
const fontFace = `@font-face{font-family:'Patrick Hand';src:url(data:font/woff2;base64,${fontFile.toString('base64')}) format('woff2');font-weight:400}`;

async function create(payload, options) {
  const double = createFigmaDouble(options);
  const plugin = loadPlugin(code, double);
  await plugin.send({ type: 'create', text: JSON.stringify(payload) });
  const result = double.messages.at(-1);
  assert.equal(result.ok, true, result.error);
  return double.page.children.map(dumpNode);
}

// ---------- Árbol de nodos de Figma -> flexbox ----------
const renderer = `
const ALIGN = { MIN: 'flex-start', CENTER: 'center', MAX: 'flex-end', SPACE_BETWEEN: 'space-between' };
const rgb = paint => { const c = paint.color; return 'rgb(' + [c.r, c.g, c.b].map(v => Math.round(v * 255)).join(',') + ')'; };
function place(el, node, parent) {
  const css = el.style;
  const axes = [['h', 'width', 'row', 'minWidth'], ['v', 'height', 'column', 'minHeight']];
  for (const [axis, dim, direction] of axes) {
    const mode = axis === 'h' ? node.h : node.v;
    const main = parent && parent.layoutMode === (direction === 'row' ? 'HORIZONTAL' : 'VERTICAL');
    if (mode === 'FIXED') { css[dim] = node[dim] + 'px'; if (main) css.flexShrink = '0'; }
    else if (mode === 'HUG') { css[dim] = axis === 'h' ? 'fit-content' : 'auto'; if (main) css.flexShrink = '0'; }
    else if (mode === 'FILL') { if (main) { css.flex = '1 1 0'; css['min' + (axis === 'h' ? 'Width' : 'Height')] = '0'; } else css.alignSelf = 'stretch'; }
  }
  if (parent && !css.alignSelf) css.alignSelf = ALIGN[parent.counter];
}
function build(node, parent) {
  const el = document.createElement('div');
  el.dataset.name = node.name; el.dataset.type = node.type;
  el.style.boxSizing = 'border-box'; el.style.position = 'relative';
  place(el, node, parent);
  if (node.type === 'TEXT') {
    el.textContent = node.characters;
    Object.assign(el.style, { fontFamily: "'Patrick Hand', 'Comic Sans MS', cursive", fontSize: node.fontSize + 'px', lineHeight: 'normal', color: rgb(node.fills[0]),
      textAlign: node.align === 'CENTER' ? 'center' : 'left', whiteSpace: node.autoResize === 'WIDTH_AND_HEIGHT' ? 'nowrap' : 'normal', overflowWrap: 'anywhere' });
    return el;
  }
  if (node.svg) { el.innerHTML = node.svg; el.firstChild.style.display = 'block'; el.style.flex = 'none'; return el; }
  Object.assign(el.style, { display: 'flex', flexDirection: node.layoutMode === 'HORIZONTAL' ? 'row' : 'column', gap: node.gap + 'px',
    padding: node.padding.map(v => v + 'px').join(' '), justifyContent: ALIGN[node.primary], alignItems: ALIGN[node.counter], overflow: 'visible' });
  if (node.wrap === 'WRAP') { el.style.flexWrap = 'wrap'; el.style.alignContent = 'flex-start'; el.style.rowGap = (node.crossGap ?? 0) + 'px'; }
  if (node.minWidth != null) el.style.minWidth = node.minWidth + 'px';
  if (node.maxWidth != null) el.style.maxWidth = node.maxWidth + 'px';
  if (node.minHeight != null) el.style.minHeight = node.minHeight + 'px';
  if (node.fills.length) el.style.background = rgb(node.fills[0]);
  if (node.radius) el.style.borderRadius = node.radius + 'px';
  if (node.strokes.length) {
    // El trazo de Figma es «inside» y no ocupa sitio en el layout: se pinta como una capa encima.
    const stroke = document.createElement('div');
    const [t, r, b, l] = node.strokeWeights;
    Object.assign(stroke.style, { position: 'absolute', inset: '0', pointerEvents: 'none', boxSizing: 'border-box', borderStyle: node.dash.length ? 'dashed' : 'solid',
      borderColor: rgb(node.strokes[0]), borderWidth: [t, r, b, l].map(v => v + 'px').join(' '), borderRadius: node.radius ? node.radius + 'px' : '0' });
    stroke.dataset.stroke = '1';
    for (const child of node.children) el.appendChild(build(child, node));
    el.appendChild(stroke);
    return el;
  }
  for (const child of node.children) el.appendChild(build(child, node));
  return el;
}
window.renderScreens = screens => {
  const root = document.getElementById('root');
  root.replaceChildren();
  screens.forEach((screen, i) => {
    const el = build(screen, null);
    el.dataset.screen = String(i + 1);
    Object.assign(el.style, { position: 'absolute', left: screen.x + 'px', top: screen.y + 'px' });
    root.appendChild(el);
  });
};
window.measure = () => {
  const rect = el => el.getBoundingClientRect();
  const problems = [];
  const label = el => { const names = []; for (let n = el; n && n.dataset && n.dataset.name; n = n.parentElement) names.unshift(n.dataset.name); return names.slice(-3).join(' > '); };
  for (const el of document.querySelectorAll('[data-type="TEXT"]')) {
    const box = rect(el), parent = rect(el.parentElement);
    const range = document.createRange(); range.selectNodeContents(el);
    for (const glyph of range.getClientRects()) {
      if (glyph.right > box.right + 1 || glyph.left < box.left - 1) problems.push('texto se sale de su caja: ' + label(el));
    }
    if (el.scrollWidth > el.clientWidth + 1) problems.push('texto con scroll horizontal: ' + label(el));
    if (box.right > parent.right + 1 || box.left < parent.left - 1 || box.bottom > parent.bottom + 1 || box.top < parent.top - 1) problems.push('texto fuera de su marco: ' + label(el));
  }
  for (const el of document.querySelectorAll('[data-type="FRAME"]')) {
    if (!el.parentElement.dataset.type) continue;
    const box = rect(el), parent = rect(el.parentElement);
    if (box.right > parent.right + 1 || box.left < parent.left - 1) problems.push('marco fuera de su padre: ' + label(el));
  }
  return problems;
};
window.box = selector => {
  const el = document.querySelector(selector);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
};
window.boxes = selector => [...document.querySelectorAll(selector)].map(el => { const r = el.getBoundingClientRect(); return { name: el.dataset.name, left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height }; });
`;

const browser = await chromium.launch({ headless: true });
const results = {};
try {
  const page = await browser.newPage({ viewport: { width: 1500, height: 1100 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setContent('<!doctype html><meta charset="utf-8"><body style="margin:0;background:#e9e9e9"><div id="root" style="position:relative"></div></body>');
  await page.addStyleTag({ content: fontFace });
  await page.addScriptTag({ content: renderer });
  await page.evaluate(() => document.fonts.load("20px 'Patrick Hand'"));

  const render = async dump => { await page.evaluate(d => window.renderScreens(d), dump); await page.evaluate(() => document.fonts.ready); };
  const screens = async () => page.locator('[data-screen]');

  // 1) El ejemplo: capturas por pantalla (y el SVG equivalente para compararlas) y ningún texto fuera de su caja.
  const dump = await create(example);
  assert.equal(dump.length, 3);
  await render(dump);
  for (let i = 0; i < 3; i += 1) await page.locator(`[data-screen="${i + 1}"]`).screenshot({ path: join(scratch, `figma-pantalla-${i + 1}.png`), animations: 'disabled' });
  assert.deepEqual(await page.evaluate(() => window.measure()), [], 'ningún texto se sale de su caja en el ejemplo');
  for (let i = 0; i < 3; i += 1) {
    const w = await page.evaluate(i => window.box(`[data-screen="${i + 1}"] [data-name="Ventana"]`), i);
    assert.equal(w.width, 1280, `Ventana ${i + 1} mide 1280`);
    assert.ok(w.height >= 799.5, `Ventana ${i + 1} mide al menos 800 (mide ${w.height})`);
  }

  // Como en el SVG, las tres tarjetas de la pantalla 3 caben en una sola fila (sin saltar por redondeo).
  const cards = await page.evaluate(() => window.boxes('[data-screen="3"] [data-name^="Tarjeta: "]'));
  assert.equal(cards.length, 3);
  assert.ok(cards.every(card => card.top === cards[0].top), 'las tres tarjetas comparten fila');

  // Texto, desplegable y fecha miden lo mismo (44) en la pantalla 3; área y archivo conservan sus alturas.
  for (const [name, height] of [['Caja de texto', 44], ['Lista desplegable', 44], ['Selector de fecha', 44], ['Área de texto', 104], ['Zona de archivo', 68]]) {
    const heights = await page.evaluate(n => window.boxes(`[data-screen="3"] [data-name="${n}"]`).map(b => b.height), name);
    assert.ok(heights.length > 0 && heights.every(h => Math.abs(h - height) < 0.5), `${name} mide ${height} (mide ${heights})`);
  }

  // SVG de referencia del mismo boceto, para comparar a ojo con las capturas.
  const svgPage = await browser.newPage({ viewport: { width: 1400, height: 1100 } });
  await svgPage.addStyleTag({ content: fontFace });
  for (let i = 0; i < 3; i += 1) {
    const svg = lib.serializeSvg(lib.buildScreenSvg(lib.exampleScreens[i], i));
    await svgPage.setContent(`<!doctype html><body style="margin:0;background:#fff">${svg}</body>`);
    await svgPage.addStyleTag({ content: fontFace });
    await svgPage.evaluate(() => document.fonts.ready);
    await svgPage.screenshot({ path: join(scratch, `svg-pantalla-${i + 1}.png`), fullPage: true });
  }
  await svgPage.close();

  // 2) La barra lateral llega al fondo de la ventana aunque el contenido sea corto o largo.
  const short = lib.buildFigmaPayload([{ id: 'a', title: 'Corta', nav: { items: ['Inicio', 'Casos', 'Informes'], active: 0 }, blocks: [{ type: 'heading', text: 'Poco contenido' }] }], 'P');
  const tall = lib.buildFigmaPayload([{ id: 'b', title: 'Larga', nav: { items: ['Inicio', 'Casos'], active: 1 }, blocks: Array.from({ length: 14 }, () => ({ type: 'table', columns: ['A', 'B'], rows: 6 })) }], 'P');
  for (const [name, payload, minimum] of [['corta', short, 800], ['larga', tall, 1500]]) {
    await render(await create(payload));
    const win = await page.evaluate(() => window.box('[data-name="Ventana"]'));
    const body = await page.evaluate(() => window.box('[data-name="Cuerpo"]'));
    const content = await page.evaluate(() => window.box('[data-name="Contenido"]'));
    const sidebar = await page.evaluate(() => window.box('[data-name="Barra lateral"]'));
    const bar = await page.evaluate(() => window.box('[data-name="Barra del navegador"]'));
    assert.ok(win.height >= minimum - 0.5, `pantalla ${name}: ventana ${win.height}`);
    assert.ok(Math.abs(body.bottom - win.bottom) <= 1, `pantalla ${name}: el cuerpo llega al fondo de la ventana`);
    assert.ok(Math.abs(content.bottom - win.bottom) <= 1 && Math.abs(content.top - bar.bottom) <= 1, `pantalla ${name}: el filete del menú llega al fondo (${content.bottom} vs ${win.bottom})`);
    assert.ok(Math.abs(sidebar.top - bar.bottom) <= 1 && sidebar.bottom <= win.bottom + 1, `pantalla ${name}: la barra lateral cuelga de la barra del navegador`);
    assert.equal(sidebar.width, 230);
    await page.locator('[data-screen="1"]').screenshot({ path: join(scratch, `figma-barra-lateral-${name}.png`) });
  }

  // 3) Estrés: textos con la longitud máxima del contrato en todos los bloques, sin recortes y sin salirse de su caja.
  const long = n => 'palabra larga '.repeat(20).slice(0, n).trim();
  const stress = lib.buildFigmaPayload([{
    id: 'c', title: long(60), module: long(60), purpose: long(200), nav: { items: Array.from({ length: 10 }, () => long(32)), active: 3 },
    blocks: [
      { type: 'heading', text: long(80) }, { type: 'text', lines: 4 }, { type: 'field', label: long(48), kind: 'text', required: true }, { type: 'field', label: long(48), kind: 'select' },
      { type: 'field', label: long(48), kind: 'checkbox' }, { type: 'field', label: long(48), kind: 'file' }, { type: 'buttons', items: Array.from({ length: 4 }, (_, i) => ({ label: long(28), primary: i === 0 })) },
      { type: 'table', columns: Array.from({ length: 6 }, () => long(24)), rows: 6 }, { type: 'list', items: Array.from({ length: 6 }, () => long(60)) },
      { type: 'cards', items: Array.from({ length: 4 }, () => long(32)) }, { type: 'tabs', items: Array.from({ length: 5 }, () => long(24)), active: 2 },
      { type: 'search', placeholder: long(40) }, { type: 'alert', text: long(120) }, { type: 'note', text: long(160) },
    ],
  }], 'P');
  await render(await create(stress));
  const problems = await page.evaluate(() => window.measure());
  assert.deepEqual(problems, [], 'con textos de longitud máxima nada se sale de su caja');
  await page.locator('[data-screen="1"]').screenshot({ path: join(scratch, 'figma-pantalla-estres.png') });

  // 4) Cambiar la etiqueta de un botón por otra larga hace crecer el botón (y nada se sale de su caja).
  const label = 'Exportar resultados completos';
  const swap = (node, from, to) => {
    if (node.type === 'text' && node.text === from) node.text = to;
    if (node.name === `Botón: ${from}`) node.name = `Botón: ${to}`;
    (node.children ?? []).forEach(child => swap(child, from, to));
  };
  await render(dump);
  const before = (await page.evaluate(() => window.boxes('[data-name="Botón: Exportar"]')))[0];
  const changed = structuredClone(example);
  changed.screens.forEach(screen => swap(screen, 'Exportar', label));
  await render(await create(changed));
  const after = (await page.evaluate(n => window.boxes(`[data-name="Botón: ${n}"]`), label))[0];
  assert.ok(before && after, 'el botón existe antes y después');
  assert.equal(before.width, 110, 'el botón corto mide el mínimo (110)');
  assert.ok(after.width > before.width + 60, `el botón crece con la etiqueta (${before.width} -> ${after.width})`);
  assert.equal(after.height, 44, 'la altura del botón no cambia');
  assert.deepEqual(await page.evaluate(() => window.measure()), [], 'con la etiqueta larga nada se sale de su caja');
  await page.locator('[data-screen="2"]').screenshot({ path: join(scratch, 'figma-boton-largo.png') });

  assert.deepEqual(errors, []);

  // 5) Interfaz del plugin: autoenfocada, pega, crea con el plugin real (doble de Figma) y muestra el estado.
  const ui = await browser.newPage({ viewport: { width: 440, height: 400 } });
  const uiErrors = [], sent = [];
  ui.on('pageerror', e => uiErrors.push(e.message));
  const double = createFigmaDouble();
  const plugin = loadPlugin(code, double);
  let release;
  const gate = new Promise(done => { release = done; });
  await ui.exposeFunction('pluginSend', async message => { sent.push(message); await gate; await plugin.send(message); return double.messages.at(-1); });
  await ui.setContent(uiHtml);
  // Puente con el plugin real: lo que la interfaz envía a `parent` llega a code.js y su respuesta vuelve a la interfaz.
  await ui.evaluate(() => {
    window.addEventListener('message', async event => {
      const message = event.data && event.data.pluginMessage;
      if (message && message.type === 'create') window.postMessage({ pluginMessage: await window.pluginSend(message) }, '*');
    });
  });
  assert.equal(await ui.evaluate(() => document.activeElement && document.activeElement.id), 'json', 'el área de texto se enfoca al abrir');
  assert.equal(await ui.locator('label[for="json"]').count(), 1, 'etiqueta visible');
  const paste = text => ui.evaluate(value => {
    const data = new DataTransfer(); data.setData('text/plain', value);
    document.getElementById('json').dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  }, text);
  await paste(JSON.stringify(example));
  await ui.getByText('Creando pantallas…').waitFor();
  assert.equal(await ui.getByRole('button', { name: 'Crear pantallas' }).isDisabled(), true, 'no se puede enviar dos veces');
  await ui.getByRole('button', { name: 'Crear pantallas' }).click({ force: true }).catch(() => {});
  await paste(JSON.stringify(example));
  await ui.screenshot({ path: join(scratch, 'figma-plugin-ui-creando.png') });
  release();
  await ui.getByText('Listo: 3 pantallas creadas.').waitFor();
  assert.equal(sent.length, 1, 'solo se envió una vez');
  assert.equal(sent[0].type, 'create');
  assert.equal(double.page.children.length, 3);
  await ui.screenshot({ path: join(scratch, 'figma-plugin-ui.png') });

  // Un error con marcado hostil se muestra como texto, nunca como HTML.
  await ui.evaluate(() => window.postMessage({ pluginMessage: { type: 'result', ok: false, error: '<img src=x onerror=alert(1)> ¡error!' } }, '*'));
  await ui.getByText('¡error!', { exact: false }).waitFor();
  assert.equal(await ui.locator('#status img').count(), 0, 'sin HTML interpretado');
  assert.equal(await ui.locator('#status').getAttribute('data-state'), 'error');
  await ui.screenshot({ path: join(scratch, 'figma-plugin-ui-error.png') });
  // Pegar un SVG da el consejo correcto a través del plugin real.
  release();
  await paste('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
  await ui.getByText('Copiar con Auto Layout', { exact: false }).waitFor();
  assert.deepEqual(uiErrors, []);
  Object.assign(results, { passed: true, screenshots: scratch, problemsInStress: problems.length, buttonWidth: [before.width, after.width] });
  console.log(JSON.stringify(results));
} finally {
  await browser.close();
}
