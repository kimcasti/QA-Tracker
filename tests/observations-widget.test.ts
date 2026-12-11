import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CAPTURED_FIELDS,
  collectContext,
  redactPath,
  sanitizeQuery,
  type ContextEnv,
} from '../src/modules/observations/embed/collectContext';
import { createTrail } from '../src/modules/observations/embed/trail';
import { buildSubmitPayload, submitObservation } from '../src/modules/observations/embed/submit';
import {
  envelope,
  isHostToIframeMessage,
  isIframeToHostMessage,
} from '../src/modules/observations/embed/protocol';
import { createDraftStore, draftStorageKey, REPORTER_STORAGE_KEY } from '../src/modules/observations/embed/storage';
import { validateConfig } from '../src/modules/observations/embed/validate';
import { findShortcutLabel, getProfileShortcuts, resolveShortcuts, SHORTCUT_ID_PATTERN } from '../src/modules/observations/embed/shortcuts';
import { OBSERVATION_LIMITS } from '../src/modules/observations/types/contract';

const KEY = `qao_${'a1'.repeat(24)}`;
const baseEnv = (over: Partial<ContextEnv> = {}): ContextEnv => ({
  pathname: '/camas/12345',
  search: '?piso=3&token=abc&email=a@b.co',
  hash: '',
  title: 'Camas',
  userAgent: 'UA',
  language: 'es-CO',
  timezone: 'America/Bogota',
  screenWidth: 1920,
  screenHeight: 1080,
  innerWidth: 1280,
  innerHeight: 720,
  pixelRatio: 2,
  nowMs: Date.UTC(2026, 0, 1, 12, 0, 0),
  ...over,
});
const app = { name: 'Demo', version: '1', environment: 'test' };

test('sanitizeQuery elimina parametros sensibles, valores JWT o largos y limita a 30', () => {
  const out = sanitizeQuery({
    piso: '3',
    token: 'x',
    API_KEY: 'x',
    correo: 'a@b.co',
    session_id: '1',
    jwtlike: `eyJhbGciOi${'a'.repeat(10)}`,
    largo: 'x'.repeat(201),
    ok200: 'x'.repeat(200),
  });
  assert.deepEqual(Object.keys(out).sort(), ['ok200', 'piso']);
  const many: Record<string, string> = {};
  for (let i = 0; i < 50; i += 1) many[`p${i}`] = 'v';
  assert.equal(Object.keys(sanitizeQuery(many)).length, 30);
});

test('redactPath sustituye numeros, UUID y cadenas opacas por :id', () => {
  assert.equal(redactPath('/camas/12345/detalle'), '/camas/:id/detalle');
  assert.equal(redactPath('/p/123e4567-e89b-12d3-a456-426614174000'), '/p/:id');
  assert.equal(redactPath('/s/Ab3dEf6hIj9kLm2n0P'), '/s/:id');
  assert.equal(redactPath('/pacientes/listado-general'), '/pacientes/listado-general');
  assert.equal(redactPath('/camas/12345', false), '/camas/12345');
  assert.equal(redactPath(`/${'a'.repeat(600)}`).length, 500);
});

test('collectContext descarta datos sensibles, redacta ids y calcula modulo', () => {
  const ctx = collectContext({ app }, baseEnv());
  assert.equal(ctx.schemaVersion, 1);
  assert.equal(ctx.page.path, '/camas/:id');
  assert.equal(ctx.page.module, 'camas');
  assert.deepEqual(ctx.page.query, { piso: '3' });
  assert.equal(ctx.page.title, 'Camas');
  assert.deepEqual(ctx.device?.viewport, { width: 1280, height: 720 });
  assert.equal(ctx.capturedAt, '2026-01-01T12:00:00.000Z');
  assert.ok(!JSON.stringify(ctx).includes('abc'));
});

test('collectContext respeta redactPathIds=false y getModule', () => {
  const ctx = collectContext({ app, redactPathIds: false, getModule: () => 'Censo' }, baseEnv());
  assert.equal(ctx.page.path, '/camas/12345');
  assert.equal(ctx.page.module, 'Censo');
});

test('collectContext usa la ruta del hash si la app enruta por hash', () => {
  const ctx = collectContext({ app }, baseEnv({ pathname: '/index.html', search: '', hash: '#/pacientes/99?turno=noche&password=x' }));
  assert.equal(ctx.page.path, '/pacientes/:id');
  assert.equal(ctx.page.module, 'pacientes');
  assert.deepEqual(ctx.page.query, { turno: 'noche' });
});

