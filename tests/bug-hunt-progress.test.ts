import test from 'node:test';
import assert from 'node:assert/strict';
import { HUNT_STAGE_ORDER, huntStage } from '../src/modules/public/bugHunt/bugHuntProgress';

const stageAt = (fixed: number, total: number) => huntStage(fixed, total);

test('stages for the desktop game (23 bugs)', () => {
  const expected: Array<[number, string, string]> = [
    [0, 'cero', 'explorando'],
    [1, 'inicio', 'bienvenida'],
    [4, 'inicio', 'bienvenida'],
    [5, 'buen-ojo', 'explorando'],
    [9, 'buen-ojo', 'explorando'],
    [10, 'ninja', 'ninja'],
    [14, 'ninja', 'ninja'],
    [15, 'cafecito', 'cafe'],
    [19, 'cafecito', 'cafe'],
    [20, 'casi', 'sorpresa'],
    [21, 'casi', 'sorpresa'],
    [22, 'ultimo', 'pensando'],
    [23, 'completa', 'reconocimiento'],
  ];
  for (const [fixed, id, pose] of expected) {
    const stage = stageAt(fixed, 23);
    assert.equal(stage.id, id, `fixed=${fixed}`);
    assert.equal(stage.pose, pose, `fixed=${fixed}`);
  }
});

test('stages for the mobile game (14 bugs) follow the same proportions', () => {
  const expected: Array<[number, string]> = [
    [0, 'cero'],
    [1, 'inicio'],
    [2, 'inicio'],
    [3, 'buen-ojo'],
    [5, 'buen-ojo'],
    [6, 'ninja'],
    [8, 'ninja'],
    [9, 'ninja'],
    [10, 'cafecito'],
    [11, 'casi'],
    [12, 'casi'],
    [13, 'ultimo'],
    [14, 'completa'],
  ];
  for (const [fixed, id] of expected) {
    assert.equal(stageAt(fixed, 14).id, id, `fixed=${fixed}`);
  }
});

test('stage order never goes backwards as fixed rises', () => {
  for (const total of [2, 3, 4, 5, 8, 14, 23]) {
    let last = -1;
    for (let fixed = 0; fixed <= total; fixed += 1) {
      const index = HUNT_STAGE_ORDER.indexOf(stageAt(fixed, total).id);
      assert.ok(index >= 0);
      assert.ok(index >= last, `total=${total} fixed=${fixed}`);
      last = index;
    }
    assert.equal(stageAt(total, total).id, 'completa');
  }
});

test('messages resolve their placeholders and use singular/plural correctly', () => {
  for (const total of [14, 23]) {
    for (let fixed = 0; fixed <= total; fixed += 1) {
      const { message } = stageAt(fixed, total);
      assert.doesNotMatch(message, /[{}]|undefined|NaN/, `total=${total} fixed=${fixed}: ${message}`);
    }
  }
  assert.equal(stageAt(20, 23).message, '¡Solo nos quedan 3!');
  assert.equal(stageAt(21, 23).message, '¡Solo nos quedan 2!');
  assert.equal(stageAt(22, 23).message, '¡El último debe estar muy bien escondido!');
  assert.equal(stageAt(23, 23).message, '¡Lo logramos, detective!');
  assert.equal(stageAt(0, 23).message, '¡Comencemos la búsqueda!');
  assert.equal(
    stageAt(1, 23).message,
    '¡Hola! Soy Bugito. Atrapaste el primero: quedan 22 escondidos. Date prisa: vuelven a los 2 minutos.',
  );
  assert.equal(stageAt(5, 23).message, '¡Tienes buen ojo para el QA!');
  assert.equal(stageAt(10, 23).message, '¡Ningún bug se nos escapa!');
  assert.equal(stageAt(15, 23).message, '¡Esto merece un cafecito!');
});
