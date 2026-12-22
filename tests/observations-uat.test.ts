import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createVisibilityGate } from '../src/modules/observations/embed/gate';
import { envelope, isHostToIframeMessage } from '../src/modules/observations/embed/protocol';
import { classifyConfigResponse, fetchWidgetConfig } from '../src/modules/observations/embed/submit';
import { mapObservationSource } from '../src/modules/observations/utils/observationMapping';
import { completeUatSession, fetchUatSession, saveUatResult, UatApiError } from '../src/modules/observations/widget/uat/uatApi';
import {
  buildUatSaveBody,
  caseCommentHtml,
  classifyUatError,
  countWithResult,
  deriveUatEvidence,
  fillTemplate,
  firstPendingCaseId,
  normalizeSessionResponse,
  parseUatSessionCode,
  uatFinishBlock,
  type UatCase,
  type UatPermissions,
  type UatSessionData,
} from '../src/modules/observations/widget/uat/uatLogic';
import { canAttachUatCapture, uatCaptureImage } from '../src/modules/observations/widget/uat/uatCapture';
import { UAT_STORAGE_KEY, clearUatToken, loadUatToken, saveUatToken } from '../src/modules/observations/widget/uat/uatStorage';
import { WIDGET_MESSAGES } from '../src/modules/observations/widget/messages';

const TOKEN = 'abc_DEF-1.1735000000.xyz_789-Q';

// ---- Configuración y compuerta ----
test('classifyConfigResponse: uatEnabled solo true estricto; respuesta antigua sin el campo → false', () => {
  assert.deepEqual(classifyConfigResponse(200, { data: { recordingEnabled: true, uatEnabled: true } }), {
    status: 'ok',
    recordingEnabled: true,
    uatEnabled: true,
  });
  for (const value of ['true', 1, null, 'yes', {}]) {
    assert.equal((classifyConfigResponse(200, { data: { uatEnabled: value } }) as { uatEnabled: boolean }).uatEnabled, false);
  }
  assert.deepEqual(classifyConfigResponse(200, { data: { recordingEnabled: true } }), {
    status: 'ok',
    recordingEnabled: true,
    uatEnabled: false,
  });
});

test('fetchWidgetConfig propaga uatEnabled', async () => {
  const respond = async () => new Response(JSON.stringify({ data: { uatEnabled: true } }), { status: 200 });
  assert.deepEqual(await fetchWidgetConfig({ apiUrl: 'https://api.test', key: 'qao_k' }, respond as typeof fetch), {
    status: 'ok',
    recordingEnabled: false,
    uatEnabled: true,
  });
});

test('compuerta: uatEnabled true solo con config ok que lo trae; unknown y rejected → false', () => {
  const ok = { status: 'ok', recordingEnabled: false, uatEnabled: true } as const;
  assert.equal(createVisibilityGate().resolve(ok, true).uatEnabled, true);
  // No depende del soporte de grabación del navegador.
  assert.equal(createVisibilityGate().resolve(ok, false).uatEnabled, true);
  assert.equal(createVisibilityGate().resolve({ status: 'ok', recordingEnabled: true, uatEnabled: false }, true).uatEnabled, false);
  assert.equal(createVisibilityGate().resolve({ status: 'unknown' }, true).uatEnabled, false);
  assert.equal(createVisibilityGate().resolve({ status: 'rejected', reason: 'key' }, true).uatEnabled, false);
  const gate = createVisibilityGate();
  gate.resolve(ok, true);
  assert.equal(gate.resolve(ok, true).uatEnabled, false); // segunda resolución: no cambia el estado
});

// ---- Protocolo ----
test('el init admite uatEnabled opcional y booleano', () => {
  const init = { ...envelope('init'), lang: 'es', shortcuts: [], context: {}, capturedFields: [], captureSupported: true };
  assert.equal(isHostToIframeMessage(init), true);
  assert.equal(isHostToIframeMessage({ ...init, uatEnabled: true }), true);
  assert.equal(isHostToIframeMessage({ ...init, uatEnabled: false }), true);
  assert.equal(isHostToIframeMessage({ ...init, uatEnabled: 'yes' }), false);
  assert.equal(isHostToIframeMessage({ ...init, uatEnabled: 1 }), false);
});

