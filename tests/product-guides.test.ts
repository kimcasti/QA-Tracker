import './support/spanishI18n';
import test from 'node:test';
import assert from 'node:assert/strict';
import { BUGITO_POSES } from '../src/components/bugito/poses';
import {
  guideStorageKey,
  hasSeenGuide,
  markGuideSeen,
  shouldAutoOpenGuide,
  type GuideStorage,
  type ProductGuide,
} from '../src/components/guides/guides';
import { functionalitiesGuide } from '../src/components/guides/functionalitiesGuide';
import { projectSetupGuide } from '../src/components/guides/projectSetupGuide';
import { proposalsGuide } from '../src/components/guides/proposalsGuide';
import { ALL_PRODUCT_GUIDES } from '../src/components/guides/registry';
import { getSettingsSectionGuide, pickAutoOpenGuide } from '../src/components/guides/settingsGuides';
import {
  buildProjectSetupChecklist,
  hasProjectContext,
} from '../src/components/guides/projectSetupChecklist';
import {
  DEFAULT_SETTINGS_SECTION,
  SETTINGS_SECTION_KEYS,
  resolveSettingsSection,
} from '../src/components/guides/settingsSections';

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

const guides: ProductGuide[] = ALL_PRODUCT_GUIDES;

test('la clave de almacenamiento lleva id, versión y usuario', () => {
  assert.equal(guideStorageKey(projectSetupGuide, '42'), 'qa_guide_primeros-pasos-proyecto_v1:42');
  assert.notEqual(guideStorageKey(projectSetupGuide, '42'), guideStorageKey(projectSetupGuide, '43'));
  assert.notEqual(guideStorageKey(projectSetupGuide, '42'), guideStorageKey(proposalsGuide, '42'));
  assert.notEqual(
    guideStorageKey({ id: 'x', version: 1 }, '42'),
    guideStorageKey({ id: 'x', version: 2 }, '42'),
  );
});

test('marcar una guía como vista guarda una fecha ISO y la recuerda', () => {
  const storage = memoryStorage();
  const key = guideStorageKey(functionalitiesGuide, '7');
  assert.equal(hasSeenGuide(storage, key), false);
  markGuideSeen(storage, key);
  assert.equal(hasSeenGuide(storage, key), true);
  assert.ok(!Number.isNaN(Date.parse(storage.data[key])));
});

test('se abre sola solo con usuario y si aún no se vio', () => {
  const storage = memoryStorage();
  assert.equal(shouldAutoOpenGuide({ guide: proposalsGuide, userId: '7', storage }), true);
  assert.equal(shouldAutoOpenGuide({ guide: proposalsGuide, userId: '', storage }), false);
  assert.equal(shouldAutoOpenGuide({ guide: proposalsGuide, userId: undefined, storage }), false);
  assert.equal(shouldAutoOpenGuide({ guide: proposalsGuide, userId: null, storage }), false);
  markGuideSeen(storage, guideStorageKey(proposalsGuide, '7'));
  assert.equal(shouldAutoOpenGuide({ guide: proposalsGuide, userId: '7', storage }), false);
  assert.equal(shouldAutoOpenGuide({ guide: proposalsGuide, userId: '8', storage }), true);
});

test('subir la versión vuelve a abrir la guía', () => {
  const storage = memoryStorage();
  markGuideSeen(storage, guideStorageKey({ id: 'g', version: 1 }, '1'));
  assert.equal(shouldAutoOpenGuide({ guide: { id: 'g', version: 2 }, userId: '1', storage }), true);
});

test('sin almacenamiento o con fallos no se abre sola ni lanza', () => {
  assert.equal(shouldAutoOpenGuide({ guide: proposalsGuide, userId: '7', storage: null }), false);
  assert.equal(shouldAutoOpenGuide({ guide: proposalsGuide, userId: '7', storage: brokenStorage }), false);
  assert.doesNotThrow(() => markGuideSeen(brokenStorage, 'k'));
  assert.doesNotThrow(() => markGuideSeen(null, 'k'));
});

test('las guías tienen ids únicos y pose existente', () => {
  const ids = guides.map(guide => guide.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const guide of guides) {
    assert.ok(guide.title.trim() && guide.label.trim(), guide.id);
    assert.ok(guide.version >= 1, guide.id);
    assert.ok(guide.pose in BUGITO_POSES, `${guide.id}: pose ${guide.pose} no existe`);
  }
});

test('los pasos tienen id único y título y cuerpo no vacíos', () => {
  for (const guide of guides) {
    assert.ok(guide.steps.length > 0, guide.id);
    const stepIds = guide.steps.map(step => step.id);
    assert.equal(new Set(stepIds).size, stepIds.length, `ids repetidos en ${guide.id}`);
    for (const step of guide.steps) {
      assert.ok(step.id.trim() && step.title.trim() && step.body.trim(), `${guide.id}/${step.id}`);
      for (const item of step.items ?? []) assert.ok(item.trim(), `${guide.id}/${step.id}`);
    }
  }
});