test('collectContext filtra filters/state por primitivos y claves sensibles', () => {
  const ctx = collectContext(
    {
      app,
      getContext: () => ({
        filters: { piso: 3, estados: ['a', 'b'], authToken: 'x', objeto: { a: 1 }, fn: () => 1 },
        state: { vista: 'tabla', lista: ['a'], activo: true },
      }),
    },
    baseEnv(),
  );
  assert.deepEqual(ctx.filters, { piso: 3, estados: ['a', 'b'] });
  assert.deepEqual(ctx.state, { vista: 'tabla', activo: true });
});

test('collectContext respeta el limite de tamaño recortando trail y luego state/filters', () => {
  const big = (n: number) => Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`k${n}_${i}`, 'x'.repeat(190)]));
  const tracker = createTrail();
  for (let i = 0; i < 5; i += 1) tracker.visit(`/ruta/${'x'.repeat(400)}${i}`, i * 1000);
  const ctx = collectContext(
    { app, getContext: () => ({ filters: big(1), state: big(2) }) },
    baseEnv({ search: `?${Object.keys(big(3)).map(k => `${k}=${'y'.repeat(190)}`).join('&')}`, title: 'T'.repeat(900), userAgent: 'U'.repeat(900) }),
    tracker,
  );
  assert.ok(Buffer.byteLength(JSON.stringify(ctx)) <= OBSERVATION_LIMITS.contextBytes);
  assert.equal(ctx.trail, undefined);
});

test('CAPTURED_FIELDS cubre todas las claves de primer nivel emitidas', () => {
  const tracker = createTrail();
  tracker.visit('/a', 0);
  const ctx = collectContext(
    { app, getContext: () => ({ filters: { a: 1 }, state: { b: 2 } }) },
    baseEnv(),
    tracker,
  );
  const ids = new Set(CAPTURED_FIELDS.map(f => f.id as string));
  for (const key of Object.keys(ctx)) {
    if (key === 'schemaVersion') continue;
    assert.ok(ids.has(key), `falta ${key} en CAPTURED_FIELDS`);
  }
  for (const field of CAPTURED_FIELDS) {
    assert.ok(field.label.es && field.label.en && field.description.es && field.description.en);
  }
});

test('trail: añade pantallas, ignora repetidas, maximo 5 y calcula segundos', () => {
  const trail = createTrail();
  assert.equal(trail.visit('/a', 0), true);
  assert.equal(trail.visit('/a', 5000), false);
  trail.visit('/b', 10_000);
  const snap = trail.snapshot(25_000);
  assert.deepEqual(snap.map(s => [s.path, s.secondsOnPage]), [['/a', 10], ['/b', 15]]);
  assert.equal(trail.secondsOnCurrent(25_000), 15);
  for (const p of ['/c', '/d', '/e', '/f', '/g']) trail.visit(p, 30_000);
  assert.deepEqual(trail.entries().map(e => e.path), ['/c', '/d', '/e', '/f', '/g']);
  assert.equal(trail.snapshot(30_000, p => p.toUpperCase())[0].path, '/C');
});

test('buildSubmitPayload recorta, pasa el correo a minusculas y omite vacios', () => {
  const payload = buildSubmitPayload(
    { reporterName: '  Ana ', reporterEmail: ' ANA@Hosp.CO ', result: 'observation', category: ' lost ', noteHtml: '<p>Hola</p>', screenshot: null },
    undefined,
    ' ext-1 ',
  );
  assert.deepEqual(payload, {
    reporterName: 'Ana',
    reporterEmail: 'ana@hosp.co',
    reporterExternalId: 'ext-1',
    result: 'observation',
    category: 'lost',
    noteHtml: '<p>Hola</p>',
  });
  const ok = buildSubmitPayload({ reporterName: 'A', reporterEmail: 'a@b.co', result: 'ok', noteHtml: '<p></p>', category: '' });
  assert.deepEqual(Object.keys(ok).sort(), ['reporterEmail', 'reporterName', 'result']);
  const withImg = buildSubmitPayload({ reporterName: 'A', reporterEmail: 'a@b.co', result: 'observation', noteHtml: '<p><img src="data:x"></p>' });
  assert.ok(withImg.noteHtml);
});

