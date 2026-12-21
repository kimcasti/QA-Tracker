import './support/spanishI18n';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GUIDE_SECTIONS_TO_EXPAND,
  buildWireframesGuideSteps,
  filterGuideSteps,
  guideStepCounter,
} from '../src/components/about/guide/wireframesGuideSteps';
import {
  WIREFRAMES_GUIDE_STORAGE_KEY,
  hasSeenWireframesGuide,
  markWireframesGuideSeen,
} from '../src/components/about/guide/wireframesGuideStorage';

const TARGETS = ['about-context', 'ai-analysis', 'ai-brief', 'sketch-design-system', 'sketch-generate', 'sketch-expand', 'sketch-export', 'stitch-generate'];

test('la guía tiene bienvenida, ocho pasos con objetivo y cierre, en orden', () => {
  const steps = buildWireframesGuideSteps({ canUseAi: true });
  assert.equal(steps.length, 10);
  assert.deepEqual(steps.map(step => step.target), [null, ...TARGETS, null]);
  assert.equal(new Set(steps.map(step => step.key)).size, steps.length);
});

test('el paso de contexto solo aplica con IA y va justo después de la bienvenida', () => {
  const withAi = buildWireframesGuideSteps({ canUseAi: true }).map(step => step.key);
  const withoutAi = buildWireframesGuideSteps({ canUseAi: false }).map(step => step.key);
  assert.equal(withAi[1], 'contexto');
  assert.ok(!withoutAi.includes('contexto'));
});

test('el análisis (opcional) precede al brief', () => {
  const keys = buildWireframesGuideSteps({ canUseAi: true }).map(step => step.key);
  assert.equal(keys.indexOf('brief'), keys.indexOf('analisis') + 1);
});

test('solo la bienvenida y el cierre llevan a Bugito animado', () => {
  const steps = buildWireframesGuideSteps({ canUseAi: true });
  assert.deepEqual(steps.filter(step => step.animated).map(step => step.key), ['bienvenida', 'cierre']);
});

test('sin canUseAi la bienvenida avisa de los permisos y el plan; con canUseAi no', () => {
  const withAi = buildWireframesGuideSteps({ canUseAi: true })[0].description;
  const withoutAi = buildWireframesGuideSteps({ canUseAi: false })[0].description;
  const note = 'Puedes ver y descargar lo generado; para generar necesitas un rol con permisos y un plan con IA.';
  assert.ok(!withAi.includes(note));
  assert.ok(withoutAi.includes(note));
  assert.ok(withoutAi.startsWith(withAi));
});

test('filterGuideSteps omite los pasos sin objetivo presente y conserva bienvenida y cierre', () => {
  const steps = buildWireframesGuideSteps({ canUseAi: false });
  const present = new Set(['sketch-export']);
  const filtered = filterGuideSteps(steps, target => present.has(target));
  assert.deepEqual(filtered.map(step => step.key), ['bienvenida', 'exportar', 'cierre']);
  assert.deepEqual(filterGuideSteps(steps, () => false).map(step => step.key), ['bienvenida', 'cierre']);
  assert.equal(filterGuideSteps(steps, () => true).length, steps.length);
});

test('el contador numera desde 1 sobre los pasos que quedan', () => {
  assert.equal(guideStepCounter(0, 3), '1 de 3');
  assert.equal(guideStepCounter(2, 3), '3 de 3');
  const filtered = filterGuideSteps(buildWireframesGuideSteps({ canUseAi: true }), target => target === 'ai-brief');
  assert.equal(guideStepCounter(filtered.length - 1, filtered.length), '3 de 3');
});

test('la guía despliega insights, bocetos y Stitch', () => {
  assert.deepEqual([...GUIDE_SECTIONS_TO_EXPAND].sort(), ['insights', 'sketches', 'wireframes']);
});

function withStorage(storage: unknown, run: () => void) {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true });
  try {
    run();
  } finally {
    if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor);
    else delete (globalThis as { localStorage?: unknown }).localStorage;
  }
}

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  };
}

test('almacenamiento: no visto por defecto y visto tras marcarlo', () => {
  const storage = memoryStorage();
  withStorage(storage, () => {
    assert.equal(hasSeenWireframesGuide(), false);
    markWireframesGuideSeen();
    assert.equal(hasSeenWireframesGuide(), true);
    assert.equal(storage.data.get(WIREFRAMES_GUIDE_STORAGE_KEY), '1');
    assert.equal(WIREFRAMES_GUIDE_STORAGE_KEY, 'qa-tracker:guia-wireframes:v1');
  });
});

test('almacenamiento: un valor ajeno no cuenta como visto', () => {
  const storage = memoryStorage();
  storage.data.set(WIREFRAMES_GUIDE_STORAGE_KEY, 'basura');
  withStorage(storage, () => assert.equal(hasSeenWireframesGuide(), false));
});

test('almacenamiento: tolera que localStorage lance o no exista', () => {
  const hostile = {
    getItem: () => {
      throw new Error('bloqueado');
    },
    setItem: () => {
      throw new Error('cuota');
    },
  };
  withStorage(hostile, () => {
    assert.equal(hasSeenWireframesGuide(), false);
    assert.doesNotThrow(() => markWireframesGuideSeen());
  });
  withStorage(undefined, () => {
    assert.equal(hasSeenWireframesGuide(), false);
    assert.doesNotThrow(() => markWireframesGuideSeen());
  });
});