test('los identificadores de las tres primeras guías son los acordados', () => {
  assert.equal(projectSetupGuide.id, 'primeros-pasos-proyecto');
  assert.equal(proposalsGuide.id, 'propuestas-unidades');
  assert.equal(functionalitiesGuide.id, 'crear-funcionalidad');
  assert.ok(guides.length >= 10);
});

test('las guías nuevas usan poses distintas entre sí y no usan dormido', () => {
  const poses = guides.map(guide => guide.pose);
  assert.equal(new Set(poses).size, poses.length);
  assert.ok(!poses.includes('dormido'));
});

test('cada sección de Configuración tiene su guía', () => {
  const guideIds = new Set<string>();
  for (const section of SETTINGS_SECTION_KEYS) {
    const guide = getSettingsSectionGuide(section);
    assert.ok(guide, section);
    assert.ok(guides.includes(guide), section);
    guideIds.add(guide.id);
  }
  assert.equal(guideIds.size, SETTINGS_SECTION_KEYS.length);
});

test('auto-apertura en Configuración: primeros pasos, luego la sección, nunca dos', () => {
  const storage = memoryStorage();
  // Primera visita: solo los primeros pasos, sea cual sea la sección.
  for (const section of SETTINGS_SECTION_KEYS) {
    assert.equal(pickAutoOpenGuide({ section, userId: '5', storage })?.id, projectSetupGuide.id);
  }
  // Sin usuario no se abre nada.
  assert.equal(pickAutoOpenGuide({ section: 'modules', userId: undefined, storage }), null);
  markGuideSeen(storage, guideStorageKey(projectSetupGuide, '5'));
  // Ya vistos los primeros pasos: la guía de la sección, una sola vez.
  assert.equal(pickAutoOpenGuide({ section: 'modules', userId: '5', storage })?.id, getSettingsSectionGuide('modules').id);
  markGuideSeen(storage, guideStorageKey(getSettingsSectionGuide('modules'), '5'));
  assert.equal(pickAutoOpenGuide({ section: 'modules', userId: '5', storage }), null);
  assert.equal(pickAutoOpenGuide({ section: 'roles', userId: '5', storage })?.id, getSettingsSectionGuide('roles').id);
  // Otra persona empieza de cero.
  assert.equal(pickAutoOpenGuide({ section: 'modules', userId: '6', storage })?.id, projectSetupGuide.id);
  // Con almacenamiento roto, ante la duda no se abre nada.
  assert.equal(pickAutoOpenGuide({ section: 'modules', userId: '5', storage: brokenStorage }), null);
});

const empty = { hasContext: false, sprintCount: 0, moduleCount: 0, roleCount: 0, functionalityCount: 0 };

test('la lista de primeros pasos mantiene el orden y los obligatorios', () => {
  const { items } = buildProjectSetupChecklist(empty);
  assert.deepEqual(
    items.map(item => [item.key, item.required]),
    [
      ['context', true],
      ['sprints', true],
      ['modules', true],
      ['roles', false],
      ['functionalities', true],
    ],
  );
  assert.ok(items.every(item => item.label.trim() && item.description.trim()));
});

test('el progreso cuenta solo los obligatorios', () => {
  const none = buildProjectSetupChecklist(empty);
  assert.deepEqual(none.progress, { done: 0, total: 4 });
  assert.equal(none.isSetupComplete, false);

  const some = buildProjectSetupChecklist({ ...empty, hasContext: true, sprintCount: 2, roleCount: 3 });
  assert.deepEqual(some.progress, { done: 2, total: 4 });
  assert.equal(some.isSetupComplete, false);
  assert.equal(some.items.find(item => item.key === 'roles')?.done, true);
});

test('los roles opcionales no impiden completar la preparación', () => {
  const complete = buildProjectSetupChecklist({
    hasContext: true,
    sprintCount: 1,
    moduleCount: 1,
    roleCount: 0,
    functionalityCount: 1,
  });
  assert.equal(complete.isSetupComplete, true);
  assert.deepEqual(complete.progress, { done: 4, total: 4 });
});

test('un contexto con solo espacios no cuenta como hecho', () => {
  assert.equal(hasProjectContext('   \n '), false);
  assert.equal(hasProjectContext(''), false);
  assert.equal(hasProjectContext(undefined), false);
  assert.equal(hasProjectContext(null), false);
  assert.equal(hasProjectContext('  Vender más  '), true);
});

test('?section= se resuelve y un valor inválido cae en sprints', () => {
  for (const key of SETTINGS_SECTION_KEYS) assert.equal(resolveSettingsSection(key), key);
  assert.equal(DEFAULT_SETTINGS_SECTION, 'sprints');
  assert.equal(resolveSettingsSection(null), 'sprints');
  assert.equal(resolveSettingsSection(undefined), 'sprints');
  assert.equal(resolveSettingsSection(''), 'sprints');
  assert.equal(resolveSettingsSection('nope'), 'sprints');
  assert.equal(resolveSettingsSection('MODULES'), 'sprints');
  assert.deepEqual([...SETTINGS_SECTION_KEYS].sort(), [
    'integrations',
    'modules',
    'proposal',
    'roles',
    'sprints',
    'templates',
  ]);
});