test('submitObservation mapea estados HTTP a codigos del protocolo', async () => {
  const payload = buildSubmitPayload({ reporterName: 'A', reporterEmail: 'a@b.co', result: 'ok' });
  const cfg = { apiUrl: 'https://api.test/', key: KEY };
  const respond = (status: number, body: unknown = {}) =>
    (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;

  assert.deepEqual(await submitObservation(cfg, payload, respond(201, { data: {} })), { ok: true });
  assert.deepEqual(await submitObservation(cfg, payload, respond(400, { error: { message: 'Nombre inválido' } })), {
    ok: false, code: 'validation', message: 'Nombre inválido',
  });
  for (const [status, code] of [[401, 'unauthorized'], [403, 'forbidden'], [413, 'too_large'], [429, 'rate_limited'], [500, 'unknown']] as const) {
    assert.deepEqual(await submitObservation(cfg, payload, respond(status)), { ok: false, code });
  }
  const failing = (async () => { throw new TypeError('fail'); }) as unknown as typeof fetch;
  assert.deepEqual(await submitObservation(cfg, payload, failing), { ok: false, code: 'network' });

  let seen: { url: string; init: RequestInit } | undefined;
  const spy = (async (url: string, init: RequestInit) => { seen = { url, init }; return new Response('{}', { status: 201 }); }) as unknown as typeof fetch;
  await submitObservation(cfg, payload, spy);
  assert.equal(seen?.url, 'https://api.test/api/observation-widget/submit');
  assert.equal(seen?.init.credentials, 'omit');
  assert.equal((seen?.init.headers as Record<string, string>).Authorization, `Bearer ${KEY}`);
  assert.deepEqual(JSON.parse(String(seen?.init.body)), { data: payload });
});

test('type guards del protocolo rechazan mensajes sin source/v correctos', () => {
  assert.equal(isIframeToHostMessage(envelope('ready')), true);
  assert.equal(isIframeToHostMessage({ type: 'ready' }), false);
  assert.equal(isIframeToHostMessage({ source: 'otro', v: 1, type: 'ready' }), false);
  assert.equal(isIframeToHostMessage({ source: 'qa-observaciones', v: 2, type: 'ready' }), false);
  assert.equal(isIframeToHostMessage({ ...envelope('close'), type: 'init' }), false);
  assert.equal(isIframeToHostMessage('ready'), false);
  assert.equal(isIframeToHostMessage(null), false);
  assert.equal(isIframeToHostMessage({ ...envelope('submit'), form: { reporterName: 'a' } }), false);
  assert.equal(
    isIframeToHostMessage({ ...envelope('submit'), form: { reporterName: 'a', reporterEmail: 'b', result: 'ok' } }),
    true,
  );
  assert.equal(isIframeToHostMessage({ ...envelope('draft'), draft: {} }), true);
  assert.equal(isIframeToHostMessage({ ...envelope('layout'), mode: 'expanded' }), true);
  assert.equal(isIframeToHostMessage({ ...envelope('layout'), mode: 'normal' }), true);
  assert.equal(isIframeToHostMessage({ ...envelope('layout'), mode: 'huge' }), false);
  assert.equal(isIframeToHostMessage({ ...envelope('layout') }), false);
  assert.equal(isHostToIframeMessage({ ...envelope('layout'), mode: 'expanded' }), false);
  assert.equal(isHostToIframeMessage({ ...envelope('submit-result'), ok: true }), true);
  assert.equal(isHostToIframeMessage({ ...envelope('capture-result'), error: 'denied' }), true);
  assert.equal(isHostToIframeMessage({ ...envelope('capture-result') }), false);
  assert.equal(isHostToIframeMessage({ ...envelope('init') }), false);
  assert.equal(isHostToIframeMessage({ ...envelope('ready') }), false);
});

function fakeStorage(opts: { throws?: boolean } = {}) {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k: string) => { if (opts.throws) throw new Error('blocked'); return data.get(k) ?? null; },
    setItem: (k: string, v: string) => { if (opts.throws) throw new Error('blocked'); data.set(k, v); },
    removeItem: (k: string) => { if (opts.throws) throw new Error('blocked'); data.delete(k); },
  };
}

