// Arnés compartido por las pruebas de interfaz (ui.test.mjs y ui-smoke.test.mjs).
//
// Compila el panel real con esbuild, lo sirve en local con la CSP del manifiesto y lo abre en Chromium
// con un `window.chrome` simulado y respuestas HTTP sintéticas. No hay red real: toda URL que no sea el
// panel o una respuesta sintética se aborta y hace fallar la prueba. Los temporales viven bajo
// `%LOCALAPPDATA%/hermes/cache/scratch`, nunca en un perfil real.
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {chromium} from '@playwright/test';
import {mkdir, mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {buildEditorStyles} from '../scripts/editor-styles.mjs';

export const dir = fileURLToPath(new URL('..', import.meta.url));
export const scratch = join(process.env.LOCALAPPDATA, 'hermes', 'cache', 'scratch');
export const STORE_KEY = '__qaFixtureStore';
export const LOCAL_API = 'http://localhost:1338';
export const PROD_API = 'https://api-production-cd96.up.railway.app';

/** Compila el panel y arranca el servidor y el navegador. Devuelve `open(options, run)` y `close()`. */
export async function startHarness(prefix = 'qa-panel-') {
  await mkdir(scratch, {recursive: true});
  const tmp = await mkdtemp(join(scratch, prefix));
  await build({
    entryPoints: [join(dir, 'src/panel.tsx')],
    bundle: true,
    outfile: join(tmp, 'panel.js'),
    format: 'esm',
    jsx: 'automatic',
    define: {'import.meta.env': '{}', 'process.env.NODE_ENV': '"production"'},
  });
  // Página de permiso del micrófono (genera también mic-permission.css).
  await build({
    entryPoints: [join(dir, 'src/mic-permission-page.ts')],
    bundle: true,
    outfile: join(tmp, 'mic-permission.js'),
    format: 'esm',
    define: {'import.meta.env': '{}', 'process.env.NODE_ENV': '"production"'},
  });
  // Utilidades del editor de capturas (misma hoja que genera el build de la extensión).
  await writeFile(join(tmp, 'annotate.css'), await buildEditorStyles());
  const csp = JSON.parse(await readFile(join(dir, 'manifest.json'), 'utf8')).content_security_policy.extension_pages;
  const server = createServer(async (request, response) => {
    response.setHeader('Content-Security-Policy', csp);
    if (request.url === '/mic-permission.html') {
      // El HTML real de la extensión, para comprobar también que no lleva scripts en línea.
      response.setHeader('Content-Type', 'text/html');
      response.end(await readFile(join(dir, 'mic-permission.html')));
      return;
    }
    const file =
      {
        '/panel.js': 'panel.js',
        '/panel.css': 'panel.css',
        '/annotate.css': 'annotate.css',
        '/mic-permission.js': 'mic-permission.js',
        '/mic-permission.css': 'mic-permission.css',
      }[request.url] ?? null;
    response.setHeader('Content-Type', file?.endsWith('js') ? 'text/javascript' : file ? 'text/css' : 'text/html');
    response.end(
      file
        ? await readFile(join(tmp, file))
        : '<!doctype html><html lang="es"><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>/* Simula la hoja por defecto de Chrome para chrome-extension:// (body a 75 % y otra familia): por http no existe y ocultaba que el texto base quedaba pequeño. Va antes de las hojas del panel. */body{font-size:75%;font-family:serif}</style><link rel="stylesheet" href="/panel.css"><link rel="stylesheet" href="/annotate.css"></head><body><div id="root"></div><script type="module" src="/panel.js"></script></body></html>',
    );
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({channel: 'chromium', headless: true});

  /**
   * Abre el panel con un `chrome` simulado.
   *
   * options.tabUrl    URL de la pestaña activa (vacía = sin pestaña).
   * options.contains  resultado de `permissions.contains` (para restaurar un enlace UAT al reabrir).
   * options.grant     resultado de `permissions.request` (por defecto true).
   * options.jwt       lo que devuelve la lectura de la sesión de QA Tracker (`null` = sin sesión).
   * options.seed      contenido inicial de `chrome.storage.session`.
   * options.tabGate   `true` = `tabs.query` espera a `fixture.releaseTab()`.
   * options.viewport  tamaño de la ventana (por defecto 390 x 844).
   * options.locale    idioma del navegador (p. ej. 'en-US'; por defecto el de Chromium).
   * options.prepare   función que recibe (page, ctx) antes de abrir la página.
   *
   * `run(page, ctx)` hace la prueba. Al terminar se exige que no haya peticiones externas, violaciones
   * de contrato (credenciales mal enviadas, rutas no previstas), diálogos nativos ni errores de página.
   */
  async function open(options, run) {
    const page = await browser.newPage({viewport: options.viewport ?? {width: 390, height: 844}, locale: options.locale});
    const ctx = {external: [], violations: [], dialogs: [], pageErrors: []};
    const port = String(server.address().port);
    page.on('dialog', async dialog => {
      ctx.dialogs.push(`${dialog.type()}: ${dialog.message()}`);
      await dialog.dismiss();
    });
    page.on('pageerror', error => ctx.pageErrors.push(String(error)));
    await page.route('**/*', async route => {
      if (new URL(route.request().url()).port === port) return route.continue();
      ctx.external.push(route.request().url());
      return route.abort();
    });
    await page.addInitScript(
      ({tabUrl, contains, grant, jwt, seed, tabGate, storeKey}) => {
        const sortKeys = value =>
          Array.isArray(value)
            ? value.map(sortKeys)
            : value && typeof value === 'object'
              ? Object.fromEntries(Object.keys(value).sort().map(key => [key, sortKeys(value[key])]))
              : value;
        // El almacenamiento simulado sobrevive a una recarga de la página (como `storage.session` al reabrir el panel).
        const saved = sessionStorage.getItem(storeKey);
        const store = saved ? JSON.parse(saved) : JSON.parse(JSON.stringify(seed));
        const persist = () => sessionStorage.setItem(storeKey, JSON.stringify(store));
        const listeners = {tabsActivated: [], tabsUpdated: [], windowsFocus: []};
        const event = name => ({
          addListener: listener => listeners[name].push(listener),
          removeListener: listener => {
            listeners[name] = listeners[name].filter(item => item !== listener);
          },
        });
        const fixture = {
          tabUrl,
          contains,
          grant,
          jwt,
          failSet: false,
          captureImage: null,
          captureCalls: 0,
          authReads: 0,
          tabQueries: 0,
          accessLevels: [],
          nativeCalls: [],
          listeners,
          fire: (name, ...args) => listeners[name].forEach(listener => listener(...args)),
          /** Simula que la persona cambia de pestaña activa. */
          changeTab(url) {
            fixture.tabUrl = url;
            fixture.fire('tabsActivated', {tabId: 5});
          },
        };
        if (tabGate) fixture.tabGate = new Promise(resolve => (fixture.releaseTab = resolve));
        window.fixture = fixture;
        window.fixtureCalls = [];
        window.confirm = (...args) => (fixture.nativeCalls.push(['confirm', ...args]), false);
        window.alert = (...args) => void fixture.nativeCalls.push(['alert', ...args]);
        window.prompt = (...args) => (fixture.nativeCalls.push(['prompt', ...args]), null);
        window.chrome = {
          runtime: {getManifest: () => ({version: '0.2.0'})},
          windows: {getCurrent: async () => ({id: 42}), onFocusChanged: event('windowsFocus')},
          permissions: {
            request: async value => {
              window.fixtureCalls.push(['permission', value]);
              return fixture.grant;
            },
            contains: async () => fixture.contains,
          },
          tabs: {
            query: async () => {
              fixture.tabQueries++;
              if (fixture.tabGate) await fixture.tabGate;
              return fixture.tabUrl ? [{id: 5, url: fixture.tabUrl}] : [];
            },
            captureVisibleTab: async () => {
              fixture.captureCalls++;
              if (fixture.captureImage) return fixture.captureImage;
              throw new Error('sin captura');
            },
            onActivated: event('tabsActivated'),
            onUpdated: event('tabsUpdated'),
          },
          scripting: {
            executeScript: async () => {
              fixture.authReads++;
              return [{result: fixture.jwt}];
            },
          },
          storage: {
            local: {
              get: () => {
                throw new Error('storage.local prohibido');
              },
              set: () => {
                throw new Error('storage.local prohibido');
              },
            },
            sync: {
              get: () => {
                throw new Error('storage.sync prohibido');
              },
              set: () => {
                throw new Error('storage.sync prohibido');
              },
            },
            session: {
              setAccessLevel: async value => void fixture.accessLevels.push(value),
              set: async values => {
                if (fixture.failSet) throw new Error('QUOTA_BYTES quota exceeded');
                Object.assign(store, JSON.parse(JSON.stringify(values)));
                persist();
              },
              // Como Chrome: devuelve copias con las claves ordenadas alfabéticamente en todos los niveles.
              get: async key => (key in store ? {[key]: sortKeys(JSON.parse(JSON.stringify(store[key])))} : {}),
              remove: async key => {
                delete store[key];
                persist();
              },
            },
          },
        };
      },
      {
        tabUrl: options.tabUrl ?? '',
        contains: options.contains ?? false,
        grant: options.grant ?? true,
        jwt: options.jwt === undefined ? 'fixture-jwt' : options.jwt,
        seed: options.seed ?? {},
        tabGate: options.tabGate ?? false,
        storeKey: STORE_KEY,
      },
    );
    try {
      await options.prepare?.(page, ctx);
      await page.goto(`http://127.0.0.1:${port}`);
      await run(page, ctx);
      const nativeCalls = await page.evaluate(() => window.fixture.nativeCalls);
      assert.deepEqual(ctx.external, [], 'No debe haber peticiones externas inesperadas');
      assert.deepEqual(ctx.violations, [], 'No debe haber violaciones del contrato con la API');
      assert.deepEqual(ctx.dialogs, [], 'Nunca debe aparecer un diálogo nativo (confirm, alert, prompt)');
      assert.deepEqual(nativeCalls, [], 'Nunca debe llamarse a window.confirm, alert ni prompt');
      assert.deepEqual(ctx.pageErrors, [], 'No debe haber errores sin capturar en la página');
    } finally {
      await page.close();
    }
  }

  async function close() {
    await browser.close();
    await new Promise(resolve => server.close(resolve));
    await rm(tmp, {recursive: true, force: true});
  }

  return {open, close};
}

// ---------------------------------------------------------------------------------------------
// API sintética
// ---------------------------------------------------------------------------------------------

/** Una ejecución exploratoria de ejemplo. `overrides.notebook` mezcla campos del cuaderno. */
export function makeRun(overrides = {}) {
  const {notebook, ...rest} = overrides;
  return {
    documentId: 'run-one',
    title: 'Exploración de ejemplo',
    testType: 'exploratory',
    status: 'in_progress',
    updatedAt: new Date().toISOString(),
    selectedFunctionalities: ['F-1'],
    project: {documentId: 'proj1', key: 'ER', name: 'Enfermedades Raras'},
    exploratoryNotebook: {schemaVersion: 1, revision: 0, state: 'active', conclusionsHtml: '', functionalityStates: {}, notes: [], ...notebook},
    ...rest,
  };
}

/** Una nota guardada de ejemplo. */
export function makeNote(overrides = {}) {
  const stamp = '2025-01-02T10:00:00.000Z';
  return {id: 'note-1', functionalityId: 'F-1', type: 'Observación', title: '', contentHtml: '<p>Contenido</p>', createdAt: stamp, updatedAt: stamp, ...overrides};
}

/**
 * Intercepta la API autenticada (ejecuciones exploratorias). `state.behavior` cambia el comportamiento en caliente:
 * networkDown, listStatus, runStatus, namesStatus, failWrite (aborta el guardado de una nota),
 * failTransition (aborta un cambio de estado), conflict (409 al guardar), putGate (promesa que retiene el guardado).
 * IA (se registra en `state.aiRequests`): aiResult (respuesta), aiError ({status, message, code}), aiGate (la retiene).
 */
export async function exploratoryApi(page, ctx, {runs = [makeRun()], functionalities, origin = LOCAL_API} = {}) {
  const state = {
    runs,
    functionalities: functionalities ?? [{code: 'F-1', name: 'Inicio de sesión', project: {documentId: 'proj1'}}],
    puts: [],
    noteWrites: [],
    transitions: [],
    catalogReads: 0,
    aiRequests: [],
    behavior: {},
    run: id => state.runs.find(run => run.documentId === (id ?? state.runs[0].documentId)),
    notebook: id => state.run(id).exploratoryNotebook,
  };
  await page.route(`${origin}/**`, async route => {
    const request = route.request();
    const url = new URL(request.url());
    const {behavior} = state;
    if (request.headers().authorization !== 'Bearer fixture-jwt') ctx.violations.push(`Sin credencial: ${request.method()} ${url.pathname}`);
    if (behavior.networkDown) return route.abort();
    const reject = status => route.fulfill({status, json: {error: {message: 'secret-internal-detail'}}});
    const exploration = /^\/api\/test-runs\/([^/]+)\/exploration$/.exec(url.pathname);
    if (request.method() === 'PUT' && exploration) {
      const run = state.run(exploration[1]);
      const {notebook: sent, expectedRevision} = request.postDataJSON().data;
      const current = run.exploratoryNotebook;
      const record = {expectedRevision, notebook: sent};
      const isTransition = sent.state !== current.state;
      state.puts.push(record);
      (isTransition ? state.transitions : state.noteWrites).push(record);
      if (behavior.putGate) await behavior.putGate;
      if (behavior.conflict) return reject(409);
      if (isTransition ? behavior.failTransition : behavior.failWrite) return route.abort();
      Object.assign(current, sent, {revision: current.revision + 1});
      if (sent.state === 'completed') run.status = 'final';
      return route.fulfill({json: {data: current}});
    }
    if (request.method() === 'GET' && url.pathname === '/api/test-runs') {
      if (behavior.listStatus) return reject(behavior.listStatus);
      return route.fulfill({json: {data: state.runs, meta: {pagination: {page: 1, pageCount: 1}}}});
    }
    const single = /^\/api\/test-runs\/([^/]+)$/.exec(url.pathname);
    if (request.method() === 'GET' && single) {
      if (behavior.runStatus) return reject(behavior.runStatus);
      const run = state.run(single[1]);
      return run ? route.fulfill({json: {data: run}}) : reject(404);
    }
    if (request.method() === 'GET' && url.pathname === '/api/functionalities') {
      state.catalogReads++;
      if (behavior.namesStatus) return reject(behavior.namesStatus);
      return route.fulfill({json: {data: state.functionalities, meta: {pagination: {page: 1, pageCount: 1}}}});
    }
    if (request.method() === 'POST' && url.pathname === '/api/ai/exploratory-conclusion/generate') {
      state.aiRequests.push(request.postDataJSON().data);
      if (behavior.aiGate) await behavior.aiGate;
      if (behavior.aiError) {
        const {status, message = 'secret-internal-detail', code} = behavior.aiError;
        return route.fulfill({status, json: {error: {message, details: {code}}}});
      }
      return route.fulfill({json: {data: behavior.aiResult ?? {objective: 'Validar el acceso', results: ['Login correcto'], pending: [], nextSteps: [], notesUsed: 1, notesTotal: 1}}});
    }
    ctx.violations.push(`Ruta no prevista: ${request.method()} ${url.pathname}`);
    return route.abort();
  });
  return state;
}

/** Un detalle de enlace UAT de ejemplo con tres pruebas sin ejecutar. */
export function makeUatDetail({session, results, title = 'UAT de ejemplo', status = 'in_progress'} = {}) {
  return {
    session: {
      status: 'active',
      readOnly: false,
      expiresAt: '2099-01-01T00:00:00Z',
      allowResultEditing: true,
      allowCommentEditing: true,
      allowEvidenceUpload: true,
      participantName: 'Ana',
      deliveryNotes: '',
      ...session,
    },
    testRun: {
      documentId: 'uatRun',
      title,
      status,
      results: results ?? [
        {documentId: 'result1', result: 'not_executed', notes: '', evidenceImage: '', testCase: {title: 'Caso uno', testSteps: '<ol><li>Abrir la pantalla</li></ol>', expectedResult: '<p>Se ve el inicio</p>'}},
        {documentId: 'result2', result: 'not_executed', notes: '', evidenceImage: '', testCase: {title: 'Caso dos', description: '<p>Descripción del caso dos</p>'}},
        {documentId: 'result3', result: 'not_executed', notes: '', evidenceImage: '', testCase: {title: 'Caso tres'}},
      ],
    },
  };
}

/**
 * Intercepta la API pública de UAT (sin credenciales). `state.behavior`: networkDown, getStatus, failWrite
 * (aborta el POST), postStatus, gate (retiene la lectura), postGate (retiene el guardado).
 * Finalizar (`POST .../complete`, se registra en `state.completes`): completeStatus (responde con ese estado),
 * failComplete (aborta tras enviar), completeApplies (con failComplete: el servidor sí finaliza), completeGate.
 */
export async function uatApi(page, ctx, {origin = LOCAL_API, detail = makeUatDetail()} = {}) {
  const state = {detail, gets: [], posts: [], writes: [], completes: [], behavior: {}};
  await page.route(`${origin}/api/public-uat/**`, async route => {
    const request = route.request();
    const url = new URL(request.url());
    const {behavior} = state;
    if (request.headers().authorization !== undefined) ctx.violations.push(`UAT público con credenciales: ${url.pathname}`);
    if (behavior.networkDown) return route.abort();
    if (request.method() === 'POST' && url.pathname.endsWith('/complete')) {
      state.completes.push({path: url.pathname, body: request.postDataJSON()});
      if (behavior.completeGate) await behavior.completeGate;
      if (behavior.completeStatus) return route.fulfill({status: behavior.completeStatus, json: {error: {message: 'secret-internal-detail'}}});
      if (!behavior.failComplete || behavior.completeApplies) {
        Object.assign(state.detail.session, {status: 'completed', readOnly: true, completedAt: new Date().toISOString()});
        state.detail.testRun.status = 'final';
      }
      if (behavior.failComplete) return route.abort();
      return route.fulfill({json: {data: state.detail}});
    }
    if (request.method() === 'POST') {
      const body = request.postDataJSON().data;
      state.posts.push({path: url.pathname, body});
      if (behavior.postGate) await behavior.postGate;
      if (behavior.failWrite) return route.abort();
      if (behavior.postStatus) return route.fulfill({status: behavior.postStatus, json: {error: {message: 'secret-internal-detail'}}});
      const result = state.detail.testRun.results.find(item => item.documentId === url.pathname.split('/').pop());
      if (!result) return route.fulfill({status: 404, json: {error: {message: 'not found'}}});
      Object.assign(result, body);
      state.writes.push(body);
      return route.fulfill({json: {data: result}});
    }
    state.gets.push(url.pathname);
    if (behavior.gate) await behavior.gate;
    if (behavior.getStatus) return route.fulfill({status: behavior.getStatus, json: {error: {message: 'secret-internal-detail'}}});
    return route.fulfill({json: {data: state.detail}});
  });
  return state;
}

// ---------------------------------------------------------------------------------------------
// Ayudas de interacción
// ---------------------------------------------------------------------------------------------

export const APP_TAB = 'http://localhost:3002/projects/ER/about';
export const UAT_LINK = 'http://localhost:3002/uat/synthetic-token';

export const noHorizontalScroll = page => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
export const saveStatus = (page, text) => page.locator('.save-status').filter({hasText: text}).waitFor({timeout: 5000});
export const editorOf = page => page.getByRole('textbox', {name: 'Contenido de la nota'});
export const uatEditorOf = page => page.getByRole('textbox', {name: 'Comentarios y evidencia'});

/** Escribe el enlace y abre las pruebas hasta ver la lista «Tus pruebas». */
export async function openUat(page, link = UAT_LINK) {
  await page.getByLabel('Enlace de las pruebas').fill(link);
  await page.getByRole('button', {name: 'Abrir pruebas', exact: true}).click();
  await page.getByRole('heading', {name: 'Tus pruebas'}).waitFor({timeout: 5000});
}

/** Abre una prueba de la lista por su título («Caso uno»). */
export async function openCase(page, title) {
  await page.getByRole('button', {name: new RegExp(`^\\d+\\. ${title}`)}).click();
  await page.getByRole('heading', {name: title}).waitFor({timeout: 5000});
}

/** Pulsa «Conectar con QA Tracker» y espera la lista de ejecuciones. */
export async function connectExplorer(page) {
  await page.getByRole('button', {name: 'Conectar con QA Tracker', exact: true}).click();
  await page.getByRole('heading', {name: 'Ejecuciones exploratorias'}).waitFor({timeout: 5000});
}

/** Abre una ejecución de la lista y espera al editor. */
export async function openRun(page, title = 'Exploración de ejemplo') {
  await page.getByRole('button', {name: new RegExp(title)}).click();
  await page.getByRole('heading', {name: title}).waitFor({timeout: 5000});
  await editorOf(page).waitFor({timeout: 5000});
}

export async function connectAndOpenRun(page, title) {
  await connectExplorer(page);
  await openRun(page, title);
}

/** Borradores respaldados en el `storage.session` simulado. */
export const storedDrafts = page =>
  page.evaluate(storeKey => JSON.parse(sessionStorage.getItem(storeKey) || '{}').assistantDrafts ?? {}, STORE_KEY);
export const storedKeys = page => page.evaluate(storeKey => Object.keys(JSON.parse(sessionStorage.getItem(storeKey) || '{}')), STORE_KEY);

/** Espera (hasta 5 s) a que el respaldo automático tenga `count` borradores. */
export async function waitForDrafts(page, count) {
  await page.waitForFunction(
    ({storeKey, count}) => Object.keys(JSON.parse(sessionStorage.getItem(storeKey) || '{}').assistantDrafts ?? {}).length === count,
    {storeKey: STORE_KEY, count},
    {timeout: 5000},
  );
}

/** Pega una imagen PNG roja de 100 x 100 en el editor (como desde el portapapeles). */
export function pasteRaster(editor) {
  return editor.evaluate(async element => {
    const canvas = document.createElement('canvas');
    canvas.width = 100;
    canvas.height = 100;
    const context = canvas.getContext('2d');
    context.fillStyle = 'red';
    context.fillRect(0, 0, 100, 100);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    const data = new DataTransfer();
    data.items.add(new File([blob], 'clipboard.png', {type: 'image/png'}));
    const event = new ClipboardEvent('paste', {bubbles: true, cancelable: true, clipboardData: data});
    element.dispatchEvent(event);
    return event.defaultPrevented;
  });
}

/** Una imagen PNG roja de 100 x 100 como data URL, para `captureVisibleTab`. */
export function redImage(page) {
  return page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 100;
    canvas.height = 100;
    const context = canvas.getContext('2d');
    context.fillStyle = 'red';
    context.fillRect(0, 0, 100, 100);
    return canvas.toDataURL('image/png');
  });
}

/** Lee el color de un píxel de una imagen del editor. */
export function pixelOf(image, x, y) {
  return image.evaluate(
    async (element, point) => {
      await element.decode();
      const canvas = document.createElement('canvas');
      canvas.width = 100;
      canvas.height = 100;
      const context = canvas.getContext('2d');
      context.drawImage(element, 0, 0);
      return Array.from(context.getImageData(point.x, point.y, 1, 1).data);
    },
    {x, y},
  );
}

/** Diálogo del editor de capturas (vive fuera del panel, en su propia raíz). */
export const captureEditor = page => page.getByRole('dialog', {name: 'Editar captura de pantalla'});

/** Pulsa «Marcar o tapar» y espera a que el editor tenga la imagen cargada. */
export async function openMarker(page) {
  await page.getByRole('button', {name: 'Marcar o tapar', exact: true}).click();
  await captureEditor(page).waitFor({timeout: 5000});
  await captureEditor(page).getByRole('img', {name: 'Imagen que estás editando'}).waitFor({timeout: 5000});
}

/** Arrastra sobre el lienzo del editor entre dos puntos dados como fracción (0 a 1) de su tamaño visible. */
export async function dragOnEditor(page, [fx0, fy0], [fx1, fy1]) {
  const canvas = captureEditor(page).getByRole('img', {name: 'Imagen que estás editando'});
  await canvas.scrollIntoViewIfNeeded();
  const box = await canvas.boundingBox();
  await page.mouse.move(box.x + box.width * fx0, box.y + box.height * fy0);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * ((fx0 + fx1) / 2), box.y + box.height * ((fy0 + fy1) / 2));
  await page.mouse.move(box.x + box.width * fx1, box.y + box.height * fy1);
  await page.mouse.up();
}

