import test from 'node:test';
import assert from 'node:assert/strict';
import {
  OWNER_CALENDAR_GUIDE,
  calendarGuideStorageKey,
  clampGuideStep,
  getCalendarGuide,
  hasSeenCalendarGuide,
  markCalendarGuideSeen,
  nextGuideStep,
  previousGuideStep,
  shouldAutoOpenCalendarGuide,
  type GuideStorage,
} from '../src/modules/calendar/utils/calendarGuide';

function memoryStorage(initial: Record<string, string> = {}): GuideStorage & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem: key => (key in data ? data[key] : null),
    setItem: (key, value) => {
      data[key] = value;
    },
  };
}

const brokenStorage: GuideStorage = {
  getItem: () => {
    throw new Error('bloqueado');
  },
  setItem: () => {
    throw new Error('bloqueado');
  },
};

test('la clave de almacenamiento lleva versión y usuario', () => {
  assert.equal(calendarGuideStorageKey(OWNER_CALENDAR_GUIDE, '42'), 'qa_calendar_guide_v1:42');
  assert.notEqual(
    calendarGuideStorageKey(OWNER_CALENDAR_GUIDE, '42'),
    calendarGuideStorageKey(OWNER_CALENDAR_GUIDE, '43'),
  );
  assert.notEqual(
    calendarGuideStorageKey(OWNER_CALENDAR_GUIDE, '42'),
    calendarGuideStorageKey({ ...OWNER_CALENDAR_GUIDE, version: 2 }, '42'),
  );
});

test('la guía del Owner tiene 7 pasos con título y texto', () => {
  assert.equal(OWNER_CALENDAR_GUIDE.steps.length, 7);
  for (const step of OWNER_CALENDAR_GUIDE.steps) {
    assert.ok(step.title.trim().length > 0, `${step.id} sin título`);
    assert.ok(step.body.trim().length > 0, `${step.id} sin texto`);
  }
  const ids = OWNER_CALENDAR_GUIDE.steps.map(step => step.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('solo el Owner tiene guía por ahora', () => {
  assert.equal(getCalendarGuide('owner'), OWNER_CALENDAR_GUIDE);
  for (const role of ['qa-lead', 'qa-engineer', 'manager', 'viewer', '', undefined, null]) {
    assert.equal(getCalendarGuide(role), null, String(role));
  }
});

test('se abre sola solo para el Owner que no la ha visto', () => {
  assert.equal(shouldAutoOpenCalendarGuide({ roleCode: 'owner', userId: '7', storage: memoryStorage() }), true);
  const seen = memoryStorage({ 'qa_calendar_guide_v1:7': '2026-12-18' });
  assert.equal(shouldAutoOpenCalendarGuide({ roleCode: 'owner', userId: '7', storage: seen }), false);
  // Otro usuario del mismo navegador sí la ve.
  assert.equal(shouldAutoOpenCalendarGuide({ roleCode: 'owner', userId: '8', storage: seen }), true);
});

test('otros roles o sin usuario no la abren sola', () => {
  for (const roleCode of ['qa-lead', 'qa-engineer', 'manager', 'viewer', undefined]) {
    assert.equal(shouldAutoOpenCalendarGuide({ roleCode, userId: '7', storage: memoryStorage() }), false);
  }
  assert.equal(shouldAutoOpenCalendarGuide({ roleCode: 'owner', userId: undefined, storage: memoryStorage() }), false);
});

test('si el almacenamiento falla o no existe, no se abre sola ni se rompe nada', () => {
  assert.equal(shouldAutoOpenCalendarGuide({ roleCode: 'owner', userId: '7', storage: brokenStorage }), false);
  assert.equal(shouldAutoOpenCalendarGuide({ roleCode: 'owner', userId: '7', storage: null }), false);
  assert.equal(hasSeenCalendarGuide(brokenStorage, 'k'), true);
  assert.doesNotThrow(() => markCalendarGuideSeen(brokenStorage, 'k'));
  assert.doesNotThrow(() => markCalendarGuideSeen(null, 'k'));
});

test('marcarla como vista hace que no vuelva a abrirse', () => {
  const storage = memoryStorage();
  const key = calendarGuideStorageKey(OWNER_CALENDAR_GUIDE, '7');
  markCalendarGuideSeen(storage, key);
  assert.ok(key in storage.data);
  assert.equal(shouldAutoOpenCalendarGuide({ roleCode: 'owner', userId: '7', storage }), false);
});

test('la navegación de pasos respeta los límites', () => {
  assert.equal(nextGuideStep(0, 7), 1);
  assert.equal(nextGuideStep(6, 7), 6);
  assert.equal(previousGuideStep(3, 7), 2);
  assert.equal(previousGuideStep(0, 7), 0);
  assert.equal(clampGuideStep(-4, 7), 0);
  assert.equal(clampGuideStep(99, 7), 6);
  assert.equal(clampGuideStep(Number.NaN, 7), 0);
  assert.equal(clampGuideStep(3, 0), 0);
});
