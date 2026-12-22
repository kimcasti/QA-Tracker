// Genera las imágenes de la ficha de Chrome Web Store y Edge Add-ons en store-assets/.
//
// Uso (desde la carpeta client del repositorio):  node extensions/qa-tracker-assistant/scripts/make-store-images.mjs
//
//   captura-1-inicio.png … captura-5-exploratoria.png   1280 x 800, PNG RGB de 8 bits sin canal alfa
//   promo-440x280.png                                    440 x 280, PNG RGB de 8 bits sin canal alfa
//   logo-300.png                                         300 x 300, emblema sobre blanco opaco
//
// Cada captura es una composición: titular + ventana de navegador simulada con la tienda ficticia «Cafeterra» a la
// izquierda y el panel REAL de la extensión a la derecha, a su tamaño CSS (380 px, escala 1:1). El panel se renderiza con
// el arnés de las pruebas de interfaz (tests/ui-harness.mjs): se compila con esbuild, se abre en Chromium con un
// `window.chrome` simulado y todas las peticiones se interceptan con respuestas sintéticas; no sale nada a la red.
// El reloj y la zona horaria están fijos, así que el resultado es reproducible.
//
// Para cambiar un titular o su línea de apoyo, edita SCREENS (más abajo). Para cambiar los datos de demostración,
// edita los bloques «Datos de demostración». La tipografía Archivo sale de @fontsource-variable/archivo (sin red) y el
// script falla si no llega a cargarse.
import {chromium} from '@playwright/test';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {crc32, deflateSync, inflateSync} from 'node:zlib';
import {
  PROD_API,
  captureEditor,
  chooseEditorTool,
  connectExplorer,
  dragOnEditor,
  dir,
  editorOf,
  exploratoryApi,
  makeNote,
  makeRun,
  makeUatDetail,
  openCase,
  openMarker,
  openRun,
  openUat,
  startHarness,
  uatApi,
  uatEditorOf,
} from '../tests/ui-harness.mjs';

const clientDir = fileURLToPath(new URL('../../..', import.meta.url));
const outDir = join(dir, 'store-assets');
const fontsDir = join(clientDir, 'node_modules/@fontsource-variable/archivo');

// ---------------------------------------------------------------------------------------------
// Paleta de marca (solo estos tonos y sus tintes) y medidas de la composición
// ---------------------------------------------------------------------------------------------

const C = {navy: '#123F68', cyan: '#17B6D3', cyanSoft: '#E8F8FC', secondary: '#5D748B', text: '#102A43', bg: '#F4F8FB', border: '#D9E5EF'};
const SHADOW = '0 12px 32px rgba(18,63,104,.10), 0 2px 8px rgba(18,63,104,.06)';

const SHOT = {w: 1280, h: 800};
const MARGIN = 32;
const HEAD_H = 110;
const WIN = {x: MARGIN, y: HEAD_H, w: SHOT.w - 2 * MARGIN, h: SHOT.h - HEAD_H - MARGIN}; // 1216 x 658
const BAR_H = 46; // barra del navegador (incluye su línea inferior)
const PANEL_W = 380; // ancho CSS real del panel
const CONTENT_H = WIN.h - 2 - BAR_H; // alto del contenido de la ventana: 610
const SITE_W = WIN.w - 2 - (PANEL_W + 1); // la tienda ocupa el resto: 833

// Perfil de producción de QA Tracker (el que verá cualquier persona usuaria).
const TAB_QA_TRACKER = 'https://www.qa-tracker.online/projects/CAF/about';
const UAT_LINK = 'https://www.qa-tracker.online/uat/cafeterra-demo-token';
// Reloj y zona horaria fijos: las fechas relativas y las horas de las notas no cambian entre ejecuciones.
const NOW = new Date('2026-12-21T15:00:00Z');
const TIMEZONE = 'America/Bogota';

// ---------------------------------------------------------------------------------------------
// Titulares de las capturas
// ---------------------------------------------------------------------------------------------

const SCREENS = [
  {
    file: 'captura-1-inicio.png',
    title: 'Tus pruebas, al costado de la página',
    support: 'Elige pruebas UAT con un enlace o una prueba exploratoria con tu sesión de QA Tracker.',
  },
  {
    file: 'captura-2-uat-lista.png',
    title: 'Todas tus pruebas UAT en una lista',
    support: 'Pega el enlace que te compartieron y sigue el avance de cada prueba.',
  },
  {
    file: 'captura-3-uat-prueba.png',
    title: 'Registra el resultado sin cambiar de pestaña',
    support: 'Marca aprobado, fallido o bloqueado y cuenta qué pasó, escribiendo o por voz.',
  },
  {
    file: 'captura-4-marcar-tapar.png',
    title: 'Marca la captura y tapa lo sensible',
    support: 'Revisa cada imagen antes de guardarla: flechas, formas, texto y bloques opacos.',
  },
  {
    file: 'captura-5-exploratoria.png',
    title: 'Toma notas mientras exploras',
    support: 'Observaciones, bugs, mejoras y preguntas, guardadas en tu ejecución exploratoria.',
  },
];

