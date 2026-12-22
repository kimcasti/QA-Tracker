import test from 'node:test';
import assert from 'node:assert/strict';
import {
  RECORDING_MAX_MS,
  containerOf,
  pickRecordingMime,
} from '../src/modules/observations/embed/record';
import {
  RECORDING_MIN_MS,
  base64Of,
  buildRecordingDataUrl,
  isRecordingTooShort,
  remainingSeconds,
} from '../src/modules/observations/embed/recordLogic';
import {
  PROTOCOL_VERSION,
  envelope,
  isHostToIframeMessage,
  isIframeToHostMessage,
} from '../src/modules/observations/embed/protocol';
import { buildSubmitPayload, classifyConfigResponse, fetchWidgetConfig } from '../src/modules/observations/embed/submit';
import { createVisibilityGate, rejectionWarning } from '../src/modules/observations/embed/gate';
import { buildSubmitForm } from '../src/modules/observations/widget/formLogic';
import { isSafeRecordingSrc } from '../src/modules/observations/utils/observationHtml';
import { OBSERVATION_LIMITS } from '../src/modules/observations/types/contract';
import {
  mapObservation,
  mapObservationDetail,
  mapObservationSource,
} from '../src/modules/observations/utils/observationMapping';

const WEBM = 'data:video/webm;base64,GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQRChYECGFOAZwH/';
const MP4 = 'data:video/mp4;base64,AAAAIGZ0eXBpc29t';
const baseForm = { reporterName: ' Ana ', reporterEmail: 'ANA@example.com', result: 'observation' as const };

// ---- Elección del formato ----
test('pickRecordingMime respeta el orden de preferencia', () => {
  assert.equal(pickRecordingMime(() => true), 'video/webm;codecs=vp9');
  assert.equal(pickRecordingMime(m => m !== 'video/webm;codecs=vp9'), 'video/webm;codecs=vp8');
  assert.equal(pickRecordingMime(m => m === 'video/webm' || m === 'video/mp4'), 'video/webm');
  assert.equal(pickRecordingMime(m => m === 'video/mp4'), 'video/mp4');
});

test('pickRecordingMime devuelve null si ninguno es soportado (o el predicado lanza)', () => {
  assert.equal(pickRecordingMime(() => false), null);
  assert.equal(pickRecordingMime(() => { throw new Error('boom'); }), null);
});

test('containerOf quita los codecs', () => {
  assert.equal(containerOf('video/webm;codecs=vp9'), 'video/webm');
  assert.equal(containerOf('video/webm'), 'video/webm');
  assert.equal(containerOf('video/mp4'), 'video/mp4');
  assert.equal(containerOf('video/mp4;codecs=avc1'), 'video/mp4');
});

// ---- Lógica pura de la grabación ----
test('remainingSeconds cuenta 10..1 y nunca baja de 0', () => {
  assert.equal(RECORDING_MAX_MS, 10000);
  assert.equal(remainingSeconds(0), 10);
  assert.equal(remainingSeconds(1), 10);
  assert.equal(remainingSeconds(1000), 9);
  assert.equal(remainingSeconds(9500), 1);
  assert.equal(remainingSeconds(10000), 0);
  assert.equal(remainingSeconds(15000), 0);
  assert.equal(remainingSeconds(-50), 10);
});

test('isRecordingTooShort: menos de ~800 ms o blob vacío', () => {
  assert.equal(isRecordingTooShort(RECORDING_MIN_MS - 1, 1000), true);
  assert.equal(isRecordingTooShort(RECORDING_MIN_MS, 1000), false);
  assert.equal(isRecordingTooShort(3000, 0), true);
  assert.equal(isRecordingTooShort(3000, 50_000), false);
});