/** Elige una herramienta del editor por su nombre («Tapar», «Flecha», «Rectángulo»…). */
export const chooseEditorTool = (page, name) => captureEditor(page).getByRole('button', {name, exact: true}).click();

/** Abre el editor, tapa del 10 % al 60 % de la imagen con «Tapar» y guarda: vuelve a la tarjeta de revisión. */
export async function coverRegion(page) {
  await openMarker(page);
  await chooseEditorTool(page, 'Tapar');
  await dragOnEditor(page, [0.1, 0.1], [0.6, 0.6]);
  await captureEditor(page).getByRole('button', {name: 'Guardar', exact: true}).click();
  await captureEditor(page).waitFor({state: 'detached', timeout: 5000});
}

/** Lee el color de un píxel de un data URL (se decodifica en la propia página). */
export function pixelOfDataUrl(page, dataUrl, x, y) {
  return page.evaluate(
    async ({dataUrl, x, y}) => {
      const image = new Image();
      image.src = dataUrl;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const context = canvas.getContext('2d');
      context.drawImage(image, 0, 0);
      return Array.from(context.getImageData(x, y, 1, 1).data);
    },
    {dataUrl, x, y},
  );
}

// ---------------------------------------------------------------------------------------------
// Dictado por voz y permiso del micrófono (simulados)
// ---------------------------------------------------------------------------------------------