// ---- Mapeo de observation-source ----
test('mapObservationSource: uatEnabled estricto', () => {
  assert.equal(mapObservationSource({ ingestKey: 'k', createdAt: 'c', uatEnabled: true }).uatEnabled, true);
  assert.equal(mapObservationSource({ ingestKey: 'k', createdAt: 'c', uatEnabled: false }).uatEnabled, false);
  assert.equal(mapObservationSource({ ingestKey: 'k', createdAt: 'c' }).uatEnabled, false);
  assert.equal(mapObservationSource({ uatEnabled: 'true' as unknown as boolean }).uatEnabled, false);
  assert.equal(mapObservationSource(null).uatEnabled, false);
});

// ---- Código de sesión ----
test('parseUatSessionCode: enlace completo, barra final, query, hash y token solo', () => {
  assert.equal(parseUatSessionCode(`https://qa.example.com/uat/${TOKEN}`), TOKEN);
  assert.equal(parseUatSessionCode(`https://qa.example.com/uat/${TOKEN}/`), TOKEN);
  assert.equal(parseUatSessionCode(`https://qa.example.com/uat/${TOKEN}?utm=1`), TOKEN);
  assert.equal(parseUatSessionCode(`https://qa.example.com/uat/${TOKEN}#top`), TOKEN);
  assert.equal(parseUatSessionCode(TOKEN), TOKEN);
});

test('parseUatSessionCode: espacios, token codificado y basura', () => {
  assert.equal(parseUatSessionCode(`  \n ${TOKEN}\t `), TOKEN);
  assert.equal(parseUatSessionCode(`  https://qa.example.com/uat/${TOKEN} `), TOKEN);
  assert.equal(parseUatSessionCode(`/uat/${encodeURIComponent(TOKEN)}`), TOKEN);
  assert.equal(parseUatSessionCode('https://qa.example.com/uat/abc%2E12%2Exyz'), 'abc.12.xyz');
  for (const bad of ['', '   ', 'hola', 'abc.def.ghi', 'abc.1', '/uat/', 'https://qa.example.com/uat/%E0%A4%A', 'a b.1.c', `${TOKEN} extra`, '<script>.1.x', null as unknown as string]) {
    assert.equal(parseUatSessionCode(bad), null, String(bad));
  }
});

test('parseUatSessionCode: demasiado largo', () => {
  const ok = `${'a'.repeat(250)}.1.${'b'.repeat(256)}`; // 508
  assert.equal(parseUatSessionCode(ok), ok);
  assert.equal(parseUatSessionCode(`${'a'.repeat(300)}.1.${'b'.repeat(300)}`), null);
  assert.equal(parseUatSessionCode(`https://x.test/uat/${'a'.repeat(300)}.1.${'b'.repeat(300)}`), null);
});

// ---- Errores ----
test('classifyUatError cubre cada mensaje y estado de la API', () => {
  const cases: Array<[number | undefined, string, string]> = [
    [400, 'Invalid public UAT token.', 'invalid'],
    [404, 'Public UAT session not found.', 'invalid'],
    [403, 'Public UAT session has expired.', 'expired'],
    [403, 'Public UAT session is no longer available.', 'revoked'],
    [403, 'Public UAT session is not active.', 'unavailable'],
    [403, 'Public UAT session is not available.', 'unavailable'],
    [403, 'Public UAT session is read-only.', 'readOnly'],
    [403, 'Public UAT session is already closed.', 'readOnly'],
    [403, 'Public UAT session does not allow result editing.', 'notAllowed'],
    [403, 'Public UAT session does not allow comment editing.', 'notAllowed'],
    [403, 'Public UAT session does not allow evidence uploads.', 'notAllowed'],
    [400, 'All UAT test cases must have a saved result before completing.', 'incomplete'],
    [400, 'Public UAT session changed. Refresh before trying again.', 'stale'],
    [0, '', 'network'],
    [undefined, '', 'network'],
    [500, 'boom', 'unknown'],
    [429, '', 'unknown'],
    // La API real sustituye el mensaje de los 403 por «Forbidden»: todo 403 no reconocido es «no disponible».
    [403, 'Forbidden', 'unavailable'],
    [403, '', 'unavailable'],
    [403, 'otra cosa', 'unavailable'],
    [400, 'otra cosa', 'unknown'],
    [400, 'result must be one of the following values: passed, failed', 'unknown'],
    [400, 'All UAT test cases must have a saved result before completing the public session.', 'incomplete'],
  ];
  for (const [status, message, expected] of cases) assert.equal(classifyUatError(status, message), expected, `${status} ${message}`);
});