test('buildRecordingDataUrl usa el contenedor y base64Of extrae lo que hay tras base64,', () => {
  assert.equal(buildRecordingDataUrl('video/webm', 'AAAA'), 'data:video/webm;base64,AAAA');
  assert.equal(buildRecordingDataUrl('video/mp4', 'AAAA'), 'data:video/mp4;base64,AAAA');
  assert.equal(base64Of('data:video/webm;codecs=vp9;base64,QUJD'), 'QUJD');
  assert.equal(base64Of('data:video/webm;base64,QUJD'), 'QUJD');
  assert.equal(base64Of('sin prefijo'), '');
  assert.ok(isSafeRecordingSrc(buildRecordingDataUrl('video/webm', base64Of('data:video/webm;codecs=vp8;base64,QUJD'))));
});

// ---- Protocolo ----
test('PROTOCOL_VERSION sigue en 1 (cambios aditivos)', () => {
  assert.equal(PROTOCOL_VERSION, 1);
});

test('guard iframe→host acepta record-request', () => {
  assert.equal(isIframeToHostMessage(envelope('record-request')), true);
  assert.equal(isIframeToHostMessage({ ...envelope('record-request'), v: 2 }), false);
});

test('guard host→iframe acepta record-result con dataUrl y con cada error conocido', () => {
  assert.equal(isHostToIframeMessage({ ...envelope('record-result'), dataUrl: WEBM }), true);
  for (const error of ['denied', 'unsupported', 'failed', 'too_large']) {
    assert.equal(isHostToIframeMessage({ ...envelope('record-result'), error }), true, error);
  }
});

test('guard host→iframe rechaza record-result vacío o con error desconocido', () => {
  assert.equal(isHostToIframeMessage(envelope('record-result')), false);
  assert.equal(isHostToIframeMessage({ ...envelope('record-result'), error: 'exploded' }), false);
  assert.equal(isHostToIframeMessage({ ...envelope('record-result'), error: 5 }), false);
});

test('el init admite recordingEnabled opcional y booleano', () => {
  const init = {
    ...envelope('init'),
    lang: 'es',
    shortcuts: [],
    context: {},
    capturedFields: [],
    captureSupported: true,
  };
  assert.equal(isHostToIframeMessage(init), true); // loader antiguo: sin el campo
  assert.equal(isHostToIframeMessage({ ...init, recordingEnabled: true }), true);
  assert.equal(isHostToIframeMessage({ ...init, recordingEnabled: 'yes' }), false);
});

test('el submit con recording sigue pasando el guard', () => {
  assert.equal(
    isIframeToHostMessage({ ...envelope('submit'), form: { ...baseForm, recording: WEBM } }),
    true,
  );
});

// ---- Payload de envío ----
test('buildSubmitPayload añade recording y no screenshot', () => {
  const payload = buildSubmitPayload({ ...baseForm, recording: WEBM });
  assert.equal(payload.recording, WEBM);
  assert.ok(!('screenshot' in payload));
});

test('buildSubmitPayload: si llegan ambos, gana la grabación', () => {
  const payload = buildSubmitPayload({ ...baseForm, recording: MP4, screenshot: 'data:image/png;base64,AAAA' });
  assert.equal(payload.recording, MP4);
  assert.ok(!('screenshot' in payload));
});

test('buildSubmitPayload sin grabación no incluye la clave recording', () => {
  assert.ok(!('recording' in buildSubmitPayload(baseForm)));
  assert.ok(!('recording' in buildSubmitPayload({ ...baseForm, recording: null })));
  assert.equal(buildSubmitPayload({ ...baseForm, screenshot: 'data:image/png;base64,AAAA' }).screenshot, 'data:image/png;base64,AAAA');
});

test('OBSERVATION_LIMITS.recording es 3 500 000', () => {
  assert.equal(OBSERVATION_LIMITS.recording, 3_500_000);
});

// ---- Formulario del widget ----
test('buildSubmitForm propaga la grabación y descarta la foto', () => {
  const form = buildSubmitForm({ ...baseForm }, 'data:image/png;base64,AAAA', WEBM);
  assert.equal(form.recording, WEBM);
  assert.equal(form.screenshot, null);
});

