import {test, before, after} from 'node:test';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {deflateSync} from 'node:zlib';
import assert from 'node:assert/strict';
import {
  APP_TAB,
  PROD_API,
  UAT_LINK,
  connectAndOpenRun,
  captureEditor,
  chooseEditorTool,
  connectExplorer,
  coverRegion,
  dragOnEditor,
  editorOf,
  exploratoryApi,
  installVoice,
  makeNote,
  makeRun,
  makeUatDetail,
  noHorizontalScroll,
  openMarker,
  openCase,
  openRun,
  openUat,
  pasteRaster,
  pixelOf,
  pixelOfDataUrl,
  redImage,
  saveStatus,
  dir as extensionDir,
  scratch,
  startHarness,
  storedDrafts,
  storedKeys,
  uatApi,
  uatEditorOf,
  waitForDrafts,
} from './ui-harness.mjs';

// Pruebas de interfaz de la extensión 0.2.0. Cada prueba abre el panel real en Chromium con un `chrome`
// simulado y respuestas HTTP sintéticas (ver ui-harness.mjs). Cualquier petición no prevista, diálogo
// nativo o error de página hace fallar la prueba.
let harness;
before(async () => {
  harness = await startHarness();
});
after(async () => {
  await harness?.close();
});

// ---------------------------------------------------------------------------------------------
// Ayudas locales
// ---------------------------------------------------------------------------------------------

const deferred = () => {
  let resolve;
  const promise = new Promise(done => (resolve = done));
  return {promise, resolve};
};