test('cada código de error tiene texto propio en es y en, sin mensajes crudos de la API', () => {
  for (const lang of ['es', 'en'] as const) {
    const errors = WIDGET_MESSAGES[lang].uat.errors;
    for (const code of ['invalid', 'expired', 'revoked', 'unavailable', 'readOnly', 'notAllowed', 'incomplete', 'stale', 'network', 'unknown']) {
      assert.ok(errors[code as keyof typeof errors].length > 10, `${lang} ${code}`);
      assert.ok(!/UAT session|token/i.test(errors[code as keyof typeof errors]));
    }
  }
  const gone = 'Esta sesión ya no está disponible. Puede haber caducado o haberse cerrado. Pide un enlace nuevo al equipo de QA.';
  for (const code of ['expired', 'revoked', 'unavailable'] as const) assert.equal(WIDGET_MESSAGES.es.uat.errors[code], gone);
  assert.equal(WIDGET_MESSAGES.es.uat.errors.readOnly, 'Esta evaluación ya está cerrada; no se guardó el último cambio.');
  assert.equal(WIDGET_MESSAGES.es.uat.errors.notAllowed, 'Esta sesión no permite ese cambio.');
  assert.equal(WIDGET_MESSAGES.es.uat.captureDenied, 'No se tomó la foto. No pasa nada: puedes guardar el caso sin ella.');
  assert.notEqual(WIDGET_MESSAGES.es.uat.captureDenied, WIDGET_MESSAGES.es.captureDenied);
  assert.equal(WIDGET_MESSAGES.es.uat.errors.network, 'No se pudo conectar. Revisa tu conexión e inténtalo de nuevo.');
});

test('los enlaces discretos entre comentario y sesión UAT tienen texto en es y en; el selector ya no existe', () => {
  const es = WIDGET_MESSAGES.es.uat;
  assert.equal(es.entryLink, '¿Tienes un enlace de sesión UAT?');
  assert.equal(es.resumeLink, 'Volver a mi sesión UAT');
  assert.equal(es.backToComments, 'Volver a comentarios');
  const en = WIDGET_MESSAGES.en.uat;
  assert.equal(en.entryLink, 'Have a UAT session link?');
  assert.equal(en.resumeLink, 'Back to my UAT session');
  assert.equal(en.backToComments, 'Back to comments');
  for (const lang of ['es', 'en'] as const) {
    const uat = WIDGET_MESSAGES[lang].uat as Record<string, unknown>;
    for (const key of ['modeLabel', 'modeComment', 'modeUat']) assert.equal(key in uat, false, `${lang} ${key}`);
  }
});

test('los textos de entrada hablan solo de «enlace»', () => {
  const es = WIDGET_MESSAGES.es.uat;
  assert.equal(es.entryText, 'Pega el enlace que te envió el equipo de QA.');
  assert.equal(es.inputLabel, 'Enlace de la sesión');
  assert.equal(es.inputPlaceholder, 'Pega aquí el enlace de la sesión');
  const invalid = 'Ese enlace no es válido. Cópialo completo e inténtalo de nuevo.';
  assert.equal(es.invalidCode, invalid);
  assert.equal(es.errors.invalid, invalid);
  const en = WIDGET_MESSAGES.en.uat;
  assert.equal(en.inputLabel, 'Session link');
  assert.equal(en.errors.invalid, en.invalidCode);
  assert.ok(!/código/i.test(JSON.stringify(es)));
  assert.ok(!/\bcode\b/i.test(JSON.stringify(Object.values(en))));
});

// ---- Lógica de sesión ----
const perms = (over: Partial<UatPermissions> = {}): UatPermissions => ({
  readOnly: false,
  allowResultEditing: true,
  allowCommentEditing: true,
  allowEvidenceUpload: true,
  ...over,
});
const makeCase = (over: Partial<UatCase> = {}): UatCase => ({
  documentId: 'r1',
  orderIndex: 0,
  result: 'not_executed',
  notes: '',
  evidenceImage: null,
  module: 'M',
  functionalityName: 'F',
  title: 'T',
  description: '',
  preconditions: '',
  testSteps: '',
  expectedResult: '',
  ...over,
});
const makeData = (cases: UatCase[], session: Partial<UatSessionData['session']> = {}): UatSessionData => ({
  title: 'Ejecución',
  cases,
  session: {
    status: 'active',
    expiresAt: null,
    completedAt: null,
    readOnly: false,
    allowResultEditing: true,
    allowCommentEditing: true,
    allowEvidenceUpload: true,
    participantName: 'Ana',
    deliveryNotes: '',
    ...session,
  },
});