// ---------------------------------------------------------------------------------------------
// Datos de demostración (proyecto ficticio «Cafeterra · Tienda en línea»)
// ---------------------------------------------------------------------------------------------

const PROJECT = 'Cafeterra · Tienda en línea';
const COUPON_TEXT = 'El cupón CAFE10 se acepta, pero el descuento queda en US$ 0,00 y el total no cambia.';
const STEPS_HTML = '<ol><li>Agregar dos cafés al carrito.</li><li>Escribir el cupón CAFE10 y pulsar «Aplicar».</li><li>El total debería bajar un 10 %.</li></ol>';

/** Las cinco pruebas UAT. `coupon` es el resultado del caso del cupón (en la lista ya está fallido; al abrirlo, sin ejecutar). */
function uatResults(coupon) {
  const row = (documentId, title, result, extra = {}) => ({documentId, result, notes: '', evidenceImage: '', testCase: {title, ...extra}});
  return [
    row('c1', 'Agregar un café al carrito', 'passed'),
    row('c2', 'Ajustar la cantidad en el resumen', 'passed'),
    row('c3', 'Aplicar un cupón de descuento', coupon, {testSteps: STEPS_HTML}),
    row('c4', 'Pagar con una tarjeta guardada', 'blocked'),
    row('c5', 'Ver la confirmación del pedido', 'not_executed'),
  ];
}

const uatDetail = coupon =>
  makeUatDetail({
    title: PROJECT,
    results: uatResults(coupon),
    session: {participantName: 'Equipo de compras', expiresAt: '2027-01-15T23:59:00Z', deliveryNotes: ''},
  });

const NOTE_DAY = '2026-12-21';
const stamp = time => `${NOTE_DAY}T${time}:00.000Z`;
const FUNCTIONALITIES = [{code: 'PAG-1', name: 'Pago con tarjeta', project: {documentId: 'proj1'}}];
// La lista muestra primero la nota más reciente. En la captura 5 la primera queda bajo la barra fija del panel.
const exploratoryRun = () =>
  makeRun({
    documentId: 'run-cafeterra',
    title: 'Exploración del pago',
    updatedAt: stamp('14:40'),
    selectedFunctionalities: ['PAG-1'],
    project: {documentId: 'proj1', key: 'CAF', name: PROJECT},
    notebook: {
      notes: [
        makeNote({
          id: 'n1',
          type: 'Mejora',
          title: 'Mostrar el total junto al botón',
          contentHtml: '<p>Repetir el total junto al botón «Pagar» ahorra subir a revisar el resumen.</p>',
          createdAt: stamp('13:05'),
          updatedAt: stamp('13:05'),
        }),
        makeNote({
          id: 'n2',
          type: 'Bug',
          title: 'El botón «Pagar» no responde',
          contentHtml: '<p>Tras quitar un café del carrito, «Pagar» sigue activo y no muestra ningún aviso.</p>',
          createdAt: stamp('13:40'),
          updatedAt: stamp('13:40'),
        }),
        makeNote({
          id: 'n3',
          type: 'Observación',
          title: 'El envío cambia al elegir la ciudad',
          contentHtml: '<p>El envío estándar pasa de US$ 4,00 a US$ 5,00 y no se avisa del cambio.</p>',
          createdAt: stamp('14:10'),
          updatedAt: stamp('14:10'),
        }),
      ].map(note => ({...note, functionalityId: 'PAG-1'})),
    },
  });
const DRAFT_TEXT = 'Falta el aviso de envío gratis.';

// ---------------------------------------------------------------------------------------------
// PNG: lectura de la cabecera, decodificación mínima y codificador RGB propio
// ---------------------------------------------------------------------------------------------

const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

function readHeader(buffer) {
  if (!buffer.subarray(0, 8).equals(SIGNATURE)) throw new Error('No es un PNG válido (firma incorrecta).');
  return {width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20), depth: buffer[24], colorType: buffer[25]};
}