/** Espera (hasta 5 s) a que se cumpla una condición calculada en Node. */
async function until(condition, message = 'La condición no se cumplió a tiempo') {
  const limit = Date.now() + 5000;
  while (Date.now() < limit) {
    if (await condition()) return;
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  assert.fail(message);
}

/** Color opaco de «Tapar» (#111827) con la tolerancia de la compresión JPEG. */
const isCoverColor = pixel => Math.abs(pixel[0] - 17) < 16 && Math.abs(pixel[1] - 24) < 16 && Math.abs(pixel[2] - 39) < 16;

const main = page => page.locator('main');
const preview = page => page.getByRole('img', {name: 'Vista previa de la captura'});
const button = (page, name) => page.getByRole('button', {name, exact: true});
const navNext = page => page.locator('.case-nav').getByRole('button', {name: 'Siguiente', exact: true});
const navPrevious = page => page.locator('.case-nav').getByRole('button', {name: 'Anterior', exact: true});
const radio = (page, name) => page.getByRole('radio', {name, exact: true});
const dialog = page => page.getByRole('dialog');
const alertWith = (page, text) => page.getByRole('alert').filter({hasText: text});
const statusWith = (page, text) => page.getByRole('status').filter({hasText: text});
const saveNoteButton = page => button(page, 'Guardar nota');
const clickSave = page => saveNoteButton(page).click();

/** Escribe el contenido de una nota y la guarda. */
async function writeAndSave(page, text) {
  await editorOf(page).fill(text);
  await clickSave(page);
  await statusWith(page, 'Nota guardada.').waitFor({timeout: 5000});
}

/** Abre una prueba ya conectada: lo mínimo para probar exploratoria con una ejecución. */
const explorerOptions = (build = {}) => ({
  tabUrl: APP_TAB,
  ...build,
});

const TECHNICAL_DETAILS = /synthetic-sensitive-token|secret-internal-detail|localhost|127\.0\.0\.1|API|404|410|500|fetch|TypeError|undefined/;

// ---------------------------------------------------------------------------------------------
// UAT: abrir el enlace
// ---------------------------------------------------------------------------------------------

test('UAT: el alias público sin www abre sin pestaña activa ni lectura de credenciales y no se puede abrir dos veces', async () => {
  const gate = deferred();
  let uat;
  await harness.open(
    {
      tabUrl: '',
      prepare: async (page, ctx) => {
        uat = await uatApi(page, ctx, {origin: PROD_API});
        uat.behavior.gate = gate.promise;
      },
    },
    async page => {
      await page.getByLabel('Enlace de las pruebas').fill('  https://qa-tracker.online/uat/synthetic.dot_under~dash-token  ');
      const open = button(page, 'Abrir pruebas');
      assert.equal(await open.isDisabled(), false, 'el alias público es válido');
      await open.click();
      try {
        const opening = button(page, 'Abriendo tus pruebas…');
        await opening.waitFor({timeout: 3000});
        assert.equal(await opening.isDisabled(), true, 'no se puede abrir dos veces');
        assert.equal(await page.getByLabel('Enlace de las pruebas').isDisabled(), true);
        await opening.click({force: true});
        await until(() => uat.gets.length === 1);
        assert.equal(uat.gets.length, 1, 'una sola lectura aunque se insista');
      } finally {
        gate.resolve();
      }
      await page.getByRole('heading', {name: 'Tus pruebas'}).waitFor({timeout: 5000});
      assert.deepEqual(uat.gets, ['/api/public-uat/synthetic.dot_under~dash-token']);
      assert.deepEqual(await page.evaluate(() => window.fixtureCalls), [['permission', {origins: ['https://api-production-cd96.up.railway.app/*']}]]);
      assert.equal(await page.evaluate(() => window.fixture.authReads), 0, 'no se lee ninguna credencial');
    },
  );
});

test('UAT: un enlace de producción con www se acepta en local, sin casilla, sin permisos y sin peticiones', async () => {
  await harness.open({}, async page => {
    await page.getByLabel('Enlace de las pruebas').fill('https://www.qa-tracker.online/uat/synthetic-public-link-token');
    assert.equal(await button(page, 'Abrir pruebas').isDisabled(), false);
    assert.equal(await page.getByRole('checkbox').count(), 0);
    assert.equal(await page.getByText('QA Tracker detectado').count(), 0);
    assert.deepEqual(await page.evaluate(() => window.fixtureCalls), []);
  });
});

test('UAT: los enlaces inválidos dan ayuda simple sin pedir permisos ni llamar a la API', async () => {
  const invalidLinks = [
    'https://qa-tracker.online/uat/',
    'https://other.invalid/uat/fixture',
    'http://qa-tracker.online/uat/fixture',
    'https://qa-tracker.online/uat/a?x=1',
    'https://qa-tracker.online/uat/a#',
    'https://user@qa-tracker.online/uat/a',
    'https:qa-tracker.online/uat/a',
    'https://qa-tracker.online/uat/a\\b',
    'https://qa-tracker.online/uat/a%2Fb',
    'https://qa-tracker.online/uat/a b',
    'https://qa-tracker.online/uat/a\tb',
  ];
  const help = 'El enlace está incompleto o no es válido. Copia y pega el enlace completo que te compartieron.';
  await harness.open({}, async page => {
    const input = page.getByLabel('Enlace de las pruebas');
    assert.equal(await page.getByText(help).count(), 0, 'un campo vacío no muestra error');
    for (const value of invalidLinks) {
      await input.fill(value);
      await page.getByText(help, {exact: true}).waitFor({timeout: 2000});
      assert.equal(await button(page, 'Abrir pruebas').isDisabled(), true, value);
    }
    await input.press('Enter');
    await input.fill('');
    assert.equal(await page.getByText(help).count(), 0);
    assert.deepEqual(await page.evaluate(() => window.fixtureCalls), [], 'ningún permiso');
    // Cualquier petición a la API habría quedado registrada como externa y haría fallar la prueba.
  });
});

for (const [status, expected] of [
  [400, 'Ese enlace no es válido. Copia el enlace completo que te compartieron y pégalo de nuevo.'],
  [403, 'Este enlace venció o fue desactivado. Pide uno nuevo a la persona que te lo compartió.'],
  [404, 'No encontramos pruebas con ese enlace. Pide uno nuevo a la persona que te lo compartió.'],
  [410, 'No encontramos pruebas con ese enlace. Pide uno nuevo a la persona que te lo compartió.'],
  [500, 'QA Tracker tuvo un problema al responder. Inténtalo de nuevo en unos minutos.'],
]) {
  test(`UAT: un error ${status} al abrir el enlace muestra solo ayuda en llano, sin detalles técnicos`, async () => {
    await harness.open(
      {prepare: async (page, ctx) => void ((await uatApi(page, ctx)).behavior.getStatus = status)},
      async page => {
        await page.getByLabel('Enlace de las pruebas').fill('http://localhost:3002/uat/synthetic-sensitive-token');
        await button(page, 'Abrir pruebas').click();
        const notice = alertWith(page, expected);
        await notice.waitFor({timeout: 5000});
        assert.equal((await notice.innerText()).replace(/\s*Cerrar aviso\s*/, '').trim(), expected);
        assert.doesNotMatch(await page.locator('main').innerText(), TECHNICAL_DETAILS);
        assert.equal(await button(page, 'Abrir pruebas').isDisabled(), false, 'se puede reintentar');
        assert.equal(await page.getByLabel('Enlace de las pruebas').inputValue(), 'http://localhost:3002/uat/synthetic-sensitive-token');
      },
    );
  });
}

test('UAT: con la red caída se explica sin detalles técnicos y se puede reintentar', async () => {
  await harness.open(
    {prepare: async (page, ctx) => void ((await uatApi(page, ctx)).behavior.networkDown = true)},
    async page => {
      await page.getByLabel('Enlace de las pruebas').fill('http://localhost:3002/uat/synthetic-sensitive-token');
      await button(page, 'Abrir pruebas').click();
      const expected = 'No hay conexión con QA Tracker. Revisa tu internet (o que el servidor esté encendido) e inténtalo de nuevo. Lo que escribiste sigue aquí.';
      await alertWith(page, expected).waitFor({timeout: 5000});
      assert.doesNotMatch(await page.locator('main').innerText(), TECHNICAL_DETAILS);
      assert.equal(await button(page, 'Abrir pruebas').isDisabled(), false);
    },
  );
});

test('UAT: si el navegador no concede el permiso se explica y no se llama a la API', async () => {
  let uat;
  await harness.open(
    {grant: false, prepare: async (page, ctx) => void (uat = await uatApi(page, ctx))},
    async page => {
      await page.getByLabel('Enlace de las pruebas').fill('http://localhost:3002/uat/synthetic-sensitive-token');
      await button(page, 'Abrir pruebas').click();
      await alertWith(page, 'Para abrir las pruebas, el navegador necesita tu permiso. Vuelve a pulsar «Abrir pruebas» y acepta.').waitFor({timeout: 5000});
      assert.equal(uat.gets.length, 0, 'sin permiso no hay lectura');
      assert.doesNotMatch(await page.locator('main').innerText(), /secret|synthetic-sensitive-token|localhost/);
      assert.equal(await button(page, 'Abrir pruebas').isDisabled(), false);
    },
  );
});

test('UAT: «Cambiar enlace» vuelve a Inicio, olvida el enlace y no se restaura al reabrir', async () => {
  await harness.open(
    {contains: true, prepare: async (page, ctx) => void (await uatApi(page, ctx))},
    async page => {
      await openUat(page);
      assert.equal(await page.getByLabel('Enlace de las pruebas').count(), 0, 'el campo desaparece al abrir');
      assert.ok((await storedKeys(page)).includes('assistantLast'));
      await button(page, 'Cambiar enlace').click();
      await page.getByRole('heading', {name: '¿Qué vas a probar?'}).waitFor();
      assert.equal(await page.getByLabel('Enlace de las pruebas').inputValue(), '');
      assert.equal((await storedKeys(page)).includes('assistantLast'), false);
      await page.reload();
      await page.getByRole('heading', {name: '¿Qué vas a probar?'}).waitFor({timeout: 5000});
    },
  );
});

test('UAT: una detección tardía de la pestaña no cambia el enlace elegido ni lee credenciales', async () => {
  await harness.open(
    {
      tabUrl: 'https://qa-tracker-client.sandbox.digheontech.com/projects/QA/about',
      tabGate: true,
      prepare: async (page, ctx) => void (await uatApi(page, ctx)),
    },
    async page => {
      await openUat(page);
      await page.evaluate(() => window.fixture.releaseTab());
      await page.waitForTimeout(400);
      await page.getByRole('heading', {name: 'Tus pruebas'}).waitFor();
      assert.equal(await page.evaluate(() => window.fixture.authReads), 0);
      assert.deepEqual(await page.evaluate(() => window.fixtureCalls), [['permission', {origins: ['http://localhost/*']}]]);
    },
  );
});

// ---------------------------------------------------------------------------------------------
// UAT: trabajar una prueba
// ---------------------------------------------------------------------------------------------

test('UAT: una prueba que deja de estar asignada conserva el texto y la evidencia sin poder guardar', async () => {
  let uat;
  await harness.open(
    {prepare: async (page, ctx) => void (uat = await uatApi(page, ctx))},
    async page => {
      await openUat(page);
      await openCase(page, 'Caso uno');
      await uatEditorOf(page).fill('No perder comentario');
      await page.evaluate(async () => {
        const canvas = document.createElement('canvas');
        canvas.width = 20;
        canvas.height = 20;
        window.fixture.captureImage = canvas.toDataURL('image/png');
      });
      await button(page, 'Capturar pantalla').click();
      await page.getByRole('heading', {name: 'Revisa la captura'}).waitFor({timeout: 5000});
      await button(page, 'Añadir a la prueba').click();
      await uatEditorOf(page).locator('img').waitFor();

      uat.behavior.failWrite = true;
      await button(page, 'Guardar resultado').click();
      await saveStatus(page, 'Sin confirmar');
      // Mientras tanto la prueba deja de estar asignada al enlace.
      uat.detail.testRun.results = [{documentId: 'result9', result: 'not_executed', notes: '', evidenceImage: '', testCase: {title: 'Caso B'}}];
      uat.behavior.failWrite = false;
      await button(page, 'Comprobar guardado').click();
      await page.getByText('Esta prueba ya no está asignada a tu enlace. Tu texto sigue aquí; avisa a quien te lo compartió.').first().waitFor({timeout: 5000});

      assert.match(await uatEditorOf(page).innerText(), /No perder comentario/);
      assert.equal(await uatEditorOf(page).locator('img').count(), 1, 'la evidencia revisada sigue ahí (dentro del comentario)');
      assert.equal(await page.locator('.evidence img').count(), 0, 'y no se repite en un recuadro aparte');
      assert.equal(await button(page, 'Guardar resultado').count(), 0, 'no se puede guardar');
      assert.equal(await button(page, 'Guardar y siguiente').count(), 0);
      assert.equal(uat.writes.length, 0);
      assert.equal(uat.posts.length, 1, 'solo el intento incierto; nada se reenvía');
    },
  );
});

test('UAT: tras una recarga solo se envían los campos cambiados localmente', async () => {
  let uat;
  const detail = makeUatDetail({
    results: [{documentId: 'result1', result: 'passed', notes: '<p>Comentario original</p>', evidenceImage: '', testCase: {title: 'Caso asignado', testSteps: '<p>Paso seguro</p>'}}],
  });
  await harness.open(
    {prepare: async (page, ctx) => void (uat = await uatApi(page, ctx, {detail}))},
    async page => {
      await openUat(page);
      await openCase(page, 'Caso asignado');
      assert.equal(await radio(page, 'Aprobado').isChecked(), true);
      await uatEditorOf(page).fill('Solo cambio local');
      uat.behavior.failWrite = true;
      await button(page, 'Guardar resultado').click();
      await saveStatus(page, 'Sin confirmar');
      // Otra persona cambia el resultado en el servidor mientras tanto.
      detail.testRun.results[0].result = 'failed';
      uat.behavior.failWrite = false;
      await button(page, 'Comprobar guardado').click();
      await statusWith(page, 'Pruebas actualizadas. Tu borrador sigue aquí; revísalo antes de guardar.').waitFor({timeout: 5000});
      assert.equal(await radio(page, 'Fallido').isChecked(), true, 'el resultado que no tocaste sigue al servidor');
      assert.match(await uatEditorOf(page).innerText(), /Solo cambio local/);

      await button(page, 'Guardar resultado').click();
      await statusWith(page, 'Resultado guardado.').waitFor({timeout: 5000});
      assert.deepEqual(uat.writes, [{notes: '<p>Solo cambio local</p>'}], 'solo el comentario, nunca el resultado');
      assert.equal(uat.posts.at(-1).body.result, undefined);
      assert.equal(detail.testRun.results[0].result, 'failed');
      assert.equal(await radio(page, 'Fallido').isChecked(), true);
    },
  );
});

test('UAT: «Actualizar» en la lista trae los cambios de resultado hechos en otro lugar', async () => {
  let uat;
  await harness.open(
    {prepare: async (page, ctx) => void (uat = await uatApi(page, ctx))},
    async page => {
      await openUat(page);
      await page.getByRole('button', {name: /1\. Caso uno/}).getByText('No ejecutado').waitFor();
      uat.detail.testRun.results[0].result = 'blocked';
      await button(page, 'Actualizar').click();
      await page.getByRole('button', {name: /1\. Caso uno/}).getByText('Bloqueado').waitFor({timeout: 5000});
      await page.getByText('Ana · 1 de 3 con resultado').waitFor();
    },
  );
});

test('UAT: guardado incierto bloquea el envío y, con la red caída, «Comprobar guardado» conserva el texto sin detalles técnicos', async () => {
  let uat;
  await harness.open(
    {prepare: async (page, ctx) => void (uat = await uatApi(page, ctx))},
    async page => {
      await openUat(page);
      await openCase(page, 'Caso uno');
      await radio(page, 'Fallido').check();
      await uatEditorOf(page).fill('Conservar mis cambios');
      uat.behavior.failWrite = true;
      await button(page, 'Guardar resultado').click();
      await alertWith(page, 'No pudimos confirmar si se guardó. Pulsa «Comprobar guardado» antes de seguir; no escribas la nota otra vez.').waitFor({timeout: 5000});
      await saveStatus(page, 'Sin confirmar');
      assert.equal(await button(page, 'Guardar resultado').isDisabled(), true, 'no se reenvía solo');
      assert.equal(await button(page, 'Guardar y siguiente').isDisabled(), true);

      uat.behavior.networkDown = true;
      await button(page, 'Comprobar guardado').click();
      await alertWith(page, 'No hay conexión con QA Tracker').waitFor({timeout: 5000});
      const visible = (await page.getByRole('alert').allInnerTexts()).join(' ');
      assert.doesNotMatch(visible, TECHNICAL_DETAILS);
      assert.match(await uatEditorOf(page).innerText(), /Conservar mis cambios/);
      assert.equal(uat.posts.length, 1);

      uat.behavior.networkDown = false;
      await button(page, 'Comprobar guardado').click();
      await statusWith(page, 'Pruebas actualizadas. Tu borrador sigue aquí; revísalo antes de guardar.').waitFor({timeout: 5000});
      assert.equal(await button(page, 'Guardar resultado').isDisabled(), false, 'tras comprobar se puede guardar');
      assert.equal(uat.posts.length, 1, 'comprobar no reenvía nada');
    },
  );
});

test('UAT: «Comprobar guardado» confirma un guardado que sí llegó al servidor sin reenviarlo', async () => {
  let uat;
  await harness.open(
    {prepare: async (page, ctx) => void (uat = await uatApi(page, ctx))},
    async page => {
      await openUat(page);
      await openCase(page, 'Caso uno');
      await radio(page, 'Aprobado').check();
      uat.behavior.failWrite = true;
      await button(page, 'Guardar resultado').click();
      await saveStatus(page, 'Sin confirmar');
      uat.detail.testRun.results[0].result = 'passed'; // el guardado sí había llegado
      await button(page, 'Comprobar guardado').click();
      await statusWith(page, 'Confirmamos que tu resultado sí se guardó.').waitFor({timeout: 5000});
      await saveStatus(page, /^Guardado a las \d\d:\d\d$/);
      assert.equal(uat.posts.length, 1);
    },
  );
});

test('UAT: la evaluación cerrada es de solo lectura y no puede escribir', async () => {
  let uat;
  await harness.open(
    {prepare: async (page, ctx) => void (uat = await uatApi(page, ctx, {detail: makeUatDetail({session: {readOnly: true}})}))},
    async page => {
      await openUat(page);
      await page.getByText('Esta evaluación ya se cerró. Puedes consultarla, pero no cambiarla.').waitFor();
      await openCase(page, 'Caso uno');
      await page.getByText('Abrir la pantalla').waitFor();
      for (const name of ['Aprobado', 'Fallido', 'Bloqueado', 'No ejecutado']) assert.equal(await radio(page, name).isDisabled(), true, name);
      assert.equal(await uatEditorOf(page).getAttribute('contenteditable'), 'false');
      assert.equal(await button(page, 'Guardar resultado').count(), 0);
      assert.equal(await button(page, 'Guardar y siguiente').count(), 0);
      await radio(page, 'Aprobado').press('Control+Enter');
      await page.waitForTimeout(300);
      assert.equal(uat.posts.length, 0);
    },
  );
});

test('UAT: con permiso solo de comentario se envía únicamente notes y no cambia el resultado ni la evidencia', async () => {
  let uat;
  const detail = makeUatDetail({
    session: {allowResultEditing: false, allowEvidenceUpload: false},
    results: [
      {documentId: 'result1', result: 'passed', notes: '<p>Comentario original</p>', evidenceImage: 'https://example.invalid/existing.png', testCase: {title: 'Caso asignado'}},
    ],
  });
  await harness.open(
    {prepare: async (page, ctx) => void (uat = await uatApi(page, ctx, {detail}))},
    async page => {
      await openUat(page);
      await openCase(page, 'Caso asignado');
      for (const name of ['Aprobado', 'Fallido', 'Bloqueado', 'No ejecutado']) assert.equal(await radio(page, name).isDisabled(), true, name);
      await page.getByText('Este enlace no permite cambiar el resultado.').waitFor();
      assert.equal(await button(page, 'Capturar pantalla').count(), 0, 'sin permiso de evidencia no hay captura');
      await uatEditorOf(page).fill('Comentario editado');
      await button(page, 'Guardar resultado').click();
      await statusWith(page, 'Resultado guardado.').waitFor({timeout: 5000});
      assert.deepEqual(uat.writes, [{notes: '<p>Comentario editado</p>'}]);
      assert.equal(detail.testRun.results[0].result, 'passed');
      assert.equal(detail.testRun.results[0].evidenceImage, 'https://example.invalid/existing.png');
    },
  );
});

test('UAT: con permiso solo de resultado el comentario queda bloqueado y se envía solo el resultado', async () => {
  let uat;
  await harness.open(
    {prepare: async (page, ctx) => void (uat = await uatApi(page, ctx, {detail: makeUatDetail({session: {allowCommentEditing: false, allowEvidenceUpload: false}})}))},
    async page => {
      await openUat(page);
      await openCase(page, 'Caso uno');
      await page.getByText('Este enlace no permite escribir comentarios.').waitFor();
      assert.equal(await uatEditorOf(page).getAttribute('contenteditable'), 'false');
      await radio(page, 'Bloqueado').check();
      await page.getByText('Cuenta qué pasó para que el equipo pueda revisarlo.').count(); // sin permiso de comentar no se pide explicación
      assert.equal(await page.getByText('Cuenta qué pasó para que el equipo pueda revisarlo.').count(), 0);
      await button(page, 'Guardar resultado').click();
      await statusWith(page, 'Resultado guardado.').waitFor({timeout: 5000});
      assert.deepEqual(uat.writes, [{result: 'blocked'}]);
    },
  );
});

test('UAT: si el resultado es «Fallido» o «Bloqueado» sin comentario se pide una explicación, sin bloquear el guardado', async () => {
  await harness.open(
    {prepare: async (page, ctx) => void (await uatApi(page, ctx))},
    async page => {
      await openUat(page);
      await openCase(page, 'Caso uno');
      const hint = page.getByText('Cuenta qué pasó para que el equipo pueda revisarlo.');
      assert.equal(await hint.count(), 0);
      await radio(page, 'Fallido').check();
      await hint.waitFor();
      assert.equal(await button(page, 'Guardar resultado').isDisabled(), false, 'la ayuda no bloquea');
      await uatEditorOf(page).fill('Se rompe al abrir');
      assert.equal(await hint.count(), 0);
    },
  );
});

test('UAT: «Descripción», «Precondiciones», «Pasos de prueba» y «Resultado esperado» solo aparecen si tienen contenido', async () => {
  const detail = makeUatDetail({
    results: [
      {
        documentId: 'result1',
        result: 'not_executed',
        notes: '',
        evidenceImage: '',
        functionality: {code: 'AUTH-01', name: 'Inicio de sesión', module: 'Acceso'},
        testCase: {title: 'Caso completo', description: '<p>Describe</p>', preconditions: '<ul><li>Tener usuario</li></ul>', testSteps: '<ol><li>Abrir</li><li>Entrar</li></ol>', expectedResult: '<table><tr><td>Debe verse</td></tr></table>'},
      },
      {documentId: 'result2', result: 'not_executed', notes: '', evidenceImage: '', testCase: {title: 'Caso vacío', description: '<p><br></p>'}},
    ],
  });
  await harness.open(
    {prepare: async (page, ctx) => void (await uatApi(page, ctx, {detail}))},
    async page => {
      await openUat(page);
      await openCase(page, 'Caso completo');
      await page.getByText('Acceso · Inicio de sesión').waitFor();
      for (const heading of ['Descripción', 'Precondiciones', 'Pasos de prueba', 'Resultado esperado']) await page.getByRole('heading', {name: heading}).waitFor();
      assert.equal(await page.locator('.case-section ol li').count(), 2, 'las listas se conservan');
      assert.equal(await page.locator('.case-section table').count(), 1, 'las tablas se conservan');
      await navNext(page).click();
      await page.getByRole('heading', {name: 'Caso vacío'}).waitFor();
      for (const heading of ['Descripción', 'Precondiciones', 'Pasos de prueba', 'Resultado esperado']) assert.equal(await page.getByRole('heading', {name: heading}).count(), 0, heading);
    },
  );
});

test('UAT: «Empezar» abre la primera prueba pendiente y, al terminar todas, indica que se puede finalizar la evaluación', async () => {
  await harness.open(
    {prepare: async (page, ctx) => void (await uatApi(page, ctx))},
    async page => {
      await openUat(page);
      await button(page, 'Empezar').click();
      await page.getByRole('heading', {name: 'Caso uno'}).waitFor();
      for (const title of ['Caso uno', 'Caso dos', 'Caso tres']) {
        await page.getByRole('heading', {name: title}).waitFor();
        await radio(page, 'Aprobado').check();
        await button(page, 'Guardar y siguiente').click();
        await statusWith(page, 'Resultado guardado.').waitFor({timeout: 5000});
      }
      // En la última prueba «Guardar y siguiente» vuelve a la lista.
      await page.getByRole('heading', {name: 'Tus pruebas'}).waitFor({timeout: 5000});
      await page.getByText('Ya registraste el resultado de todas las pruebas. Revísalas y pulsa «Finalizar evaluación» para cerrarla.').waitFor();
      assert.equal(await button(page, 'Empezar').count() + (await page.getByRole('button', {name: /Continuar con la siguiente pendiente/}).count()), 0);
    },
  );
});

test('UAT: «Continuar con la siguiente pendiente» salta a la primera prueba sin resultado', async () => {
  const detail = makeUatDetail();
  detail.testRun.results[0].result = 'passed';
  await harness.open(
    {prepare: async (page, ctx) => void (await uatApi(page, ctx, {detail}))},
    async page => {
      await openUat(page);
      await button(page, 'Continuar con la siguiente pendiente').click();
      await page.getByRole('heading', {name: 'Caso dos'}).waitFor();
      await page.getByText('Prueba 2 de 3').waitFor();
    },
  );
});

test('UAT: un enlace vencido avisa y no permite guardar', async () => {
  let uat;
  await harness.open(
    {prepare: async (page, ctx) => void (uat = await uatApi(page, ctx, {detail: makeUatDetail({session: {expiresAt: '2020-03-04T12:00:00Z'}})}))},
    async page => {
      await openUat(page);
      await page.getByText(/^Este enlace venció el \d{1,2} mar 2020\. Pide uno nuevo a quien te lo compartió\.$/).waitFor();
      await openCase(page, 'Caso uno');
      assert.equal(await radio(page, 'Aprobado').isDisabled(), true, 'vencido: el resultado está bloqueado');
      assert.equal(await button(page, 'Guardar resultado').count(), 0, 'vencido: no hay botones de guardar');
      assert.equal(uat.posts.length, 0);
    },
  );
});

// ---------------------------------------------------------------------------------------------
// UAT: borradores, avisos de cambios sin guardar, desplazamiento y barra de contexto
// ---------------------------------------------------------------------------------------------

test('UAT: al reabrir el panel vuelve a la prueba abierta y, sin el permiso concedido, vuelve a Inicio sin llamar a la API', async () => {
  let uat;
  await harness.open(
    {contains: true, prepare: async (page, ctx) => void (uat = await uatApi(page, ctx))},
    async page => {
      await openUat(page);
      await openCase(page, 'Caso dos');
      await page.reload();
      await page.getByRole('heading', {name: 'Caso dos'}).waitFor({timeout: 5000});
      await page.getByText('Prueba 2 de 3').waitFor();
      assert.equal(await page.evaluate(() => window.fixtureCalls.length), 0, 'reabrir nunca pide permisos');
      await button(page, '‹ Lista de pruebas').click();
      await page.reload();
      await page.getByRole('heading', {name: 'Tus pruebas'}).waitFor({timeout: 5000});
    },
  );
  await harness.open(
    {
      contains: false,
      seed: {assistantLast: {v: 1, mode: 'uat', profileId: 'local', uatUrl: UAT_LINK, caseId: 'result1'}},
      prepare: async (page, ctx) => void (uat = await uatApi(page, ctx)),
    },
    async page => {
      await page.getByRole('heading', {name: '¿Qué vas a probar?'}).waitFor({timeout: 5000});
      await page.waitForTimeout(300);
      assert.equal(uat.gets.length, 0, 'sin permiso confirmado no se consulta el enlace guardado');
      assert.deepEqual(await page.evaluate(() => window.fixtureCalls), [], 'tampoco se pide el permiso solo');
    },
  );
});

test('UAT: Ctrl+Enter guarda el resultado', async () => {
  let uat;
  await harness.open(
    {prepare: async (page, ctx) => void (uat = await uatApi(page, ctx))},
    async page => {
      await openUat(page);
      await openCase(page, 'Caso uno');
      await radio(page, 'Aprobado').press('Control+Enter'); // sin cambios todavía: no guarda
      await radio(page, 'Aprobado').check();
      await uatEditorOf(page).press('Control+Enter');
      await statusWith(page, 'Resultado guardado.').waitFor({timeout: 5000});
      assert.deepEqual(uat.writes, [{result: 'passed'}]);
      await page.getByText('Ctrl + Enter también guarda.').waitFor();
    },
  );
});

test('UAT: el diálogo «Tienes cambios sin guardar en esta prueba» ofrece tres salidas', async () => {
  let uat;
  await harness.open(
    {prepare: async (page, ctx) => void (uat = await uatApi(page, ctx))},
    async page => {
      await openUat(page);
      await openCase(page, 'Caso uno');
      await radio(page, 'Fallido').check();
      await uatEditorOf(page).fill('Texto sin guardar');

      await navNext(page).click();
      await dialog(page).getByText('Tienes cambios sin guardar en esta prueba').waitFor();
      for (const name of ['Guardar y continuar', 'Descartar cambios', 'Seguir editando']) await dialog(page).getByRole('button', {name, exact: true}).waitFor();

      await dialog(page).getByRole('button', {name: 'Seguir editando', exact: true}).click();
      await dialog(page).waitFor({state: 'hidden'});
      await page.getByText('Prueba 1 de 3').waitFor();
      assert.equal(await radio(page, 'Fallido').isChecked(), true, 'seguir editando no pierde nada');

      await navNext(page).click();
      await dialog(page).getByRole('button', {name: 'Guardar y continuar', exact: true}).click();
      await page.getByText('Prueba 2 de 3').waitFor({timeout: 5000});
      assert.deepEqual(uat.writes, [{result: 'failed', notes: '<p>Texto sin guardar</p>'}]);

      await radio(page, 'Aprobado').check();
      await button(page, '‹ Lista de pruebas').click();
      await dialog(page).getByRole('button', {name: 'Descartar cambios', exact: true}).click();
      await page.getByRole('heading', {name: 'Tus pruebas'}).waitFor();
      assert.equal(uat.posts.length, 1, 'descartar no envía nada');
    },
  );
});

test('UAT: «Cambiar enlace» con cambios sin guardar también pregunta', async () => {
  await harness.open(
    {prepare: async (page, ctx) => void (await uatApi(page, ctx))},
    async page => {
      await openUat(page);
      await openCase(page, 'Caso uno');
      await radio(page, 'Aprobado').check();
      await button(page, 'Cambiar enlace').click();
      await dialog(page).getByText('Tienes cambios sin guardar en esta prueba').waitFor();
      await dialog(page).getByRole('button', {name: 'Descartar cambios', exact: true}).click();
      await page.getByRole('heading', {name: '¿Qué vas a probar?'}).waitFor({timeout: 5000});
    },
  );
});

test('UAT: tras «Guardar y siguiente» la lista no marca «Borrador» y al reabrir no se recupera el borrador guardado', async () => {
  await harness.open(
    {contains: true, prepare: async (page, ctx) => void (await uatApi(page, ctx))},
    async page => {
      await openUat(page);
      await openCase(page, 'Caso uno');
      await radio(page, 'Aprobado').check();
      await button(page, 'Guardar y siguiente').click();
      await page.getByText('Prueba 2 de 3').waitFor({timeout: 5000});
      await button(page, '‹ Lista de pruebas').click();
      await page.getByRole('heading', {name: 'Tus pruebas'}).waitFor();
      await page.getByRole('button', {name: /1\. Caso uno/}).getByText('Aprobado').waitFor();
      await page.waitForTimeout(1300); // más que el antirrebote del respaldo (800 ms)
      assert.equal(await page.getByText('Borrador', {exact: true}).count(), 0, 'la prueba guardada no queda marcada como borrador');
      assert.deepEqual(await storedDrafts(page), {}, 'no se reescribe el borrador al salir');

      await page.reload();
      await page.getByRole('heading', {name: 'Tus pruebas'}).waitFor({timeout: 5000});
      await openCase(page, 'Caso uno');
      assert.equal(await page.getByText('Recuperamos un borrador que no habías guardado.').count(), 0);
      assert.equal(await radio(page, 'Aprobado').isChecked(), true);
    },
  );
});

test('UAT: tras «Descartar cambios» la lista no marca «Borrador» y al reabrir no se recupera nada', async () => {
  let uat;
  await harness.open(
    {contains: true, prepare: async (page, ctx) => void (uat = await uatApi(page, ctx))},
    async page => {
      await openUat(page);
      await openCase(page, 'Caso uno');
      await radio(page, 'Fallido').check();
      await uatEditorOf(page).fill('Se descarta');
      await waitForDrafts(page, 1); // el respaldo automático sí llegó a escribirse
      await navNext(page).click();
      await dialog(page).getByRole('button', {name: 'Descartar cambios', exact: true}).click();
      await page.getByText('Prueba 2 de 3').waitFor({timeout: 5000});
      await button(page, '‹ Lista de pruebas').click();
      await page.getByRole('heading', {name: 'Tus pruebas'}).waitFor();
      await page.waitForTimeout(1300);
      assert.equal(await page.getByText('Borrador', {exact: true}).count(), 0);
      assert.deepEqual(await storedDrafts(page), {}, 'el borrador descartado no resucita');

      await page.reload();
      await page.getByRole('heading', {name: 'Tus pruebas'}).waitFor({timeout: 5000});
      await openCase(page, 'Caso uno');
      assert.equal(await page.getByText('Recuperamos un borrador que no habías guardado.').count(), 0);
      assert.equal(await radio(page, 'No ejecutado').isChecked(), true);
      assert.equal(uat.posts.length, 0);
    },
  );
});

test('UAT: la marca «Borrador» solo sale si el respaldo difiere del servidor; uno idéntico se elimina', async () => {
  const differs = {v: 1, savedAt: Date.now(), payload: {result: 'failed', notes: '<p>Cambio pendiente</p>', evidenceImage: ''}};
  const identical = {v: 1, savedAt: Date.now(), payload: {result: 'not_executed', notes: '', evidenceImage: ''}};
  await harness.open(
    {
      seed: {
        assistantDrafts: {
          'uat|local|synthetic-token|result2': differs,
          'uat|local|synthetic-token|result3': identical,
        },
      },
      prepare: async (page, ctx) => void (await uatApi(page, ctx)),
    },
    async page => {
      await openUat(page);
      await page.getByRole('button', {name: /2\. Caso dos/}).getByText('Borrador', {exact: true}).waitFor({timeout: 5000});
      assert.equal(await page.getByRole('button', {name: /3\. Caso tres/}).getByText('Borrador', {exact: true}).count(), 0);
      assert.equal(await page.getByRole('button', {name: /1\. Caso uno/}).getByText('Borrador', {exact: true}).count(), 0);
      await until(async () => Object.keys(await storedDrafts(page)).join() === 'uat|local|synthetic-token|result2', 'el respaldo idéntico debía eliminarse');
      await openCase(page, 'Caso dos');
      await page.getByText('Recuperamos un borrador que no habías guardado.').waitFor();
      assert.equal(await radio(page, 'Fallido').isChecked(), true);
    },
  );
});

test('UAT: respaldo automático por prueba, recuperación y «Descartar borrador»', async () => {
  await harness.open(
    {contains: true, prepare: async (page, ctx) => void (await uatApi(page, ctx))},
    async page => {
      await openUat(page);
      await openCase(page, 'Caso dos');
      await radio(page, 'Bloqueado').check();
      await uatEditorOf(page).fill('Me bloqueó el permiso');
      await waitForDrafts(page, 1);
      const drafts = await storedDrafts(page);
      assert.deepEqual(Object.keys(drafts), ['uat|local|synthetic-token|result2']);
      assert.equal(drafts['uat|local|synthetic-token|result2'].payload.result, 'blocked');

      await page.reload();
      await page.getByRole('heading', {name: 'Caso dos'}).waitFor({timeout: 5000}); // vuelve a la prueba abierta
      await statusWith(page, 'Recuperamos un borrador que no habías guardado.').waitFor();
      assert.equal(await radio(page, 'Bloqueado').isChecked(), true);
      assert.match(await uatEditorOf(page).innerText(), /Me bloqueó el permiso/);
      await page.waitForTimeout(1300);
      assert.equal(await page.getByText('No pudimos respaldar el borrador').count(), 0, 'el aviso de respaldo fallido no aparece cuando sí se guardó');
      await statusWith(page, 'Recuperamos un borrador que no habías guardado.').waitFor();

      await button(page, 'Descartar borrador').click();
      await dialog(page).getByText('Tienes cambios sin guardar en esta prueba').waitFor();
      await dialog(page).getByRole('button', {name: 'Descartar cambios', exact: true}).click();
      await waitForDrafts(page, 0);
      assert.equal(await radio(page, 'No ejecutado').isChecked(), true);
      await saveStatus(page, 'Sin cambios');
    },
  );
});

test('UAT: al volver a la lista con «Descartar cambios» desaparece el aviso de borrador recuperado', async () => {
  const differs = {v: 1, savedAt: Date.now(), payload: {result: 'failed', notes: '<p>Cambio pendiente</p>', evidenceImage: ''}};
  await harness.open(
    {
      seed: {assistantDrafts: {'uat|local|synthetic-token|result2': differs}},
      prepare: async (page, ctx) => void (await uatApi(page, ctx)),
    },
    async page => {
      await openUat(page);
      await openCase(page, 'Caso dos');
      await statusWith(page, 'Recuperamos un borrador que no habías guardado.').waitFor({timeout: 5000});
      await button(page, '‹ Lista de pruebas').click();
      await dialog(page).getByRole('button', {name: 'Descartar cambios', exact: true}).click();
      await page.getByRole('heading', {name: 'Tus pruebas'}).waitFor({timeout: 5000});
      await page.waitForTimeout(1300);
      assert.equal(await page.getByText('Recuperamos un borrador').count(), 0, 'el aviso no sobrevive en la lista');
      assert.equal(await page.getByRole('button', {name: 'Descartar borrador'}).count(), 0);
      assert.equal(await page.getByText('Borrador', {exact: true}).count(), 0, 'la prueba no queda marcada como borrador');
    },
  );
});

test('UAT: al cambiar de prueba la página vuelve arriba y el foco va al título de la prueba nueva', async () => {
  const steps = `<ol>${Array.from({length: 70}, (_, index) => `<li>Paso largo número ${index + 1}</li>`).join('')}</ol>`;
  const detail = makeUatDetail();
  for (const result of detail.testRun.results) result.testCase.testSteps = steps;
  await harness.open(
    {prepare: async (page, ctx) => void (await uatApi(page, ctx, {detail}))},
    async page => {
      const scrollY = () => page.evaluate(() => window.scrollY);
      const focusedId = () => page.evaluate(() => document.activeElement?.id);
      await openUat(page);
      await openCase(page, 'Caso uno');
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      assert.ok((await scrollY()) > 200, 'la página es larga y quedó abajo');

      await navNext(page).click();
      await page.getByText('Prueba 2 de 3').waitFor();
      assert.equal(await scrollY(), 0, '«Siguiente» lleva arriba');
      assert.equal(await focusedId(), 'case-title');

      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await navPrevious(page).click();
      await page.getByText('Prueba 1 de 3').waitFor();
      assert.equal(await scrollY(), 0, '«Anterior» lleva arriba');
      assert.equal(await focusedId(), 'case-title');

      await radio(page, 'Aprobado').check();
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await button(page, 'Guardar y siguiente').click();
      await page.getByText('Prueba 2 de 3').waitFor({timeout: 5000});
      assert.equal(await scrollY(), 0, '«Guardar y siguiente» lleva arriba');
      assert.equal(await focusedId(), 'case-title');
    },
  );
});

test('UAT: tras «Guardar y siguiente» el indicador sigue en «Guardado a las HH:mm» hasta que se cambia algo', async () => {
  await harness.open(
    {prepare: async (page, ctx) => void (await uatApi(page, ctx))},
    async page => {
      await openUat(page);
      await openCase(page, 'Caso uno');
      await saveStatus(page, 'Sin cambios');
      await radio(page, 'Aprobado').check();
      await saveStatus(page, 'Cambios sin guardar');
      await button(page, 'Guardar y siguiente').click();
      await page.getByText('Prueba 2 de 3').waitFor({timeout: 5000});
      await saveStatus(page, /^Guardado a las \d\d:\d\d$/);
      await statusWith(page, 'Resultado guardado.').waitFor();
      await radio(page, 'Fallido').check();
      await saveStatus(page, 'Cambios sin guardar');
    },
  );
});

test('UAT: el indicador pasa por «Sin cambios», «Cambios sin guardar», «Guardando…» y «Guardado a las HH:mm»', async () => {
  const gate = deferred();
  await harness.open(
    {
      prepare: async (page, ctx) => {
        const uat = await uatApi(page, ctx);
        uat.behavior.postGate = gate.promise;
      },
    },
    async page => {
      await openUat(page);
      await openCase(page, 'Caso uno');
      await saveStatus(page, /^Sin cambios$/);
      await radio(page, 'Aprobado').check();
      await saveStatus(page, /^Cambios sin guardar$/);
      await button(page, 'Guardar resultado').click();
      await saveStatus(page, /^Guardando…$/);
      gate.resolve();
      await saveStatus(page, /^Guardado a las \d\d:\d\d$/);
    },
  );
});

test('UAT: las «Indicaciones» solo se muestran en la lista de pruebas, no dentro de una prueba', async () => {
  await harness.open(
    {prepare: async (page, ctx) => void (await uatApi(page, ctx, {detail: makeUatDetail({session: {deliveryNotes: '<p>Lee primero la guía de pruebas</p>'}})}))},
    async page => {
      await openUat(page);
      await page.getByText('Indicaciones', {exact: true}).waitFor();
      await page.getByText('Lee primero la guía de pruebas').waitFor();
      await openCase(page, 'Caso uno');
      assert.equal(await page.getByText('Indicaciones', {exact: true}).count(), 0);
      assert.equal(await page.getByText('Lee primero la guía de pruebas').count(), 0);
      await button(page, '‹ Lista de pruebas').click();
      await page.getByText('Lee primero la guía de pruebas').waitFor();
    },
  );
});

test('UAT: la barra de contexto fija es baja (estado y vencimiento en la misma línea) y el título admite dos líneas', async () => {
  const longTitle = 'Evaluación de aceptación del módulo de facturación electrónica para clientes corporativos';
  await harness.open(
    {prepare: async (page, ctx) => void (await uatApi(page, ctx))},
    async page => {
      await openUat(page);
      await openCase(page, 'Caso uno');
      const bar = page.locator('.context-bar');
      const height = async () => (await bar.boundingBox()).height;
      assert.ok((await height()) <= 140, `la barra con un título de una línea mide ${await height()} px`);
      assert.equal(await bar.evaluate(element => getComputedStyle(element).position), 'sticky');
      const status = await page.locator('.context-meta .save-status').boundingBox();
      const expiry = await page.getByText(/^Vence el /).boundingBox();
      assert.ok(Math.abs(status.y - expiry.y) < 6, 'estado de guardado y vencimiento comparten línea');
      assert.equal(await noHorizontalScroll(page), true);
      await page.setViewportSize({width: 360, height: 844});
      assert.equal(await noHorizontalScroll(page), true);
      assert.ok((await height()) <= 150, 'a 360 px la barra sigue siendo compacta');
    },
  );
  await harness.open(
    {prepare: async (page, ctx) => void (await uatApi(page, ctx, {detail: makeUatDetail({title: longTitle})}))},
    async page => {
      await openUat(page);
      const title = page.locator('.context-title');
      await title.waitFor();
      const clamp = await title.evaluate(element => getComputedStyle(element).webkitLineClamp);
      assert.equal(clamp, '2', 'el título no se recorta a menos de dos líneas');
      const {titleHeight, lineHeight} = await title.evaluate(element => ({titleHeight: element.getBoundingClientRect().height, lineHeight: parseFloat(getComputedStyle(element).lineHeight)}));
      assert.ok(titleHeight >= lineHeight * 1.9, 'un título largo ocupa dos líneas');
      assert.equal(await title.getAttribute('title'), longTitle);
    },
  );
});

// ---------------------------------------------------------------------------------------------
// UAT: imágenes y HTML activo
// ---------------------------------------------------------------------------------------------

test('UAT: pegar una imagen respeta las restricciones de evidencia del enlace', async () => {
  let uat;
  await harness.open(
    {prepare: async (page, ctx) => void (uat = await uatApi(page, ctx, {detail: makeUatDetail({session: {allowEvidenceUpload: false}})}))},
    async page => {
      await openUat(page);
      await openCase(page, 'Caso uno');
      const editor = uatEditorOf(page);
      await editor.fill('Conservar comentario');
      await pasteRaster(editor);
      await statusWith(page, 'Este enlace no permite cambiar imágenes. Se conserva el comentario anterior.').waitFor();
      assert.equal(await page.getByRole('heading', {name: 'Revisa la captura'}).count(), 0);
      assert.match(await editor.innerText(), /Conservar comentario/);
      assert.equal(uat.posts.length, 0);
    },
  );
});

test('UAT: una imagen pegada permitida pasa por la revisión, se guarda como evidencia y no toca el resultado', async () => {
  let uat;
  await harness.open(
    {prepare: async (page, ctx) => void (uat = await uatApi(page, ctx))},
    async page => {
      await openUat(page);
      await openCase(page, 'Caso uno');
      const editor = uatEditorOf(page);
      await editor.fill('Comentario con imagen');
      await pasteRaster(editor);
      await page.getByRole('heading', {name: 'Revisa la captura'}).waitFor({timeout: 5000});
      assert.equal(uat.posts.length, 0);
      await button(page, 'Añadir a la prueba').click();
      await editor.locator('img').waitFor();
      assert.equal(uat.posts.length, 0, 'incluir no guarda');
      await button(page, 'Guardar resultado').click();
      await statusWith(page, 'Resultado guardado.').waitFor({timeout: 5000});
      assert.equal(uat.writes.length, 1);
      assert.match(uat.writes[0].evidenceImage, /^data:image\/jpeg;base64,/);
      assert.match(uat.writes[0].notes, /Comentario con imagen/);
      assert.equal(Object.hasOwn(uat.writes[0], 'result'), false, 'el resultado no cambió');
    },
  );
});

test('UAT: el HTML activo se sanea en el editor y en las secciones de la prueba, y no se admite HTML con imágenes si la evidencia está prohibida', async () => {
  const detail = makeUatDetail({
    session: {allowEvidenceUpload: false},
    results: [
      {
        documentId: 'result1',
        result: 'not_executed',
        notes: '<p>Seguro</p><svg onload="window.unsafe=true"></svg><img src="javascript:alert(1)" onerror="window.unsafe=true"><script>window.unsafe=true</script>',
        evidenceImage: '',
        testCase: {
          title: 'Caso con HTML activo',
          testSteps: '<p>Paso seguro</p><script>window.unsafe=true</script><img src="x" onerror="window.unsafe=true"><svg onload="window.unsafe=true"></svg><a href="javascript:alert(1)">enlace</a>',
          expectedResult: '<b onclick="window.unsafe=true">Resultado esperado</b>',
        },
      },
    ],
  });
  let uat;
  await harness.open(
    {prepare: async (page, ctx) => void (uat = await uatApi(page, ctx, {detail}))},
    async page => {
      await openUat(page);
      await openCase(page, 'Caso con HTML activo');
      await page.getByText('Paso seguro').waitFor();
      assert.equal(await page.evaluate(() => window.unsafe), undefined);
      for (const selector of ['.rich-content script', '.rich-content svg', '.rich-content img', '.rich-content [onerror]', '.rich-content [onclick]', '.rich-content a[href^="javascript"]', '.ProseMirror img', '.ProseMirror script', '.ProseMirror svg'])
        assert.equal(await page.locator(selector).count(), 0, selector);
      await uatEditorOf(page).evaluate(element => {
        const canvas = document.createElement('canvas');
        canvas.width = 1;
        canvas.height = 1;
        const event = new ClipboardEvent('paste', {bubbles: true, clipboardData: new DataTransfer()});
        event.clipboardData.setData('text/html', `<p>Imagen no permitida<img src="${canvas.toDataURL()}"></p>`);
        element.dispatchEvent(event);
      });
      await statusWith(page, 'Este enlace no permite cambiar imágenes').waitFor();
      assert.equal(await page.locator('.ProseMirror img').count(), 0);
      assert.equal(uat.posts.length, 0);
    },
  );
});

// ---------------------------------------------------------------------------------------------
// Exploratoria: conexión y destino
// ---------------------------------------------------------------------------------------------

test('Exploratoria: el destino se detecta por la pestaña y producción exige la casilla antes de conectar', async () => {
  await harness.open(
    {tabUrl: 'https://qa-tracker-client.sandbox.digheontech.com/projects/QA/about', grant: false},
    async page => {
      await page.getByText('QA Tracker detectado: Digheon (producción)').waitFor({timeout: 5000});
      const connect = button(page, 'Conectar con QA Tracker');
      const acknowledge = page.getByRole('checkbox', {name: 'Voy a trabajar con datos reales (producción).'});
      assert.equal(await acknowledge.isChecked(), false);
      assert.equal(await connect.isDisabled(), true, 'sin casilla no se puede conectar');
      assert.deepEqual(await page.evaluate(() => window.fixtureCalls), [], 'no se pide permiso antes de la casilla');
      await acknowledge.check();
      assert.equal(await connect.isDisabled(), false);
      await connect.click();
      await alertWith(page, 'Sin tu permiso el navegador no puede conectar con QA Tracker. Vuelve a pulsar «Conectar con QA Tracker» y acepta el permiso.').waitFor({timeout: 5000});
      const [kind, grant] = (await page.evaluate(() => window.fixtureCalls))[0];
      assert.equal(kind, 'permission');
      assert.deepEqual(grant.origins, ['https://qa-tracker-api.sandbox.digheontech.com/*', 'https://qa-tracker-client.sandbox.digheontech.com/*']);
      assert.equal(await page.evaluate(() => window.fixture.authReads), 0, 'rechazado el permiso no se lee ninguna sesión');
    },
  );
});

test('Exploratoria: una URL desconocida nunca cae en local ni pide permisos de cuenta', async () => {
  await harness.open({tabUrl: 'edge://extensions'}, async page => {
    await page.getByText('1. Abre QA Tracker en una pestaña e inicia sesión.').waitFor();
    assert.equal(await button(page, 'Conectar con QA Tracker').isDisabled(), true);
    assert.equal(await page.getByText('QA Tracker detectado').count(), 0);
    assert.equal(await page.getByRole('checkbox').count(), 0);
    await button(page, 'Conectar con QA Tracker').click({force: true});
    await page.waitForTimeout(300);
    assert.deepEqual(await page.evaluate(() => window.fixtureCalls), []);
    assert.equal(await page.evaluate(() => window.fixture.authReads), 0);
    await page.evaluate(() => window.fixture.changeTab('chrome://extensions'));
    await page.waitForTimeout(400);
    assert.equal(await button(page, 'Conectar con QA Tracker').isDisabled(), true);
  });
});

test('Exploratoria: el permiso de origen rechazado se explica y no hay peticiones ni contraseña', async () => {
  await harness.open({tabUrl: APP_TAB, grant: false}, async page => {
    await page.getByText('QA Tracker detectado: Local (localhost:3002)').waitFor({timeout: 5000});
    assert.equal(await page.getByRole('checkbox').count(), 0, 'local no pide casilla de producción');
    await button(page, 'Conectar con QA Tracker').click();
    await alertWith(page, 'Sin tu permiso el navegador no puede conectar con QA Tracker. Vuelve a pulsar «Conectar con QA Tracker» y acepta el permiso.').waitFor({timeout: 5000});
    assert.deepEqual(await page.evaluate(() => window.fixtureCalls), [['permission', {origins: ['http://localhost/*']}]]);
    assert.equal(await page.locator('input[type=password]').count(), 0);
    assert.equal(await noHorizontalScroll(page), true);
    assert.equal(await button(page, 'Conectar con QA Tracker').isDisabled(), false, 'se puede volver a intentar');
  });
});

test('Exploratoria: sin sesión iniciada en la pestaña se explica qué hacer', async () => {
  await harness.open({tabUrl: APP_TAB, jwt: null}, async page => {
    await button(page, 'Conectar con QA Tracker').click();
    await alertWith(page, 'No encontramos tu sesión en esa pestaña. Inicia sesión en QA Tracker y vuelve a pulsar «Conectar con QA Tracker».').waitFor({timeout: 5000});
    assert.equal(await page.evaluate(() => window.fixture.authReads), 1);
    assert.equal(await page.getByRole('heading', {name: 'Ejecuciones exploratorias'}).count(), 0);
  });
});

test('Inicio: la tarjeta cambia sola al cambiar la pestaña activa, sin pulsar de nuevo el icono', async () => {
  await harness.open(
    {tabUrl: 'edge://extensions', prepare: async (page, ctx) => void (await uatApi(page, ctx))},
    async page => {
      const connect = button(page, 'Conectar con QA Tracker');
      await page.getByText('2. Vuelve a este panel: se detecta automáticamente.').waitFor();
      assert.equal(await connect.isDisabled(), true);

      await page.evaluate(() => window.fixture.changeTab('http://localhost:3002/projects/ER/about'));
      await page.getByText('QA Tracker detectado: Local (localhost:3002)').waitFor({timeout: 3000});
      assert.equal(await connect.isDisabled(), false);

      await page.evaluate(() => window.fixture.changeTab('http://localhost:3000/projects/X'));
      await page.getByText('QA Tracker detectado: Local de pruebas (localhost:3000)').waitFor({timeout: 3000});

      await page.evaluate(() => window.fixture.changeTab('https://www.qa-tracker.online/projects/ER'));
      await page.getByText('QA Tracker detectado: QA Tracker (producción)').waitFor({timeout: 3000});
      assert.equal(await connect.isDisabled(), true, 'producción exige la casilla');
      assert.equal(await page.getByRole('checkbox').count(), 1);

      await page.evaluate(() => window.fixture.changeTab('http://localhost:3002/uat/synthetic-token'));
      await page.getByText('Esta pestaña tiene un enlace de pruebas UAT.').waitFor({timeout: 3000});
      assert.equal(await page.getByText('QA Tracker detectado').count(), 0);

      await page.evaluate(() => window.fixture.changeTab('https://example.com/otra'));
      await page.waitForFunction(() => !document.body.innerText.includes('Esta pestaña tiene un enlace de pruebas UAT.'), null, {timeout: 3000});
      await page.getByText('1. Abre QA Tracker en una pestaña e inicia sesión.').waitFor();

      await page.evaluate(() => window.fixture.changeTab('http://localhost:3002/uat/synthetic-token'));
      await button(page, 'Abrir estas pruebas').click();
      await page.getByRole('heading', {name: 'Tus pruebas'}).waitFor({timeout: 5000});
      assert.equal(await page.evaluate(() => window.fixture.authReads), 0, 'detectar pestañas nunca lee credenciales');
    },
  );
});

test('Exploratoria: el destino conectado queda fijo aunque cambie la pestaña activa', async () => {
  let api;
  await harness.open(
    explorerOptions({prepare: async (page, ctx) => void (api = await exploratoryApi(page, ctx))}),
    async page => {
      await connectAndOpenRun(page);
      await page.evaluate(() => window.fixture.changeTab('http://localhost:3000/projects/another'));
      await page.waitForTimeout(400);
      await writeAndSave(page, 'Conservar destino de la conexión');
      assert.equal(api.noteWrites.length, 1);
      // Cualquier petición a otra API (localhost:1337) habría quedado como externa y fallaría la prueba.
      await button(page, 'Volver a la lista').click();
      await button(page, 'Inicio').click();
      await page.getByText('Conectado a Local (localhost:3002)').waitFor();
      assert.equal(await page.getByText('QA Tracker detectado').count(), 0);
      await button(page, 'Elegir ejecución').click();
      await page.getByRole('heading', {name: 'Ejecuciones exploratorias'}).waitFor();
      await page.getByText('Conectado a Local (localhost:3002)').waitFor();
    },
  );
});

test('Exploratoria: «Desconectar» olvida la sesión y vuelve a pedir conectar', async () => {
  await harness.open(
    explorerOptions({contains: false, prepare: async (page, ctx) => void (await exploratoryApi(page, ctx))}),
    async page => {
      await connectExplorer(page);
      assert.ok((await storedKeys(page)).includes('connection'));
      await button(page, 'Inicio').click();
      await button(page, 'Desconectar').click();
      await page.getByText('QA Tracker detectado: Local (localhost:3002)').waitFor();
      const keys = await storedKeys(page);
      assert.equal(keys.includes('connection'), false);
      assert.equal(keys.includes('assistantLast'), false);
      await page.reload();
      await page.getByRole('heading', {name: '¿Qué vas a probar?'}).waitFor({timeout: 5000});
      assert.equal(await button(page, 'Conectar con QA Tracker').isDisabled(), false);
    },
  );
});

// ---------------------------------------------------------------------------------------------
// Exploratoria: elegir ejecución
// ---------------------------------------------------------------------------------------------

test('Exploratoria: el selector de ejecuciones busca sin tildes, separa «Este proyecto» y pliega las finalizadas', async () => {
  const hoursAgo = hours => new Date(Date.now() - hours * 3600 * 1000).toISOString();
  const runs = [
    makeRun({documentId: 'run-a', title: 'Exploración Ñandú', updatedAt: hoursAgo(5), notebook: {notes: [makeNote({id: 'a1'})]}}),
    makeRun({documentId: 'run-b', title: 'Regresión de pagos', updatedAt: hoursAgo(1), project: {documentId: 'proj2', key: 'PAY', name: 'Pagos'}}),
    makeRun({documentId: 'run-c', title: 'Exploración cerrada', updatedAt: hoursAgo(3), status: 'final', notebook: {state: 'completed', notes: [makeNote({id: 'c1'}), makeNote({id: 'c2'})]}}),
    makeRun({documentId: 'run-d', title: 'Sesión en pausa', updatedAt: hoursAgo(2), notebook: {state: 'paused', notes: [makeNote({id: 'd1'})]}}),
    makeRun({documentId: 'run-e', title: 'Sin empezar del proyecto', updatedAt: hoursAgo(9)}),
  ];
  await harness.open(
    explorerOptions({prepare: async (page, ctx) => void (await exploratoryApi(page, ctx, {runs}))}),
    async page => {
      await connectExplorer(page);
      const scope = page.getByRole('group', {name: 'Mostrar ejecuciones de'});
      await scope.waitFor();
      assert.equal(await scope.getByRole('button', {name: 'Este proyecto (4)', exact: true}).getAttribute('aria-pressed'), 'true', 'por defecto, este proyecto');
      await scope.getByRole('button', {name: 'Todos los proyectos (5)', exact: true}).waitFor();
      assert.equal(await page.getByRole('button', {name: /Regresión de pagos/}).count(), 0, 'otro proyecto oculto');

      // En curso y en pausa primero (más reciente arriba) y luego sin iniciar; las finalizadas, plegadas.
      const titles = await page.locator('.run-list').first().locator('.run-title').allInnerTexts();
      assert.deepEqual(titles, ['Sesión en pausa', 'Exploración Ñandú', 'Sin empezar del proyecto']);
      const meta = async title => (await page.getByRole('button', {name: new RegExp(title)}).innerText()).replace(/\s+/g, ' ');
      assert.match(await meta('Sesión en pausa'), /Enfermedades Raras · En pausa · 1 nota · Actualizada \d{1,2} [a-z]{3}/);
      assert.match(await meta('Exploración Ñandú'), /Enfermedades Raras · En curso · 1 nota · Actualizada/);
      assert.match(await meta('Sin empezar del proyecto'), /Enfermedades Raras · Sin iniciar · 0 notas · Actualizada/);
      const finished = page.locator('details.finished-runs');
      await finished.locator('summary', {hasText: 'Finalizadas (1)'}).waitFor();
      assert.equal(await finished.evaluate(element => element.open), false);
      assert.equal(await page.getByRole('button', {name: /Exploración cerrada/}).isVisible(), false);
      await finished.locator('summary').click();
      assert.match(await meta('Exploración cerrada'), /Enfermedades Raras · Finalizada · 2 notas/);

      await scope.getByRole('button', {name: 'Todos los proyectos (5)', exact: true}).click();
      await page.getByRole('button', {name: /Regresión de pagos/}).waitFor();

      const search = page.getByLabel('Buscar ejecución');
      await search.fill('nandu');
      await page.getByRole('button', {name: /Exploración Ñandú/}).waitFor();
      assert.equal(await page.getByRole('button', {name: /Regresión de pagos/}).count(), 0);
      await search.fill('EXPLORACION');
      await page.getByRole('button', {name: /Exploración Ñandú/}).waitFor();
      await search.fill('pay');
      await page.getByRole('button', {name: /Regresión de pagos/}).waitFor();
      await search.fill('enfermedades');
      await page.getByRole('button', {name: /Exploración Ñandú/}).waitFor();
      await search.fill('zzz');
      await page.getByText('Ninguna ejecución coincide con «zzz».').waitFor();
    },
  );
});

test('Exploratoria: sin ejecuciones o con un error al listarlas se explica qué hacer', async () => {
  let api;
  await harness.open(
    explorerOptions({prepare: async (page, ctx) => void (api = await exploratoryApi(page, ctx, {runs: []}))}),
    async page => {
      await connectExplorer(page);
      await page.getByText('Todavía no hay ejecuciones exploratorias. Créala en QA Tracker (Ejecución de pruebas → nueva ejecución de tipo Exploratoria) y pulsa «Actualizar lista».').waitFor();
      api.behavior.listStatus = 403;
      await button(page, 'Actualizar lista').first().click();
      await alertWith(page, 'Tu usuario no tiene permiso para ver estas ejecuciones. Pide acceso a quien administra el proyecto.').waitFor({timeout: 5000});
      api.behavior.listStatus = 0;
      api.runs.push(makeRun());
      await page.getByRole('alert').getByRole('button', {name: 'Actualizar lista'}).click();
      await page.getByRole('button', {name: /Exploración de ejemplo/}).waitFor({timeout: 5000});
    },
  );
});

// ---------------------------------------------------------------------------------------------
// Exploratoria: restauración al reabrir y sesión caducada
// ---------------------------------------------------------------------------------------------

test('Exploratoria: al reabrir el panel vuelve a la ejecución abierta sin pulsar nada', async () => {
  await harness.open(
    explorerOptions({prepare: async (page, ctx) => void (await exploratoryApi(page, ctx))}),
    async page => {
      await connectAndOpenRun(page);
      await page.reload();
      await page.getByRole('heading', {name: 'Exploración de ejemplo'}).waitFor({timeout: 5000});
      await editorOf(page).waitFor();
      assert.equal(await page.evaluate(() => window.fixture.authReads), 0, 'al reabrir no se vuelve a leer la sesión de la pestaña');
      await button(page, 'Volver a la lista').click();
      await page.reload();
      await page.getByRole('heading', {name: 'Ejecuciones exploratorias'}).waitFor({timeout: 5000});
    },
  );
});

test('Exploratoria: una sesión caducada (401) al reabrir vuelve a Inicio con su aviso', async () => {
  let api;
  await harness.open(
    explorerOptions({prepare: async (page, ctx) => void (api = await exploratoryApi(page, ctx))}),
    async page => {
      await connectAndOpenRun(page);
      api.behavior.runStatus = 401;
      await page.reload();
      await alertWith(page, 'Tu sesión de QA Tracker caducó. Inicia sesión otra vez en QA Tracker y vuelve a conectar.').waitFor({timeout: 5000});
      await page.getByRole('heading', {name: '¿Qué vas a probar?'}).waitFor();
      assert.equal((await storedKeys(page)).includes('connection'), false, 'se olvidó la sesión caducada');
    },
  );
});

test('Exploratoria: una sesión caducada al guardar vuelve a Inicio y conserva el borrador respaldado', async () => {
  let api;
  await harness.open(
    explorerOptions({prepare: async (page, ctx) => void (api = await exploratoryApi(page, ctx))}),
    async page => {
      await connectAndOpenRun(page);
      await editorOf(page).fill('No quiero perder esto');
      api.behavior.runStatus = 401;
      await clickSave(page);
      await alertWith(page, 'Tu sesión de QA Tracker caducó').waitFor({timeout: 5000});
      await page.getByRole('heading', {name: '¿Qué vas a probar?'}).waitFor();
      assert.equal(api.noteWrites.length, 0);
      await until(async () => Object.keys(await storedDrafts(page)).join() === 'explorer|local|run-one', 'el borrador debía quedar respaldado');
      const draft = (await storedDrafts(page))['explorer|local|run-one'];
      assert.match(draft.payload.note.contentHtml, /No quiero perder esto/);
    },
  );
});

// ---------------------------------------------------------------------------------------------
// Exploratoria: notas, editor y guardado
// ---------------------------------------------------------------------------------------------

test('Exploratoria: guardar limpia el editor, conserva la funcionalidad y genera una identidad nueva', async () => {
  let api;
  await harness.open(
    explorerOptions({prepare: async (page, ctx) => void (api = await exploratoryApi(page, ctx))}),
    async page => {
      await connectAndOpenRun(page);
      await radio(page, 'Bug').check();
      const title = page.getByLabel('Título (opcional)');
      await title.waitFor(); // con el tipo «Bug» el título se muestra solo
      await title.fill('Primer hallazgo');
      await editorOf(page).fill('Evidencia de ejemplo');
      await clickSave(page);
      await statusWith(page, 'Nota guardada.').waitFor({timeout: 5000});
      assert.equal(await page.getByLabel('Título (opcional)').count(), 0, 'el título vuelve a plegarse');
      await button(page, 'Añadir título').waitFor();
      assert.equal((await editorOf(page).innerText()).trim(), '');
      assert.equal(await radio(page, 'Observación').isChecked(), true);
      await page.getByRole('heading', {name: 'Nueva nota'}).waitFor();
      await saveStatus(page, /^Guardado a las \d\d:\d\d$/);

      await editorOf(page).fill('Segunda nota');
      await clickSave(page);
      await page.getByRole('heading', {name: 'Notas guardadas (2)'}).waitFor({timeout: 5000});
      assert.equal(api.noteWrites.length, 2);
      assert.notEqual(api.noteWrites[0].notebook.notes[0].id, api.noteWrites[1].notebook.notes[1].id);
      assert.equal(api.noteWrites[0].notebook.notes[0].type, 'Bug');

      await page.getByRole('button', {name: /Primer hallazgo/}).click();
      await button(page, 'Editar nota').click();
      await page.getByRole('heading', {name: 'Editando nota guardada'}).waitFor();
      assert.equal(await page.getByLabel('Título (opcional)').inputValue(), 'Primer hallazgo');
      for (const width of [360, 440]) {
        await page.setViewportSize({width, height: 900});
        assert.equal(await noHorizontalScroll(page), true, `${width} px`);
      }
    },
  );
});

test('Exploratoria: una nota con solo imagen se revisa antes de incluirla y bloquea guardar, pausar y finalizar hasta decidir', async () => {
  let api;
  await harness.open(
    explorerOptions({prepare: async (page, ctx) => void (api = await exploratoryApi(page, ctx))}),
    async page => {
      await connectAndOpenRun(page);
      await page.getByText('Aún no hay notas. Escribe la primera abajo.').waitFor();
      const editor = editorOf(page);
      await pasteRaster(editor);
      await page.getByRole('heading', {name: 'Revisa la captura'}).waitFor({timeout: 5000});
      await page.getByText('Antes de añadirla, revisa que no muestre datos sensibles. Con «Marcar o tapar» puedes señalar el problema y ocultar lo que no deba verse.').waitFor();
      assert.equal(await button(page, 'Pausar exploración').isDisabled(), true);
      assert.equal(await button(page, 'Finalizar exploración').isDisabled(), true);
      assert.equal(await saveNoteButton(page).isDisabled(), true);
      await page.getByText('Añade o descarta la captura para continuar.').first().waitFor();
      assert.equal(api.puts.length, 0);

      // Orden en pantalla: editor, vista previa y después las acciones.
      const order = await page.evaluate(() => {
        const position = element => element.getBoundingClientRect().top + window.scrollY;
        return [
          position(document.querySelector('.editor-wrap')),
          position(document.querySelector('.capture-preview')),
          position([...document.querySelectorAll('button')].find(item => item.textContent.trim() === 'Guardar nota')),
        ];
      });
      assert.deepEqual([...order].sort((a, b) => a - b), order, 'editor, vista previa y acciones, en ese orden');
      // «Notas guardadas» está arriba del editor.
      assert.equal(await page.evaluate(() => !!(document.querySelector('#notes-title').compareDocumentPosition(document.querySelector('#editor-title')) & Node.DOCUMENT_POSITION_FOLLOWING)), true);

      await button(page, 'Añadir a la nota').click();
      await editor.locator('img').waitFor();
      assert.equal(await page.getByRole('heading', {name: 'Revisa la captura'}).count(), 0);
      await button(page, 'Añadir título').waitFor();
      await clickSave(page);
      await statusWith(page, 'Nota guardada.').waitFor({timeout: 5000});
      assert.equal(api.noteWrites.length, 1);
      assert.match(api.notebook().notes[0].contentHtml, /<img/);
      await page.getByText('Nota sin texto').waitFor();
      await page.getByText('· 1 imagen').waitFor();

      // Abrir la nota guardada con imagen y verla sin crear un borrador sucio.
      await page.getByRole('button', {name: /Nota sin texto/}).click();
      await button(page, 'Editar nota').click();
      await editor.locator('img').waitFor();
      assert.equal(await button(page, 'Guardar cambios').isDisabled(), true);
    },
  );
});

test('Exploratoria: pausar guarda antes la nota pendiente (texto e imagen revisada) y reanudar no duplica', async () => {
  let api;
  await harness.open(
    explorerOptions({prepare: async (page, ctx) => void (api = await exploratoryApi(page, ctx))}),
    async page => {
      await connectAndOpenRun(page);
      const editor = editorOf(page);
      await editor.fill('Pausa con evidencia');
      await pasteRaster(editor);
      await button(page, 'Añadir a la nota').click();
      await editor.locator('img').waitFor();

      await button(page, 'Pausar exploración').click();
      await statusWith(page, 'Exploración en pausa. Tus notas están guardadas.').waitFor({timeout: 5000});
      assert.deepEqual(api.puts.map(put => put.notebook.state), ['active', 'paused'], 'primero la nota, después el estado');
      assert.equal(api.notebook().notes.length, 1);
      assert.match(api.notebook().notes[0].contentHtml, /Pausa con evidencia/);
      assert.match(api.notebook().notes[0].contentHtml, /<img/);
      assert.equal(await editor.count(), 0, 'en pausa no hay editor');
      await statusWith(page, 'Exploración en pausa. Reanúdala para seguir tomando notas.').waitFor();

      // Volver a abrir la ejecución no duplica nada.
      await button(page, 'Volver a la lista').click();
      await page.getByRole('button', {name: /Exploración de ejemplo/}).click();
      await page.getByRole('heading', {name: 'Notas guardadas (1)'}).waitFor({timeout: 5000});
      await button(page, 'Reanudar exploración').click();
      await statusWith(page, 'Exploración reanudada.').waitFor({timeout: 5000});
      assert.equal(api.puts.length, 3);
      assert.equal(api.notebook().notes.length, 1);
      await editor.waitFor();
      assert.equal(await saveNoteButton(page).isDisabled(), true);
    },
  );
});

test('Exploratoria: en pausa las notas se ordenan por última edición y reanudar conserva todas', async () => {
  const base = {functionalityId: 'F-1', type: 'Observación', createdAt: '2025-01-01T00:00:00.000Z', updatedAt: '2025-01-02T00:00:00.000Z'};
  const run = makeRun({
    notebook: {
      state: 'paused',
      notes: [
        {...base, id: 'older-edited', title: 'Nota editada', contentHtml: '<p>Último contenido guardado antes de pausar</p>', updatedAt: '2025-01-03T00:00:00.000Z'},
        {...base, id: 'newer-created', title: 'Otra nota', contentHtml: '<p>Contenido anterior</p>'},
      ],
    },
  });
  let api;
  await harness.open(
    explorerOptions({prepare: async (page, ctx) => void (api = await exploratoryApi(page, ctx, {runs: [run]}))}),
    async page => {
      await connectExplorer(page);
      await page.getByRole('button', {name: /Exploración de ejemplo/}).click();
      await page.getByRole('heading', {name: 'Notas guardadas (2)'}).waitFor({timeout: 5000});
      const first = page.locator('.note-item').first();
      assert.match(await first.innerText(), /Nota editada/, 'la nota editada más recientemente va primero');
      await first.getByRole('button').click();
      await page.getByText('Último contenido guardado antes de pausar').waitFor();
      assert.equal(await button(page, 'Editar nota').count(), 0, 'en pausa las notas son de solo lectura');
      await button(page, 'Reanudar exploración').click();
      await statusWith(page, 'Exploración reanudada.').waitFor({timeout: 5000});
      assert.equal(api.notebook().notes.length, 2);
      await editorOf(page).waitFor();
    },
  );
});

test('Exploratoria: finalizar pide confirmación, invita a escribir conclusiones, devuelve el foco y guarda antes la nota pendiente', async () => {
  let api;
  await harness.open(
    explorerOptions({prepare: async (page, ctx) => void (api = await exploratoryApi(page, ctx))}),
    async page => {
      await connectAndOpenRun(page);
      await editorOf(page).fill('Última evidencia');
      const finish = main(page).getByRole('button', {name: 'Finalizar exploración', exact: true});
      await finish.click();
      const confirm = dialog(page);
      await confirm.getByText('¿Finalizar la exploración?').waitFor();
      await confirm.getByText('Se guardará la nota en curso y la ejecución quedará en solo lectura.').waitFor();
      await confirm.getByText(CONCLUSIONS_INVITE).waitFor();
      await confirm.getByText('Se guardan al finalizar la exploración. Después ya no podrás cambiarlas.').waitFor();
      await conclusionsOf(page).waitFor();

      await confirm.getByRole('button', {name: 'Cancelar', exact: true}).click();
      await confirm.waitFor({state: 'hidden'});
      await page.waitForFunction(() => document.activeElement?.textContent?.includes('Finalizar exploración'), null, {timeout: 3000});
      assert.equal(api.puts.length, 0, 'cancelar no guarda nada');
      assert.match(await editorOf(page).innerText(), /Última evidencia/);

      await finish.click();
      await dialog(page).getByRole('button', {name: 'Finalizar exploración', exact: true}).click();
      await statusWith(page, 'Exploración finalizada. Ya solo se puede consultar.').waitFor({timeout: 5000});
      assert.deepEqual(api.puts.map(put => put.notebook.state), ['active', 'completed']);
      assert.equal(api.puts[1].notebook.conclusionsHtml, '', 'sin escribir nada, las conclusiones no cambian');
      assert.equal(api.notebook().notes.length, 1);
      assert.equal(api.run().status, 'final');
      await page.getByText('Exploración finalizada. Solo lectura.').waitFor();
      assert.equal(await editorOf(page).count(), 0);
      assert.equal(await button(page, 'Pausar exploración').count(), 0);
      await page.getByRole('button', {name: /Última evidencia/}).click();
      assert.equal(await button(page, 'Editar nota').count(), 0, 'finalizada: sin «Editar nota»');
    },
  );
});

test('Exploratoria: si la exploración ya tiene conclusiones el diálogo de finalizar no lo advierte', async () => {
  await harness.open(
    explorerOptions({prepare: async (page, ctx) => void (await exploratoryApi(page, ctx, {runs: [makeRun({notebook: {conclusionsHtml: '<p>Ya hay conclusiones</p>'}})]}))}),
    async page => {
      await connectAndOpenRun(page);
      await main(page).getByRole('button', {name: 'Finalizar exploración', exact: true}).click();
      await dialog(page).getByText('¿Finalizar la exploración?').waitFor();
      assert.equal(await dialog(page).getByText(CONCLUSIONS_INVITE).count(), 0);
      assert.equal(await dialog(page).getByText(/reanuda la exploración/).count(), 0);
    },
  );
});

const CONCLUSIONS_INVITE = 'Antes de cerrar, escribe tus conclusiones: qué probaste, qué encontraste y qué queda pendiente.';
const conclusionsOf = page => dialog(page).getByRole('textbox', {name: 'Conclusiones'});
const finishTrigger = page => main(page).getByRole('button', {name: 'Finalizar exploración', exact: true});
const finishAccept = page => dialog(page).getByRole('button', {name: 'Finalizar exploración', exact: true});
const templateButton = page => dialog(page).getByRole('button', {name: 'Plantilla general', exact: true});
const FINISHED = 'Exploración finalizada. Ya solo se puede consultar.';

/** Abre una ejecución con el cuaderno indicado y entrega la API sintética a la prueba. */
async function withRun(notebook, run, options = {}) {
  let api;
  await harness.open(
    explorerOptions({...options, prepare: async (page, ctx) => void (api = await exploratoryApi(page, ctx, {runs: [makeRun({notebook})]}))}),
    async page => {
      await connectAndOpenRun(page);
      await run(page, api);
    },
  );
}

test('Exploratoria: las conclusiones escritas al finalizar viajan en el mismo guardado que la cierra', async () => {
  await withRun({}, async (page, api) => {
    await finishTrigger(page).click();
    await conclusionsOf(page).fill('Todo el acceso responde bien');
    assert.equal(await templateButton(page).count(), 0, 'con texto no se ofrece la plantilla');
    await finishAccept(page).click();
    await statusWith(page, FINISHED).waitFor({timeout: 5000});
    assert.equal(api.puts.length, 1);
    assert.equal(api.puts[0].notebook.state, 'completed');
    assert.equal(api.puts[0].notebook.conclusionsHtml, '<p>Todo el acceso responde bien</p>');
    assert.equal(api.run().status, 'final');
    await page.getByText('Exploración finalizada. Solo lectura.').waitFor();
  });
});

test('Exploratoria: «Cancelar» conserva las conclusiones escritas y no envía nada', async () => {
  await withRun({}, async (page, api) => {
    await finishTrigger(page).click();
    await conclusionsOf(page).fill('Borrador de conclusiones');
    await dialog(page).getByRole('button', {name: 'Cancelar', exact: true}).click();
    await dialog(page).waitFor({state: 'hidden'});
    await finishTrigger(page).click();
    await conclusionsOf(page).filter({hasText: 'Borrador de conclusiones'}).waitFor();
    assert.equal(api.puts.length, 0);
  });
});

test('Exploratoria: las conclusiones guardadas aparecen precargadas y, sin tocarlas, no se alteran', async () => {
  const stored = '<h2>Resumen</h2><ul><li><p>Login correcto</p></li></ul>';
  await withRun({conclusionsHtml: stored}, async (page, api) => {
    await finishTrigger(page).click();
    await conclusionsOf(page).filter({hasText: 'Login correcto'}).waitFor();
    assert.equal(await templateButton(page).count(), 0);
    await conclusionsOf(page).click();
    await finishAccept(page).click();
    await statusWith(page, FINISHED).waitFor({timeout: 5000});
    assert.equal(api.puts.length, 1);
    assert.equal(api.puts[0].notebook.conclusionsHtml, stored);
  });
});

test('Exploratoria: «Plantilla general» rellena las conclusiones vacías y desaparece', async () => {
  await withRun({}, async (page, api) => {
    await finishTrigger(page).click();
    await templateButton(page).click();
    await conclusionsOf(page).filter({hasText: 'Objetivo y alcance'}).waitFor();
    await templateButton(page).waitFor({state: 'detached'});
    await finishAccept(page).click();
    await statusWith(page, FINISHED).waitFor({timeout: 5000});
    for (const heading of ['Objetivo y alcance', 'Resultados relevantes', 'Pendientes y limitaciones', 'Siguientes pasos']) {
      assert.ok(api.puts[0].notebook.conclusionsHtml.includes(heading), heading);
    }
  });
});

test('Exploratoria: en pausa no hay editor de conclusiones y se pide reanudar', async () => {
  await withRun({}, async (page, api) => {
    await button(page, 'Pausar exploración').click();
    await statusWith(page, 'Exploración en pausa. Tus notas están guardadas.').waitFor({timeout: 5000});
    await finishTrigger(page).click();
    await dialog(page).getByText('Para escribir las conclusiones, cancela y reanuda la exploración antes de finalizar.').waitFor();
    assert.equal(await dialog(page).getByRole('textbox').count(), 0);
    assert.equal(await templateButton(page).count(), 0);
    await finishAccept(page).click();
    await statusWith(page, FINISHED).waitFor({timeout: 5000});
    assert.equal(api.puts.at(-1).notebook.conclusionsHtml, '');
  });
});

test('Exploratoria: no se pueden añadir imágenes a las conclusiones', async () => {
  await withRun({}, async (page, api) => {
    await finishTrigger(page).click();
    await conclusionsOf(page).fill('Sin imágenes');
    assert.equal(await pasteRaster(conclusionsOf(page)), true);
    await dialog(page).getByText('Aquí no se pueden añadir imágenes. Cancela y añádela en una nota antes de finalizar.').waitFor();
    assert.equal(await conclusionsOf(page).locator('img').count(), 0);
    assert.equal(api.puts.length, 0);
  });
});

test('Exploratoria: unas conclusiones demasiado largas se avisan en el diálogo sin guardar nada', async () => {
  await withRun({}, async (page, api) => {
    await editorOf(page).fill('Nota pendiente');
    await finishTrigger(page).click();
    await conclusionsOf(page).fill('a'.repeat(100001));
    await finishAccept(page).click();
    await dialog(page).getByText('Las conclusiones son demasiado largas. Acórtalas para finalizar.').waitFor();
    assert.equal(api.puts.length, 0);
  });
});

test('Exploratoria: el diálogo de finalizar cabe en 360 px y se desplaza si falta alto', async () => {
  await withRun(
    {},
    async page => {
      await finishTrigger(page).click();
      await templateButton(page).click();
      await conclusionsOf(page).filter({hasText: 'Siguientes pasos'}).waitFor();
      await conclusionsOf(page).press('Control+End');
      await page.keyboard.type(' ' + 'x'.repeat(200));
      await page.waitForTimeout(400);
      if (process.env.QA_SHOT) await page.screenshot({path: process.env.QA_SHOT});
      assert.equal(await noHorizontalScroll(page), true);
      const fits = await page.locator('.dialog-scroll').evaluate(body => {
        const modal = body.closest('[role="dialog"]').getBoundingClientRect();
        return {
          horizontal: body.scrollWidth <= body.clientWidth && modal.left >= 0 && modal.right <= window.innerWidth,
          vertical: body.scrollHeight > body.clientHeight && getComputedStyle(body).overflowY === 'auto',
        };
      });
      assert.deepEqual(fits, {horizontal: true, vertical: true});
      for (const locator of [finishAccept(page), dialog(page).getByRole('button', {name: 'Cancelar', exact: true})]) {
        const box = await locator.boundingBox();
        assert.ok(box.y >= 0 && box.y + box.height <= 600, 'las acciones quedan a la vista');
      }
    },
    {viewport: {width: 360, height: 600}},
  );
});

test('Exploratoria: un cambio de estado incierto tras guardar la nota bloquea los reintentos hasta «Comprobar guardado»', async () => {
  let api;
  await harness.open(
    explorerOptions({prepare: async (page, ctx) => void (api = await exploratoryApi(page, ctx))}),
    async page => {
      await connectAndOpenRun(page);
      api.behavior.failTransition = true;
      await editorOf(page).fill('Guardar antes de pausar');
      await button(page, 'Pausar exploración').click();
      await alertWith(page, 'No pudimos confirmar si se guardó. Pulsa «Comprobar guardado» antes de seguir; no escribas la nota otra vez.').waitFor({timeout: 5000});
      await saveStatus(page, 'Sin confirmar');
      assert.equal(api.noteWrites.length, 1, 'la nota sí se guardó una vez');
      assert.equal(api.transitions.length, 1);
      await page.getByRole('heading', {name: 'Notas guardadas (1)'}).waitFor();
      for (const name of ['Pausar exploración', 'Finalizar exploración']) assert.equal(await button(page, name).isDisabled(), true, name);
      assert.equal(await saveNoteButton(page).isDisabled(), true);

      await button(page, 'Comprobar guardado').click();
      await statusWith(page, 'Actualizamos la ejecución. Tu nota sigue en el editor.').waitFor({timeout: 5000});
      assert.equal(api.noteWrites.length, 1, 'comprobar no reenvía la nota');
      assert.equal(api.transitions.length, 1, 'comprobar no reenvía el cambio de estado');
      assert.equal(await button(page, 'Pausar exploración').isDisabled(), false, 'después de comprobar se puede continuar');
      api.behavior.failTransition = false;
      await button(page, 'Pausar exploración').click();
      await statusWith(page, 'Exploración en pausa. Tus notas están guardadas.').waitFor({timeout: 5000});
      assert.equal(api.notebook().notes.length, 1, 'la nota no se duplicó');
    },
  );
});

test('Exploratoria: una nota con solo título se guarda antes de pausar y una nota vacía no se puede guardar', async () => {
  let api;
  await harness.open(
    explorerOptions({prepare: async (page, ctx) => void (api = await exploratoryApi(page, ctx))}),
    async page => {
      await connectAndOpenRun(page);
      assert.equal(await saveNoteButton(page).isDisabled(), true, 'nota vacía');
      await button(page, 'Añadir título').click();
      await page.getByLabel('Título (opcional)').fill('Solo título escrito');
      assert.equal(await saveNoteButton(page).isDisabled(), false);
      await button(page, 'Pausar exploración').click();
      await statusWith(page, 'Exploración en pausa. Tus notas están guardadas.').waitFor({timeout: 5000});
      assert.equal(api.puts.length, 2);
      assert.equal(api.notebook().notes[0].title, 'Solo título escrito');
    },
  );
});

test('Exploratoria: un guardado incierto con solo imagen no muestra historial falso ni borra la imagen revisada', async () => {
  let api;
  await harness.open(
    explorerOptions({prepare: async (page, ctx) => void ((api = await exploratoryApi(page, ctx)).behavior.failWrite = true)}),
    async page => {
      await connectAndOpenRun(page);
      const editor = editorOf(page);
      await pasteRaster(editor);
      await button(page, 'Añadir a la nota').click();
      await editor.locator('img').waitFor();
      await clickSave(page);
      await alertWith(page, 'No pudimos confirmar si se guardó.').waitFor({timeout: 5000});
      await saveStatus(page, 'Sin confirmar');
      assert.equal(api.noteWrites.length, 1);
      assert.equal(await editor.locator('img').count(), 1, 'la imagen revisada sigue en el editor');
      await page.getByText('Aún no hay notas. Escribe la primera abajo.').waitFor();
      assert.equal(await page.locator('.note-item').count(), 0, 'no se inventa un historial');
      assert.equal(await saveNoteButton(page).isDisabled(), true);
    },
  );
});

test('Exploratoria: un guardado incierto conserva los campos, bloquea reenvíos y «Comprobar guardado» lo confirma sin duplicar', async () => {
  let api;
  await harness.open(
    explorerOptions({prepare: async (page, ctx) => void ((api = await exploratoryApi(page, ctx)).behavior.failWrite = true)}),
    async page => {
      await connectAndOpenRun(page);
      await radio(page, 'Bug').check();
      await page.getByLabel('Título (opcional)').fill('Conservar');
      await editorOf(page).fill('No perder');
      await clickSave(page);
      await alertWith(page, 'No pudimos confirmar si se guardó.').waitFor({timeout: 5000});
      assert.equal(api.noteWrites.length, 1);
      assert.equal(await page.getByLabel('Título (opcional)').inputValue(), 'Conservar');
      assert.equal(await radio(page, 'Bug').isChecked(), true);
      assert.match(await editorOf(page).innerText(), /No perder/);
      assert.equal(await saveNoteButton(page).isDisabled(), true, 'bloqueado hasta comprobar');

      // El servidor sí había guardado la nota.
      api.behavior.failWrite = false;
      Object.assign(api.notebook(), api.noteWrites[0].notebook, {revision: 1});
      await button(page, 'Comprobar guardado').click();
      await statusWith(page, 'Confirmamos que tu nota sí se guardó.').waitFor({timeout: 5000});
      await saveStatus(page, /^Guardado a las \d\d:\d\d$/);
      assert.equal(api.noteWrites.length, 1, 'nada se reenvió');
      await page.getByRole('heading', {name: 'Notas guardadas (1)'}).waitFor();
      assert.equal((await editorOf(page).innerText()).trim(), '', 'el editor queda listo para otra nota');
    },
  );
});

test('Exploratoria: «Comprobar guardado» no da por guardada una nota cuyo contenido difiere del servidor', async () => {
  const run = makeRun({notebook: {notes: [makeNote({id: 'old-note', type: 'Bug', title: 'Nota anterior', contentHtml: '<p>Contenido anterior</p>'})]}});
  let api;
  await harness.open(
    explorerOptions({prepare: async (page, ctx) => void (api = await exploratoryApi(page, ctx, {runs: [run]}))}),
    async page => {
      await connectExplorer(page);
      await openRun(page);
      await page.getByRole('button', {name: /Nota anterior/}).click();
      await button(page, 'Editar nota').click();
      await editorOf(page).fill('Cambios todavía locales');
      api.behavior.failWrite = true;
      await button(page, 'Guardar cambios').click();
      await saveStatus(page, 'Sin confirmar');
      api.behavior.failWrite = false;
      await button(page, 'Comprobar guardado').click();
      await statusWith(page, 'Actualizamos la ejecución. Esta nota cambió en QA Tracker; revisa tus cambios antes de guardar.').waitFor({timeout: 5000});
      assert.equal(await page.getByText('Confirmamos que tu nota sí se guardó.').count(), 0);
      assert.match(await editorOf(page).innerText(), /Cambios todavía locales/);
      assert.equal(await button(page, 'Guardar cambios').isDisabled(), false);
      assert.equal(api.noteWrites.length, 1, 'solo el intento incierto');
    },
  );
});

test('Exploratoria: un conflicto 409 ofrece «Actualizar» y conserva la nota', async () => {
  let api;
  await harness.open(
    explorerOptions({prepare: async (page, ctx) => void ((api = await exploratoryApi(page, ctx)).behavior.conflict = true)}),
    async page => {
      await connectAndOpenRun(page);
      await editorOf(page).fill('Mi nota en conflicto');
      await clickSave(page);
      const conflict = alertWith(page, 'La ejecución cambió en otro lugar (por ejemplo, en la web). Pulsa «Actualizar» para traer los cambios; tu nota sigue aquí.');
      await conflict.waitFor({timeout: 5000});
      await saveStatus(page, 'No se guardó');
      assert.match(await editorOf(page).innerText(), /Mi nota en conflicto/);

      // Mientras tanto alguien añadió otra nota desde la web.
      api.behavior.conflict = false;
      api.notebook().notes.push(makeNote({id: 'web-note', title: 'Desde la web'}));
      api.notebook().revision = 1;
      await conflict.getByRole('button', {name: 'Actualizar', exact: true}).click();
      await page.getByRole('heading', {name: 'Notas guardadas (1)'}).waitFor({timeout: 5000});
      assert.match(await editorOf(page).innerText(), /Mi nota en conflicto/, 'actualizar conserva la nota');
      await clickSave(page);
      await statusWith(page, 'Nota guardada.').waitFor({timeout: 5000});
      assert.equal(api.noteWrites.at(-1).expectedRevision, 1, 'se guarda sobre la revisión nueva');
      assert.equal(api.notebook().notes.length, 2);
    },
  );
});

test('Exploratoria: «Cancelar edición» y abrir otra nota con cambios pendientes preguntan con un diálogo propio', async () => {
  const run = makeRun({notebook: {notes: [makeNote({id: 'n1', title: 'Primera', updatedAt: '2025-01-03T10:00:00.000Z'}), makeNote({id: 'n2', title: 'Segunda'})]}});
  await harness.open(
    explorerOptions({prepare: async (page, ctx) => void (await exploratoryApi(page, ctx, {runs: [run]}))}),
    async page => {
      await connectExplorer(page);
      await openRun(page);
      await page.getByRole('button', {name: /Primera/}).click();
      await button(page, 'Editar nota').click();
      await page.getByRole('heading', {name: 'Editando nota guardada'}).waitFor();
      assert.equal(await button(page, 'Guardar cambios').isDisabled(), true, 'abrir una nota no la ensucia');
      await editorOf(page).fill('Cambio pendiente');
      await saveStatus(page, 'Cambios sin guardar');

      await button(page, 'Cancelar edición').click();
      await dialog(page).getByText('¿Descartar los cambios de esta nota?').waitFor();
      await dialog(page).getByRole('button', {name: 'Cancelar', exact: true}).click();
      await dialog(page).waitFor({state: 'hidden'});
      assert.match(await editorOf(page).innerText(), /Cambio pendiente/);

      await page.getByRole('button', {name: /Segunda/}).click();
      await button(page, 'Editar nota').last().click();
      await dialog(page).getByText('¿Descartar los cambios de esta nota?').waitFor();
      await dialog(page).getByRole('button', {name: 'Descartar cambios', exact: true}).click();
      await page.getByRole('heading', {name: 'Editando nota guardada'}).waitFor();
      assert.doesNotMatch(await editorOf(page).innerText(), /Cambio pendiente/);

      await button(page, 'Cancelar edición').click(); // sin cambios: no pregunta
      await page.getByRole('heading', {name: 'Nueva nota'}).waitFor();
      assert.equal(await dialog(page).count(), 0);
      assert.equal(await saveNoteButton(page).count(), 1);
    },
  );
});

test('Exploratoria: abrir una nota guardada con imagen no la ensucia y «Cancelar edición» vuelve a una nota nueva', async () => {
  let image;
  const run = makeRun({notebook: {notes: [makeNote({id: 'saved-image', type: 'Bug', title: 'Imagen guardada', contentHtml: '<p>Captura guardada</p>'})]}});
  let api;
  await harness.open(
    explorerOptions({prepare: async (page, ctx) => void (api = await exploratoryApi(page, ctx, {runs: [run]}))}),
    async page => {
      image = await redImage(page);
      // Es el HTML tal como lo emite el editor (con su párrafo final vacío): abrirlo no debe ensuciar el borrador.
      run.exploratoryNotebook.notes[0].contentHtml = `<p>Captura guardada</p><img src="${image}" alt=""><p></p>`;
      await connectExplorer(page);
      await openRun(page);
      await page.getByRole('button', {name: /Imagen guardada/}).click();
      await button(page, 'Editar nota').click();
      assert.equal(await button(page, 'Guardar cambios').count(), 1);
      assert.equal(await button(page, 'Guardar cambios').isDisabled(), true, 'abrir HTML canónico del servidor no crea un borrador sucio');
      assert.equal(await page.getByRole('heading', {name: 'Editando nota guardada'}).count(), 1);
      await button(page, 'Cancelar edición').click();
      assert.equal(await page.getByRole('heading', {name: 'Nueva nota'}).count(), 1);
      assert.equal(await saveNoteButton(page).count(), 1);
      assert.equal(api.puts.length, 0);
    },
  );
});

test('Exploratoria: «Notas guardadas» muestra las 3 más recientes, «Ver todas» y «Ver menos», y despliega cada nota en solo lectura', async () => {
  const stamp = day => `2025-02-0${day}T10:00:00.000Z`;
  const longText = 'Texto largo '.repeat(12);
  const notes = [
    makeNote({id: 'n1', type: 'Bug', title: 'Primer bug', updatedAt: stamp(1)}),
    makeNote({id: 'n2', type: 'Mejora', title: '', contentHtml: `<p>${longText}</p>`, updatedAt: stamp(2)}),
    makeNote({id: 'n3', type: 'Pregunta', title: 'Una pregunta', updatedAt: stamp(3)}),
    makeNote({id: 'n4', type: 'Correcto', title: 'Todo bien', updatedAt: stamp(4)}),
    makeNote({id: 'n5', type: 'Observación', title: 'Con imagen', contentHtml: '<p>Hay una imagen</p><img src="data:image/png;base64,iVBORw0KGgo=">', updatedAt: stamp(5)}),
  ];
  await harness.open(
    explorerOptions({prepare: async (page, ctx) => void (await exploratoryApi(page, ctx, {runs: [makeRun({notebook: {notes}})]}))}),
    async page => {
      await connectExplorer(page);
      await openRun(page);
      await page.getByRole('heading', {name: 'Notas guardadas (5)'}).waitFor();
      const items = page.locator('.note-item');
      assert.equal(await items.count(), 3);
      assert.match(await items.nth(0).innerText(), /Observación[\s\S]*F-1[\s\S]*5 feb 2025[\s\S]*Con imagen · 1 imagen/);
      assert.match(await items.nth(1).innerText(), /Correcto[\s\S]*Todo bien/);
      await button(page, 'Ver todas (5)').click();
      assert.equal(await items.count(), 5);
      const excerpt = await items.filter({hasText: 'Mejora'}).locator('.note-text').innerText();
      assert.ok(excerpt.endsWith('…') && excerpt.length <= 80, `extracto de 80 caracteres: ${excerpt.length}`);
      await button(page, 'Ver menos').click();
      assert.equal(await items.count(), 3);

      await items.nth(2).getByRole('button').click();
      assert.equal(await items.nth(2).getByRole('button').first().getAttribute('aria-expanded'), 'true');
      await page.getByText('F-1 — Inicio de sesión').first().waitFor({timeout: 5000});
      await button(page, 'Editar nota').waitFor();
    },
  );
});

test('Exploratoria: el selector de funcionalidad muestra «código — nombre» y guarda solo el código', async () => {
  const run = makeRun({selectedFunctionalities: ['AUTH-02', 'AUTH-01']});
  let api;
  await harness.open(
    explorerOptions({
      prepare: async (page, ctx) => {
        api = await exploratoryApi(page, ctx, {
          runs: [run],
          functionalities: [
            {code: 'AUTH-02', name: 'Inicio de sesión', project: {documentId: 'proj1'}},
            {code: 'AUTH-01', name: 'Recuperar contraseña', project: {documentId: 'proj1'}},
          ],
        });
      },
    }),
    async page => {
      await connectAndOpenRun(page);
      await page.getByRole('option', {name: 'AUTH-02 — Inicio de sesión', exact: true}).waitFor({state: 'attached', timeout: 5000});
      await page.getByLabel('Funcionalidad').selectOption('AUTH-01');
      await writeAndSave(page, 'Probando nombres legibles');
      assert.equal(api.noteWrites.length, 1);
      assert.equal(api.notebook().notes[0].functionalityId, 'AUTH-01', 'se guarda el código, no el nombre');
      assert.equal(api.catalogReads, 1, 'el catálogo se lee una sola vez');
      assert.equal(await page.getByLabel('Funcionalidad').inputValue(), 'AUTH-01', 'recuerda la última usada');
      assert.equal(await page.getByLabel('Funcionalidad').locator('option:checked').innerText(), 'AUTH-01 — Recuperar contraseña · 1 nota');
    },
  );
});

test('Exploratoria: con una sola funcionalidad se muestra fija, sin selector', async () => {
  await harness.open(
    explorerOptions({prepare: async (page, ctx) => void (await exploratoryApi(page, ctx))}),
    async page => {
      await connectAndOpenRun(page);
      await page.getByText('F-1 — Inicio de sesión', {exact: true}).waitFor({timeout: 5000});
      assert.equal(await page.getByLabel('Funcionalidad').count(), 0);
      await writeAndSave(page, 'Primera nota');
      await page.getByText('F-1 — Inicio de sesión · 1 nota', {exact: true}).waitFor({timeout: 5000});
      assert.equal(await page.getByLabel('Funcionalidad').count(), 0);
    },
  );
});

test('Exploratoria: con una sola funcionalidad con notas guardadas, el texto fijo lleva el conteo', async () => {
  const run = makeRun({notebook: {notes: [makeNote({id: 'n1'}), makeNote({id: 'n2'})]}});
  await harness.open(
    explorerOptions({prepare: async (page, ctx) => void (await exploratoryApi(page, ctx, {runs: [run]}))}),
    async page => {
      await connectAndOpenRun(page);
      await page.locator('.field-fixed').getByText('F-1 — Inicio de sesión · 2 notas', {exact: true}).waitFor({timeout: 5000});
      assert.equal(await page.getByLabel('Funcionalidad').count(), 0);
    },
  );
});

test('Exploratoria: el selector agrupa las funcionalidades en Sin notas y Con notas', async () => {
  const functionalities = [
    {code: 'AUTH-01', name: 'Recuperar contraseña', project: {documentId: 'proj1'}},
    {code: 'AUTH-02', name: 'Inicio de sesión', project: {documentId: 'proj1'}},
    {code: 'AUTH-03', name: 'Cierre de sesión', project: {documentId: 'proj1'}},
  ];
  const run = makeRun({
    selectedFunctionalities: ['AUTH-01', 'AUTH-02', 'AUTH-03'],
    notebook: {notes: [makeNote({id: 'n1', functionalityId: 'AUTH-02'}), makeNote({id: 'n2', functionalityId: 'AUTH-02'})]},
  });
  await harness.open(
    explorerOptions({prepare: async (page, ctx) => void (await exploratoryApi(page, ctx, {runs: [run], functionalities}))}),
    async page => {
      await connectAndOpenRun(page);
      const select = page.getByLabel('Funcionalidad');
      await select.locator('optgroup').first().waitFor({state: 'attached', timeout: 5000});
      const groups = async () =>
        select.locator('optgroup').evaluateAll(nodes => nodes.map(node => ({label: node.label, options: [...node.querySelectorAll('option')].map(option => option.textContent)})));

      assert.deepEqual(await groups(), [
        {label: 'Sin notas (2)', options: ['AUTH-01 — Recuperar contraseña', 'AUTH-03 — Cierre de sesión']},
        {label: 'Con notas (1)', options: ['AUTH-02 — Inicio de sesión · 2 notas']},
      ]);
      assert.equal(await select.locator('option[value="AUTH-02"]').getAttribute('title'), 'AUTH-02 — Inicio de sesión · 2 notas');
      assert.equal(await select.locator('option[value="AUTH-01"]').getAttribute('title'), 'AUTH-01 — Recuperar contraseña');

      await select.selectOption('AUTH-03');
      await writeAndSave(page, 'Nota en una funcionalidad sin notas');
      await select.locator('optgroup[label="Con notas (2)"]').waitFor({state: 'attached', timeout: 5000});
      assert.deepEqual(await groups(), [
        {label: 'Sin notas (1)', options: ['AUTH-01 — Recuperar contraseña']},
        {label: 'Con notas (2)', options: ['AUTH-02 — Inicio de sesión · 2 notas', 'AUTH-03 — Cierre de sesión · 1 nota']},
      ]);
      assert.equal(await select.inputValue(), 'AUTH-03', 'el selector conserva el valor seleccionado');

      await select.selectOption('AUTH-01');
      await writeAndSave(page, 'Nota en la última funcionalidad sin notas');
      await select.locator('optgroup[label^="Sin notas"]').waitFor({state: 'detached', timeout: 5000});
      assert.deepEqual(await groups(), [
        {label: 'Con notas (3)', options: ['AUTH-01 — Recuperar contraseña · 1 nota', 'AUTH-02 — Inicio de sesión · 2 notas', 'AUTH-03 — Cierre de sesión · 1 nota']},
      ]);
      assert.equal(await select.locator('optgroup[label^="Sin notas"]').count(), 0, 'sin grupo «Sin notas» cuando todas tienen notas');
      assert.equal(await select.inputValue(), 'AUTH-01');
    },
  );
});

test('Exploratoria: un fallo al cargar los nombres de funcionalidades no bloquea el trabajo', async () => {
  const run = makeRun({selectedFunctionalities: ['AUTH-02', 'AUTH-01']});
  let api;
  await harness.open(
    explorerOptions({prepare: async (page, ctx) => void ((api = await exploratoryApi(page, ctx, {runs: [run]})).behavior.namesStatus = 403)}),
    async page => {
      await connectAndOpenRun(page);
      await statusWith(page, 'No pudimos cargar los nombres de las funcionalidades; se muestran sus códigos. Puedes seguir trabajando.').waitFor({timeout: 5000});
      assert.equal(await page.getByLabel('Funcionalidad').locator('option:checked').innerText(), 'AUTH-02');
      await writeAndSave(page, 'Mi nota sigue disponible');
      assert.equal(api.notebook().notes[0].functionalityId, 'AUTH-02');
    },
  );
});

// ---------------------------------------------------------------------------------------------
// Exploratoria: borradores, teclado y estado de guardado
// ---------------------------------------------------------------------------------------------

test('Exploratoria: respaldo automático, recuperación al reabrir y «Descartar borrador»', async () => {
  await harness.open(
    explorerOptions({prepare: async (page, ctx) => void (await exploratoryApi(page, ctx))}),
    async page => {
      await connectAndOpenRun(page);
      await button(page, 'Añadir título').click();
      await page.getByLabel('Título (opcional)').fill('En sesión');
      await editorOf(page).fill('Evidencia local');
      await waitForDrafts(page, 1);
      const [entry] = Object.values(await storedDrafts(page));
      assert.equal(entry.v, 1);
      assert.equal(entry.payload.note.title, 'En sesión');
      assert.match(entry.payload.note.contentHtml, /Evidencia local/);
      assert.equal(await page.getByText('No pudimos respaldar el borrador').count(), 0, 'el respaldo funcionó: sin aviso de fallo');

      await page.reload();
      await page.getByRole('heading', {name: 'Exploración de ejemplo'}).waitFor({timeout: 5000});
      await statusWith(page, 'Recuperamos un borrador que no habías guardado.').waitFor({timeout: 5000});
      assert.equal(await page.getByLabel('Título (opcional)').inputValue(), 'En sesión');
      assert.match(await editorOf(page).innerText(), /Evidencia local/);
      await saveStatus(page, 'Cambios sin guardar');
      await page.waitForTimeout(1300); // deja pasar el siguiente respaldo automático
      assert.equal(await page.getByText('No pudimos respaldar el borrador').count(), 0, 'sin falso aviso de respaldo');
      await statusWith(page, 'Recuperamos un borrador que no habías guardado.').waitFor();

      await button(page, 'Descartar borrador').click();
      await dialog(page).getByText('¿Descartar los cambios de esta nota?').waitFor();
      await dialog(page).getByRole('button', {name: 'Descartar cambios', exact: true}).click();
      await waitForDrafts(page, 0);
      assert.equal((await editorOf(page).innerText()).trim(), '');
      await saveStatus(page, 'Sin cambios');

      await page.reload();
      await editorOf(page).waitFor({timeout: 5000});
      await page.waitForTimeout(300);
      assert.equal(await page.getByText('Recuperamos un borrador que no habías guardado.').count(), 0, 'lo descartado no se recupera');
    },
  );
});

test('Exploratoria: guardar elimina el respaldo y no vuelve a recuperarse al reabrir', async () => {
  await harness.open(
    explorerOptions({prepare: async (page, ctx) => void (await exploratoryApi(page, ctx))}),
    async page => {
      await connectAndOpenRun(page);
      await editorOf(page).fill('Se guardará');
      await waitForDrafts(page, 1);
      await clickSave(page);
      await statusWith(page, 'Nota guardada.').waitFor({timeout: 5000});
      await page.waitForTimeout(1300);
      assert.deepEqual(await storedDrafts(page), {}, 'el borrador guardado no resucita');
      await page.reload();
      await editorOf(page).waitFor({timeout: 5000});
      await page.waitForTimeout(300);
      assert.equal(await page.getByText('Recuperamos un borrador que no habías guardado.').count(), 0);
      await page.getByRole('heading', {name: 'Notas guardadas (1)'}).waitFor();
    },
  );
});

test('Exploratoria: si el navegador no puede respaldar el borrador avisa una sola vez', async () => {
  await harness.open(
    explorerOptions({prepare: async (page, ctx) => void (await exploratoryApi(page, ctx))}),
    async page => {
      await connectAndOpenRun(page);
      await page.evaluate(() => (window.fixture.failSet = true));
      const warning = statusWith(page, 'No pudimos respaldar el borrador en este navegador. Guarda la nota para no perderla.');
      await editorOf(page).fill('Primera parte');
      await warning.waitFor({timeout: 5000});
      assert.equal(await editorOf(page).innerText().then(text => text.trim()), 'Primera parte', 'la nota sigue en el editor');
      await page.getByRole('button', {name: 'Cerrar aviso'}).click();
      await editorOf(page).fill('Primera parte y segunda parte');
      await page.waitForTimeout(1400);
      assert.equal(await warning.count(), 0, 'el aviso no se repite en cada tecla');
      // Cuando el almacenamiento vuelve a funcionar, el respaldo continúa en silencio.
      await page.evaluate(() => (window.fixture.failSet = false));
      await editorOf(page).fill('Texto nuevo con almacenamiento sano');
      await waitForDrafts(page, 1);
      assert.equal(await warning.count(), 0);
    },
  );
});

test('Exploratoria: Ctrl+Enter guarda desde el editor y desde el título', async () => {
  let api;
  await harness.open(
    explorerOptions({prepare: async (page, ctx) => void (api = await exploratoryApi(page, ctx))}),
    async page => {
      await connectAndOpenRun(page);
      await editorOf(page).press('Control+Enter');
      await page.waitForTimeout(300);
      assert.equal(api.puts.length, 0, 'con la nota vacía Ctrl+Enter no guarda');
      await editorOf(page).fill('Guardada con el teclado');
      await editorOf(page).press('Control+Enter');
      await statusWith(page, 'Nota guardada.').waitFor({timeout: 5000});
      assert.equal(api.noteWrites.length, 1);
      await button(page, 'Añadir título').click();
      await page.getByLabel('Título (opcional)').fill('Solo título con teclado');
      await page.getByLabel('Título (opcional)').press('Control+Enter');
      await page.getByRole('heading', {name: 'Notas guardadas (2)'}).waitFor({timeout: 5000});
      assert.equal(api.noteWrites.length, 2);
      await page.getByText('Ctrl + Enter también guarda.').waitFor();
    },
  );
});

test('Exploratoria: el indicador pasa por «Sin cambios», «Cambios sin guardar», «Guardando…» y «Guardado a las HH:mm»', async () => {
  const gate = deferred();
  await harness.open(
    explorerOptions({
      prepare: async (page, ctx) => {
        const api = await exploratoryApi(page, ctx);
        api.behavior.putGate = gate.promise;
      },
    }),
    async page => {
      await connectAndOpenRun(page);
      await saveStatus(page, /^Sin cambios$/);
      await editorOf(page).fill('Indicador de guardado');
      await saveStatus(page, /^Cambios sin guardar$/);
      await clickSave(page);
      await saveStatus(page, /^Guardando…$/);
      assert.equal(await saveNoteButton(page).isDisabled(), true, 'mientras guarda no se puede reenviar');
      gate.resolve();
      await saveStatus(page, /^Guardado a las \d\d:\d\d$/);
    },
  );
});

test('Exploratoria: el indicador lleva el texto correcto aunque la ejecución se vea en pausa o finalizada', async () => {
  await harness.open(
    explorerOptions({prepare: async (page, ctx) => void (await exploratoryApi(page, ctx, {runs: [makeRun({status: 'final', notebook: {state: 'completed', notes: [makeNote()]}})]}))}),
    async page => {
      await connectExplorer(page);
      await page.locator('details.finished-runs summary').click();
      await page.getByRole('button', {name: /Exploración de ejemplo/}).click();
      await page.getByText('Exploración finalizada. Solo lectura.').waitFor({timeout: 5000});
      await saveStatus(page, 'Sin cambios');
    },
  );
});

test('Exploratoria: el micrófono y el dictado se ocultan solo en la extensión', async () => {
  await harness.open(
    explorerOptions({prepare: async (page, ctx) => void (await exploratoryApi(page, ctx))}),
    async page => {
      await connectAndOpenRun(page);
      await editorOf(page).fill('Nota sin dictado');
      assert.equal(await page.locator('.editor-wrap [aria-label="Iniciar dictado"]').isVisible(), false);
      assert.equal(await page.locator('.editor-wrap [aria-label="Detener dictado"]').isVisible(), false);
      assert.equal(await page.getByRole('button', {name: 'Negrita', exact: true}).isVisible(), true, 'el resto de la barra sigue');
    },
  );
});

test('Exploratoria: la barra del editor se mantiene compacta entre 360 y 440 px', async () => {
  await harness.open(
    explorerOptions({prepare: async (page, ctx) => void (await exploratoryApi(page, ctx))}),
    async page => {
      await connectAndOpenRun(page);
      await editorOf(page).fill('Herramientas compactas');
      for (const width of [360, 390, 440]) {
        await page.setViewportSize({width, height: 844});
        const box = await page.locator('.editor-wrap > .space-y-3 > div:first-child').boundingBox();
        assert.ok(box.height <= 80, `la barra debe usar como mucho dos filas compactas a ${width} px (mide ${box.height})`);
        for (const name of ['Negrita', 'Cursiva', 'Viñetas', 'Numeración', 'Checklist']) assert.equal(await page.getByRole('button', {name, exact: true}).isVisible(), true, `${name} a ${width} px`);
        for (const name of ['Verificado', 'Advertencia', 'Error']) assert.equal(await page.getByRole('button', {name: new RegExp(name)}).isVisible(), true, `${name} a ${width} px`);
        assert.equal(await noHorizontalScroll(page), true, `${width} px`);
      }
      await page.getByRole('button', {name: /Verificado/}).click();
      assert.match(await editorOf(page).innerText(), /✅/);
    },
  );
});

test('Interfaz: todos los botones tienen texto visible salvo «Anterior», «Siguiente» y «Cerrar aviso», que llevan nombre accesible', async () => {
  await harness.open(
    explorerOptions({prepare: async (page, ctx) => {
      await exploratoryApi(page, ctx, {runs: [makeRun({notebook: {notes: [makeNote()]}})]});
      await uatApi(page, ctx);
    }}),
    async page => {
      const audit = async scope => {
        const problems = await page.locator('button.btn, button.icon-button').evaluateAll(buttons =>
          buttons
            .filter(item => item.offsetParent !== null)
            .map(item => ({text: item.innerText.trim(), label: item.getAttribute('aria-label')}))
            .filter(item => !item.text && !['Anterior', 'Siguiente', 'Cerrar aviso'].includes(item.label)),
        );
        assert.deepEqual(problems, [], `botones sin texto en ${scope}`);
      };
      await audit('Inicio');
      await connectAndOpenRun(page);
      await audit('ejecución exploratoria');
      assert.equal(await page.locator('button.btn svg[aria-hidden="true"]').count() > 0, true, 'los iconos son decorativos');
      await button(page, 'Volver a la lista').click();
      await button(page, 'Inicio').click();
      await page.getByLabel('Enlace de las pruebas').fill(UAT_LINK);
      await button(page, 'Abrir pruebas').click();
      await page.getByRole('heading', {name: 'Tus pruebas'}).waitFor({timeout: 5000});
      await audit('lista de pruebas');
      await openCase(page, 'Caso uno');
      await audit('prueba UAT');
      assert.equal(await navNext(page).getAttribute('aria-label'), 'Siguiente');
    },
  );
});

test('Interfaz: «Ver todas» y «Ver menos» tienen aspecto de enlace-botón con foco visible', async () => {
  const notes = Array.from({length: 4}, (_, index) => makeNote({id: `n${index}`, title: `Nota ${index}`, updatedAt: `2025-01-0${index + 1}T10:00:00.000Z`}));
  await harness.open(
    explorerOptions({prepare: async (page, ctx) => void (await exploratoryApi(page, ctx, {runs: [makeRun({notebook: {notes}})]}))}),
    async page => {
      await connectAndOpenRun(page);
      const link = button(page, 'Ver todas (4)');
      const style = () => link.evaluate(element => {
        const css = getComputedStyle(element);
        return {color: css.color, line: css.textDecorationLine, thickness: css.textDecorationThickness, outline: css.outlineStyle, outlineWidth: css.outlineWidth, focusVisible: element.matches(':focus-visible'), background: css.backgroundColor};
      });
      const rest = await style();
      assert.equal(rest.color, 'rgb(18, 63, 104)', 'color primario');
      assert.match(rest.line, /underline/);
      assert.equal(rest.background, 'rgba(0, 0, 0, 0)');
      await page.keyboard.press('Tab');
      await link.focus();
      const focused = await style();
      assert.equal(focused.focusVisible, true);
      assert.equal(focused.outline, 'solid');
      assert.equal(focused.outlineWidth, '3px');
      await page.mouse.move(0, 0);
      await link.hover();
      assert.equal((await style()).thickness, '2px', 'más marcado al pasar');
    },
  );
});

// ---------------------------------------------------------------------------------------------
// Exploratoria: imágenes y capturas
// ---------------------------------------------------------------------------------------------

test('Exploratoria: la captura es explícita, la vista previa se puede cancelar y «Tapar» cambia píxeles antes de adjuntar', async () => {
  let api;
  await harness.open(
    explorerOptions({prepare: async (page, ctx) => void (api = await exploratoryApi(page, ctx))}),
    async page => {
      await connectAndOpenRun(page);
      await page.evaluate(() => {
        const canvas = document.createElement('canvas');
        canvas.width = 100;
        canvas.height = 100;
        const context = canvas.getContext('2d');
        context.fillStyle = 'red';
        context.fillRect(0, 0, 100, 100);
        window.fixture.captureImage = canvas.toDataURL('image/png');
      });
      assert.equal(await page.evaluate(() => window.fixture.captureCalls), 0, 'no se captura nada por sí solo');
      const capture = button(page, 'Capturar pantalla');
      assert.equal((await capture.innerText()).trim(), 'Capturar pantalla', 'el botón lleva icono y texto');
      assert.equal(await capture.locator('svg').count(), 1);

      await capture.click();
      await preview(page).waitFor({timeout: 5000});
      await button(page, 'Descartar').click();
      assert.equal(await page.locator('.ProseMirror img').count(), 0, 'descartar no añade nada');

      await capture.click();
      await preview(page).waitFor({timeout: 5000});
      await coverRegion(page);
      const covered = await pixelOfDataUrl(page, await preview(page).getAttribute('src'), 30, 30);
      assert.ok(isCoverColor(covered), `la vista previa ya muestra el tapado opaco: ${covered}`);
      await button(page, 'Añadir a la nota').click();
      const image = page.locator('.ProseMirror img');
      await image.waitFor();
      assert.ok(isCoverColor(await pixelOf(image, 30, 30)), 'el tapado cambió los píxeles reales');
      assert.ok((await pixelOf(image, 90, 90))[0] > 230, 'fuera del tachado la imagen sigue intacta');
      assert.equal(api.puts.length, 0, 'nada se envía hasta guardar');
      assert.equal(await page.evaluate(() => window.fixture.captureCalls), 2);
    },
  );
});

test('Exploratoria: sin permiso de captura directa se abre el selector del navegador y cancelarlo no añade nada', async () => {
  let api;
  await harness.open(
    explorerOptions({prepare: async (page, ctx) => void (api = await exploratoryApi(page, ctx))}),
    async page => {
      await connectAndOpenRun(page);
      await page.evaluate(() => {
        window.pickerCalls = 0;
        Object.defineProperty(navigator.mediaDevices, 'getDisplayMedia', {
          configurable: true,
          value: async () => {
            window.pickerCalls++;
            throw new DOMException('User cancelled', 'NotAllowedError');
          },
        });
      });
      await button(page, 'Capturar pantalla').click();
      await alertWith(page, 'Captura cancelada o permiso de selección rechazado. No se añadió ninguna imagen.').waitFor({timeout: 5000});
      assert.equal(await page.evaluate(() => window.pickerCalls), 1);
      assert.equal(await preview(page).count(), 0);
      assert.equal(api.puts.length, 0);
    },
  );
});

test('Exploratoria: una imagen pegada se revisa, se puede cancelar y solo se guarda después de incluirla', async () => {
  let api;
  await harness.open(
    explorerOptions({prepare: async (page, ctx) => void (api = await exploratoryApi(page, ctx))}),
    async page => {
      await connectAndOpenRun(page);
      const editor = editorOf(page);
      await editor.fill('Texto que debe conservarse');
      assert.equal(await pasteRaster(editor), true, 'el pegado de imagen se intercepta');
      await preview(page).waitFor({timeout: 5000});
      assert.equal(await editor.locator('img').count(), 0, 'la imagen aún no está en la nota');
      assert.equal(api.puts.length, 0);
      await button(page, 'Descartar').click();
      assert.match(await editor.innerText(), /Texto que debe conservarse/);
      assert.equal(await preview(page).count(), 0);

      await pasteRaster(editor);
      await preview(page).waitFor({timeout: 5000});
      const box = await preview(page).boundingBox();
      assert.ok(box.y >= 0 && box.y + box.height <= 844, 'la vista previa se desplaza a la zona visible');
      await coverRegion(page);
      await button(page, 'Añadir a la nota').click();
      await editor.locator('img').waitFor();
      assert.equal(api.puts.length, 0, 'incluir no guarda');
      assert.ok(isCoverColor(await pixelOf(editor.locator('img'), 30, 30)), 'el tapado de la imagen pegada cambia píxeles');
      await clickSave(page);
      await statusWith(page, 'Nota guardada.').waitFor({timeout: 5000});
      assert.match(api.notebook().notes[0].contentHtml, /<img/);
      assert.match(api.notebook().notes[0].contentHtml, /Texto que debe conservarse/);
    },
  );
});

test('Exploratoria: un pegado inválido, demasiado grande o múltiple conserva el texto y explica qué hacer', async () => {
  let api;
  await harness.open(
    explorerOptions({prepare: async (page, ctx) => void (api = await exploratoryApi(page, ctx))}),
    async page => {
      await connectAndOpenRun(page);
      const editor = editorOf(page);
      await editor.fill('No perder este texto');
      const cases = [
        {type: 'image/svg+xml', size: 10, count: 1, message: 'Pega una imagen PNG, JPG o WebP válida.'},
        {type: 'image/png', size: 8 * 1024 * 1024 + 1, count: 1, message: 'La imagen pegada pesa más de 8 MB. Redúcela antes de pegarla.'},
        {type: 'image/png', size: 10, count: 2, message: 'Pega una sola imagen del portapapeles o usa «Capturar pantalla». No se admiten imágenes de páginas web ni archivos arrastrados.'},
      ];
      for (const input of cases) {
        await editor.evaluate((element, input) => {
          const data = new DataTransfer();
          for (let index = 0; index < input.count; index++) data.items.add(new File([new Uint8Array(input.size)], `image-${index}`, {type: input.type}));
          element.dispatchEvent(new ClipboardEvent('paste', {bubbles: true, cancelable: true, clipboardData: data}));
        }, input);
        await page.getByText(input.message, {exact: true}).waitFor({timeout: 5000});
        assert.equal(await preview(page).count(), 0);
        assert.match(await editor.innerText(), /No perder este texto/);
      }
      assert.equal(api.puts.length, 0);
    },
  );
});

test('Exploratoria: una imagen corrupta no se puede incluir y deja intactos el texto y la evidencia', async () => {
  let api;
  await harness.open(
    explorerOptions({prepare: async (page, ctx) => void (api = await exploratoryApi(page, ctx))}),
    async page => {
      await connectAndOpenRun(page);
      const editor = editorOf(page);
      await editor.fill('Borrador estable');
      await editor.evaluate(element => {
        const data = new DataTransfer();
        data.items.add(new File(['fixture'], 'fixture.png', {type: 'image/png'}));
        element.dispatchEvent(new ClipboardEvent('paste', {bubbles: true, cancelable: true, clipboardData: data}));
      });
      await page.getByText('No se pudo abrir la captura. Descártala e inténtalo de nuevo.', {exact: true}).waitFor({timeout: 5000});
      assert.equal(await button(page, 'Añadir a la nota').isDisabled(), true);
      assert.equal((await editor.innerText()).trim(), 'Borrador estable');
      assert.equal(await page.locator('.ProseMirror img').count(), 0);
      assert.equal(api.puts.length, 0);
      await button(page, 'Descartar').click();
      assert.equal(await preview(page).count(), 0);
    },
  );
});

for (const mode of ['exploratoria', 'UAT']) {
  test(`${mode}: el HTML con <img> pegado o arrastrado se rechaza y se conservan las imágenes guardadas`, async () => {
    const detailWithImage = image => {
      const detail = makeUatDetail();
      detail.testRun.results[0].notes = `<p>Existing</p><img src="${image}">`;
      return detail;
    };
    let run;
    let detail;
    await harness.open(
      mode === 'UAT'
        ? {prepare: async (page, ctx) => void (await uatApi(page, ctx, {detail: (detail = makeUatDetail())}))}
        : explorerOptions({prepare: async (page, ctx) => void (await exploratoryApi(page, ctx, {runs: [(run = makeRun())]}))}),
      async page => {
        const image = await redImage(page);
        let editor;
        if (mode === 'UAT') {
          detail.testRun.results[0].notes = detailWithImage(image).testRun.results[0].notes;
          await openUat(page);
          await openCase(page, 'Caso uno');
          editor = uatEditorOf(page);
        } else {
          run.exploratoryNotebook.notes.push(makeNote({id: 'image-note', type: 'Bug', title: 'Existing image', contentHtml: `<p>Existing</p><img src="${image}">`}));
          await connectExplorer(page);
          await openRun(page);
          await page.getByRole('button', {name: /Existing image/}).click();
          await button(page, 'Editar nota').click();
          editor = editorOf(page);
        }
        await editor.locator('img').waitFor();
        for (const kind of ['paste', 'drop']) {
          const prevented = await editor.evaluate(
            (element, {kind, image}) => {
              const data = new DataTransfer();
              data.setData('text/html', `<p>Unreviewed<img src="${image}"></p>`);
              const event =
                kind === 'paste'
                  ? new ClipboardEvent(kind, {bubbles: true, cancelable: true, clipboardData: data})
                  : new DragEvent(kind, {bubbles: true, cancelable: true, dataTransfer: data});
              element.dispatchEvent(event);
              return event.defaultPrevented;
            },
            {kind, image},
          );
          assert.equal(prevented, true, `${kind} con una imagen HTML debe bloquearse antes del editor compartido`);
          assert.equal(await editor.locator('img').count(), 1);
          assert.equal(await preview(page).count(), 0);
        }
        await editor.evaluate((element, image) => {
          const extra = document.createElement('img');
          extra.src = image;
          element.append(extra);
        }, image);
        await page.waitForTimeout(250);
        assert.equal(await editor.locator('img').count(), 1, 'una inserción en el borde del editor no añade copias sin revisar');
        assert.match(await editor.innerText(), /Existing/);
      },
    );
  });
}

test('Exploratoria: el HTML activo de una nota guardada se sanea al mostrarla y al editarla', async () => {
  const hostile = '<p>Nota segura</p><script>window.unsafe=true</script><img src="x" onerror="window.unsafe=true"><svg onload="window.unsafe=true"></svg><a href="javascript:alert(1)">enlace</a><b onclick="window.unsafe=true">negrita</b>';
  await harness.open(
    explorerOptions({prepare: async (page, ctx) => void (await exploratoryApi(page, ctx, {runs: [makeRun({notebook: {notes: [makeNote({id: 'hostile', title: 'Nota hostil', contentHtml: hostile})]}})]}))}),
    async page => {
      await connectAndOpenRun(page);
      await page.getByRole('button', {name: /Nota hostil/}).click();
      await page.getByText('Nota segura').first().waitFor();
      assert.equal(await page.evaluate(() => window.unsafe), undefined);
      for (const selector of ['.rich-content script', '.rich-content svg', '.rich-content img', '.rich-content [onerror]', '.rich-content [onclick]', '.rich-content a[href^="javascript"]'])
        assert.equal(await page.locator(selector).count(), 0, selector);
      await button(page, 'Editar nota').click();
      await page.waitForTimeout(200);
      assert.equal(await page.evaluate(() => window.unsafe), undefined);
      for (const selector of ['.ProseMirror script', '.ProseMirror svg', '.ProseMirror img', '.ProseMirror [onerror]'])
        assert.equal(await page.locator(selector).count(), 0, selector);
    },
  );
});

// ---------------------------------------------------------------------------------------------
// Diseño: ninguna vista desplaza en horizontal a 360 px
// ---------------------------------------------------------------------------------------------

test('Interfaz: ninguna vista tiene desplazamiento horizontal a 360 px', async () => {
  const notes = Array.from({length: 4}, (_, index) =>
    makeNote({id: `n${index}`, type: ['Bug', 'Mejora', 'Pregunta', 'Correcto'][index], title: `Una nota con un título bastante largo para comprobar el ajuste de línea número ${index}`}),
  );
  const detail = makeUatDetail({title: 'Evaluación de aceptación con un título muy largo para comprobar que el panel no se desborda'});
  detail.testRun.results[0].testCase.testSteps = '<table><tr><td>Una celda con mucho texto sin cortes para forzar el ancho de la tabla en el panel estrecho</td><td>Otra celda más</td></tr></table>';
  await harness.open(
    {
      tabUrl: APP_TAB,
      viewport: {width: 360, height: 800},
      prepare: async (page, ctx) => {
        await exploratoryApi(page, ctx, {runs: [makeRun({notebook: {notes}})]});
        await uatApi(page, ctx, {detail});
      },
    },
    async page => {
      const assertFits = async view => assert.equal(await noHorizontalScroll(page), true, `desplazamiento horizontal en: ${view}`);
      await page.getByText('QA Tracker detectado: Local (localhost:3002)').waitFor({timeout: 5000});
      await assertFits('Inicio');
      await openUat(page);
      await assertFits('lista de pruebas UAT');
      await openCase(page, 'Caso uno');
      await assertFits('prueba UAT');
      await button(page, 'Cambiar enlace').click();
      await connectExplorer(page);
      await assertFits('elegir ejecución');
      await openRun(page);
      await assertFits('ejecución exploratoria');
      await pasteRaster(editorOf(page));
      await page.getByRole('heading', {name: 'Revisa la captura'}).waitFor();
      await assertFits('vista previa de captura');
    },
  );
});

// ---------------------------------------------------------------------------------------------
// UAT: «Finalizar evaluación»
// ---------------------------------------------------------------------------------------------

/** Tres pruebas con los resultados (y comentarios) indicados; `[resultado, comentario]` por prueba. */
const resultsWith = (...entries) =>
  entries.map(([result, notes], index) => ({
    documentId: `result${index + 1}`,
    result,
    notes: notes ?? '',
    evidenceImage: '',
    testCase: {title: ['Caso uno', 'Caso dos', 'Caso tres'][index]},
  }));
const finishButton = page => main(page).getByRole('button', {name: 'Finalizar evaluación', exact: true});
const finishConfirm = page => dialog(page).getByRole('button', {name: 'Finalizar evaluación', exact: true});
const closingCard = page => page.getByRole('region', {name: 'Cierre de evaluación'});
const UNCERTAIN_FINISH = 'No pudimos confirmar si la evaluación quedó finalizada. Pulsa «Actualizar» para comprobarlo antes de volver a intentarlo.';

test('UAT finalizar: con pruebas pendientes el botón está deshabilitado y explica cuántas faltan, sin dos botones principales', async () => {
  await harness.open(
    {viewport: {width: 400, height: 800}, prepare: async (page, ctx) => void (await uatApi(page, ctx, {detail: makeUatDetail({results: resultsWith(['passed'], ['not_executed'], ['not_executed'])})}))},
    async page => {
      await openUat(page);
      await closingCard(page).getByText('Cuando termines de registrar los resultados, finaliza la evaluación para dejarla cerrada.').waitFor();
      assert.equal(await finishButton(page).isDisabled(), true);
      await closingCard(page).getByText('Te faltan 2 pruebas por registrar.', {exact: true}).waitFor();
      assert.equal(await main(page).locator('.btn-primary').count(), 1, 'solo «Continuar con la siguiente pendiente» es principal');
      assert.equal(await noHorizontalScroll(page), true);
    },
  );
  await harness.open(
    {prepare: async (page, ctx) => void (await uatApi(page, ctx, {detail: makeUatDetail({results: resultsWith(['passed'], ['failed', '<p>x</p>'], ['not_executed'])})}))},
    async page => {
      await openUat(page);
      await closingCard(page).getByText('Te falta registrar 1 prueba.', {exact: true}).waitFor();
      assert.equal(await finishButton(page).isDisabled(), true);
    },
  );
});

test('UAT finalizar: un borrador sin guardar bloquea la finalización y se explica', async () => {
  const draft = {v: 1, savedAt: Date.now(), payload: {result: 'failed', notes: '<p>Cambio pendiente</p>', evidenceImage: ''}};
  await harness.open(
    {
      seed: {assistantDrafts: {'uat|local|synthetic-token|result1': draft}},
      prepare: async (page, ctx) => void (await uatApi(page, ctx, {detail: makeUatDetail({results: resultsWith(['passed'], ['passed'], ['passed'])})})),
    },
    async page => {
      await openUat(page);
      await closingCard(page).getByText('Tienes cambios sin guardar en 1 prueba. Ábrela y guarda o descarta los cambios antes de finalizar.').waitFor({timeout: 5000});
      assert.equal(await finishButton(page).isDisabled(), true);
      assert.equal(await main(page).locator('.btn-primary').count(), 0, 'no hay botón principal mientras haya un borrador');
    },
  );
});

test('UAT finalizar: con todo registrado el botón es principal y el diálogo resume los resultados y avisa de comentarios que faltan', async () => {
  let uat;
  await harness.open(
    {
      viewport: {width: 400, height: 800},
      prepare: async (page, ctx) => void (uat = await uatApi(page, ctx, {detail: makeUatDetail({results: resultsWith(['passed'], ['failed'], ['blocked', '<p>Sin acceso</p>'])})})),
    },
    async page => {
      await openUat(page);
      await until(async () => !(await finishButton(page).isDisabled()), 'el botón debía habilitarse');
      assert.match((await finishButton(page).getAttribute('class')) ?? '', /btn-primary/);
      assert.equal(await main(page).locator('.btn-primary').count(), 1);
      await finishButton(page).click();
      const box = dialog(page);
      await box.getByText('¿Finalizar la evaluación?').waitFor();
      await box.getByText('Registraste 3 pruebas: 1 aprobada, 1 fallida, 1 bloqueada.', {exact: true}).waitFor();
      await box.getByText('1 prueba fallida o bloqueada no tiene comentario.', {exact: true}).waitFor();
      await box.getByText('Al finalizar, el enlace queda cerrado y ya no podrás cambiar resultados ni comentarios. Si necesitas corregir algo después, pide a quien te compartió el enlace que lo reabra.').waitFor();
      assert.equal(await noHorizontalScroll(page), true);
      assert.equal(uat.completes.length, 0);
      await box.getByRole('button', {name: 'Cancelar', exact: true}).click();
    },
  );
  // Sin advertencia cuando todo tiene comentario.
  await harness.open(
    {prepare: async (page, ctx) => void (await uatApi(page, ctx, {detail: makeUatDetail({results: resultsWith(['passed'], ['passed'], ['failed', '<p>Falla</p>'])})}))},
    async page => {
      await openUat(page);
      await until(async () => !(await finishButton(page).isDisabled()));
      await finishButton(page).click();
      await dialog(page).getByText('Registraste 3 pruebas: 2 aprobadas, 1 fallida.', {exact: true}).waitFor();
      assert.equal(await dialog(page).getByText(/no tiene(n)? comentario/).count(), 0);
    },
  );
});

test('UAT finalizar: «Cancelar» no envía nada y el foco vuelve al botón que abrió el diálogo', async () => {
  let uat;
  await harness.open(
    {prepare: async (page, ctx) => void (uat = await uatApi(page, ctx, {detail: makeUatDetail({results: resultsWith(['passed'], ['passed'], ['passed'])})}))},
    async page => {
      await openUat(page);
      await until(async () => !(await finishButton(page).isDisabled()));
      await finishButton(page).click();
      await dialog(page).waitFor();
      await dialog(page).getByRole('button', {name: 'Cancelar', exact: true}).click();
      await dialog(page).waitFor({state: 'hidden', timeout: 5000});
      await until(async () => (await page.evaluate(() => document.activeElement?.textContent)) === 'Finalizar evaluación', 'el foco debía volver al botón «Finalizar evaluación»');
      assert.equal(uat.completes.length, 0);
      assert.equal(await finishButton(page).isDisabled(), false);
    },
  );
});

test('UAT finalizar: confirmar hace un solo POST, muestra la evaluación finalizada, quita el botón y deja las pruebas en solo lectura', async () => {
  let uat;
  const draft = {v: 1, savedAt: Date.now(), payload: {result: 'passed', notes: '', evidenceImage: ''}};
  await harness.open(
    {
      seed: {assistantDrafts: {'uat|local|synthetic-token|result1': draft}},
      prepare: async (page, ctx) => void (uat = await uatApi(page, ctx, {detail: makeUatDetail({results: resultsWith(['passed'], ['failed', '<p>Falla</p>'], ['blocked', '<p>Sin acceso</p>'])})})),
    },
    async page => {
      await openUat(page);
      await until(async () => !(await finishButton(page).isDisabled()));
      await finishButton(page).click();
      await finishConfirm(page).dblclick();
      await statusWith(page, 'Evaluación finalizada. Tus resultados quedaron registrados.').waitFor({timeout: 5000});
      await until(() => uat.completes.length >= 1);
      await page.waitForTimeout(300);
      assert.equal(uat.completes.length, 1, 'un solo POST aunque se pulse dos veces');
      assert.deepEqual(uat.completes[0], {path: '/api/public-uat/synthetic-token/complete', body: {}});
      assert.equal(uat.posts.length, 0);
      await finishButton(page).waitFor({state: 'detached', timeout: 5000});
      await closingCard(page).getByText('Evaluación finalizada', {exact: true}).waitFor();
      await until(async () => (await page.evaluate(() => document.activeElement?.id)) === 'uat-close-title', 'el foco debía pasar al título de la tarjeta de cierre');
      assert.equal(await page.getByRole('heading', {name: 'Tus pruebas'}).count(), 1, 'la vista se queda en la lista');
      assert.deepEqual(await storedDrafts(page), {}, 'se borran los borradores del enlace');
      await openCase(page, 'Caso uno');
      for (const name of ['Aprobado', 'Fallido', 'Bloqueado', 'No ejecutado']) assert.equal(await radio(page, name).isDisabled(), true, name);
      assert.equal(await uatEditorOf(page).getAttribute('contenteditable'), 'false');
    },
  );
});

for (const [status, message] of [
  [400, 'Todavía hay pruebas sin resultado guardado. Regístralas y vuelve a intentarlo.'],
  [403, 'Este enlace ya está cerrado o venció. Pulsa «Actualizar» para ver su estado.'],
]) {
  test(`UAT finalizar: si el servidor responde ${status} se explica con el texto del cierre y se relee el enlace`, async () => {
    let uat;
    await harness.open(
      {prepare: async (page, ctx) => void (uat = await uatApi(page, ctx, {detail: makeUatDetail({results: resultsWith(['passed'], ['passed'], ['passed'])})}))},
      async page => {
        await openUat(page);
        await until(async () => !(await finishButton(page).isDisabled()));
        const before = uat.gets.length;
        uat.behavior.completeStatus = status;
        await finishButton(page).click();
        await finishConfirm(page).click();
        await alertWith(page, message).waitFor({timeout: 5000});
        await until(() => uat.gets.length >= before + 2, 'debía releer el enlace tras el error');
        assert.equal(uat.completes.length, 1);
        assert.equal(await alertWith(page, message).count(), 1, 'la relectura no borra el error');
        assert.doesNotMatch(await main(page).innerText(), TECHNICAL_DETAILS);
        await until(async () => !(await finishButton(page).isDisabled()), 'tras un fallo cierto se puede volver a intentar');
      },
    );
  });
}

test('UAT finalizar: un fallo de red tras el POST es incierto, no se reintenta y «Actualizar» lo resuelve', async () => {
  let uat;
  await harness.open(
    {prepare: async (page, ctx) => void (uat = await uatApi(page, ctx, {detail: makeUatDetail({results: resultsWith(['passed'], ['passed'], ['passed'])})}))},
    async page => {
      await openUat(page);
      await until(async () => !(await finishButton(page).isDisabled()));
      uat.behavior.failComplete = true;
      await finishButton(page).click();
      await finishConfirm(page).click();
      const warning = statusWith(page, UNCERTAIN_FINISH);
      await warning.waitFor({timeout: 5000});
      await saveStatus(page, 'Sin confirmar');
      await page.waitForTimeout(400);
      assert.equal(uat.completes.length, 1, 'no se reintenta solo');
      assert.equal(await finishButton(page).isDisabled(), true, 'bloqueado hasta actualizar');
      // El servidor no llegó a finalizar: «Actualizar» solo relee y vuelve a permitir el intento.
      await warning.getByRole('button', {name: 'Actualizar', exact: true}).click();
      await warning.waitFor({state: 'detached', timeout: 5000});
      assert.equal(uat.completes.length, 1);
      await until(async () => !(await finishButton(page).isDisabled()));
    },
  );
  // El servidor sí finalizó: la relectura lo confirma y se trata como éxito.
  await harness.open(
    {prepare: async (page, ctx) => void (uat = await uatApi(page, ctx, {detail: makeUatDetail({results: resultsWith(['passed'], ['passed'], ['passed'])})}))},
    async page => {
      await openUat(page);
      await until(async () => !(await finishButton(page).isDisabled()));
      Object.assign(uat.behavior, {failComplete: true, completeApplies: true});
      await finishButton(page).click();
      await finishConfirm(page).click();
      const warning = statusWith(page, UNCERTAIN_FINISH);
      await warning.waitFor({timeout: 5000});
      await warning.getByRole('button', {name: 'Actualizar', exact: true}).click();
      await statusWith(page, 'Evaluación finalizada. Tus resultados quedaron registrados.').waitFor({timeout: 5000});
      await closingCard(page).getByText('Evaluación finalizada', {exact: true}).waitFor();
      assert.equal(await finishButton(page).count(), 0);
      assert.equal(await statusWith(page, UNCERTAIN_FINISH).count(), 0);
      assert.equal(uat.completes.length, 1);
    },
  );
});

test('UAT finalizar: un enlace ya finalizado muestra el cierre con su resumen, sin botón y sin repetir el aviso de solo lectura', async () => {
  const detail = makeUatDetail({
    session: {status: 'completed', readOnly: true, completedAt: '2025-03-04T15:30:00Z'},
    status: 'final',
    results: resultsWith(['passed'], ['passed'], ['failed', '<p>Falla</p>']),
  });
  await harness.open(
    {viewport: {width: 400, height: 800}, prepare: async (page, ctx) => void (await uatApi(page, ctx, {detail}))},
    async page => {
      await openUat(page);
      const card = closingCard(page);
      await card.getByText('Evaluación finalizada', {exact: true}).waitFor();
      await card.getByText(/^Cerrada el \d{1,2} mar 2025 a las \d\d:\d\d\.$/).waitFor();
      await card.getByText('2 aprobadas', {exact: true}).waitFor();
      await card.getByText('1 fallida', {exact: true}).waitFor();
      await card.getByText('0 bloqueadas', {exact: true}).waitFor();
      await card.getByText('Ya no se pueden cambiar los resultados. Si necesitas corregir algo, pide a quien te compartió el enlace que lo reabra.').waitFor();
      assert.equal(await finishButton(page).count(), 0);
      assert.equal(await page.getByText('Esta evaluación ya se cerró. Puedes consultarla, pero no cambiarla.').count(), 0, 'el aviso de solo lectura no se repite en la lista');
      assert.equal(await noHorizontalScroll(page), true);
      await openCase(page, 'Caso uno');
      await page.getByText('Esta evaluación ya se cerró. Puedes consultarla, pero no cambiarla.').waitFor();
    },
  );
});

test('UAT finalizar: con el enlace vencido no hay tarjeta de cierre ni botón', async () => {
  await harness.open(
    {prepare: async (page, ctx) => void (await uatApi(page, ctx, {detail: makeUatDetail({session: {expiresAt: '2020-03-04T12:00:00Z'}, results: resultsWith(['passed'], ['passed'], ['passed'])})}))},
    async page => {
      await openUat(page);
      await page.getByText(/^Este enlace venció el/).waitFor();
      assert.equal(await finishButton(page).count(), 0);
      assert.equal(await closingCard(page).count(), 0);
    },
  );
});

test('UAT: las imágenes de los pasos solo cargan desde la cuenta de Cloudinary autorizada (CSP img-src)', async () => {
  const okUrl = 'https://res.cloudinary.com/dpzwma6ep/image/upload/v1/qa-tracker/evidence/ok.png';
  const otherAccount = 'https://res.cloudinary.com/otra-cuenta/image/upload/x.png';
  const otherHost = 'https://example.com/x.png';
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==', 'base64');
  const detail = makeUatDetail({
    results: [
      {
        documentId: 'result1',
        result: 'not_executed',
        notes: '',
        evidenceImage: '',
        functionality: {code: 'AUTH-01', name: 'Inicio de sesión', module: 'Acceso'},
        testCase: {title: 'Caso con imágenes', testSteps: `<p><img src="${okUrl}" alt="ok"><img src="${otherAccount}" alt="otra"><img src="${otherHost}" alt="externa"></p>`},
      },
    ],
  });
  const hits = [];
  await harness.open(
    {
      prepare: async (page, ctx) => {
        await uatApi(page, ctx, {detail});
        // Registrada después de la ruta general del arnés, así que tiene prioridad: sirve el PNG sin salir a internet.
        await page.route(/^https:\/\/(res\.cloudinary\.com|example\.com)\//, route => {
          hits.push(route.request().url());
          return route.fulfill({status: 200, contentType: 'image/png', body: png});
        });
      },
    },
    async page => {
      await page.addInitScript(() => {
        window.__cspViolations = [];
        document.addEventListener('securitypolicyviolation', event => window.__cspViolations.push(`${event.violatedDirective}|${event.blockedURI}`));
      });
      await page.reload();
      await openUat(page);
      await openCase(page, 'Caso con imágenes');
      await page.getByRole('heading', {name: 'Pasos de prueba'}).waitFor();
      await page.waitForFunction(() => Array.from(document.querySelectorAll('.case-section img')).every(img => img.complete));
      const widths = await page.$$eval('.case-section img', imgs => imgs.map(img => [img.getAttribute('alt'), img.naturalWidth]));
      assert.deepEqual(widths, [['ok', 1], ['otra', 0], ['externa', 0]]);
      const violations = await page.evaluate(() => window.__cspViolations);
      assert.ok(violations.some(v => v.startsWith('img-src') && v.includes('otra-cuenta')), `violación img-src esperada: ${violations}`);
      assert.ok(violations.some(v => v.startsWith('img-src') && v.includes('example.com')), `violación img-src esperada: ${violations}`);
      assert.deepEqual(hits, [okUrl], 'solo la imagen autorizada llega a la red');
    },
  );
});

