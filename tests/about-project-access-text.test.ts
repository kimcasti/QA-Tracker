import './support/spanishI18n';
import test from 'node:test';
import assert from 'node:assert/strict';
import { baseParticipantsLabel, getInitials } from '../src/components/about/projectAccessText';

test('getInitials toma la primera letra de las dos primeras palabras', () => {
  assert.equal(getInitials('Brenda L Vega'), 'BL');
  assert.equal(getInitials('Jenipher Nassour'), 'JN');
  assert.equal(getInitials('Wileida'), 'W');
  assert.equal(getInitials('  ana   maría  '), 'AM');
  assert.equal(getInitials('álvaro'), 'Á');
});

test('getInitials devuelve ? sin nombre', () => {
  assert.equal(getInitials(''), '?');
  assert.equal(getInitials('   '), '?');
  assert.equal(getInitials(undefined), '?');
  assert.equal(getInitials(null), '?');
});

test('baseParticipantsLabel respeta singular y plural', () => {
  assert.equal(baseParticipantsLabel(1), '1 participante base asociado al proyecto');
  assert.equal(baseParticipantsLabel(2), '2 participantes base asociados al proyecto');
  assert.equal(baseParticipantsLabel(0), '0 participantes base asociados al proyecto');
});