test('buildSubmitForm sin grabación no añade la clave recording', () => {
  const form = buildSubmitForm({ ...baseForm }, 'data:image/png;base64,AAAA');
  assert.ok(!('recording' in form));
  assert.equal(form.screenshot, 'data:image/png;base64,AAAA');
  assert.ok(!('recording' in buildSubmitForm({ ...baseForm })));
});

// ---- isSafeRecordingSrc ----
test('isSafeRecordingSrc acepta webm y mp4', () => {
  assert.equal(isSafeRecordingSrc(WEBM), true);
  assert.equal(isSafeRecordingSrc(MP4), true);
});

test('isSafeRecordingSrc rechaza codecs, otros tipos, vacío y no cadenas', () => {
  assert.equal(isSafeRecordingSrc('data:video/webm;codecs=vp9;base64,AAAA'), false);
  assert.equal(isSafeRecordingSrc('data:image/png;base64,AAAA'), false);
  assert.equal(isSafeRecordingSrc('data:text/html;base64,PHNjcmlwdD4='), false);
  assert.equal(isSafeRecordingSrc('data:video/ogg;base64,AAAA'), false);
  assert.equal(isSafeRecordingSrc('https://x.test/v.webm'), false);
  assert.equal(isSafeRecordingSrc('data:video/webm;base64,'), false);
  assert.equal(isSafeRecordingSrc(''), false);
  assert.equal(isSafeRecordingSrc(null), false);
  assert.equal(isSafeRecordingSrc(undefined), false);
});

test('isSafeRecordingSrc rechaza lo que pasa del límite (3 500 000 caracteres)', () => {
  const prefix = 'data:video/webm;base64,';
  const atLimit = prefix + 'A'.repeat(OBSERVATION_LIMITS.recording - prefix.length);
  assert.equal(atLimit.length, OBSERVATION_LIMITS.recording);
  assert.equal(isSafeRecordingSrc(atLimit), true);
  assert.equal(isSafeRecordingSrc(atLimit + 'A'), false);
});

// ---- Configuración remota ----
const cfg = { apiUrl: 'https://api.example.com/', key: 'qao_k' };
const respond = (status: number, body: unknown): typeof fetch =>
  (async () => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status })) as typeof fetch;

test('fetchWidgetConfig envía Bearer, credentials omit y GET a la ruta de configuración (con y sin barra final)', async () => {
  for (const apiUrl of ['https://api.example.com/', 'https://api.example.com', 'https://api.example.com///']) {
    let seen: { url: string; init: RequestInit } | null = null;
    const fetchImpl = (async (url: string, init: RequestInit) => {
      seen = { url, init };
      return new Response(JSON.stringify({ data: { recordingEnabled: true } }), { status: 200 });
    }) as unknown as typeof fetch;
    assert.deepEqual(await fetchWidgetConfig({ apiUrl, key: 'qao_k' }, fetchImpl), { status: 'ok', recordingEnabled: true, uatEnabled: false });
    assert.equal(seen!.url, 'https://api.example.com/api/observation-widget/config');
    assert.equal((seen!.init.headers as Record<string, string>).Authorization, 'Bearer qao_k');
    assert.equal(seen!.init.credentials, 'omit');
    assert.equal(seen!.init.method, 'GET');
  }
});

test('fetchWidgetConfig clasifica 200 true/false, 401, 403 y el resto como desconocido', async () => {
  assert.deepEqual(await fetchWidgetConfig(cfg, respond(200, { data: { recordingEnabled: true } })), { status: 'ok', recordingEnabled: true, uatEnabled: false });
  assert.deepEqual(await fetchWidgetConfig(cfg, respond(200, { data: { recordingEnabled: false } })), { status: 'ok', recordingEnabled: false, uatEnabled: false });
  assert.deepEqual(await fetchWidgetConfig(cfg, respond(200, { data: {} })), { status: 'ok', recordingEnabled: false, uatEnabled: false });
  assert.deepEqual(await fetchWidgetConfig(cfg, respond(200, { data: { recordingEnabled: 'true' } })), { status: 'ok', recordingEnabled: false, uatEnabled: false });
  assert.deepEqual(await fetchWidgetConfig(cfg, respond(401, { error: {} })), { status: 'rejected', reason: 'key' });
  assert.deepEqual(await fetchWidgetConfig(cfg, respond(403, { error: {} })), { status: 'rejected', reason: 'origin' });
  for (const status of [404, 429, 500, 502]) {
    assert.deepEqual(await fetchWidgetConfig(cfg, respond(status, {})), { status: 'unknown' }, String(status));
  }
});