// ---- Captura en un caso ----
test('canAttachUatCapture: solo con el caso presente y la sesión admitiendo comentario y evidencia', () => {
  const cases = [makeCase({ documentId: 'a' })];
  assert.equal(canAttachUatCapture(makeData(cases), 'a'), true);
  assert.equal(canAttachUatCapture(makeData(cases), 'otro'), false);
  for (const session of [{ readOnly: true }, { status: 'completed' }, { allowCommentEditing: false }, { allowEvidenceUpload: false }]) {
    assert.equal(canAttachUatCapture(makeData(cases, session), 'a'), false, JSON.stringify(session));
  }
});

test('uatCaptureImage: sin anotaciones la original; con anotaciones la aplanada', () => {
  assert.equal(uatCaptureImage('original', { dataUrl: 'plana', shapes: [] }), 'original');
  assert.equal(uatCaptureImage('original', { dataUrl: 'plana', shapes: [{}] }), 'plana');
});

test('UatPanel no inserta la captura al recibirla: pasa por el editor y ajusta el tamaño del panel', () => {
  const panel = readFileSync(new URL('../src/modules/observations/widget/uat/UatPanel.tsx', import.meta.url), 'utf8');
  const arrival = panel.slice(panel.indexOf('const outcome = bridge.capture;'), panel.indexOf('}, [bridge.capture]);'));
  assert.ok(arrival.includes('setPendingCapture('));
  assert.ok(!arrival.includes('setImageRequest('));
  assert.ok(panel.includes('<ScreenshotEditor'));
  assert.ok(panel.includes('inert={editing}'));
  assert.ok(panel.includes("setLayout('expanded')"));
  assert.ok(panel.includes("return () => setLayout('normal');"));
  assert.ok(panel.includes('bridge.openedTick && editingRef.current'));
});

test('progreso y primer caso pendiente', () => {
  const cases = [makeCase({ documentId: 'a', result: 'passed' }), makeCase({ documentId: 'b' }), makeCase({ documentId: 'c', result: 'failed' })];
  assert.equal(countWithResult(cases), 2);
  assert.equal(firstPendingCaseId(cases), 'b');
  assert.equal(firstPendingCaseId([cases[0]]), undefined);
});

test('uatFinishBlock: solo se puede finalizar con todo ejecutado, guardado y sin cambios pendientes', () => {
  const done = [makeCase({ documentId: 'a', result: 'passed' }), makeCase({ documentId: 'b', result: 'blocked' })];
  assert.equal(uatFinishBlock(makeData(done), {}), null);
  assert.equal(uatFinishBlock(makeData([...done, makeCase({ documentId: 'c' })]), {}), 'missingResults');
  // un caso con resultado elegido pero sin guardar sigue contando como «sin ejecutar»
  assert.equal(uatFinishBlock(makeData([makeCase({ documentId: 'c' })]), { c: { result: 'passed' } }), 'missingResults');
  assert.equal(uatFinishBlock(makeData(done), { a: { result: 'failed' } }), 'unsaved');
  assert.equal(uatFinishBlock(makeData(done), { a: { result: 'passed' } }), null); // sin cambio real
  assert.equal(uatFinishBlock(makeData([]), {}), 'noCases');
  assert.equal(uatFinishBlock(makeData(done, { readOnly: true }), {}), 'closed');
  assert.equal(uatFinishBlock(makeData(done, { status: 'completed' }), {}), 'closed');
});

test('deriveUatEvidence sigue la convención de la página pública', () => {
  assert.deepEqual(deriveUatEvidence(''), { notes: null, evidenceImage: null });
  assert.deepEqual(deriveUatEvidence('<p></p>'), { notes: null, evidenceImage: null });
  assert.deepEqual(deriveUatEvidence(undefined), { notes: null, evidenceImage: null });
  assert.deepEqual(deriveUatEvidence('<p>Falla</p>'), { notes: '<p>Falla</p>', evidenceImage: null });
  const html = '<p>Falla</p><img src="data:image/png;base64,AAAA"><img src="https://res.cloudinary.com/x/2.png">';
  assert.deepEqual(deriveUatEvidence(html), { notes: html, evidenceImage: 'data:image/png;base64,AAAA' });
  assert.deepEqual(deriveUatEvidence('<p><img src="https://res.cloudinary.com/x/1.png"></p>').evidenceImage, 'https://res.cloudinary.com/x/1.png');
});