// ---------------------------------------------------------------------------------------------
// Revisión de capturas con el editor del widget («Marcar o tapar»)
// ---------------------------------------------------------------------------------------------

/** Conecta, abre la ejecución, pega una imagen y espera a la vista previa lista. */
async function pasteAndReview(page) {
  await connectAndOpenRun(page);
  await pasteRaster(editorOf(page));
  await preview(page).waitFor({timeout: 5000});
  await page.waitForFunction(() => !document.querySelector('.capture-preview .btn-primary')?.disabled);
}

const previewSrc = page => preview(page).getAttribute('src');
const editorButton = (page, name) => captureEditor(page).getByRole('button', {name, exact: true});

test('Captura: la tarjeta de revisión muestra la imagen, la ayuda y los tres botones, y Guardar sigue deshabilitado', async () => {
  await harness.open(
    explorerOptions({prepare: async (page, ctx) => void (await exploratoryApi(page, ctx))}),
    async page => {
      await pasteAndReview(page);
      const card = page.locator('.capture-preview');
      await card.getByText('Antes de añadirla, revisa que no muestre datos sensibles. Con «Marcar o tapar» puedes señalar el problema y ocultar lo que no deba verse.').waitFor();
      assert.deepEqual(await card.getByRole('button').allInnerTexts(), ['Marcar o tapar', 'Añadir a la nota', 'Descartar']);
      assert.equal(await saveNoteButton(page).isDisabled(), true, 'la revisión sigue siendo obligatoria');
      await page.getByText('Añade o descarta la captura para continuar.').first().waitFor();
      assert.match(await previewSrc(page), /^data:image\/jpeg;base64,/);
      assert.equal(await page.locator('.capture-preview canvas').count(), 0, 'ya no hay tachado por arrastre');
      assert.equal(await page.getByText('El tachado no se puede deshacer.').count(), 0);
    },
  );
});