test('almacen de borrador guarda, restaura, borra y tolera excepciones', () => {
  const session = fakeStorage();
  const local = fakeStorage();
  const store = createDraftStore(KEY, session, local);
  assert.equal(draftStorageKey(KEY), `qa-observaciones:draft:${KEY.slice(-8)}`);
  assert.equal(store.load(), null);
  store.save({ reporterName: 'Ana', reporterEmail: 'a@b.co', result: 'observation', category: 'lost', noteHtml: '<p>x</p>' });
  assert.ok(session.data.has(draftStorageKey(KEY)));
  assert.equal(createDraftStore(KEY, session, local).load()?.noteHtml, '<p>x</p>');
  store.clear();
  assert.equal(session.data.size, 0);
  assert.equal(store.load(), null);

  store.saveReporter('Ana', 'a@b.co');
  assert.ok(local.data.has(REPORTER_STORAGE_KEY));
  assert.deepEqual(store.loadReporter(), { name: 'Ana', email: 'a@b.co' });

  const blocked = createDraftStore(KEY, fakeStorage({ throws: true }), fakeStorage({ throws: true }));
  blocked.save({ noteHtml: '<p>mem</p>' });
  assert.equal(blocked.load()?.noteHtml, '<p>mem</p>');
  assert.equal(blocked.loadReporter(), null);
  blocked.saveReporter('a', 'b');
  blocked.clear();
  assert.equal(blocked.load(), null);

  const corrupt = fakeStorage();
  corrupt.data.set(draftStorageKey(KEY), '{no json');
  assert.equal(createDraftStore(KEY, corrupt, null).load(), null);
});

test('validateConfig rechaza clave mal formada y URLs invalidas', () => {
  const good = { apiUrl: 'https://api.test/', widgetUrl: 'https://qa.test/algo', key: KEY, app };
  const ok = validateConfig(good);
  assert.ok(ok.ok);
  if (ok.ok) {
    assert.equal(ok.widgetOrigin, 'https://qa.test');
    assert.equal(ok.config.apiUrl, 'https://api.test');
    assert.equal(ok.config.lang, 'es');
    assert.equal(ok.config.profile, 'general');
  }
  assert.equal(validateConfig({ ...good, key: 'qao_corta' }).ok, false);
  assert.equal(validateConfig({ ...good, key: KEY.toUpperCase() }).ok, false);
  assert.equal(validateConfig({ ...good, apiUrl: 'no-url' }).ok, false);
  assert.equal(validateConfig({ ...good, widgetUrl: 'javascript:alert(1)' }).ok, false);
  assert.equal(validateConfig({ ...good, app: { name: ' ' } }).ok, false);
  assert.equal(validateConfig(null).ok, false);
});

test('atajos por perfil tienen ids validos y config.shortcuts los sustituye', () => {
  for (const profile of ['general', 'enfermeria'] as const) {
    for (const lang of ['es', 'en'] as const) {
      const list = getProfileShortcuts(profile, lang);
      assert.equal(list.length, 6);
      for (const s of list) {
        assert.match(s.id, SHORTCUT_ID_PATTERN);
        assert.ok(s.label && s.starter);
      }
      assert.equal(new Set(list.map(s => s.id)).size, list.length);
    }
  }
  assert.equal(getProfileShortcuts('enfermeria', 'es')[0].id, 'not_found');
  assert.ok(getProfileShortcuts('enfermeria', 'es').some(s => s.id === 'too_many_steps'));
  const custom = resolveShortcuts('general', 'es', [
    { id: 'uno', label: 'Uno' },
    { id: 'Mal Id', label: 'Invalido' },
    { id: 'uno', label: 'Duplicado' },
  ]);
  assert.deepEqual(custom, [{ id: 'uno', label: 'Uno' }]);
  assert.equal(resolveShortcuts('general', 'en').length, 6);
});

test('findShortcutLabel resuelve etiquetas por idioma, prefiere general y desconoce ids propios', () => {
  assert.equal(findShortcutLabel('lost', 'es'), 'Me perdí');
  assert.equal(findShortcutLabel('lost', 'en'), 'I got lost');
  // Existe en general y enfermeria con etiquetas distintas: gana general.
  assert.equal(findShortcutLabel('not_found', 'es'), 'No encuentro lo que busco');
  assert.equal(findShortcutLabel('not_found', 'en'), "I can't find what I need");
  // Solo existe en enfermeria.
  assert.equal(findShortcutLabel('too_many_steps', 'en'), 'There are too many steps');
  assert.equal(findShortcutLabel('custom_app_id', 'es'), undefined);
});