test('fetchWidgetConfig: JSON inválido, sin data, red caída y timeout = desconocido', async () => {
  assert.deepEqual(await fetchWidgetConfig(cfg, respond(200, 'esto no es json')), { status: 'unknown' });
  assert.deepEqual(await fetchWidgetConfig(cfg, respond(200, {})), { status: 'unknown' });
  assert.deepEqual(await fetchWidgetConfig(cfg, respond(200, null)), { status: 'unknown' });
  assert.deepEqual(await fetchWidgetConfig(cfg, respond(200, { data: [] })), { status: 'unknown' });
  const failing = (async () => {
    throw new TypeError('network');
  }) as unknown as typeof fetch;
  assert.deepEqual(await fetchWidgetConfig(cfg, failing), { status: 'unknown' });
  const hanging = ((_url: string, init: RequestInit) =>
    new Promise((_resolve, reject) => {
      init.signal?.addEventListener('abort', () => reject(new Error('aborted')));
    })) as unknown as typeof fetch;
  assert.deepEqual(await fetchWidgetConfig(cfg, hanging, 20), { status: 'unknown' });
});

test('fetchWidgetConfig se cancela con la señal externa (destroy)', async () => {
  const hanging = ((_url: string, init: RequestInit) =>
    new Promise((_resolve, reject) => {
      if (init.signal?.aborted) return reject(new Error('aborted'));
      init.signal?.addEventListener('abort', () => reject(new Error('aborted')));
    })) as unknown as typeof fetch;
  const controller = new AbortController();
  const pending = fetchWidgetConfig(cfg, hanging, 10_000, controller.signal);
  controller.abort();
  assert.deepEqual(await pending, { status: 'unknown' });
  const already = new AbortController();
  already.abort();
  assert.deepEqual(await fetchWidgetConfig(cfg, hanging, 10_000, already.signal), { status: 'unknown' });
});

test('classifyConfigResponse es pura: solo 200 con data es ok', () => {
  assert.deepEqual(classifyConfigResponse(200, { data: { recordingEnabled: true } }), { status: 'ok', recordingEnabled: true, uatEnabled: false });
  assert.deepEqual(classifyConfigResponse(201, { data: {} }), { status: 'unknown' });
  assert.deepEqual(classifyConfigResponse(401, undefined), { status: 'rejected', reason: 'key' });
  assert.deepEqual(classifyConfigResponse(403, undefined), { status: 'rejected', reason: 'origin' });
});

// ---- Compuerta de visibilidad ----
test('compuerta: ok muestra el botón y recordingEnabled exige también soporte del navegador', () => {
  const ok = { status: 'ok', recordingEnabled: true, uatEnabled: false } as const;
  assert.deepEqual(createVisibilityGate().resolve(ok, true), { visible: true, recordingEnabled: true, uatEnabled: false, openNow: false });
  assert.equal(createVisibilityGate().resolve(ok, false).recordingEnabled, false);
  assert.equal(createVisibilityGate().resolve({ status: 'ok', recordingEnabled: false, uatEnabled: false }, true).recordingEnabled, false);
});

test('compuerta: desconocido muestra el botón con grabación desactivada', () => {
  const gate = createVisibilityGate();
  assert.deepEqual(gate.resolve({ status: 'unknown' }, true), { visible: true, recordingEnabled: false, uatEnabled: false, openNow: false });
  assert.equal(gate.state, 'visible');
});