test('Captura: el editor ocupa todo el panel, lo demás queda inerte, Tab y Ctrl+Enter no actúan por detrás y el foco vuelve', async () => {
  let api;
  await harness.open(
    explorerOptions({prepare: async (page, ctx) => void (api = await exploratoryApi(page, ctx))}),
    async page => {
      await connectAndOpenRun(page);
      await editorOf(page).fill('Nota con captura');
      await pasteRaster(editorOf(page));
      await preview(page).waitFor({timeout: 5000});
      await openMarker(page);

      const box = await captureEditor(page).boundingBox();
      assert.deepEqual([box.x, box.y, box.width, box.height], [0, 0, 390, 844], 'a pantalla completa');
      assert.equal(await page.evaluate(() => document.getElementById('root').inert), true, 'el panel queda inerte');
      for (const name of ['Rectángulo', 'Óvalo', 'Línea', 'Flecha', 'Texto', 'Desenfocar', 'Tapar', 'Deshacer', 'Rehacer']) {
        assert.equal(await editorButton(page, name).count(), 1, `herramienta ${name}`);
      }

      for (let index = 0; index < 40; index++) {
        await page.keyboard.press('Tab');
        assert.equal(await page.evaluate(() => !!document.activeElement.closest('[role="dialog"]')), true, 'el foco no sale del editor');
      }
      await page.keyboard.press('Control+Enter');
      assert.equal(await captureEditor(page).count(), 1, 'Ctrl+Enter no cierra el editor');
      assert.equal(api.puts.length, 0, 'Ctrl+Enter no guarda la nota por detrás');
      assert.equal(await saveNoteButton(page).isDisabled(), true);

      await editorButton(page, 'Cancelar').click();
      await captureEditor(page).waitFor({state: 'detached', timeout: 5000});
      assert.equal(await page.evaluate(() => document.getElementById('root').inert), false, 'el panel vuelve a ser operable');
      assert.equal(await page.evaluate(() => document.activeElement.textContent.trim()), 'Marcar o tapar', 'el foco vuelve a «Marcar o tapar»');
      assert.equal(api.puts.length, 0);
    },
  );
});

