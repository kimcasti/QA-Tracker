import {test, before, after} from 'node:test';
import assert from 'node:assert/strict';
import {
  APP_TAB,
  connectExplorer,
  editorOf,
  exploratoryApi,
  makeRun,
  makeUatDetail,
  noHorizontalScroll,
  openRun,
  openUat,
  saveStatus,
  startHarness,
  uatApi,
} from './ui-harness.mjs';

// Prueba de humo de la interfaz 0.2.0: Inicio, flujo UAT y flujo exploratorio completos con un `chrome` simulado.
// El resto de escenarios (errores, permisos, imágenes, respaldo, restauración…) están en ui.test.mjs.
let harness;
before(async () => {
  harness = await startHarness('qa-panel-smoke-');
});
after(async () => {
  await harness?.close();
});

test('Inicio muestra las dos tarjetas y no pide nada sin un clic: ni permisos, ni sesión, ni contraseña', async () => {
  await harness.open({}, async page => {
    await page.getByRole('heading', {name: '¿Qué vas a probar?'}).waitFor({timeout: 5000});
    await page.getByRole('heading', {name: 'Pruebas UAT'}).waitFor();
    await page.getByRole('heading', {name: 'Prueba exploratoria'}).waitFor();
    assert.equal(await page.getByLabel('Modo de trabajo').count(), 0, 'ya no existe el selector de modo');
    const open = page.getByRole('button', {name: 'Abrir pruebas', exact: true});
    const connect = page.getByRole('button', {name: 'Conectar con QA Tracker', exact: true});
    assert.equal(await open.isDisabled(), true, 'sin enlace no se puede abrir');
    assert.equal(await connect.isDisabled(), true, 'sin pestaña de QA Tracker no se puede conectar');
    assert.equal(await page.getByLabel('Enlace de las pruebas').getAttribute('placeholder'), 'https://ejemplo.com/uat/identificador');
    await page.getByText('1. Abre QA Tracker en una pestaña e inicia sesión.').waitFor();
    await page.getByText('QA Tracker Assistant 0.2.0').waitFor();

    await page.getByLabel('Enlace de las pruebas').fill('https://esto-no-es-un-enlace');
    await page.getByText('El enlace está incompleto o no es válido. Copia y pega el enlace completo que te compartieron.').waitFor();
    assert.equal(await open.isDisabled(), true);

    assert.equal(await page.locator('input[type=password]').count(), 0, 'no hay formulario de contraseña');
    assert.equal(await page.getByRole('checkbox').count(), 0, 'la casilla de producción solo aparece con una pestaña de producción');
    assert.deepEqual(await page.evaluate(() => window.fixtureCalls), [], 'no se pide ningún permiso sin un clic válido');
    assert.equal(await page.evaluate(() => window.fixture.authReads), 0, 'no se lee ninguna sesión');
    assert.equal(await noHorizontalScroll(page), true, 'sin desplazamiento horizontal');
  });
});

test('UAT: abrir enlace, entrar a una prueba, elegir «Aprobado» y «Guardar y siguiente» envía solo el resultado', async () => {
  let uat;
  await harness.open(
    {prepare: async (page, ctx) => void (uat = await uatApi(page, ctx, {detail: makeUatDetail({session: {deliveryNotes: ''}})}))},
    async page => {
      await openUat(page, 'http://localhost:3002/uat/synthetic-token');
      await page.getByText('Ana · 0 de 3 con resultado').waitFor();
      await page.getByRole('button', {name: 'Empezar'}).waitFor();
      assert.deepEqual(await page.evaluate(() => window.fixtureCalls), [['permission', {origins: ['http://localhost/*']}]]);

      await page.getByRole('button', {name: /1\. Caso uno/}).click();
      await page.getByText('Prueba 1 de 3').waitFor();
      await page.getByText('Abrir la pantalla').waitFor();
      await page.getByText('Se ve el inicio').waitFor();
      await page.getByLabel('Aprobado').check();
      await saveStatus(page, 'Cambios sin guardar');
      await page.getByRole('button', {name: 'Guardar y siguiente'}).click();
      await page.getByText('Prueba 2 de 3').waitFor({timeout: 5000});
      await page.getByText('Resultado guardado.').waitFor();
      assert.deepEqual(uat.posts, [{path: '/api/public-uat/synthetic-token/results/result1', body: {result: 'passed'}}]);
    },
  );
});

test('Exploratoria: conectar, abrir una ejecución, escribir y guardar una nota', async () => {
  let api;
  await harness.open(
    {
      tabUrl: APP_TAB,
      prepare: async (page, ctx) => void (api = await exploratoryApi(page, ctx, {runs: [makeRun()]})),
    },
    async page => {
      await page.getByText('QA Tracker detectado: Local (localhost:3002)').waitFor({timeout: 5000});
      await connectExplorer(page);
      const item = page.getByRole('button', {name: /Exploración de ejemplo/});
      assert.match(await item.innerText(), /Enfermedades Raras · Sin iniciar · 0 notas · Actualizada/);
      await openRun(page);
      await page.getByRole('heading', {name: 'Notas guardadas (0)'}).waitFor();
      await page.getByText('Aún no hay notas. Escribe la primera abajo.').waitFor();
      await saveStatus(page, 'Sin cambios');

      await editorOf(page).fill('Mi primera nota de prueba');
      await saveStatus(page, 'Cambios sin guardar');
      await page.getByRole('button', {name: 'Guardar nota'}).click();
      await page.getByText('Nota guardada.').waitFor({timeout: 5000});
      await page.getByRole('heading', {name: 'Notas guardadas (1)'}).waitFor();
      await saveStatus(page, /^Guardado a las \d\d:\d\d$/);
      assert.equal(api.noteWrites.length, 1);
      assert.equal(api.noteWrites[0].expectedRevision, 0);
      assert.equal(api.noteWrites[0].notebook.notes.length, 1);
      assert.match(api.noteWrites[0].notebook.notes[0].contentHtml, /Mi primera nota de prueba/);
      assert.equal(api.noteWrites[0].notebook.notes[0].functionalityId, 'F-1');
      assert.equal(await noHorizontalScroll(page), true, 'sin desplazamiento horizontal');
    },
  );
});