test('buildUatSaveBody: solo campos permitidos y modificados', () => {
  const item = makeCase({ result: 'passed', notes: '<p>ok</p>' });
  // sin cambios o sin borrador → vacío
  assert.deepEqual(buildUatSaveBody(item, undefined, perms()), {});
  assert.deepEqual(buildUatSaveBody(item, { result: 'passed' }, perms()), {});
  assert.deepEqual(buildUatSaveBody(item, { notesHtml: '<p>ok</p>' }, perms()), {});
  // solo resultado
  assert.deepEqual(buildUatSaveBody(item, { result: 'failed' }, perms()), { result: 'failed' });
  assert.deepEqual(buildUatSaveBody(item, { result: 'not_executed' }, perms()), { result: 'not_executed' });
  // solo comentario
  assert.deepEqual(buildUatSaveBody(item, { notesHtml: '<p>otra</p>' }, perms()), { notes: '<p>otra</p>' });
  // comentario vacío → null
  assert.deepEqual(buildUatSaveBody(item, { notesHtml: '<p></p>' }, perms()), { notes: null });
  // con imagen
  const withImg = '<p>otra</p><img src="data:image/png;base64,AAAA">';
  assert.deepEqual(buildUatSaveBody(item, { result: 'failed', notesHtml: withImg }, perms()), {
    result: 'failed',
    notes: withImg,
    evidenceImage: 'data:image/png;base64,AAAA',
  });
});

test('buildUatSaveBody respeta los permisos de la sesión', () => {
  const item = makeCase({ result: 'passed', notes: '<p>ok</p>' });
  const draft = { result: 'failed' as const, notesHtml: '<p>otra</p><img src="data:image/png;base64,AAAA">' };
  assert.deepEqual(buildUatSaveBody(item, draft, perms({ allowResultEditing: false })), {
    notes: draft.notesHtml,
    evidenceImage: 'data:image/png;base64,AAAA',
  });
  assert.deepEqual(buildUatSaveBody(item, draft, perms({ allowCommentEditing: false })), {
    result: 'failed',
    evidenceImage: 'data:image/png;base64,AAAA',
  });
  assert.deepEqual(buildUatSaveBody(item, draft, perms({ allowEvidenceUpload: false })), { result: 'failed', notes: draft.notesHtml });
  assert.deepEqual(
    buildUatSaveBody(item, draft, perms({ allowResultEditing: false, allowCommentEditing: false, allowEvidenceUpload: false })),
    {},
  );
  assert.deepEqual(buildUatSaveBody(item, draft, perms({ readOnly: true })), {});
  // ningún campo no permitido viaja, ni siquiera como null
  const body = buildUatSaveBody(makeCase({ notes: '<p>x</p>' }), { notesHtml: '' }, perms({ allowEvidenceUpload: false }));
  assert.deepEqual(body, { notes: null });
  assert.ok(!('evidenceImage' in body) && !('result' in body));
});

test('la imagen de evidencia ya guardada no se reenvía si no cambia', () => {
  const item = makeCase({ notes: '<p>x</p>', evidenceImage: 'https://res.cloudinary.com/x/1.png' });
  assert.ok(caseCommentHtml(item).includes('https://res.cloudinary.com/x/1.png'));
  const body = buildUatSaveBody(item, { notesHtml: `${caseCommentHtml(item)}<p>más</p>` }, perms());
  assert.ok('notes' in body);
  assert.ok(!('evidenceImage' in body));
});

test('normalizeSessionResponse tolera datos incompletos y ordena por orderIndex', () => {
  assert.equal(normalizeSessionResponse(null), null);
  assert.equal(normalizeSessionResponse({ data: {} }), null);
  const data = normalizeSessionResponse({
    data: {
      session: { status: 'active', readOnly: false, allowResultEditing: true, allowEvidenceUpload: false, participantName: 'Ana', deliveryNotes: '  Hola ' },
      testRun: {
        title: 'Run',
        results: [
          { documentId: 'b', orderIndex: 2, result: 'raro', testCase: { title: 'B' } },
          { documentId: 'a', orderIndex: 1, result: 'passed', functionality: { module: 'M', name: 'F' }, testCase: { title: 'A', testSteps: 'x' } },
          { orderIndex: 0 },
        ],
      },
    },
  });
  assert.ok(data);
  assert.deepEqual(data.cases.map(c => c.documentId), ['a', 'b']);
  assert.equal(data.cases[1].result, 'not_executed');
  assert.equal(data.cases[0].module, 'M');
  assert.equal(data.session.allowEvidenceUpload, false);
  assert.equal(data.session.allowCommentEditing, true);
  assert.equal(data.session.deliveryNotes, 'Hola');
  assert.equal(normalizeSessionResponse({ data: { session: { status: 'active' }, testRun: null } })?.cases.length, 0);
});