test('Captura: «Tapar» aparece solo en el editor de la extensión, es opaco y la imagen añadida y guardada lo conserva', async () => {
  let api;
  await harness.open(
    explorerOptions({prepare: async (page, ctx) => void (api = await exploratoryApi(page, ctx))}),
    async page => {
      await pasteAndReview(page);
      const before = await previewSrc(page);
      await coverRegion(page);
      const after = await previewSrc(page);
      assert.notEqual(after, before, 'la vista previa cambió');
      assert.ok(isCoverColor(await pixelOfDataUrl(page, after, 30, 30)), 'tapado opaco dentro');
      const outside = await pixelOfDataUrl(page, after, 90, 90);
      assert.ok(outside[0] > 230 && outside[1] < 30, `fuera sigue la imagen: ${outside}`);

      await button(page, 'Añadir a la nota').click();
      await editorOf(page).locator('img').waitFor();
      await clickSave(page);
      await statusWith(page, 'Nota guardada.').waitFor({timeout: 5000});
      const sent = /src="([^"]+)"/.exec(api.notebook().notes[0].contentHtml)[1];
      assert.match(sent, /^data:image\/jpeg;base64,/);
      assert.ok(sent.length <= 600000);
      assert.ok(isCoverColor(await pixelOfDataUrl(page, sent, 30, 30)), 'la imagen enviada tiene los píxeles opacos');
      assert.ok(isCoverColor(await pixelOfDataUrl(page, sent, 55, 55)), 'hasta cerca del borde del tapado');
      assert.ok((await pixelOfDataUrl(page, sent, 90, 90))[0] > 230);
    },
  );
});