/**
 * Simula el dictado y el permiso del micrófono (se llama en `prepare`, antes de abrir la página).
 *
 * options.permission  estado de `navigator.permissions.query({name:'microphone'})`: 'granted' | 'prompt' | 'denied',
 *                     o 'unavailable' (la consulta lanza un error).
 * options.speech      `false` = el navegador no tiene `webkitSpeechRecognition`.
 * options.mic         qué hace `getUserMedia`: 'allow' (por defecto) | 'dismiss' | 'block' | 'none' (sin micrófono).
 *
 * En la página queda `window.voice`: instances (reconocimientos creados), starts, aborts, created (URLs que se
 * pidieron abrir con `chrome.tabs.create`), queries, setPermission(estado) (dispara `change`), interim(texto),
 * final(texto), fail(codigo); y para la página de permiso: gumCalls, tracks (cada pista con `stopped`) y
 * tabCalls (cierre de la pestaña).
 */
export async function installVoice(page, {permission = 'granted', speech = true, mic = 'allow'} = {}) {
  await page.addInitScript(
    ({permission, speech, mic}) => {
      const status = Object.assign(new EventTarget(), {state: permission});
      const voice = {
        instances: [],
        starts: 0,
        aborts: 0,
        stops: 0,
        created: [],
        queries: 0,
        gumCalls: 0,
        tracks: [],
        tabCalls: [],
        setPermission(state) {
          status.state = state;
          status.dispatchEvent(new Event('change'));
        },
        active: () => [...voice.instances].reverse().find(item => item.running),
        send(instance, items) {
          const results = items.map(item => Object.assign([{transcript: item.text}], {isFinal: item.final}));
          instance.onresult?.({resultIndex: 0, results});
        },
        final(text) {
          const instance = voice.active();
          instance.finals.push({text, final: true});
          voice.send(instance, instance.finals);
        },
        interim(text) {
          const instance = voice.active();
          voice.send(instance, [...instance.finals, {text, final: false}]);
        },
        fail(error) {
          voice.active().onerror?.({error});
        },
      };
      window.voice = voice;
      class FakeRecognition {
        constructor() {
          this.running = false;
          this.finals = [];
          voice.instances.push(this);
        }
        start() {
          voice.starts++;
          this.running = true;
          setTimeout(() => this.onstart?.(), 0);
        }
        stop() {
          voice.stops++;
          setTimeout(() => {
            this.running = false;
            this.onend?.();
          }, 0);
        }
        abort() {
          voice.aborts++;
          this.running = false;
        }
      }
      window.webkitSpeechRecognition = speech ? FakeRecognition : undefined;
      window.SpeechRecognition = undefined;
      navigator.permissions.query = async descriptor => {
        voice.queries++;
        if (descriptor.name !== 'microphone' || permission === 'unavailable') throw new TypeError('no disponible');
        return status;
      };
      window.chrome.runtime.getURL = path => 'chrome-extension://fixture-id/' + path;
      window.chrome.tabs.create = async options => void voice.created.push(options.url);
      window.chrome.tabs.getCurrent = async () => ({id: 77});
      window.chrome.tabs.remove = async id => void voice.tabCalls.push(['remove', id]);
      navigator.mediaDevices.getUserMedia = async constraints => {
        voice.gumCalls++;
        voice.lastConstraints = constraints;
        if (mic === 'allow') {
          const tracks = [{stopped: false, stop() { this.stopped = true; }}, {stopped: false, stop() { this.stopped = true; }}];
          voice.tracks.push(...tracks);
          return {getTracks: () => tracks};
        }
        const name = mic === 'none' ? 'NotFoundError' : 'NotAllowedError';
        throw Object.assign(new Error(mic), {name});
      };
    },
    {permission, speech, mic},
  );
}