test('fillTemplate sustituye marcadores', () => {
  assert.equal(fillTemplate('{done} de {total} casos {x}', { done: 1, total: 4 }), '1 de 4 casos {x}');
});

// ---- Cliente HTTP ----
test('uatApi: URL con token codificado, credentials omit y sin token en el mensaje de error', async () => {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const respond = (status: number, body: unknown) =>
    (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return new Response(JSON.stringify(body), { status });
    }) as unknown as typeof fetch;
  const sessionBody = { data: { session: { status: 'active', participantName: 'Ana' }, testRun: { title: 'R', results: [] } } };
  const cfg = (fetchImpl: typeof fetch) => ({ baseUrl: 'https://api.test/', fetchImpl });

  const data = await fetchUatSession(cfg(respond(200, sessionBody)), 'a b.1.c');
  assert.equal(data.session.participantName, 'Ana');
  assert.equal(calls[0].url, 'https://api.test/api/public-uat/a%20b.1.c');
  assert.equal(calls[0].init.credentials, 'omit');
  assert.equal(calls[0].init.method, 'GET');

  const saved = await saveUatResult(cfg(respond(200, { data: { documentId: 'r1', result: 'passed', notes: '<p>x</p>', evidenceImage: null } })), TOKEN, 'r/1', { result: 'passed' });
  assert.deepEqual(saved, { result: 'passed', notes: '<p>x</p>', evidenceImage: null });
  assert.equal(calls[1].url, `https://api.test/api/public-uat/${encodeURIComponent(TOKEN)}/results/r%2F1`);
  assert.equal(calls[1].init.body, JSON.stringify({ data: { result: 'passed' } }));
  assert.ok(!calls[1].url.includes('?'));

  await completeUatSession(cfg(respond(200, sessionBody)), TOKEN);
  assert.equal(calls[2].url, `https://api.test/api/public-uat/${encodeURIComponent(TOKEN)}/complete`);
  assert.equal(calls[2].init.body, '{}');

  await assert.rejects(
    fetchUatSession(cfg(respond(403, { error: { status: 403, message: 'Public UAT session has expired.' } })), TOKEN),
    (error: unknown) => error instanceof UatApiError && error.code === 'expired' && !error.message.includes(TOKEN),
  );
  await assert.rejects(
    fetchUatSession(cfg((async () => { throw new TypeError('Failed to fetch'); }) as unknown as typeof fetch), TOKEN),
    (error: unknown) => error instanceof UatApiError && error.code === 'network',
  );
  await assert.rejects(
    fetchUatSession(cfg(respond(200, { nada: true })), TOKEN),
    (error: unknown) => error instanceof UatApiError && error.code === 'unknown',
  );
});

// ---- Persistencia ----
test('uatStorage guarda solo el token, valida el formato y tolera almacenamiento bloqueado', () => {
  const data = new Map<string, string>();
  const storage = {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
  assert.equal(loadUatToken(storage), null);
  saveUatToken(TOKEN, storage);
  assert.deepEqual([...data.entries()], [[UAT_STORAGE_KEY, TOKEN]]);
  assert.equal(loadUatToken(storage), TOKEN);
  data.set(UAT_STORAGE_KEY, 'basura');
  assert.equal(loadUatToken(storage), null);
  clearUatToken(storage);
  assert.equal(data.size, 0);

  const blocked = {
    getItem: () => { throw new Error('blocked'); },
    setItem: () => { throw new Error('blocked'); },
    removeItem: () => { throw new Error('blocked'); },
  };
  assert.doesNotThrow(() => saveUatToken(TOKEN, blocked));
  assert.equal(loadUatToken(blocked), null);
  assert.doesNotThrow(() => clearUatToken(blocked));
  assert.equal(loadUatToken(null), null);
});