test('compuerta: rechazado oculta el widget y open no hace nada', () => {
  for (const reason of ['key', 'origin'] as const) {
    const gate = createVisibilityGate();
    assert.equal(gate.state, 'pending');
    assert.equal(gate.requestOpen(), 'deferred');
    assert.deepEqual(gate.resolve({ status: 'rejected', reason }, true), { visible: false, recordingEnabled: false, uatEnabled: false, openNow: false });
    assert.equal(gate.state, 'rejected');
    assert.equal(gate.requestOpen(), 'ignored');
  }
});

test('compuerta: open() durante la espera se aplaza y se abre al resolver (ok o desconocido)', () => {
  for (const outcome of [{ status: 'ok', recordingEnabled: false, uatEnabled: false }, { status: 'unknown' }] as const) {
    const gate = createVisibilityGate();
    assert.equal(gate.requestOpen(), 'deferred');
    assert.equal(gate.requestOpen(), 'deferred');
    assert.equal(gate.resolve(outcome, true).openNow, true);
    assert.equal(gate.requestOpen(), 'now');
  }
  const gate = createVisibilityGate();
  assert.equal(gate.resolve({ status: 'unknown' }, true).openNow, false);
});

test('compuerta: una segunda resolución no cambia el estado', () => {
  const gate = createVisibilityGate();
  gate.resolve({ status: 'rejected', reason: 'key' }, true);
  assert.equal(gate.resolve({ status: 'ok', recordingEnabled: true, uatEnabled: false }, true).visible, false);
  assert.equal(gate.state, 'rejected');
});

test('rejectionWarning nombra el caso y, para el dominio, OBSERVATION_WIDGET_ORIGINS', () => {
  const key = rejectionWarning('key', 'https://app.example.com');
  const origin = rejectionWarning('origin', 'https://app.example.com');
  assert.ok(key.startsWith('[qa-observaciones]') && key.includes('401'));
  assert.ok(origin.startsWith('[qa-observaciones]') && origin.includes('403'));
  assert.ok(origin.includes('https://app.example.com') && origin.includes('OBSERVATION_WIDGET_ORIGINS'));
});

// ---- Mapeo del módulo de gestión ----
const listDto = {
  documentId: 'o1',
  reporterName: 'Ana',
  reporterEmail: 'a@b.co',
  result: 'observation' as const,
  status: 'pending' as const,
  createdAt: '2026-01-01T00:00:00.000Z',
};

test('mapObservation: hasRecording y, sin el campo (servidor antiguo), false', () => {
  assert.equal(mapObservation({ ...listDto, hasRecording: true }).hasRecording, true);
  assert.equal(mapObservation({ ...listDto, hasRecording: false }).hasRecording, false);
  assert.equal(mapObservation(listDto).hasRecording, false);
});

test('mapObservationDetail: recording y, sin el campo, null', () => {
  assert.equal(mapObservationDetail({ ...listDto, recording: WEBM, hasRecording: true }).recording, WEBM);
  assert.equal(mapObservationDetail(listDto).recording, null);
  assert.equal(mapObservationDetail({ ...listDto, recording: null }).recording, null);
});

test('mapObservationSource: recordingEnabled, con valores ausentes → false/null', () => {
  assert.deepEqual(mapObservationSource({ ingestKey: 'qao_x', createdAt: 'c', recordingEnabled: true }), {
    ingestKey: 'qao_x',
    createdAt: 'c',
    recordingEnabled: true,
    uatEnabled: false,
  });
  assert.deepEqual(mapObservationSource({ ingestKey: 'qao_x', createdAt: 'c' }), {
    ingestKey: 'qao_x',
    createdAt: 'c',
    recordingEnabled: false,
    uatEnabled: false,
  });
  assert.deepEqual(mapObservationSource(undefined), { ingestKey: null, createdAt: null, recordingEnabled: false, uatEnabled: false });
  assert.deepEqual(mapObservationSource(null), { ingestKey: null, createdAt: null, recordingEnabled: false, uatEnabled: false });
});