/** Decodifica un PNG de 8 bits RGB o RGBA sin entrelazado (lo que emite Chromium). Devuelve los bytes por píxel. */
function decodePng(buffer) {
  const {width, height, depth, colorType} = readHeader(buffer);
  if (depth !== 8 || ![2, 6].includes(colorType) || buffer[28] !== 0) throw new Error(`PNG no soportado (profundidad ${depth}, tipo ${colorType}).`);
  const idat = [];
  for (let pos = 8; pos < buffer.length; ) {
    const length = buffer.readUInt32BE(pos);
    if (buffer.toString('latin1', pos + 4, pos + 8) === 'IDAT') idat.push(buffer.subarray(pos + 8, pos + 8 + length));
    pos += 12 + length;
  }
  const bpp = colorType === 6 ? 4 : 3;
  const stride = width * bpp;
  const raw = inflateSync(Buffer.concat(idat));
  const out = Buffer.alloc(height * stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x++) {
      const current = raw[y * (stride + 1) + 1 + x];
      const a = x >= bpp ? out[y * stride + x - bpp] : 0;
      const b = y > 0 ? out[(y - 1) * stride + x] : 0;
      const c = x >= bpp && y > 0 ? out[(y - 1) * stride + x - bpp] : 0;
      let predicted = 0;
      if (filter === 1) predicted = a;
      else if (filter === 2) predicted = b;
      else if (filter === 3) predicted = (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        predicted = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      } else if (filter !== 0) throw new Error(`Filtro PNG desconocido (${filter}).`);
      out[y * stride + x] = (current + predicted) & 255;
    }
  }
  return {width, height, bpp, pixels: out};
}

function chunk(type, data) {
  const head = Buffer.from(type, 'latin1');
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([head, data])));
  return Buffer.concat([length, head, data, crc]);
}

/** Codificador PNG RGB de 8 bits: firma, IHDR, IDAT (filtro 0 por fila + deflate), IEND. */
function encodeRgbPng(width, height, rgb) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // profundidad
  header[9] = 2; // RGB
  const rows = Buffer.alloc(height * (width * 3 + 1));
  for (let y = 0; y < height; y++) rgb.copy(rows, y * (width * 3 + 1) + 1, y * width * 3, (y + 1) * width * 3);
  return Buffer.concat([SIGNATURE, chunk('IHDR', header), chunk('IDAT', deflateSync(rows, {level: 9})), chunk('IEND', Buffer.alloc(0))]);
}

/** Garantiza PNG RGB sin alfa: si Chromium entrega RGBA, se recodifica (y se exige que todo sea opaco). */
function toRgbPng(buffer, label) {
  const {colorType} = readHeader(buffer);
  if (colorType === 2) return buffer;
  const {width, height, bpp, pixels} = decodePng(buffer);
  const rgb = Buffer.alloc(width * height * 3);
  for (let i = 0, j = 0; i < pixels.length; i += bpp, j += 3) {
    if (bpp === 4 && pixels[i + 3] !== 255) throw new Error(`${label}: hay píxeles con transparencia y no se puede quitar el canal alfa.`);
    rgb[j] = pixels[i];
    rgb[j + 1] = pixels[i + 1];
    rgb[j + 2] = pixels[i + 2];
  }
  return encodeRgbPng(width, height, rgb);
}

// ---------------------------------------------------------------------------------------------
// Tipografía Archivo (sin red) y utilidades de página
// ---------------------------------------------------------------------------------------------

const FONT_FAMILY = 'Archivo Variable';

/** @font-face con los .woff2 locales (latin y latin-ext, eje de ancho) incrustados como datos. */
async function fontFaces() {
  const css = await readFile(join(fontsDir, 'wdth.css'), 'utf8');
  const faces = [];
  for (const subset of ['latin-ext', 'latin']) {
    const file = `archivo-${subset}-wdth-normal.woff2`;
    const range = new RegExp(`/\\* archivo-${subset}-wdth-normal \\*/[^}]*?unicode-range: ([^;]+);`, 's').exec(css)?.[1];
    if (!range) throw new Error(`No se encontró el unicode-range de ${file} en wdth.css.`);
    const data = (await readFile(join(fontsDir, 'files', file))).toString('base64');
    faces.push(
      `@font-face{font-family:'${FONT_FAMILY}';font-style:normal;font-weight:100 900;font-stretch:62% 125%;font-display:block;src:url(data:font/woff2;base64,${data}) format('woff2');unicode-range:${range}}`,
    );
  }
  return faces.join('\n');
}