test('Captura: dibujar, deshacer y rehacer en el editor; cancelar y reabrir conservan lo esperado', async () => {
  await harness.open(
    explorerOptions({prepare: async (page, ctx) => void (await exploratoryApi(page, ctx))}),
    async page => {
      await pasteAndReview(page);
      const original = await previewSrc(page);

      // Dibujar una flecha y un rectángulo; deshacer y rehacer.
      await openMarker(page);
      const undo = editorButton(page, 'Deshacer');
      const redo = editorButton(page, 'Rehacer');
      assert.equal(await undo.isDisabled(), true);
      await chooseEditorTool(page, 'Flecha');
      await dragOnEditor(page, [0.1, 0.1], [0.7, 0.4]);
      await chooseEditorTool(page, 'Rectángulo');
      await dragOnEditor(page, [0.2, 0.5], [0.8, 0.9]);
      assert.equal(await undo.isDisabled(), false);
      assert.equal(await redo.isDisabled(), true);
      await undo.click();
      assert.equal(await redo.isDisabled(), false);
      await redo.click();
      assert.equal(await redo.isDisabled(), true);
      await undo.click();
      await undo.click();
      assert.equal(await undo.isDisabled(), true, 'todo deshecho');
      await redo.click();
      await redo.click();

      // «Cancelar» con cambios pide confirmación y no toca la vista previa.
      await editorButton(page, 'Cancelar').click();
      await page.getByRole('button', {name: 'Descartar', exact: true}).last().click();
      await captureEditor(page).waitFor({state: 'detached', timeout: 5000});
      assert.equal(await previewSrc(page), original, 'cancelar no cambia la vista previa');

      // «Cancelar» sin cambios cierra directamente.
      await openMarker(page);
      await editorButton(page, 'Cancelar').click();
      await captureEditor(page).waitFor({state: 'detached', timeout: 5000});
      assert.equal(await previewSrc(page), original);

      // Guardar con marcas cambia la vista previa; reabrir las conserva y se puede borrar una.
      await openMarker(page);
      await chooseEditorTool(page, 'Tapar');
      await dragOnEditor(page, [0.1, 0.1], [0.5, 0.5]);
      await editorButton(page, 'Guardar').click();
      await captureEditor(page).waitFor({state: 'detached', timeout: 5000});
      const marked = await previewSrc(page);
      assert.notEqual(marked, original);

      await openMarker(page);
      assert.equal(await editorButton(page, 'Borrar todo').isDisabled(), false, 'las marcas siguen en el editor');
      assert.equal(await editorButton(page, 'Eliminar').isDisabled(), true);
      await chooseEditorTool(page, 'Seleccionar');
      const canvas = captureEditor(page).getByRole('img', {name: 'Imagen que estás editando'});
      const rect = await canvas.boundingBox();
      await page.mouse.click(rect.x + rect.width * 0.3, rect.y + rect.height * 0.3);
      assert.equal(await editorButton(page, 'Eliminar').isDisabled(), false, 'la marca se puede seleccionar');
      await editorButton(page, 'Eliminar').click();
      assert.equal(await editorButton(page, 'Borrar todo').isDisabled(), true, 'ya no quedan marcas');
      await editorButton(page, 'Guardar').click();
      await captureEditor(page).waitFor({state: 'detached', timeout: 5000});
      assert.equal(await previewSrc(page), original, 'sin marcas vuelve la imagen original (la original nunca se perdió)');
    },
  );
});

test('Captura: una imagen grande y ruidosa se vuelve a codificar dentro de 600000 caracteres', async () => {
  let api;
  await harness.open(
    explorerOptions({prepare: async (page, ctx) => void (api = await exploratoryApi(page, ctx))}),
    async page => {
      await connectAndOpenRun(page);
      await page.evaluate(() => {
        const canvas = document.createElement('canvas');
        canvas.width = 1900;
        canvas.height = 1200;
        const context = canvas.getContext('2d');
        const data = context.createImageData(canvas.width, canvas.height);
        for (let index = 0; index < data.data.length; index += 4) {
          data.data[index] = (Math.random() * 256) | 0;
          data.data[index + 1] = (Math.random() * 256) | 0;
          data.data[index + 2] = (Math.random() * 256) | 0;
          data.data[index + 3] = 255;
        }
        context.putImageData(data, 0, 0);
        window.fixture.captureImage = canvas.toDataURL('image/png');
      });
      await button(page, 'Capturar pantalla').click();
      await preview(page).waitFor({timeout: 20000});
      await page.waitForFunction(() => !document.querySelector('.capture-preview .btn-primary')?.disabled, null, {timeout: 20000});
      const src = await previewSrc(page);
      assert.ok(src.length <= 600000, `la vista previa ya cabe: ${src.length}`);
      await coverRegion(page);
      assert.ok((await previewSrc(page)).length <= 600000);
      await button(page, 'Añadir a la nota').click();
      await clickSave(page);
      await statusWith(page, 'Nota guardada.').waitFor({timeout: 5000});
      const sent = /src="([^"]+)"/.exec(api.notebook().notes[0].contentHtml)[1];
      assert.ok(sent.length <= 600000, `la imagen enviada cabe: ${sent.length}`);
      assert.match(sent, /^data:image\/jpeg;base64,/);
      const size = await page.evaluate(async data => {
        const image = new Image();
        image.src = data;
        await image.decode();
        return Math.max(image.naturalWidth, image.naturalHeight);
      }, sent);
      assert.ok(size <= 1280, 'el origen se redujo a 1280 de lado mayor');
    },
  );
});

test('Captura: a 400 px de ancho el editor abierto no desborda en horizontal y la barra envuelve', async () => {
  await harness.open(
    {...explorerOptions({prepare: async (page, ctx) => void (await exploratoryApi(page, ctx))}), viewport: {width: 400, height: 800}},
    async page => {
      await pasteAndReview(page);
      await openMarker(page);
      assert.equal(await noHorizontalScroll(page), true, 'la página no desborda');
      const metrics = await captureEditor(page).evaluate(root => {
        const toolbar = root.querySelector('[role="group"]').parentElement;
        const stage = root.querySelector('canvas').closest('.overflow-auto');
        return {
          root: [root.scrollWidth, root.clientWidth],
          toolbar: [toolbar.scrollWidth, toolbar.clientWidth, toolbar.getBoundingClientRect().height],
          stage: [stage.clientWidth, root.clientWidth],
          display: getComputedStyle(toolbar).display,
          wrap: getComputedStyle(toolbar).flexWrap,
        };
      });
      assert.ok(metrics.root[0] <= metrics.root[1], JSON.stringify(metrics));
      assert.ok(metrics.toolbar[0] <= metrics.toolbar[1], 'la barra no desborda');
      assert.ok(metrics.toolbar[2] > 50, 'la barra ocupa más de una fila');
      assert.equal(metrics.display, 'flex');
      assert.equal(metrics.wrap, 'wrap');
      assert.ok(metrics.stage[0] <= metrics.stage[1]);
      await page.screenshot({path: join(scratch, 'qa-assistant-editor-400.png')});
    },
  );
});

test('Captura: la hoja de utilidades del editor no cambia el aspecto del panel fuera del editor', async () => {
  await harness.open(
    explorerOptions({prepare: async (page, ctx) => void (await exploratoryApi(page, ctx))}),
    async page => {
      await pasteAndReview(page);
      // Sin transiciones de Ant Design en curso: la comparación debe ser estable.
      await page.addStyleTag({content: '*, *::before, *::after {transition: none !important; animation: none !important;}'});
      await page.waitForTimeout(500);
      const snapshot = () =>
        page.evaluate(() => {
          const props = ['fontSize', 'fontFamily', 'fontWeight', 'lineHeight', 'color', 'backgroundColor', 'display', 'position', 'margin', 'padding', 'border', 'borderRadius', 'width', 'height', 'boxShadow', 'outline', 'cursor'];
          return Array.from(document.querySelectorAll('#root *')).map(element => {
            const style = getComputedStyle(element);
            return `${element.tagName}.${element.className}|` + props.map(prop => style[prop]).join('|');
          });
        });
      const link = () => document.querySelector('link[href="/annotate.css"]');
      assert.equal(await page.evaluate(() => !!document.querySelector('link[href="/annotate.css"]')), true, 'la hoja está enlazada');
      const withSheet = await snapshot();
      const named = await page.evaluate(() => ({h2: getComputedStyle(document.querySelector('h2')).fontSize, card: getComputedStyle(document.querySelector('.card')).border}));
      await page.evaluate(() => (document.querySelector('link[href="/annotate.css"]').disabled = true));
      const withoutSheet = await snapshot();
      assert.deepEqual(await page.evaluate(() => ({h2: getComputedStyle(document.querySelector('h2')).fontSize, card: getComputedStyle(document.querySelector('.card')).border})), named);
      assert.ok(withSheet.length > 30, 'se compararon los elementos del panel');
      assert.deepEqual(withSheet, withoutSheet, 'ningún elemento del panel cambia con la hoja del editor');
      assert.equal(typeof link, 'function');
      // Dentro del editor sí se aplica: sin la hoja el editor se desordena, con ella no.
      await page.evaluate(() => (document.querySelector('link[href="/annotate.css"]').disabled = false));
      await openMarker(page);
      assert.equal(await captureEditor(page).evaluate(root => getComputedStyle(root).position), 'fixed');
    },
  );
});

// ---------------------------------------------------------------------------------------------
// UAT: la captura se ve una sola vez
// ---------------------------------------------------------------------------------------------

/** Un PNG de 1 x 1 como data URL (evidencia ya guardada en el servidor). */
const TINY_PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
/** Imágenes de datos visibles en la vista de la prueba (editor y recuadro de evidencia). */
const shownImages = page => main(page).locator('img[src^="data:image/"]');

/** Captura la pantalla, la revisa y la añade a la prueba. */
async function addCaptureToCase(page) {
  const image = await redImage(page);
  await page.evaluate(source => (window.fixture.captureImage = source), image);
  await button(page, 'Capturar pantalla').click();
  await page.getByRole('heading', {name: 'Revisa la captura'}).waitFor({timeout: 5000});
  await button(page, 'Añadir a la prueba').click();
  await page.getByRole('heading', {name: 'Revisa la captura'}).waitFor({state: 'detached', timeout: 5000});
}

const firstImageOf = html => /<img\b[^>]*\bsrc="([^"]+)"/i.exec(html)?.[1];

test('UAT captura única: tras añadir una captura hay una sola imagen, dentro del editor, y no aparece el recuadro de evidencia', async () => {
  await harness.open(
    {prepare: async (page, ctx) => void (await uatApi(page, ctx))},
    async page => {
      await openUat(page);
      await openCase(page, 'Caso uno');
      await addCaptureToCase(page);
      await uatEditorOf(page).locator('img').waitFor();
      assert.equal(await shownImages(page).count(), 1, 'una sola imagen visible');
      assert.equal(await uatEditorOf(page).locator('img').count(), 1, 'y está dentro del comentario');
      assert.equal(await page.locator('figure.evidence').count(), 0, 'sin recuadro de evidencia aparte');
    },
  );
});

test('UAT captura única: si el enlace no permite editar comentarios el recuadro dice «Evidencia por guardar» y tras guardar «Evidencia guardada»', async () => {
  let uat;
  await harness.open(
    {prepare: async (page, ctx) => void (uat = await uatApi(page, ctx, {detail: makeUatDetail({session: {allowCommentEditing: false}})}))},
    async page => {
      await openUat(page);
      await openCase(page, 'Caso uno');
      await addCaptureToCase(page);
      const figure = page.locator('figure.evidence');
      await figure.waitFor();
      assert.equal((await figure.locator('figcaption').innerText()).trim(), 'Evidencia por guardar');
      assert.equal(await shownImages(page).count(), 1, 'la captura se ve una sola vez (en el recuadro)');
      assert.equal(await uatEditorOf(page).locator('img').count(), 0, 'el comentario no se tocó');
      await button(page, 'Guardar resultado').click();
      await statusWith(page, 'Resultado guardado.').waitFor({timeout: 5000});
      assert.equal(uat.writes.length, 1);
      assert.deepEqual(Object.keys(uat.writes[0]), ['evidenceImage'], 'solo se envía la evidencia');
      assert.match(uat.writes[0].evidenceImage, /^data:image\/jpeg;base64,/);
      assert.equal((await figure.locator('figcaption').innerText()).trim(), 'Evidencia guardada');
      assert.equal(await shownImages(page).count(), 1);
    },
  );
});

test('UAT captura única: borrar la imagen del comentario antes de guardar descarta la evidencia nueva', async () => {
  let uat;
  await harness.open(
    {prepare: async (page, ctx) => void (uat = await uatApi(page, ctx))},
    async page => {
      await openUat(page);
      await openCase(page, 'Caso uno');
      await addCaptureToCase(page);
      await uatEditorOf(page).locator('img').waitFor();
      await saveStatus(page, 'Cambios sin guardar');
      await uatEditorOf(page).click();
      await page.keyboard.press('Control+A');
      await page.keyboard.press('Delete');
      await saveStatus(page, 'Sin cambios');
      assert.equal(await shownImages(page).count(), 0, 'ya no queda ninguna imagen');
      assert.equal(await page.locator('figure.evidence').count(), 0);
      assert.equal(await button(page, 'Guardar resultado').isDisabled(), true, 'el borrador volvió a lo guardado');
      assert.equal(uat.posts.length, 0);
      // Al escribir texto y guardar solo viaja el comentario: nunca una evidencia.
      await uatEditorOf(page).fill('Solo texto');
      await button(page, 'Guardar resultado').click();
      await statusWith(page, 'Resultado guardado.').waitFor({timeout: 5000});
      assert.equal(uat.writes.length, 1);
      assert.deepEqual(Object.keys(uat.writes[0]), ['notes']);
    },
  );
});

test('UAT captura única: al guardar con captura se envían el comentario y la evidencia, que es la primera imagen del comentario', async () => {
  let uat;
  await harness.open(
    {prepare: async (page, ctx) => void (uat = await uatApi(page, ctx))},
    async page => {
      await openUat(page);
      await openCase(page, 'Caso uno');
      await uatEditorOf(page).fill('Se ve así');
      await addCaptureToCase(page);
      await button(page, 'Guardar resultado').click();
      await statusWith(page, 'Resultado guardado.').waitFor({timeout: 5000});
      assert.equal(uat.writes.length, 1);
      const [sent] = uat.writes;
      assert.deepEqual(Object.keys(sent).sort(), ['evidenceImage', 'notes']);
      assert.match(sent.notes, /Se ve así/);
      assert.match(sent.evidenceImage, /^data:image\/jpeg;base64,/);
      assert.equal(sent.evidenceImage, firstImageOf(sent.notes), 'la evidencia es la primera imagen del comentario');
      assert.equal(await shownImages(page).count(), 1, 'tras guardar sigue viéndose una sola vez');
      assert.equal(await page.locator('figure.evidence').count(), 0);
    },
  );
});

test('UAT captura única: una evidencia guardada que no está en el comentario se ve una sola vez, en el recuadro', async () => {
  const detail = makeUatDetail({
    results: [{documentId: 'result1', result: 'passed', notes: '<p>Comentario sin imagen</p>', evidenceImage: TINY_PNG, testCase: {title: 'Caso con evidencia'}}],
  });
  await harness.open(
    {prepare: async (page, ctx) => void (await uatApi(page, ctx, {detail}))},
    async page => {
      await openUat(page);
      await openCase(page, 'Caso con evidencia');
      const figure = page.locator('figure.evidence');
      await figure.waitFor();
      assert.equal((await figure.locator('figcaption').innerText()).trim(), 'Evidencia guardada');
      assert.equal(await shownImages(page).count(), 1);
      assert.equal(await figure.locator('img').count(), 1);
      // Escribir texto no cambia ni oculta esa evidencia.
      await uatEditorOf(page).fill('Comentario nuevo');
      assert.equal(await figure.locator('img').count(), 1);
      assert.equal((await figure.locator('figcaption').innerText()).trim(), 'Evidencia guardada');
    },
  );
});

test('UAT captura única: si la evidencia guardada ya está en el comentario no se repite en un recuadro', async () => {
  const detail = makeUatDetail({
    results: [{documentId: 'result1', result: 'passed', notes: `<p><img src="${TINY_PNG}" alt="Captura"></p>`, evidenceImage: TINY_PNG, testCase: {title: 'Caso con imagen'}}],
  });
  await harness.open(
    {prepare: async (page, ctx) => void (await uatApi(page, ctx, {detail}))},
    async page => {
      await openUat(page);
      await openCase(page, 'Caso con imagen');
      await uatEditorOf(page).locator('img').waitFor();
      assert.equal(await shownImages(page).count(), 1);
      assert.equal(await page.locator('figure.evidence').count(), 0);
    },
  );
});

// ---------------------------------------------------------------------------------------------
// Ancho del panel y tipografía
// ---------------------------------------------------------------------------------------------

/** Un PNG liso de ese tamaño como data URL (sin dependencias: zlib y CRC a mano). */
function solidPng(width, height) {
  const crcTable = Array.from({length: 256}, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = buffer => {
    let c = 0xffffffff;
    for (const byte of buffer) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc(body), body.length + 4);
    return out;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8); // 8 bits, RGB
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(width * 3, 0xc0)]);
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(Buffer.concat(Array.from({length: height}, () => row)))),
    chunk('IEND', Buffer.alloc(0)),
  ]);
  return `data:image/png;base64,${png.toString('base64')}`;
}

/** Mide la barra de contexto, su título (texto incluido) y la primera tarjeta. */
const barGeometry = page =>
  page.evaluate(() => {
    const bar = document.querySelector('.context-bar').getBoundingClientRect();
    const title = document.querySelector('.context-title');
    const range = document.createRange();
    range.selectNodeContents(title);
    const lines = Array.from(range.getClientRects());
    const card = document.querySelector('main .card').getBoundingClientRect();
    return {
      barLeft: bar.left,
      barWidth: bar.width,
      titleLeft: title.getBoundingClientRect().left,
      textLeft: Math.min(...lines.map(line => line.left)),
      textRight: Math.max(...lines.map(line => line.right)),
      titleScroll: title.scrollLeft,
      titleOverflow: title.scrollWidth - title.clientWidth,
      cardLeft: card.left,
      cardWidth: card.width,
      scrollX: window.scrollX,
      baseFont: getComputedStyle(document.body).fontSize,
      viewport: window.innerWidth,
    };
  });

test('Interfaz: a 700 px el contenido usa el ancho, la barra va de borde a borde y el título se ve completo', async () => {
  const title = 'Evaluación de aceptación del módulo de facturación electrónica para clientes corporativos';
  const detail = makeUatDetail({title});
  Object.assign(detail.testRun, {environment: 'test', browser: 'chrome', browserVersion: '122', resolution: '1920x1080'});
  await harness.open(
    {viewport: {width: 700, height: 800}, prepare: async (page, ctx) => void (await uatApi(page, ctx, {detail}))},
    async page => {
      await openUat(page);
      const check = async view => {
        const g = await barGeometry(page);
        assert.equal(g.baseFont, '15px', `${view}: tamaño de letra base`);
        assert.ok(g.cardWidth > 640, `${view}: las tarjetas miden ${g.cardWidth} px`);
        assert.equal(g.barLeft, 0, `${view}: la barra empieza en el borde`);
        assert.equal(g.barWidth, g.viewport, `${view}: la barra ocupa todo el ancho`);
        assert.ok(g.titleLeft >= g.barLeft, `${view}: el título empieza dentro de la barra (${g.titleLeft})`);
        assert.ok(g.textLeft >= g.barLeft && g.textLeft >= 0, `${view}: la primera letra del título está dentro del área visible (${g.textLeft})`);
        assert.ok(g.textRight <= g.viewport, `${view}: el título no se sale por la derecha`);
        assert.equal(g.titleScroll, 0, `${view}: el título no está desplazado`);
        assert.ok(g.titleOverflow <= 0, `${view}: el título no tiene desborde horizontal oculto`);
        assert.ok(Math.abs(g.titleLeft - g.cardLeft) <= 1, `${view}: el título se alinea con las tarjetas (${g.titleLeft} / ${g.cardLeft})`);
        assert.equal(await noHorizontalScroll(page), true, `${view}: sin desplazamiento horizontal`);
      };
      await check('lista');
      await openCase(page, 'Caso uno');
      await check('prueba');
      await page.evaluate(() => window.scrollTo(300, 400));
      assert.equal(await page.evaluate(() => window.scrollX), 0, 'la página no se desplaza de lado');
      await check('prueba con la página desplazada');
      // Con un panel enorme el contenido queda centrado con un tope y la barra sigue alineada con él.
      await page.setViewportSize({width: 1400, height: 800});
      const wide = await barGeometry(page);
      assert.ok(wide.cardWidth <= 960 && wide.cardWidth > 900, `tope del contenido: ${wide.cardWidth}`);
      assert.ok(Math.abs(wide.titleLeft - wide.cardLeft) <= 1, 'alineado también con el panel enorme');
      assert.equal(wide.barWidth, 1400);
    },
  );
});

test('Interfaz: a 360 y 400 px ninguna vista desborda, incluido el editor de captura, con ambiente y título largos', async () => {
  const notes = [makeNote({id: 'n1', type: 'Bug', title: 'Una nota con un título bastante largo para comprobar el ajuste de línea'})];
  const environment = {environment: 'production', buildVersion: 'v10.20.30-rc.1', browser: 'firefox', browserVersion: '123.0.1', deviceType: 'tablet', operatingSystem: 'macos', osVersion: '14.4', resolution: '2560x1440'};
  const detail = makeUatDetail({title: 'Evaluación de aceptación con un título muy largo para comprobar que el panel no se desborda'});
  Object.assign(detail.testRun, environment);
  for (const width of [360, 400]) {
    await harness.open(
      {
        tabUrl: APP_TAB,
        viewport: {width, height: 800},
        prepare: async (page, ctx) => {
          await exploratoryApi(page, ctx, {runs: [makeRun({notebook: {notes}, ...environment})]});
          await uatApi(page, ctx, {detail});
        },
      },
      async page => {
        const fits = async view => assert.equal(await noHorizontalScroll(page), true, `${width} px, desborde horizontal en: ${view}`);
        await page.getByText('QA Tracker detectado: Local (localhost:3002)').waitFor({timeout: 5000});
        await fits('Inicio');
        await openUat(page);
        await page.locator('.context-env').waitFor();
        await fits('lista de pruebas UAT');
        await openCase(page, 'Caso uno');
        await fits('prueba UAT');
        const image = await redImage(page);
        await page.evaluate(source => (window.fixture.captureImage = source), image);
        await button(page, 'Capturar pantalla').click();
        await preview(page).waitFor({timeout: 5000});
        await fits('revisión de captura');
        await openMarker(page);
        await fits('editor de captura');
        assert.ok(await captureEditor(page).evaluate(root => root.getBoundingClientRect().right <= window.innerWidth + 1), 'el editor cabe en el ancho');
        await captureEditor(page).getByRole('button', {name: 'Guardar', exact: true}).click();
        await captureEditor(page).waitFor({state: 'detached', timeout: 5000});
        await button(page, 'Descartar').click();
        await button(page, 'Cambiar enlace').click();
        await connectExplorer(page);
        await fits('lista de ejecuciones');
        await openRun(page);
        await page.locator('.context-env').waitFor();
        await fits('ejecución exploratoria');
        const g = await barGeometry(page);
        assert.ok(g.textLeft >= 0 && g.titleOverflow <= 0, `${width} px: título completo`);
      },
    );
  }
});

test('Interfaz: las imágenes de las notas y de los pasos no pasan del ancho disponible a 700 px', async () => {
  const detail = makeUatDetail();
  detail.testRun.results[0].testCase.testSteps = `<p><img src="${solidPng(1600, 400)}" alt="Paso"></p>`;
  await harness.open(
    {viewport: {width: 700, height: 800}, prepare: async (page, ctx) => void (await uatApi(page, ctx, {detail}))},
    async page => {
      await openUat(page);
      await openCase(page, 'Caso uno');
      const box = await page.locator('.rich-content img').first().boundingBox();
      assert.ok(box.width > 400, `la imagen se ve grande (${box.width} px)`);
      assert.ok(box.x + box.width <= 700 - 12 + 1, `la imagen termina en ${box.x + box.width}`);
      assert.equal(await noHorizontalScroll(page), true);
    },
  );
});

// ---------------------------------------------------------------------------------------------
// Ambiente planificado (solo lectura)
// ---------------------------------------------------------------------------------------------

const ALL_ENVIRONMENT = {environment: 'test', buildVersion: 'v1.2.3', browser: 'chrome', browserVersion: '122', deviceType: 'desktop', operatingSystem: 'windows', osVersion: '11', resolution: '1920x1080'};
const envLine = page => page.locator('.context-bar .context-env');

/** Lo que ve y lo que leería un lector de pantalla en la línea de ambiente. */
async function readEnvironment(page) {
  const line = envLine(page);
  await line.waitFor({timeout: 5000});
  return {
    label: (await line.locator('.context-env-label').innerText()).trim(),
    visible: (await line.locator('.context-env-values').innerText()).trim(),
    hiddenFromReaders: await line.locator('.context-env-values').getAttribute('aria-hidden'),
    spoken: (await line.locator('.sr-only').textContent()).trim(),
  };
}