/** Falla con un error claro si Archivo no se cargó (en vez de caer en la fuente del sistema). */
async function assertArchivoLoaded(page) {
  const faces = await page.evaluate(async family => {
    await Promise.all([
      document.fonts.load(`650 34px "${family}"`, 'Aá'),
      document.fonts.load(`400 17px "${family}"`, 'ñó'),
      document.fonts.load(`650 34px "${family}"`, 'Ā'), // fuerza el subconjunto latin-ext
    ]);
    await document.fonts.ready;
    return [...document.fonts].map(face => ({family: face.family.replace(/["']/g, ''), status: face.status}));
  }, FONT_FAMILY);
  const archivo = faces.filter(face => face.family === FONT_FAMILY);
  if (archivo.length < 2 || archivo.some(face => face.status !== 'loaded')) {
    throw new Error(`La tipografía Archivo no se cargó (document.fonts: ${JSON.stringify(faces)}). Revisa @fontsource-variable/archivo en node_modules.`);
  }
}

/** Una página sin red: cualquier petición que no sea data: se aborta y hace fallar la ejecución. */
async function newOfflinePage(browser, viewport) {
  const page = await browser.newPage({viewport, deviceScaleFactor: 1});
  page.external = [];
  await page.route('**/*', route => {
    page.external.push(route.request().url());
    return route.abort();
  });
  return page;
}

async function renderHtml(browser, viewport, html) {
  const page = await newOfflinePage(browser, viewport);
  try {
    await page.setContent(`<!doctype html><html lang="es"><head><meta charset="utf-8"><style>${await FONT_CSS}</style></head><body>${html}</body></html>`);
    await assertArchivoLoaded(page);
    return {page};
  } catch (error) {
    await page.close();
    throw error;
  }
}

const FONT_CSS = fontFaces();
const dataUrl = (buffer, type = 'image/png') => `data:${type};base64,${buffer.toString('base64')}`;
const BASE_CSS = `*{box-sizing:border-box;margin:0;padding:0}html,body{overflow:hidden;font-family:'${FONT_FAMILY}',sans-serif;-webkit-font-smoothing:antialiased}`;

// ---------------------------------------------------------------------------------------------
// La tienda ficticia «Cafeterra · Tienda en línea» (pantalla de pago)
// ---------------------------------------------------------------------------------------------

// Tonos apagados de la misma paleta: debe quedar en segundo plano frente al panel.
const SITE_HTML = `<style>
${BASE_CSS}
body{width:${SITE_W}px;height:${CONTENT_H}px;background:${C.bg};color:${C.secondary}}
header{display:flex;align-items:center;height:52px;padding:0 32px;background:#fff;border-bottom:1px solid ${C.border}}
.brand{font-size:19px;font-weight:650;font-stretch:112%;color:rgba(18,63,104,.72)}
.sub{margin-left:8px;font-size:14px;color:${C.secondary}}
nav{margin-left:auto;display:flex;gap:22px;font-size:13px;color:${C.secondary}}
main{padding:22px 32px}
h2{font-size:22px;font-weight:650;font-stretch:112%;line-height:30px;color:rgba(18,63,104,.72);margin-bottom:14px}
h3{font-size:15px;font-weight:600;line-height:22px;color:rgba(18,63,104,.72);margin-bottom:12px}
.cols{display:flex;gap:24px;align-items:flex-start}
.card{background:#fff;border:1px solid ${C.border};border-radius:10px;padding:18px}
.form{width:440px}.sum{width:305px}
label{display:block;font-size:12px;line-height:16px;margin-bottom:14px}
.inp{height:38px;margin-top:4px;padding:0 12px;display:flex;align-items:center;font-size:14px;color:${C.secondary};background:${C.bg};border:1px solid ${C.border};border-radius:6px}
.two{display:flex;gap:14px}.two label{flex:1}
.row{display:flex;justify-content:space-between;height:30px;align-items:center;font-size:13px;border-bottom:1px solid ${C.border}}
.row b{font-weight:500}
.total{font-size:15px;font-weight:650;color:rgba(18,63,104,.72);border-bottom:0;margin-top:4px}
.btn{margin-top:14px;height:42px;display:flex;align-items:center;justify-content:center;border-radius:8px;background:${C.secondary};color:#fff;font-size:15px;font-weight:600}
</style>
<header><span class="brand">Cafeterra</span><span class="sub">· Tienda en línea</span><nav><span>Cafés</span><span>Accesorios</span><span>Mi carrito (3)</span></nav></header>
<main>
<h2>Finalizar compra</h2>
<div class="cols">
<section class="card form"><h3>Datos de envío</h3>
<label>Correo electrónico<div class="inp" id="email">cliente@cafeterra.example</div></label>
<label>Dirección<div class="inp">Calle de los Cafetos 12, piso 3</div></label>
<div class="two"><label>Ciudad<div class="inp">Medellín</div></label><label>Teléfono<div class="inp">000 000 0000</div></label></div>
</section>
<aside class="card sum"><h3>Resumen del pedido</h3>
<div class="row"><span>Café Huila, 250 g × 1</span><b>US$ 14,50</b></div>
<div class="row"><span>Café Sierra Nevada, 500 g × 1</span><b>US$ 24,00</b></div>
<div class="row"><span>Filtro de papel × 2</span><b>US$ 6,00</b></div>
<div class="row" id="coupon"><span>Cupón CAFE10</span><b>US$ 0,00</b></div>
<div class="row"><span>Envío</span><b>US$ 4,00</b></div>
<div class="row total"><span>Total</span><span>US$ 48,50</span></div>
<div class="btn">Pagar</div>
</aside>
</div>
</main>`;

/** Renderiza la tienda a 833 x 610 (la captura que «hace» el panel y la mitad izquierda de la ventana). */
async function renderSite(browser) {
  const {page} = await renderHtml(browser, {width: SITE_W, height: CONTENT_H}, SITE_HTML);
  try {
    // Zonas de interés como fracción (0 a 1) de la imagen, para dibujar encima en el editor de capturas.
    const zones = await page.evaluate(
      ({w, h}) => {
        const frac = selector => {
          const box = document.querySelector(selector).getBoundingClientRect();
          return {x0: box.left / w, y0: box.top / h, x1: box.right / w, y1: box.bottom / h};
        };
        return {email: frac('#email'), coupon: frac('#coupon')};
      },
      {w: SITE_W, h: CONTENT_H},
    );
    return {png: await page.screenshot({type: 'png'}), zones};
  } finally {
    await page.close();
  }
}

// ---------------------------------------------------------------------------------------------
// El panel real, con el arnés de las pruebas
// ---------------------------------------------------------------------------------------------

const FORBIDDEN = /localhost|127\.0\.0\.1|synthetic|ejemplo|\blocal\b|token|cafeterra-demo/i;

/** Abre el panel a 380 x CONTENT_H con el reloj y la zona horaria fijos, ejecuta `steps` y devuelve la captura. */
async function shootPanel(harness, label, options, steps) {
  let image;
  await harness.open(
    {
      ...options,
      viewport: {width: PANEL_W, height: CONTENT_H},
      prepare: async (page, ctx) => {
        await page.clock.setFixedTime(NOW);
        const cdp = await page.context().newCDPSession(page);
        await cdp.send('Emulation.setTimezoneOverride', {timezoneId: TIMEZONE});
        await options.prepare?.(page, ctx);
      },
    },
    async (page, ctx) => {
      await steps(page, ctx);
      await page.mouse.move(2, 2); // sin resaltados de ratón sobre ningún elemento
      await page.waitForTimeout(250); // transiciones y foco
      const visible = await page.evaluate(() =>
        [document.body.innerText, ...[...document.querySelectorAll('input,textarea')].map(el => `${el.placeholder} ${el.value}`), ...[...document.querySelectorAll('img')].map(el => el.alt)].join('\n'),
      );
      const found = FORBIDDEN.exec(visible);
      if (found) throw new Error(`${label}: el panel muestra «${found[0]}», que no debe leerse en una imagen de la ficha.`);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      if (overflow) throw new Error(`${label}: el panel tiene desplazamiento horizontal.`);
      image = await page.screenshot({type: 'png', caret: 'hide', animations: 'disabled'});
    },
  );
  return image;
}

/** Desplaza el panel para que `selector` (n-ésima coincidencia) quede justo bajo la barra de contexto, que es fija. */
const scrollBelowBar = (page, selector, index, gap) =>
  page.evaluate(
    ({selector, index, gap}) => {
      const bar = document.querySelector('.context-bar').getBoundingClientRect().height;
      const top = document.querySelectorAll(selector)[index].getBoundingClientRect().top + window.scrollY;
      window.scrollTo(0, Math.max(0, top - bar - gap));
    },
    {selector, index, gap},
  );

/** Desplaza el panel lo justo para que el borde inferior de `selector` quede dentro de la ventana, sin cortarlo. */
const fitBottom = (page, selector) =>
  page.evaluate(selector => {
    const bottom = document.querySelector(selector).getBoundingClientRect().bottom;
    window.scrollTo(0, Math.max(0, window.scrollY + bottom - (window.innerHeight - 2)));
  }, selector);

async function shootAll(harness, site) {
  const shots = [];

  // 1. Inicio
  shots.push(
    await shootPanel(harness, 'captura 1', {tabUrl: ''}, async page => {
      await page.getByRole('heading', {name: '¿Qué vas a probar?'}).waitFor({timeout: 5000});
      // El marcador de ejemplo del campo es de desarrollo: se muestra uno con el dominio real, sin identificador.
      await page.locator('#uat-link').evaluate(input => (input.placeholder = 'https://www.qa-tracker.online/uat/…'));
    }),
  );

  // 2. Lista «Tus pruebas»
  shots.push(
    await shootPanel(
      harness,
      'captura 2',
      {tabUrl: '', prepare: async (page, ctx) => void (await uatApi(page, ctx, {origin: PROD_API, detail: uatDetail('failed')}))},
      async page => {
        await openUat(page, UAT_LINK);
        await page.getByText('Equipo de compras · 4 de 5 con resultado').waitFor({timeout: 5000});
        await fitBottom(page, '.case-list ~ button');
      },
    ),
  );

  // 3. Una prueba con resultado «Fallido» y comentario
  shots.push(
    await shootPanel(
      harness,
      'captura 3',
      {tabUrl: '', prepare: async (page, ctx) => void (await uatApi(page, ctx, {origin: PROD_API, detail: uatDetail('not_executed')}))},
      async page => {
        await openUat(page, UAT_LINK);
        await openCase(page, 'Aplicar un cupón de descuento');
        await page.getByRole('radio', {name: 'Fallido', exact: true}).check();
        await uatEditorOf(page).fill(COUPON_TEXT);
        await page.getByText('Cambios sin guardar').first().waitFor({timeout: 5000});
        await scrollBelowBar(page, 'section[aria-labelledby="case-title"]', 0, 12);
      },
    ),
  );

  // 4. «Marcar o tapar» sobre una captura de la tienda
  shots.push(
    await shootPanel(
      harness,
      'captura 4',
      {tabUrl: '', prepare: async (page, ctx) => void (await uatApi(page, ctx, {origin: PROD_API, detail: uatDetail('not_executed')}))},
      async page => {
        await openUat(page, UAT_LINK);
        await openCase(page, 'Aplicar un cupón de descuento');
        await page.evaluate(image => (window.fixture.captureImage = image), dataUrl(site.png));
        await page.getByRole('button', {name: 'Capturar pantalla', exact: true}).click();
        await page.getByRole('img', {name: 'Vista previa de la captura'}).waitFor({timeout: 5000});
        await openMarker(page);
        const {email, coupon} = site.zones;
        await chooseEditorTool(page, 'Rectángulo');
        await dragOnEditor(page, [coupon.x0 - 0.008, coupon.y0 + 0.004], [coupon.x1 + 0.008, coupon.y1 - 0.004]);
        await chooseEditorTool(page, 'Tapar');
        await dragOnEditor(page, [email.x0 + 0.01, email.y0 + 0.012], [email.x1 - 0.01, email.y1 - 0.012]);
        await captureEditor(page).waitFor();
      },
    ),
  );

  // 5. Ejecución exploratoria con notas y el editor de nota
  shots.push(
    await shootPanel(
      harness,
      'captura 5',
      {
        tabUrl: TAB_QA_TRACKER,
        prepare: async (page, ctx) => void (await exploratoryApi(page, ctx, {origin: PROD_API, runs: [exploratoryRun()], functionalities: FUNCTIONALITIES})),
      },
      async page => {
        await page.getByLabel('Voy a trabajar con datos reales (producción).').check();
        await connectExplorer(page);
        await openRun(page, 'Exploración del pago');
        await page.getByRole('heading', {name: 'Notas guardadas (3)'}).waitFor({timeout: 5000});
        await editorOf(page).fill(DRAFT_TEXT);
        await page.getByText('Cambios sin guardar').first().waitFor({timeout: 5000});
        // La primera nota queda bajo la barra de contexto: se ven las otras dos y el editor con su texto.
        await scrollBelowBar(page, '.note-item', 1, -6);
      },
    ),
  );

  return shots;
}

// ---------------------------------------------------------------------------------------------
// Composición de cada captura (1280 x 800)
// ---------------------------------------------------------------------------------------------

async function compose(browser, {title, support}, panelPng, sitePng, iconPng) {
  const html = `<style>
${BASE_CSS}
html,body{width:${SHOT.w}px;height:${SHOT.h}px;background:${C.bg}}
.head{position:absolute;left:${MARGIN}px;top:0;width:${SHOT.w - 2 * MARGIN}px;height:${HEAD_H}px;padding-top:24px}
h1{font-size:34px;line-height:42px;font-weight:650;font-stretch:112%;color:${C.navy};white-space:nowrap}
.support{margin-top:6px;font-size:17px;line-height:24px;font-weight:400;color:${C.secondary};white-space:nowrap}
.win{position:absolute;left:${WIN.x}px;top:${WIN.y}px;width:${WIN.w}px;height:${WIN.h}px;background:#fff;border:1px solid ${C.border};border-radius:12px;overflow:hidden;box-shadow:${SHADOW}}
.bar{height:${BAR_H}px;display:flex;align-items:center;padding:0 12px 0 16px;border-bottom:1px solid ${C.border};background:#fff}
.dots{display:flex;gap:8px}.dots i{display:block;width:12px;height:12px;border-radius:50%}
.url{margin-left:22px;width:440px;height:28px;display:flex;align-items:center;padding:0 14px;border-radius:14px;background:${C.bg};border:1px solid ${C.border};font-size:13px;color:${C.secondary}}
.ext{margin-left:auto;width:36px;height:36px;display:flex;align-items:center;justify-content:center;border-radius:8px;background:${C.cyanSoft};border:1px solid rgba(23,182,211,.55)}
.ext img{display:block;width:32px;height:32px}
.body{display:flex;height:${CONTENT_H}px}
.site{display:block;width:${SITE_W}px;height:${CONTENT_H}px}
.panel{width:${PANEL_W + 1}px;height:${CONTENT_H}px;border-left:1px solid ${C.border}}
.panel img{display:block;width:${PANEL_W}px;height:${CONTENT_H}px}
</style>
<div class="head"><h1 id="title">${title}</h1><p class="support" id="support">${support}</p></div>
<div class="win">
<div class="bar"><div class="dots"><i style="background:rgba(18,63,104,.22)"></i><i style="background:rgba(23,182,211,.45)"></i><i style="background:${C.border}"></i></div><div class="url">cafeterra.example/checkout</div><div class="ext"><img src="${dataUrl(iconPng)}" alt=""></div></div>
<div class="body"><img class="site" src="${dataUrl(sitePng)}" alt=""><div class="panel"><img src="${dataUrl(panelPng)}" alt=""></div></div>
</div>`;
  const {page} = await renderHtml(browser, {width: SHOT.w, height: SHOT.h}, html);
  try {
    const fits = await page.evaluate(() =>
      ['title', 'support'].map(id => {
        const el = document.getElementById(id);
        const lineHeight = parseFloat(getComputedStyle(el).lineHeight);
        return {id, overflow: el.scrollWidth > el.clientWidth, lines: Math.round(el.getBoundingClientRect().height / lineHeight), right: el.scrollWidth};
      }),
    );
    for (const item of fits) {
      if (item.overflow || item.lines !== 1) throw new Error(`«${item.id}» no cabe en una línea (${item.lines} líneas, ancho ${item.right}px): ${title}`);
    }
    const bad = await page.evaluate(() => [...document.images].filter(img => !img.complete || !img.naturalWidth).length);
    if (bad) throw new Error('Alguna imagen de la composición no se cargó.');
    const png = await page.screenshot({type: 'png', animations: 'disabled'});
    if (page.external.length) throw new Error(`La composición intentó salir a la red: ${page.external.join(', ')}`);
    return png;
  } finally {
    await page.close();
  }
}

// ---------------------------------------------------------------------------------------------
// Imagen promocional (440 x 280)
// ---------------------------------------------------------------------------------------------

async function makePromo(browser, iconPng) {
  const html = `<style>
${BASE_CSS}
html,body{width:440px;height:280px;background:${C.navy}}
.col{height:280px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}
.mark{width:88px;height:88px;border-radius:20px;background:#fff;display:flex;align-items:center;justify-content:center}
.mark img{display:block;width:64px;height:64px}
h1{margin-top:20px;font-size:27px;line-height:32px;font-weight:650;font-stretch:112%;color:#fff;white-space:nowrap}
.rule{margin-top:12px;width:44px;height:3px;border-radius:2px;background:${C.cyan}}
p{margin-top:14px;font-size:17px;line-height:24px;color:${C.cyanSoft}}
</style>
<div class="col"><div class="mark"><img src="${dataUrl(iconPng)}" alt=""></div><h1 id="name">QA Tracker Assistant</h1><div class="rule"></div><p>Pruebas UAT y exploratorias<br>desde el panel lateral</p></div>`;
  const {page} = await renderHtml(browser, {width: 440, height: 280}, html);
  try {
    const overflow = await page.evaluate(() => document.getElementById('name').scrollWidth > document.getElementById('name').clientWidth || document.documentElement.scrollWidth > 440);
    if (overflow) throw new Error('El nombre de la imagen promocional no cabe.');
    return await page.screenshot({type: 'png', animations: 'disabled'});
  } finally {
    await page.close();
  }
}

// ---------------------------------------------------------------------------------------------
// Logo (300 x 300): el emblema centrado sobre blanco
// ---------------------------------------------------------------------------------------------

const LOGO_SOURCE = join(clientDir, 'src/assets/logo.png'); // 512 x 512, el emblema mide unos 170 px
const LOGO_SIZE = 300;
const LOGO_TARGET = 0.78; // fracción del lienzo que se desearía ocupar
const LOGO_WHITE_POINT = 249; // los píxeles de fondo (≈ 253) pasan a 255
const LOGO_MAX_SCALE = 1.15; // no se amplía más que esto: se prefiere dejar más margen blanco

async function makeLogo(browser) {
  const page = await newOfflinePage(browser, {width: LOGO_SIZE, height: LOGO_SIZE});
  try {
    await page.setContent('<!doctype html><body style="margin:0"></body>');
    const result = await page.evaluate(
      async ({source, size, target, maxScale, whitePoint}) => {
        const image = new Image();
        image.src = source;
        await image.decode();
        const probe = document.createElement('canvas');
        probe.width = image.naturalWidth;
        probe.height = image.naturalHeight;
        const pctx = probe.getContext('2d');
        pctx.drawImage(image, 0, 0);
        // Recuadro del emblema: píxeles no blancos por encima del texto «QA Tracker» (que empieza hacia el 60 % del alto).
        const limit = Math.round(image.naturalHeight * 0.58);
        const data = pctx.getImageData(0, 0, image.naturalWidth, limit).data;
        let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
        for (let y = 0; y < limit; y++) {
          for (let x = 0; x < image.naturalWidth; x++) {
            const i = (y * image.naturalWidth + x) * 4;
            if (Math.min(data[i], data[i + 1], data[i + 2]) < 225) {
              x0 = Math.min(x0, x);
              y0 = Math.min(y0, y);
              x1 = Math.max(x1, x);
              y1 = Math.max(y1, y);
            }
          }
        }
        // El fondo del logo no es blanco puro (≈ 253): se lleva a blanco para que no se dibuje un recuadro tenue.
        const all = pctx.getImageData(0, 0, probe.width, probe.height);
        for (let i = 0; i < all.data.length; i += 4) {
          for (let k = 0; k < 3; k++) all.data[i + k] = Math.min(255, Math.round((all.data[i + k] * 255) / whitePoint));
        }
        pctx.putImageData(all, 0, 0);
        const bw = x1 - x0 + 1;
        const bh = y1 - y0 + 1;
        const scale = Math.min(maxScale, (size * target) / Math.max(bw, bh));
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, size, size);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        const dw = bw * scale;
        const dh = bh * scale;
        ctx.drawImage(probe, x0, y0, bw, bh, Math.round((size - dw) / 2), Math.round((size - dh) / 2), Math.round(dw), Math.round(dh));
        return {png: canvas.toDataURL('image/png'), bbox: {bw, bh}, scale, occupied: Math.max(dw, dh) / size};
      },
      {source: dataUrl(await readFile(LOGO_SOURCE)), size: LOGO_SIZE, target: LOGO_TARGET, maxScale: LOGO_MAX_SCALE, whitePoint: LOGO_WHITE_POINT},
    );
    if (page.external.length) throw new Error(`El logo intentó salir a la red: ${page.external.join(', ')}`);
    console.log(`logo: emblema de ${result.bbox.bw} x ${result.bbox.bh} px en el origen, ampliado x${result.scale.toFixed(2)}, ocupa el ${(result.occupied * 100).toFixed(0)} % del lienzo`);
    return Buffer.from(result.png.replace(/^data:image\/png;base64,/, ''), 'base64');
  } finally {
    await page.close();
  }
}

// ---------------------------------------------------------------------------------------------
// Ejecución
// ---------------------------------------------------------------------------------------------

const iconPng = {32: await readFile(join(dir, 'icons/icon-32.png')), 128: await readFile(join(dir, 'icons/icon-128.png'))};
await mkdir(outDir, {recursive: true});

const files = [];
const harness = await startHarness('qa-store-images-');
const browser = await chromium.launch({channel: 'chromium', headless: true});
try {
  const site = await renderSite(browser);
  const panels = await shootAll(harness, site);
  for (const [index, screen] of SCREENS.entries()) {
    files.push([screen.file, toRgbPng(await compose(browser, screen, panels[index], site.png, iconPng[32]), screen.file), {width: SHOT.w, height: SHOT.h, rgb: true}]);
  }
  files.push(['promo-440x280.png', toRgbPng(await makePromo(browser, iconPng[128]), 'promo'), {width: 440, height: 280, rgb: true}]);
  files.push(['logo-300.png', await makeLogo(browser), {width: LOGO_SIZE, height: LOGO_SIZE, rgb: false}]);
} finally {
  await browser.close();
  await harness.close();
}

for (const [name, buffer, expected] of files) {
  const header = readHeader(buffer);
  if (header.width !== expected.width || header.height !== expected.height) throw new Error(`${name}: mide ${header.width}x${header.height}, se esperaba ${expected.width}x${expected.height}.`);
  if (expected.rgb && (header.colorType !== 2 || header.depth !== 8)) throw new Error(`${name}: debe ser PNG RGB de 8 bits (tipo ${header.colorType}, profundidad ${header.depth}).`);
  if (buffer.length >= 1024 * 1024) throw new Error(`${name}: pesa ${buffer.length} bytes (límite 1 MB).`);
  await writeFile(join(outDir, name), buffer);
  console.log(`store-assets/${name}  ${header.width}x${header.height}  tipo de color ${header.colorType}  profundidad ${header.depth}  ${buffer.length} bytes`);
}