/** Abre una ejecución UAT con esos campos de ambiente en `testRun` y lee la línea. */
async function uatEnvironmentCase(fields, check) {
  const detail = makeUatDetail();
  Object.assign(detail.testRun, fields);
  await harness.open({prepare: async (page, ctx) => void (await uatApi(page, ctx, {detail}))}, async page => {
    await openUat(page);
    await check(page);
  });
}

/** Igual, para una ejecución exploratoria con los campos como atributos del test-run. */
async function exploratoryEnvironmentCase(fields, check) {
  await harness.open(
    {tabUrl: APP_TAB, prepare: async (page, ctx) => void (await exploratoryApi(page, ctx, {runs: [makeRun(fields)]}))},
    async page => {
      await connectAndOpenRun(page);
      await check(page);
    },
  );
}

for (const [name, runCase] of [
  ['UAT', uatEnvironmentCase],
  ['Exploratoria', exploratoryEnvironmentCase],
]) {
  test(`Ambiente ${name}: con todos los campos se ve la línea completa en el orden indicado y se lee entera`, async () => {
    await runCase(ALL_ENVIRONMENT, async page => {
      const line = await readEnvironment(page);
      assert.equal(line.label, 'Ambiente:');
      assert.equal(line.visible, 'Chrome 122 · Escritorio · Windows 11');
      assert.equal(`${line.label} ${line.visible}`, 'Ambiente: Chrome 122 · Escritorio · Windows 11');
      for (const hidden of ['1920', 'Pruebas', 'Build', 'v1.2.3']) {
        assert.ok(!line.visible.includes(hidden) && !line.spoken.includes(hidden), `la línea no debe incluir «${hidden}»`);
      }
      assert.equal(line.hiddenFromReaders, 'true');
      assert.equal(line.spoken, 'Chrome 122, Escritorio, Windows 11');
      const title = await page.locator('.context-title').boundingBox();
      const env = await envLine(page).boundingBox();
      assert.ok(env.y >= title.y + title.height - 1, 'la línea va debajo del título');
    });
  });

  test(`Ambiente ${name}: con solo algunos campos se ven solo esos y las etiquetas legibles`, async () => {
    await runCase({deviceType: 'mobile', operatingSystem: 'android', osVersion: '14', environment: 'production', browser: 'safari', browserVersion: ''}, async page => {
      const line = await readEnvironment(page);
      assert.equal(line.visible, 'Safari · Móvil · Android 14');
      assert.equal(line.spoken, 'Safari, Móvil, Android 14');
    });
    await runCase({environment: 'local', buildVersion: 'abc123', resolution: '1920x1080', browser: null}, async page => {
      await page.locator('.context-bar').waitFor();
      assert.equal(await envLine(page).count(), 0, 'solo resolución, entorno y build: no hay línea');
      assert.equal(await page.getByText('Ambiente:').count(), 0);
    });
  });

  test(`Ambiente ${name}: sin ningún dato no aparece la línea`, async () => {
    await runCase({environment: null, buildVersion: '', browser: null, browserVersion: '  ', deviceType: null, operatingSystem: null, osVersion: '', resolution: null}, async page => {
      await page.locator('.context-bar').waitFor();
      assert.equal(await envLine(page).count(), 0);
      assert.equal(await page.getByText('Ambiente:').count(), 0);
      assert.equal(await page.getByText('Ambiente: —').count(), 0);
    });
  });

  test(`Ambiente ${name}: una API antigua sin esos campos no falla y no muestra la línea`, async () => {
    await runCase({}, async page => {
      await page.locator('.context-bar').waitFor();
      assert.equal(await envLine(page).count(), 0);
    });
  });

  test(`Ambiente ${name}: un valor con etiquetas HTML se muestra como texto y no se interpreta`, async () => {
    const hostile = '<img src=x onerror="window.__pwned=1"><b>negrita</b>';
    await runCase({browser: hostile, browserVersion: '1', resolution: '<script>window.__pwned=2</script>', buildVersion: '<i>x</i>'}, async page => {
      const line = await readEnvironment(page);
      assert.ok(line.visible.startsWith(hostile), line.visible);
      assert.ok(!line.visible.includes('script') && !line.visible.includes('Build'), line.visible);
      assert.equal(await envLine(page).locator('img, b, i, script').count(), 0, 'no hay elementos HTML dentro de la línea');
      assert.equal(await page.evaluate(() => window.__pwned), undefined, 'nada se ejecutó');
    });
  });

  test(`Ambiente ${name}: valores desconocidos se muestran tal cual, sin repetir el nombre y con longitud acotada`, async () => {
    await runCase({browser: 'chrome', browserVersion: 'Chrome 122', deviceType: 'smartwatch', operatingSystem: 'plan9', environment: 'staging', resolution: '9'.repeat(300)}, async page => {
      const line = await readEnvironment(page);
      assert.equal(line.visible, 'Chrome 122 · smartwatch · plan9');
      assert.equal(await noHorizontalScroll(page), true);
    });
    await runCase({browser: 'x'.repeat(300)}, async page => {
      const line = await readEnvironment(page);
      assert.ok(line.visible.length <= 60 && line.visible.endsWith('…'), `acotado a 60: ${line.visible.length}`);
    });
  });

  for (const width of [360, 400, 700]) {
    test(`Ambiente ${name}: la barra separa título, ambiente y participante (≥ 4 px) sin desbordar a ${width} px`, async () => {
      await runCase(ALL_ENVIRONMENT, async page => {
        await page.setViewportSize({width, height: 900});
        await envLine(page).waitFor();
        const g = await page.evaluate(() => {
          const r = sel => document.querySelector(sel)?.getBoundingClientRect();
          const title = r('.context-bar .context-title'), env = r('.context-bar .context-env'), sub = r('.context-bar .context-subtitle');
          const bar = r('.context-bar'), meta = r('.context-bar .context-meta');
          return {titleToEnv: env.top - title.bottom, envToSub: sub ? sub.top - env.bottom : null, subToMeta: sub && meta ? meta.top - sub.bottom : null, barHeight: bar.height, overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth};
        });
        assert.ok(g.titleToEnv >= 4, `título→ambiente: ${g.titleToEnv}`);
        assert.ok(g.envToSub === null || g.envToSub >= 4, `ambiente→participante: ${g.envToSub}`);
        assert.ok(g.subToMeta === null || g.subToMeta >= 4, `participante→estado: ${g.subToMeta}`);
        assert.ok(g.barHeight <= 360, `la barra sigue compacta: ${g.barHeight} px de 900`);
        assert.equal(g.overflow, false);
      });
    });
  }
}

// ---------------------------------------------------------------------------------------------
// UAT: barra tras finalizar
// ---------------------------------------------------------------------------------------------

test('UAT: con la evaluación finalizada la barra dice «Finalizada» y no «Vence el»', async () => {
  const detail = makeUatDetail({session: {status: 'completed', readOnly: true, completedAt: '2026-01-02T10:00:00Z', expiresAt: '2099-01-01T00:00:00Z'}, status: 'final', results: resultsWith(['passed'], ['failed', '<p>x</p>'], ['passed'])});
  await harness.open(
    {prepare: async (page, ctx) => void (await uatApi(page, ctx, {detail}))},
    async page => {
      await openUat(page);
      const bar = page.locator('.context-bar');
      await bar.getByText('Finalizada', {exact: true}).waitFor();
      assert.equal(await bar.getByText(/Vence el/).count(), 0);
      await openCase(page, 'Caso uno');
      await bar.getByText('Finalizada', {exact: true}).waitFor();
      assert.equal(await bar.getByText(/Vence el/).count(), 0);
    },
  );
});

test('UAT: con la evaluación en curso la barra sigue mostrando «Vence el …»', async () => {
  await harness.open(
    {prepare: async (page, ctx) => void (await uatApi(page, ctx))},
    async page => {
      await openUat(page);
      await page.locator('.context-bar').getByText(/^Vence el /).waitFor();
      assert.equal(await page.locator('.context-bar').getByText('Finalizada', {exact: true}).count(), 0);
    },
  );
});

// ---------------------------------------------------------------------------------------------
// Tamaño de letra («Aa» arriba a la derecha)
// ---------------------------------------------------------------------------------------------

const FONT_KEY = 'qa-assistant.font-scale';
const fontButton = page => page.getByRole('button', {name: 'Tamaño de letra', exact: true});
const fontSlider = page => page.getByRole('slider', {name: 'Tamaño de letra'});
const fontPanel = page => page.getByRole('group', {name: 'Tamaño de letra'});
const sizeOf = (page, selector) => page.evaluate(sel => parseFloat(getComputedStyle(document.querySelector(sel)).fontSize), selector);
const storedScale = page => page.evaluate(key => localStorage.getItem(key), FONT_KEY);
/** Elige una escala (índice 0 a 7 de 80 % a 150 %) con el slider. */
async function pickScale(page, percent) {
  if ((await fontButton(page).getAttribute('aria-expanded')) !== 'true') await fontButton(page).click();
  await fontSlider(page).fill(String((percent - 80) / 10));
  await page.getByText(`${percent} %`, {exact: true}).first().waitFor();
}
const closeFontPanel = async page => {
  if ((await fontButton(page).getAttribute('aria-expanded')) === 'true') await fontButton(page).click();
};
const fontDetail = () => {
  const detail = makeUatDetail({title: 'Evaluación de aceptación del módulo de facturación electrónica para clientes corporativos'});
  Object.assign(detail.testRun, {browser: 'chrome', browserVersion: '122'});
  detail.testRun.results[0].testCase.testSteps = '<ol><li>Abrir la pantalla</li><li>Pulsar el botón</li></ol>';
  return detail;
};

test('Tamaño de letra: el botón existe, es accesible y abre y cierra con clic, Escape y clic fuera devolviendo el foco', async () => {
  await harness.open({prepare: async (page, ctx) => void (await uatApi(page, ctx, {detail: fontDetail()}))}, async page => {
    await page.getByRole('heading', {name: '¿Qué vas a probar?'}).waitFor();
    const toggle = fontButton(page);
    assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
    assert.equal(await toggle.getAttribute('aria-haspopup'), 'true');
    // A la derecha del título de Inicio.
    const [title, control] = await Promise.all([page.getByRole('heading', {name: '¿Qué vas a probar?'}).boundingBox(), toggle.boundingBox()]);
    assert.ok(control.x > title.x && Math.abs(control.y - title.y) < 30, 'a la derecha del título');
    assert.ok(control.x + control.width <= 390, 'dentro del panel');

    await toggle.click();
    await fontPanel(page).waitFor();
    assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
    assert.equal(await fontSlider(page).getAttribute('aria-valuetext'), '100 %');
    await page.keyboard.press('Escape');
    await fontPanel(page).waitFor({state: 'hidden'});
    assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('aria-label')), 'Tamaño de letra', 'Escape devuelve el foco al botón');

    await toggle.click();
    await fontPanel(page).waitFor();
    await toggle.click();
    await fontPanel(page).waitFor({state: 'hidden'});

    await toggle.click();
    await fontPanel(page).waitFor();
    await page.locator('.app-footer').click();
    await fontPanel(page).waitFor({state: 'hidden'});
    assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('aria-label')), 'Tamaño de letra', 'clic fuera devuelve el foco al botón');

    // Teclado en el slider y botones «A».
    await toggle.click();
    await fontSlider(page).press('ArrowRight');
    await page.getByText('110 %', {exact: true}).first().waitFor();
    assert.equal(await sizeOf(page, 'body'), 16.5);
    await page.getByRole('button', {name: 'Aumentar letra'}).click();
    assert.equal(await sizeOf(page, 'body'), 18);
    await page.getByRole('button', {name: 'Reducir letra'}).click();
    await page.getByRole('button', {name: 'Reducir letra'}).click();
    assert.equal(await sizeOf(page, 'body'), 15);
  });
});

test('Tamaño de letra: el botón está en las cinco pantallas, arriba a la derecha de la primera fila', async () => {
  let api;
  await harness.open(
    {tabUrl: APP_TAB, prepare: async (page, ctx) => {
      api = await exploratoryApi(page, ctx);
      await uatApi(page, ctx, {detail: fontDetail()});
    }},
    async page => {
      const inFirstRow = async back => {
        const [bar, control, first] = await Promise.all([page.locator('.context-bar').boundingBox(), fontButton(page).boundingBox(), back.boundingBox()]);
        assert.ok(control.x + control.width <= bar.x + bar.width, 'no se sale de la barra');
        assert.ok(control.x > first.x + first.width * 0.5 || control.x > first.x, 'a la derecha del botón de volver');
        assert.ok(Math.abs(control.y - first.y) < 12, 'misma línea que el botón de volver');
      };
      await connectExplorer(page);
      await inFirstRow(page.locator('.context-bar .btn-link'));
      await openRun(page);
      await inFirstRow(page.locator('.context-bar .btn-link'));
      await page.locator('.context-bar .btn-link').click();
      await page.locator('.context-bar .btn-link').click(); // Inicio
      await page.getByRole('heading', {name: '¿Qué vas a probar?'}).waitFor();
      await openUat(page);
      await inFirstRow(button(page, 'Cambiar enlace'));
      await openCase(page, 'Caso uno');
      await inFirstRow(button(page, 'Cambiar enlace'));
      assert.equal(await fontButton(page).count(), 1);
    },
  );
});

test('Tamaño de letra: escala todo el texto en proporción y a 100 % conserva los tamaños de siempre', async () => {
  await harness.open({prepare: async (page, ctx) => void (await uatApi(page, ctx, {detail: fontDetail()}))}, async page => {
    await openUat(page);
    await openCase(page, 'Caso uno');
    const selectors = {
      body: 'body',
      h2: 'main h2',
      title: '.context-title',
      secondary: '.context-subtitle',
      env: '.context-env',
      small: '.save-status',
      button: 'main .btn',
      editor: '.ProseMirror',
      steps: '.rich-content',
    };
    const measure = page.evaluate(
      sel => Object.fromEntries(Object.entries(sel).map(([key, query]) => [key, parseFloat(getComputedStyle(document.querySelector(query)).fontSize)])),
      selectors,
    );
    const base = await measure;
    assert.deepEqual({body: base.body, h2: base.h2, title: base.title, secondary: base.secondary, env: base.env, small: base.small}, {body: 15, h2: 17, title: 17, secondary: 14, env: 14, small: 13});
    assert.equal(base.button, 15);
    assert.equal(base.editor, 15);
    assert.equal(base.steps, 15);
    for (const percent of [150, 80]) {
      await pickScale(page, percent);
      const now = await page.evaluate(
        sel => Object.fromEntries(Object.entries(sel).map(([key, query]) => [key, parseFloat(getComputedStyle(document.querySelector(query)).fontSize)])),
        selectors,
      );
      for (const key of Object.keys(selectors)) assert.ok(Math.abs(now[key] - (base[key] * percent) / 100) <= 0.5, `${key} a ${percent} %: ${now[key]}`);
    }
    await pickScale(page, 150);
    assert.equal(await sizeOf(page, 'body'), 22.5);
    await pickScale(page, 80);
    assert.equal(await sizeOf(page, 'body'), 12);
  });
});

test('Tamaño de letra: Inicio y la lista de ejecuciones escalan, y a 100 % conservan sus tamaños', async () => {
  await harness.open({tabUrl: APP_TAB, prepare: async (page, ctx) => void (await exploratoryApi(page, ctx))}, async page => {
    await page.getByRole('heading', {name: '¿Qué vas a probar?'}).waitFor();
    assert.equal(await sizeOf(page, '.screen-title'), 22);
    assert.equal(await sizeOf(page, 'h2'), 17);
    assert.equal(await sizeOf(page, '.app-footer'), 13);
    await pickScale(page, 150);
    assert.equal(await sizeOf(page, '.screen-title'), 33);
    await closeFontPanel(page);
    await connectExplorer(page);
    await pickScale(page, 150);
    assert.equal(await sizeOf(page, '.run-meta'), 21);
    await pickScale(page, 100);
    assert.equal(await sizeOf(page, '.run-meta'), 14);
  });
});

test('Tamaño de letra: la preferencia se guarda como un número, sobrevive a recargar y Restablecer la deja en 100 %', async () => {
  await harness.open({prepare: async (page, ctx) => void (await uatApi(page, ctx))}, async page => {
    await page.getByRole('heading', {name: '¿Qué vas a probar?'}).waitFor();
    assert.equal(await storedScale(page), null, 'no se escribe nada hasta que la persona elige');
    await pickScale(page, 130);
    assert.equal(await storedScale(page), '1.3');
    assert.deepEqual(await page.evaluate(() => Object.keys(localStorage)), [FONT_KEY], 'es lo único que se guarda en localStorage');
    await page.reload();
    await page.getByRole('heading', {name: '¿Qué vas a probar?'}).waitFor();
    assert.equal(await sizeOf(page, 'body'), 19.5);
    await fontButton(page).click();
    assert.equal(await fontSlider(page).inputValue(), '5');
    assert.equal(await fontSlider(page).getAttribute('aria-valuetext'), '130 %');
    await page.getByRole('button', {name: 'Restablecer', exact: true}).click();
    assert.equal(await sizeOf(page, 'body'), 15);
    assert.equal(await storedScale(page), '1');
    assert.equal(await page.getByRole('button', {name: 'Restablecer', exact: true}).isDisabled(), true);
    await page.reload();
    assert.equal(await sizeOf(page, 'body'), 15);
  });
});

for (const [label, raw, expected] of [['texto', 'abc', 15], ['fuera de la lista', '999', 15], ['con decimales', '1.234', 15], ['vacío', '', 15], ['válido', '1.5', 22.5]]) {
  test(`Tamaño de letra: un valor guardado ${label} (${JSON.stringify(raw)}) se sanea`, async () => {
    await harness.open({prepare: async (page, ctx) => void (await uatApi(page, ctx))}, async page => {
      await page.getByRole('heading', {name: '¿Qué vas a probar?'}).waitFor();
      await page.evaluate(({key, raw}) => localStorage.setItem(key, raw), {key: FONT_KEY, raw});
      await page.reload();
      await page.getByRole('heading', {name: '¿Qué vas a probar?'}).waitFor();
      assert.equal(await sizeOf(page, 'body'), expected);
    });
  });
}

test('Tamaño de letra: si localStorage lanza, el panel arranca en 100 % y sigue funcionando', async () => {
  await harness.open(
    {
      prepare: async (page, ctx) => {
        await uatApi(page, ctx);
        await page.addInitScript(() => {
          Object.defineProperty(window, 'localStorage', {
            get() {
              throw new DOMException('denegado', 'SecurityError');
            },
          });
        });
      },
    },
    async page => {
      await page.getByRole('heading', {name: '¿Qué vas a probar?'}).waitFor();
      assert.equal(await sizeOf(page, 'body'), 15);
      await pickScale(page, 120);
      assert.equal(await sizeOf(page, 'body'), 18, 'cambia en vivo aunque no pueda guardarse');
      await openUat(page);
    },
  );
});

test('Tamaño de letra: cambiarlo no escribe en chrome.storage ni hace peticiones', async () => {
  const requests = [];
  await harness.open({prepare: async (page, ctx) => void (await uatApi(page, ctx))}, async page => {
    await page.getByRole('heading', {name: '¿Qué vas a probar?'}).waitFor();
    const before = await storedKeys(page);
    page.on('request', request => requests.push(request.url()));
    await pickScale(page, 140);
    await pickScale(page, 90);
    await page.getByRole('button', {name: 'Restablecer', exact: true}).click();
    assert.deepEqual(await storedKeys(page), before, 'storage.session no cambia (local y sync lanzan si se tocan)');
    assert.deepEqual(requests, []);
  });
});

for (const percent of [80, 150]) {
  for (const width of [360, 400, 700]) {
    test(`Tamaño de letra: a ${percent} % y ${width} px no hay desborde en ninguna pantalla`, async () => {
      await harness.open(
        {
          tabUrl: APP_TAB,
          viewport: {width, height: 900},
          prepare: async (page, ctx) => {
            await exploratoryApi(page, ctx);
            await uatApi(page, ctx, {detail: fontDetail()});
          },
        },
        async page => {
          const fits = async view => {
            await closeFontPanel(page);
            assert.equal(await noHorizontalScroll(page), true, `${view}: sin desplazamiento horizontal`);
            const cut = await page.evaluate(() =>
              Array.from(document.querySelectorAll('main button, header button, main input, main select')).filter(element => {
                const rect = element.getBoundingClientRect();
                return rect.width > 0 && (rect.left < -0.5 || rect.right > window.innerWidth + 0.5);
              }).map(element => element.textContent || element.getAttribute('aria-label')),
            );
            assert.deepEqual(cut, [], `${view}: controles cortados`);
          };
          await page.getByRole('heading', {name: '¿Qué vas a probar?'}).waitFor();
          await pickScale(page, percent);
          // El desplegable abierto tampoco se sale ni desborda.
          const panel = await fontPanel(page).boundingBox();
          assert.ok(panel.x >= 0 && panel.x + panel.width <= width, `desplegable dentro del panel (${panel.x}, ${panel.width})`);
          assert.equal(await noHorizontalScroll(page), true, 'desplegable abierto sin desborde');
          await fits('Inicio');
          await connectExplorer(page);
          await fits('lista de ejecuciones');
          await openRun(page);
          await fits('exploratoria');
          // Tarjeta «Revisa la captura».
          await pasteRaster(editorOf(page));
          await page.getByRole('heading', {name: 'Revisa la captura'}).waitFor({timeout: 5000});
          await fits('revisa la captura');
          await button(page, 'Descartar').click();
          await page.locator('.context-bar .btn-link').click();
          await page.locator('.context-bar .btn-link').click();
          await openUat(page);
          await fits('lista UAT');
          await openCase(page, 'Caso uno');
          await fits('prueba UAT');
          const bar = await page.locator('.context-bar').boundingBox();
          assert.ok(bar.height <= 900 * 0.45, `la barra fija mide ${bar.height} px (máx. 405)`);
          // Diálogo de confirmación.
          await radio(page, 'Aprobado').check();
          await navNext(page).click();
          await dialog(page).getByText('Tienes cambios sin guardar en esta prueba').waitFor();
          const box = await dialog(page).boundingBox();
          assert.ok(box.x >= 0 && box.x + box.width <= width + 0.5, `diálogo dentro del panel (${box.x}, ${box.width})`);
          for (const name of ['Guardar y continuar', 'Descartar cambios', 'Seguir editando']) {
            const rect = await dialog(page).getByRole('button', {name, exact: true}).boundingBox();
            assert.ok(rect.x >= 0 && rect.x + rect.width <= width + 0.5, `${name} cortado`);
          }
          assert.equal(await noHorizontalScroll(page), true, 'diálogo sin desborde');
        },
      );
    });
  }
}

test('Tamaño de letra: el diálogo de confirmación y el editor de capturas escalan', async () => {
  await harness.open({prepare: async (page, ctx) => void (await uatApi(page, ctx, {detail: fontDetail()}))}, async page => {
    await openUat(page);
    await openCase(page, 'Caso uno');
    await radio(page, 'Aprobado').check();
    const modalText = async () => {
      await navNext(page).click();
      await dialog(page).getByText('Tienes cambios sin guardar en esta prueba').waitFor();
      const size = await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.ant-modal-title')).fontSize));
      const body = await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.dialog-actions .btn')).fontSize));
      await dialog(page).getByRole('button', {name: 'Seguir editando', exact: true}).click();
      await dialog(page).waitFor({state: 'hidden'});
      return {size, body};
    };
    const normal = await modalText();
    await pickScale(page, 150);
    await closeFontPanel(page);
    const big = await modalText();
    assert.ok(big.size > normal.size * 1.3, `título del diálogo ${normal.size} -> ${big.size}`);
    assert.ok(big.body > normal.body * 1.3, `botones del diálogo ${normal.body} -> ${big.body}`);

    await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = 200;
      canvas.height = 120;
      const context = canvas.getContext('2d');
      context.fillStyle = 'red';
      context.fillRect(0, 0, 200, 120);
      window.fixture.captureImage = canvas.toDataURL('image/png');
    });
    await button(page, 'Capturar pantalla').click();
    await page.getByRole('heading', {name: 'Revisa la captura'}).waitFor({timeout: 5000});
    const editorText = async () => {
      await openMarker(page);
      const size = await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.qa-capture-editor button')).fontSize));
      await editorButton(page, 'Cancelar').click();
      await captureEditor(page).waitFor({state: 'detached', timeout: 5000});
      return size;
    };
    const large = await editorText();
    await pickScale(page, 100);
    await closeFontPanel(page);
    const small = await editorText();
    assert.ok(large > small * 1.3, `editor de capturas ${small} -> ${large}`);
  });
});

// ---------------------------------------------------------------------------------------------
// UAT: «Comentarios y evidencia» como el comentario del widget (sin barra de formato) y dictado por voz
// ---------------------------------------------------------------------------------------------

const micButton = page => page.getByRole('button', {name: 'Iniciar dictado', exact: true});
const stopMicButton = page => page.getByRole('button', {name: 'Detener dictado', exact: true});
const voiceState = page => page.evaluate(() => ({starts: window.voice.starts, stops: window.voice.stops, aborts: window.voice.aborts, running: window.voice.instances.filter(item => item.running).length, created: window.voice.created}));
const PERMISSION_PAGE = 'chrome-extension://fixture-id/mic-permission.html';
const MIC_PROMPT = 'Para dictar, permite el micrófono. Se abrirá una pestaña para concederlo una sola vez. El navegador puede enviar el audio a su servicio de reconocimiento de voz.';
const MIC_DENIED = 'El micrófono está bloqueado para esta extensión. Actívalo en la configuración del sitio de la extensión y vuelve a intentarlo.';
const MIC_ALLOWED = 'Micrófono permitido. Pulsa el micrófono para dictar.';

/** Abre las pruebas UAT con el dictado simulado y entra a «Caso uno» (con un detalle propio si se indica). */
async function voiceCase(options, run, {detail} = {}) {
  let uat;
  await harness.open(
    {
      ...options.open,
      prepare: async (page, ctx) => {
        await installVoice(page, options.voice);
        uat = await uatApi(page, ctx, detail ? {detail} : {});
      },
    },
    async (page, ctx) => {
      await openUat(page);
      await openCase(page, 'Caso uno');
      await run(page, uat, ctx);
    },
  );
}

test('UAT comentarios: no hay barra de formato ni marcadores, el micrófono va a la derecha de la etiqueta y el campo conserva su nombre', async () => {
  await voiceCase({voice: {permission: 'granted'}, open: {viewport: {width: 400, height: 800}}}, async page => {
    for (const name of ['Negrita', 'Cursiva', 'Viñetas', 'Numeración', 'Checklist', 'Subir imagen']) {
      assert.equal(await page.getByRole('button', {name, exact: true}).count(), 0, `${name} no existe`);
    }
    for (const name of ['Verificado', 'Advertencia', 'Error']) assert.equal(await page.getByRole('button', {name: new RegExp(name)}).count(), 0, `${name} no existe`);
    assert.equal(await page.getByRole('group', {name: 'Formato de texto'}).count(), 0);
    assert.equal(await page.getByRole('group', {name: 'Insertar marcador en las notas'}).count(), 0);
    assert.deepEqual(await page.locator('.editor-wrap-uat').getByRole('button').evaluateAll(items => items.map(item => item.getAttribute('aria-label'))), ['Iniciar dictado'], 'el micrófono es lo único que queda');
    assert.equal(await page.getByRole('heading', {name: 'Comentarios y evidencia'}).count(), 1, 'el título no se duplica');
    assert.equal(await page.getByText('Comentarios y evidencia', {exact: true}).count(), 1, 'la etiqueta aparece una sola vez');
    assert.equal(await uatEditorOf(page).isVisible(), true, 'el campo conserva su nombre accesible');
    const [label, mic, field] = await Promise.all([page.getByRole('heading', {name: 'Comentarios y evidencia'}).boundingBox(), micButton(page).boundingBox(), uatEditorOf(page).boundingBox()]);
    assert.ok(mic.x > label.x + 100, 'el micrófono está a la derecha de la etiqueta');
    assert.ok(Math.abs(mic.y + mic.height / 2 - (label.y + label.height / 2)) < 12, 'en la misma fila');
    assert.ok(mic.y + mic.height <= field.y + 4, 'y encima de la caja de texto');
    assert.ok(mic.width >= 35 && mic.height >= 35, `el micrófono mide al menos 36 px (${mic.width} x ${mic.height})`);
    assert.equal(await page.locator('.editor-wrap-uat').evaluate(element => element.getBoundingClientRect().right <= window.innerWidth), true);
    assert.equal(await noHorizontalScroll(page), true);
    // «Capturar pantalla» sigue en la fila de botones de abajo.
    await button(page, 'Capturar pantalla').waitFor();
    assert.equal(await page.locator('.editor-wrap-uat').getByRole('button', {name: 'Capturar pantalla'}).count(), 0);
  });
});

test('UAT comentarios: un comentario guardado con negrita, lista, marcador e imagen se ve completo y al añadir texto se envía sin perder el formato', async () => {
  const detail = makeUatDetail();
  detail.testRun.results[0].notes = `<p>Texto <strong>en negrita</strong></p><ul><li><p>uno</p></li><li><p>dos</p></li></ul><img src="${TINY_PNG}" alt="evidencia"><p>✅ revisado</p>`;
  await voiceCase({voice: {permission: 'granted'}}, async (page, uat) => {
    const editor = uatEditorOf(page);
    assert.equal(await editor.locator('strong').innerText(), 'en negrita');
    assert.equal(await editor.locator('ul li').count(), 2);
    assert.equal(await editor.locator('img').count(), 1);
    assert.match(await editor.innerText(), /✅ revisado/);
    await editor.click();
    await page.keyboard.press('Control+End');
    await page.keyboard.type(' y algo más');
    await saveStatus(page, 'Cambios sin guardar');
    await button(page, 'Guardar resultado').click();
    await statusWith(page, 'Resultado guardado.').waitFor({timeout: 5000});
    const sent = uat.writes.at(-1);
    assert.deepEqual(Object.keys(sent), ['notes'], 'solo se envía el comentario');
    assert.match(sent.notes, /<strong>en negrita<\/strong>/);
    assert.match(sent.notes, /<ul>.*<li>.*uno.*<\/li>.*<li>.*dos.*<\/li>.*<\/ul>/);
    assert.ok(sent.notes.includes(TINY_PNG), 'la imagen sigue en el comentario');
    assert.match(sent.notes, /✅ revisado y algo más/);
  }, {detail});
});

test('UAT dictado con permiso concedido: arranca, inserta el texto como texto plano, marca cambios sin guardar, no se corta y se guarda en notes', async () => {
  await voiceCase({voice: {permission: 'granted'}}, async (page, uat) => {
    await micButton(page).click();
    await page.getByText('Escuchando…').waitFor({timeout: 5000});
    assert.equal((await voiceState(page)).starts, 1);
    assert.equal(await page.evaluate(() => window.voice.instances[0].lang), 'es-CO');
    await stopMicButton(page).waitFor();
    await page.evaluate(() => window.voice.interim('algo a medias'));
    await page.getByText('algo a medias').waitFor({timeout: 5000});
    await page.evaluate(() => {
      window.__pwned = 0;
      window.voice.final('<img src=x onerror="window.__pwned=1"> primera frase');
    });
    await saveStatus(page, 'Cambios sin guardar');
    const editor = uatEditorOf(page);
    assert.match(await editor.innerText(), /<img src=x onerror="window.__pwned=1"> primera frase/, 'el texto entra tal cual, como texto');
    assert.equal(await editor.locator('img').count(), 0, 'no se creó ningún elemento');
    await page.evaluate(() => window.voice.final('segunda frase'));
    await page.waitForTimeout(150);
    assert.match(await editor.innerText(), /primera frase\s*segunda frase/, 'las frases siguientes entran en el mismo dictado');
    assert.deepEqual({...(await voiceState(page)), created: undefined}, {starts: 1, stops: 0, aborts: 0, running: 1, created: undefined}, 'el dictado no se cortó solo');
    assert.equal(await page.evaluate(() => window.__pwned), 0, 'no se ejecutó nada');
    await stopMicButton(page).click();
    await micButton(page).waitFor({timeout: 5000});
    assert.equal((await voiceState(page)).stops, 1, '«Detener dictado» lo para');
    assert.equal((await voiceState(page)).running, 0);
    await button(page, 'Guardar resultado').click();
    await statusWith(page, 'Resultado guardado.').waitFor({timeout: 5000});
    const sent = uat.writes.at(-1);
    assert.deepEqual(Object.keys(sent), ['notes']);
    assert.match(sent.notes, /&lt;img src=x onerror="window\.__pwned=1"&gt; primera frase/);
    assert.match(sent.notes, /segunda frase/);
    assert.ok(!/<img/i.test(sent.notes), 'no se envía HTML a partir de lo dictado');
  });
});

test('UAT dictado: se detiene al guardar con Ctrl+Enter, al pasar a otra prueba, al volver a la lista y al abrir «Revisa la captura»', async () => {
  await voiceCase({voice: {permission: 'granted'}}, async (page, uat) => {
    const running = async () => (await voiceState(page)).running;
    // Empezar o terminar el dictado no mueve lo de abajo: el clic en «Capturar pantalla» o «Guardar» que lo cancela no se pierde.
    const capture = button(page, 'Capturar pantalla');
    const restingY = (await capture.boundingBox()).y;
    await micButton(page).click();
    await stopMicButton(page).waitFor();
    await page.evaluate(() => window.voice.interim('texto provisional que ocupa bastante para comprobar que no cambia el alto del campo'));
    await page.getByText('texto provisional que ocupa').waitFor({timeout: 5000});
    assert.equal((await capture.boundingBox()).y, restingY, 'el estado del dictado no cambia el alto');
    await stopMicButton(page).click();
    await micButton(page).waitFor({timeout: 5000});
    assert.equal((await capture.boundingBox()).y, restingY, 'al terminar tampoco');
    // Guardar (Ctrl+Enter dentro del propio campo: el foco no sale del dictado).
    await micButton(page).click();
    await stopMicButton(page).waitFor();
    await page.evaluate(() => window.voice.final('para guardar'));
    await saveStatus(page, 'Cambios sin guardar');
    await uatEditorOf(page).press('Control+Enter');
    await statusWith(page, 'Resultado guardado.').waitFor({timeout: 5000});
    assert.equal(uat.writes.length, 1);
    await micButton(page).waitFor({timeout: 5000});
    assert.equal(await running(), 0, 'el guardado detiene el dictado');
    // Pasar a otra prueba.
    await micButton(page).click();
    await stopMicButton(page).waitFor();
    await navNext(page).click();
    await page.getByRole('heading', {name: 'Caso dos'}).waitFor({timeout: 5000});
    await micButton(page).waitFor();
    assert.equal(await running(), 0, 'cambiar de prueba detiene el dictado');
    // Volver a la lista.
    await micButton(page).click();
    await stopMicButton(page).waitFor();
    await page.getByRole('button', {name: '‹ Lista de pruebas'}).click();
    await page.getByRole('heading', {name: 'Tus pruebas'}).waitFor({timeout: 5000});
    assert.equal(await running(), 0, 'volver a la lista detiene el dictado');
    await openCase(page, 'Caso uno');
    // Abrir la revisión de la captura.
    const image = await redImage(page);
    await page.evaluate(source => (window.fixture.captureImage = source), image);
    await micButton(page).click();
    await stopMicButton(page).waitFor();
    await button(page, 'Capturar pantalla').click();
    await page.getByRole('heading', {name: 'Revisa la captura'}).waitFor({timeout: 5000});
    assert.equal(await running(), 0, 'abrir la revisión detiene el dictado');
    assert.equal(await page.locator('.editor-wrap-uat').getByRole('button').count(), 0, 'con el campo bloqueado no hay micrófono');
    await button(page, 'Descartar').click();
    await micButton(page).waitFor({timeout: 5000});
  });
});

test('UAT dictado: con un enlace que no permite comentarios no hay micrófono ni aviso, y el campo queda en solo lectura', async () => {
  await voiceCase({voice: {permission: 'prompt'}}, async page => {
    assert.equal(await uatEditorOf(page).getAttribute('contenteditable'), 'false');
    assert.equal(await micButton(page).count(), 0);
    assert.equal(await page.locator('.mic-notice').count(), 0);
    await page.getByText('Este enlace no permite escribir comentarios.').waitFor();
    assert.equal(await page.getByRole('heading', {name: 'Comentarios y evidencia'}).isVisible(), true, 'la etiqueta sigue');
  }, {detail: makeUatDetail({session: {allowCommentEditing: false}})});
});

test('UAT dictado con permiso por conceder: el clic no inicia el reconocimiento, avisa, abre la página de permiso y al concederlo el siguiente clic dicta', async () => {
  await voiceCase({voice: {permission: 'prompt'}}, async page => {
    await micButton(page).click();
    await statusWith(page, MIC_PROMPT).waitFor({timeout: 5000});
    assert.deepEqual(await voiceState(page), {starts: 0, stops: 0, aborts: 0, running: 0, created: []}, 'no arrancó nada');
    assert.equal(await page.locator('.editor-wrap-uat').getByRole('button').count(), 1);
    assert.equal(await page.locator('.mic-notice').evaluate(element => !element.closest('.editor-wrap')), true, 'el aviso está debajo del campo, fuera de su contenedor');
    await button(page, 'Permitir micrófono').click();
    await until(async () => (await voiceState(page)).created.length === 1);
    assert.deepEqual((await voiceState(page)).created, [PERMISSION_PAGE]);
    // La persona concede el permiso en la otra pestaña: el panel lo detecta, cierra el aviso y lo informa.
    await page.evaluate(() => window.voice.setPermission('granted'));
    await statusWith(page, MIC_ALLOWED).waitFor({timeout: 5000});
    assert.equal(await page.getByText(MIC_PROMPT).count(), 0, 'el aviso de permiso se cerró');
    assert.equal((await voiceState(page)).starts, 0, 'el dictado no arranca solo');
    await micButton(page).click();
    await page.getByText('Escuchando…').waitFor({timeout: 5000});
    assert.equal((await voiceState(page)).starts, 1, 'el siguiente clic sí dicta');
    await page.evaluate(() => window.voice.final('ya con permiso'));
    assert.match(await uatEditorOf(page).innerText(), /ya con permiso/);
  });
});

test('UAT dictado: si el navegador no puede consultar el permiso se trata como por conceder y nunca se arranca sin avisar', async () => {
  await voiceCase({voice: {permission: 'unavailable'}}, async page => {
    await micButton(page).click();
    await statusWith(page, MIC_PROMPT).waitFor({timeout: 5000});
    assert.equal((await voiceState(page)).starts, 0);
    await button(page, 'Permitir micrófono').click();
    await until(async () => (await voiceState(page)).created.length === 1);
    assert.deepEqual((await voiceState(page)).created, [PERMISSION_PAGE]);
  });
});

test('UAT dictado con el micrófono bloqueado: explica cómo desbloquearlo, abre la misma página y no inicia el reconocimiento', async () => {
  await voiceCase({voice: {permission: 'denied'}}, async page => {
    await micButton(page).click();
    await statusWith(page, MIC_DENIED).waitFor({timeout: 5000});
    assert.equal((await voiceState(page)).starts, 0);
    await button(page, 'Cómo desbloquearlo').click();
    await until(async () => (await voiceState(page)).created.length === 1);
    assert.deepEqual((await voiceState(page)).created, [PERMISSION_PAGE]);
    // Desbloqueado en los ajustes del navegador: se avisa y se puede dictar.
    await page.evaluate(() => window.voice.setPermission('granted'));
    await statusWith(page, MIC_ALLOWED).waitFor({timeout: 5000});
    await micButton(page).click();
    await page.getByText('Escuchando…').waitFor({timeout: 5000});
  });
});

test('UAT dictado: si el permiso se revoca mientras se dicta, el siguiente clic vuelve a avisar y «Detener dictado» sigue funcionando', async () => {
  await voiceCase({voice: {permission: 'granted'}}, async page => {
    await micButton(page).click();
    await stopMicButton(page).waitFor();
    await page.evaluate(() => window.voice.setPermission('denied'));
    await stopMicButton(page).click();
    await micButton(page).waitFor({timeout: 5000});
    assert.equal((await voiceState(page)).stops, 1, 'detener no se bloquea');
    await micButton(page).click();
    await statusWith(page, MIC_DENIED).waitFor({timeout: 5000});
    assert.equal((await voiceState(page)).starts, 1, 'no se vuelve a iniciar sin permiso');
  });
});

test('UAT dictado sin soporte del navegador: el botón está deshabilitado con su explicación, sin avisos ni errores', async () => {
  await voiceCase({voice: {speech: false, permission: 'granted'}, open: {viewport: {width: 400, height: 800}}}, async page => {
    const mic = micButton(page);
    assert.equal(await mic.isDisabled(), true);
    await mic.locator('..').hover();
    await page.getByText('Este navegador no admite dictado por voz. Puedes escribir manualmente.').waitFor({timeout: 5000});
    await mic.click({force: true});
    assert.equal(await page.locator('.mic-notice').count(), 0);
    assert.equal((await voiceState(page)).starts, 0);
    await uatEditorOf(page).fill('Puedo escribir');
    await saveStatus(page, 'Cambios sin guardar');
    assert.equal(await noHorizontalScroll(page), true);
  });
});

test('UAT dictado: los errores del reconocimiento se ven bajo el campo y no rompen la maquetación', async () => {
  await voiceCase({voice: {permission: 'granted'}, open: {viewport: {width: 360, height: 800}}}, async page => {
    for (const [code, text] of [['not-allowed', 'Permiso denegado.'], ['no-speech', 'No se detectó voz.'], ['network', 'Falló la conexión con el servicio de dictado.']]) {
      await micButton(page).click();
      await stopMicButton(page).waitFor();
      await page.evaluate(error => window.voice.fail(error), code);
      const alert = page.locator('.editor-wrap-uat').getByRole('alert');
      await alert.filter({hasText: text}).waitFor({timeout: 5000});
      const box = await alert.boundingBox();
      assert.ok(box.x >= 0 && box.x + box.width <= 360 + 0.5, `${code}: el error cabe en 360 px`);
      assert.equal(await noHorizontalScroll(page), true, code);
      await micButton(page).waitFor();
    }
  });
});

for (const percent of [100, 150]) {
  for (const width of [360, 400, 700]) {
    test(`UAT dictado: a ${percent} % de letra y ${width} px no hay desborde con el dictado activo ni con el aviso de permiso`, async () => {
      await voiceCase({voice: {permission: 'granted'}, open: {viewport: {width, height: 900}}}, async page => {
        await pickScale(page, percent);
        await closeFontPanel(page);
        const inside = async what => {
          assert.equal(await noHorizontalScroll(page), true, `${what}: sin desplazamiento horizontal`);
          const cut = await page.evaluate(() =>
            Array.from(document.querySelectorAll('.editor-wrap-uat button, .mic-notice button, .editor-wrap-uat [role="status"], .editor-wrap-uat [role="alert"], .mic-notice')).filter(element => {
              const rect = element.getBoundingClientRect();
              return rect.width > 0 && (rect.left < -0.5 || rect.right > window.innerWidth + 0.5);
            }).map(element => element.className || element.getAttribute('aria-label') || element.tagName),
          );
          assert.deepEqual(cut, [], `${what}: elementos cortados`);
        };
        await micButton(page).click();
        await stopMicButton(page).waitFor();
        await page.evaluate(() => {
          window.voice.final('una frase dictada bastante larga para comprobar el ajuste de línea dentro del campo');
          window.voice.interim('texto provisional todavía más largo que sigue y sigue sin parar para comprobar que se ajusta y no desborda');
        });
        await page.getByText('texto provisional todavía más largo').waitFor({timeout: 5000});
        await inside('dictando con texto provisional');
        const mic = await stopMicButton(page).boundingBox();
        assert.ok(mic.width >= 35 * (percent === 150 ? 1.4 : 1) * 0.95, `el micrófono respeta el tamaño de letra (${mic.width})`);
        await page.evaluate(() => window.voice.fail('network'));
        await page.locator('.editor-wrap-uat').getByRole('alert').waitFor({timeout: 5000});
        await inside('con un error del dictado');
        // Aviso de permiso (por conceder) y, después, el de bloqueo.
        await page.evaluate(() => window.voice.setPermission('prompt'));
        await micButton(page).click();
        await statusWith(page, MIC_PROMPT).waitFor({timeout: 5000});
        await inside('con el aviso de permiso');
        await page.evaluate(() => window.voice.setPermission('denied'));
        await statusWith(page, MIC_DENIED).waitFor({timeout: 5000});
        await inside('con el aviso de bloqueo');
        const field = await uatEditorOf(page).boundingBox();
        assert.ok(field.x + field.width <= width + 0.5, 'la caja de texto cabe');
      });
    });
  }
}

test('Exploratoria con dictado simulado: no cambia (barra de formato y marcadores presentes, micrófono oculto)', async () => {
  await harness.open(
    explorerOptions({prepare: async (page, ctx) => {
      await installVoice(page, {permission: 'granted'});
      await exploratoryApi(page, ctx);
    }}),
    async page => {
      await connectAndOpenRun(page);
      for (const name of ['Negrita', 'Cursiva', 'Viñetas', 'Numeración', 'Checklist']) assert.equal(await page.getByRole('button', {name, exact: true}).isVisible(), true, name);
      for (const name of ['Verificado', 'Advertencia', 'Error']) assert.equal(await page.getByRole('button', {name: new RegExp(name)}).isVisible(), true, name);
      assert.equal(await page.locator('.editor-wrap-explorer [aria-label="Iniciar dictado"]').isVisible(), false);
      assert.equal(await page.locator('.mic-notice').count(), 0);
    },
  );
});

test('Exploratoria: el editor muestra sus textos en español aunque el navegador esté en inglés', async () => {
  await harness.open(
    explorerOptions({locale: 'en-US', prepare: async (page, ctx) => {
      await page.addInitScript(() => localStorage.setItem('qa_lang', 'en'));
      await exploratoryApi(page, ctx);
    }}),
    async page => {
      assert.equal(await page.evaluate(() => navigator.language), 'en-US');
      await connectAndOpenRun(page);
      for (const name of ['Negrita', 'Cursiva', 'Checklist']) assert.equal(await page.getByRole('button', {name, exact: true}).isVisible(), true, name);
      for (const name of ['Verificado', 'Advertencia', 'Error']) assert.equal(await page.getByRole('button', {name: new RegExp(name)}).isVisible(), true, name);
      const texts = await page.evaluate(() => [
        document.body.innerText,
        ...[...document.querySelectorAll('[aria-label], [title], [placeholder], [data-placeholder]')].flatMap(element =>
          ['aria-label', 'title', 'placeholder', 'data-placeholder'].map(name => element.getAttribute(name) ?? '')),
      ]);
      const untranslated = /\b(execution|apiErrors|common|admin|planning|project|reports|settings|workspace|misc)\.[A-Za-z]/;
      assert.deepEqual(texts.filter(text => untranslated.test(text)), [], 'no debe verse ninguna clave sin traducir');
    },
  );
});

// ---------------------------------------------------------------------------------------------
// Página «Permitir micrófono para dictar»
// ---------------------------------------------------------------------------------------------

/** Abre la página de permiso (el HTML real de la extensión) con el micrófono simulado. */
async function micPage(voice, run) {
  await harness.open({viewport: {width: 420, height: 700}, prepare: page => installVoice(page, voice)}, async (page, ctx) => {
    await page.goto(new URL('/mic-permission.html', page.url()).href);
    await page.getByRole('heading', {name: 'Permitir micrófono para dictar'}).waitFor({timeout: 5000});
    await run(page, ctx);
  });
}
const micTracks = page => page.evaluate(() => window.voice.tracks.map(track => track.stopped));

test('Página de permiso: no tiene scripts en línea ni controladores en atributos y explica el uso del micrófono', async () => {
  await micPage({permission: 'prompt'}, async page => {
    const html = await readFile(join(extensionDir, 'mic-permission.html'), 'utf8');
    assert.ok(!/<script(?![^>]*\bsrc=)[^>]*>/i.test(html), 'el HTML no tiene <script> en línea');
    assert.ok(!/\son[a-z]+\s*=/i.test(html), 'ni controladores en atributos');
    assert.ok(!/style\s*=/i.test(html), 'ni estilos en línea');
    assert.equal(await page.evaluate(() => document.querySelectorAll('script:not([src])').length), 0);
    await page.getByText(/No graba ni guarda audio/).waitFor();
    await page.getByRole('button', {name: 'Permitir micrófono', exact: true}).waitFor();
    assert.equal(await page.evaluate(() => window.voice.gumCalls), 0, 'no se pide el micrófono sin un clic');
    assert.equal(await noHorizontalScroll(page), true);
  });
});

test('Página de permiso: al conceder se detienen todas las pistas de inmediato, aparece «Listo…» y se intenta cerrar la pestaña', async () => {
  await micPage({permission: 'prompt', mic: 'allow'}, async page => {
    await page.getByRole('button', {name: 'Permitir micrófono', exact: true}).click();
    await page.getByText('Listo. Vuelve al panel de QA Tracker Assistant.').waitFor({timeout: 5000});
    assert.deepEqual(await page.evaluate(() => window.voice.lastConstraints), {audio: true}, 'solo se pide audio');
    assert.equal(await page.evaluate(() => window.voice.gumCalls), 1);
    const tracks = await micTracks(page);
    assert.equal(tracks.length, 2, 'la simulación creó dos pistas');
    assert.deepEqual(tracks, [true, true], 'se llamó a stop() en cada pista');
    await until(async () => (await page.evaluate(() => window.voice.tabCalls)).length === 1);
    assert.deepEqual(await page.evaluate(() => window.voice.tabCalls), [['remove', 77]]);
    assert.equal(await page.getByRole('button', {name: 'Permitir micrófono', exact: true}).isVisible(), false, 'el botón se oculta al terminar');
  });
});

test('Página de permiso: si no se puede cerrar la pestaña el mensaje se queda', async () => {
  await micPage({permission: 'prompt', mic: 'allow'}, async page => {
    await page.evaluate(() => {
      window.chrome.tabs.remove = async () => {
        throw new Error('no se puede cerrar');
      };
    });
    await page.getByRole('button', {name: 'Permitir micrófono', exact: true}).click();
    await page.getByText('Listo. Vuelve al panel de QA Tracker Assistant.').waitFor({timeout: 5000});
    await page.waitForTimeout(1300);
    assert.equal(await page.getByText('Listo. Vuelve al panel de QA Tracker Assistant.').isVisible(), true);
  });
});

test('Página de permiso: si la persona lo rechaza muestra los pasos y «Reintentar»', async () => {
  await micPage({permission: 'prompt', mic: 'dismiss'}, async page => {
    await page.getByRole('button', {name: 'Permitir micrófono', exact: true}).click();
    const problem = page.getByRole('alert');
    await problem.getByText(/candado o de ajustes/).waitFor({timeout: 5000});
    assert.match(await problem.innerText(), /Micrófono.*Permitir/s);
    const retry = page.getByRole('button', {name: 'Reintentar', exact: true});
    assert.equal(await retry.isEnabled(), true);
    assert.deepEqual(await micTracks(page), [], 'no se abrió ninguna pista');
    await retry.click();
    assert.equal(await page.evaluate(() => window.voice.gumCalls), 2, 'Reintentar vuelve a pedirlo');
  });
});

test('Página de permiso: si el micrófono está bloqueado lo explica al abrir y ofrece «Reintentar»', async () => {
  await micPage({permission: 'denied', mic: 'block'}, async page => {
    await page.getByRole('alert').getByText(/El micrófono está bloqueado/).waitFor({timeout: 5000});
    assert.equal(await page.evaluate(() => window.voice.gumCalls), 0, 'no se pide nada sin un clic');
    await page.getByRole('button', {name: 'Reintentar', exact: true}).click();
    await page.getByRole('alert').getByText(/candado o de ajustes/).waitFor({timeout: 5000});
    assert.equal(await page.evaluate(() => window.voice.gumCalls), 1);
  });
});

test('Página de permiso: si no hay micrófono lo dice con claridad', async () => {
  await micPage({permission: 'prompt', mic: 'none'}, async page => {
    await page.getByRole('button', {name: 'Permitir micrófono', exact: true}).click();
    await page.getByRole('alert').getByText('No encontramos un micrófono.', {exact: false}).waitFor({timeout: 5000});
    await page.getByRole('button', {name: 'Reintentar', exact: true}).waitFor();
  });
});

test('Exploratoria: si las conclusiones cambian en la web mientras hay un borrador, el diálogo lo avisa antes de reemplazarlas', async () => {
  await withRun({}, async (page, api) => {
    await finishTrigger(page).click();
    await conclusionsOf(page).fill('Mi borrador');
    await dialog(page).getByRole('button', {name: 'Cancelar', exact: true}).click();
    await dialog(page).waitFor({state: 'hidden'});
    Object.assign(api.notebook(), {conclusionsHtml: '<p>Escritas en la web</p>', revision: api.notebook().revision + 1});
    api.behavior.conflict = true;
    await finishTrigger(page).click();
    await finishAccept(page).click();
    await button(page, 'Actualizar').click();
    await button(page, 'Actualizar').waitFor({state: 'detached', timeout: 5000});
    await finishTrigger(page).click();
    await dialog(page).getByText('Las conclusiones cambiaron en QA Tracker. Al finalizar se reemplazan por las que ves aquí.').waitFor();
    await conclusionsOf(page).filter({hasText: 'Mi borrador'}).waitFor();
  });
});

const aiButton = page => dialog(page).getByRole('button', {name: 'Generar con IA', exact: true});
const SAVED_NOTES = {notes: [makeNote()]};

test('Exploratoria: «Generar con IA» rellena las conclusiones vacías y finalizar las envía', async () => {
  await withRun(SAVED_NOTES, async (page, api) => {
    api.behavior.aiResult = {objective: 'Validar "el acceso"', results: ['Login correcto'], pending: [], nextSteps: ['Repetir'], notesUsed: 1, notesTotal: 3};
    await finishTrigger(page).click();
    await aiButton(page).click();
    await conclusionsOf(page).filter({hasText: 'Login correcto'}).waitFor();
    await statusWith(page, 'Borrador generado. Revísalo antes de finalizar. Notas usadas: 1 de 3.').waitFor();
    assert.deepEqual(api.aiRequests, [{projectId: 'proj1', testRunId: 'run-one', language: 'es'}]);
    assert.equal(api.puts.length, 0, 'generar no guarda nada');
    await finishAccept(page).click();
    await statusWith(page, FINISHED).waitFor({timeout: 5000});
    const sent = api.puts[0].notebook.conclusionsHtml;
    for (const text of ['Objetivo y alcance', 'Validar "el acceso"', '<li>Login correcto</li>', 'Siguientes pasos']) assert.ok(sent.includes(text), text);
    assert.ok(!sent.includes('Pendientes'), 'la sección vacía se omite');
  });
});

test('Exploratoria: con conclusiones previas el borrador de IA se añade al final y su texto nunca es HTML', async () => {
  await withRun({...SAVED_NOTES, conclusionsHtml: '<p>Escrito a mano</p>'}, async (page, api) => {
    api.behavior.aiResult = {objective: '<img src=x onerror="window.pwned=1">', results: ['<script>window.pwned=2</script>'], pending: [], nextSteps: [], notesUsed: 1, notesTotal: 1};
    await finishTrigger(page).click();
    await aiButton(page).click();
    await statusWith(page, 'El borrador de la IA se añadió al final.').waitFor();
    const text = await conclusionsOf(page).innerText();
    assert.ok(text.indexOf('Escrito a mano') < text.indexOf('Objetivo y alcance'));
    assert.ok(text.includes('<img src=x onerror="window.pwned=1">') && text.includes('<script>window.pwned=2</script>'));
    assert.equal(await conclusionsOf(page).locator('img[src="x"], script').count(), 0);
    assert.equal(await page.evaluate(() => window.pwned), undefined);
  });
});

for (const [name, error, expected] of [
  ['400 sin notas', {status: 400, code: 'EXPLORATORY_CONCLUSION_NO_NOTES', message: 'No saved notes with text to generate the conclusions from.'}, 'No hay notas guardadas con texto para generar las conclusiones. Puedes escribirlas a mano.'],
  ['403 por cupo', {status: 403, code: 'AI_LIMIT_REACHED'}, 'Se agotó el cupo mensual de IA de tu organización. Puedes escribir las conclusiones a mano.'],
  ['403 exploración no activa', {status: 403, code: 'EXPLORATORY_CONCLUSION_NOT_ACTIVE', message: 'The exploration is no longer active.'}, 'La exploración ya no está activa. Actualiza la ejecución para ver su estado; si la reanudas, puedes volver a intentarlo.'],
  ['403 de acceso', {status: 403}, 'No tienes acceso a la IA para esta exploración'],
  ['fallo del proveedor', {status: 400}, 'La IA no está disponible ahora. Puedes escribir las conclusiones a mano.'],
]) {
  test(`Exploratoria: un error de IA (${name}) se explica en el diálogo y no toca las conclusiones`, async () => {
    await withRun({...SAVED_NOTES, conclusionsHtml: '<p>Escrito a mano</p>'}, async (page, api) => {
      api.behavior.aiError = error;
      await finishTrigger(page).click();
      await aiButton(page).click();
      await dialog(page).getByRole('alert').filter({hasText: expected}).waitFor();
      assert.equal((await conclusionsOf(page).innerText()).trim(), 'Escrito a mano');
      assert.equal(await aiButton(page).isDisabled(), false);
      assert.equal(await finishAccept(page).isDisabled(), false);
      assert.equal(await dialog(page).getByText('secret-internal-detail').count(), 0);
    });
  });
}

test('Exploratoria: mientras la IA responde no se puede finalizar y «Cancelar» descarta el resultado tardío', async () => {
  await withRun(SAVED_NOTES, async (page, api) => {
    const gate = deferred();
    api.behavior.aiGate = gate.promise;
    await finishTrigger(page).click();
    await aiButton(page).click();
    const loading = dialog(page).getByRole('button', {name: 'Generando…', exact: true});
    await loading.waitFor();
    assert.equal(await loading.getAttribute('aria-busy'), 'true');
    assert.equal(await loading.isDisabled(), true);
    assert.equal(await finishAccept(page).isDisabled(), true);
    await dialog(page).getByRole('button', {name: 'Cancelar', exact: true}).click();
    await dialog(page).waitFor({state: 'hidden'});
    const response = page.waitForResponse(/exploratory-conclusion/);
    gate.resolve();
    await response;
    await finishTrigger(page).click();
    await aiButton(page).waitFor();
    await page.waitForTimeout(300);
    assert.equal((await conclusionsOf(page).innerText()).trim(), '');
    assert.equal(await finishAccept(page).isDisabled(), false);
  });
});

test('Exploratoria: sin notas guardadas la IA está deshabilitada y se avisa de la nota en curso', async () => {
  await withRun({}, async (page, api) => {
    await editorOf(page).fill('Nota sin guardar');
    await finishTrigger(page).click();
    assert.equal(await aiButton(page).isDisabled(), true);
    await dialog(page).getByText('Guarda al menos una nota para generar un borrador con IA.').waitFor();
    await dialog(page).getByText('La nota que estás escribiendo aún no está guardada y la IA no la incluirá.').waitFor();
    assert.equal(api.aiRequests.length, 0);
  });
});

test('Exploratoria: el diálogo con un borrador de IA no desborda a 360 px', async () => {
  await withRun(
    SAVED_NOTES,
    async (page, api) => {
      api.behavior.aiResult = {objective: 'x'.repeat(300), results: ['y'.repeat(220)], pending: [], nextSteps: [], notesUsed: 1, notesTotal: 2};
      await finishTrigger(page).click();
      await aiButton(page).click();
      await statusWith(page, 'Borrador generado.').waitFor();
      assert.equal(await noHorizontalScroll(page), true);
      assert.equal(await page.locator('.dialog-scroll').evaluate(body => body.scrollWidth <= body.clientWidth), true);
    },
    {viewport: {width: 360, height: 600}},
  );
});
