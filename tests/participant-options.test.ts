import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildParticipantOptions,
  canonicalizeParticipantValues,
  normalizeParticipantKey,
} from '../src/modules/participant-directory/utils/participantOptions';

const member = (id: string, fullName: string, isExternal = false, username = fullName.replace(/\s/g, '').toLowerCase()) =>
  ({ id, fullName, isExternal, username: isExternal ? '' : username }) as any;

test('account member wins over external with same name', () => {
  const result = buildParticipantOptions(
    [member('e1', 'Luis Lira', true), member('m1', 'Luis Lira')],
    'fullName',
  );
  assert.equal(result.length, 1);
  assert.equal(result[0].member?.id, 'm1');
  assert.equal(result[0].member?.isExternal, false);
});

test('two externals with same name collapse to the first', () => {
  const result = buildParticipantOptions(
    [member('e1', 'Ana', true), member('e2', 'Ana', true)],
    'fullName',
  );
  assert.equal(result.length, 1);
  assert.equal(result[0].member?.id, 'e1');
});

test('names differing only by case/whitespace collapse', () => {
  const result = buildParticipantOptions(
    [member('m1', 'Luis Lira'), member('m2', '  luis lira ')],
    'fullName',
  );
  assert.equal(result.length, 1);
  assert.equal(result[0].member?.id, 'm1');
});

test('extra options matching a member are skipped, others added as manual', () => {
  const result = buildParticipantOptions(
    [member('m1', 'Luis Lira')],
    'fullName',
    [
      { label: 'LUIS LIRA', value: 'LUIS LIRA' },
      { label: 'Nuevo', value: 'Nuevo' },
    ],
  );
  assert.deepEqual(result.map(o => o.value), ['Luis Lira', 'Nuevo']);
  assert.equal(result[1].isManual, true);
  assert.equal(result[0].isManual, undefined);
});

test('empty values are discarded', () => {
  const result = buildParticipantOptions(
    [member('m1', 'Luis Lira'), member('e1', 'Ana', true)],
    'username',
    [{ label: 'x', value: '   ' }],
  );
  assert.deepEqual(result.map(o => o.value), ['luislira']);
});

test('values are unique and order is preserved', () => {
  const result = buildParticipantOptions(
    [
      member('e1', 'Zoe', true),
      member('m1', 'Bob'),
      member('m2', 'Zoe'),
      member('e2', 'Carl', true),
      member('e3', 'carl', true),
    ],
    'fullName',
    [{ label: 'Dan', value: 'Dan' }, { label: 'bob', value: 'bob' }],
  );
  assert.deepEqual(result.map(o => o.value), ['Bob', 'Zoe', 'Carl', 'Dan']);
  assert.equal(result[1].member?.id, 'm2');
  const keys = result.map(o => normalizeParticipantKey(o.value));
  assert.equal(new Set(keys).size, keys.length);
});

const opt = (value: string, isManual = false) => ({ value, label: value, searchText: value.toLowerCase(), isManual });

test('canonicalize: different case and spaces map to the option value', () => {
  const result = canonicalizeParticipantValues(
    ['  jorge castillo ', 'KIMBERLY CONDE'],
    [opt('Jorge Castillo'), opt('Kimberly Conde')],
  );
  assert.deepEqual(result, ['Jorge Castillo', 'Kimberly Conde']);
});

test('canonicalize: canonical + manual duplicate keeps the canonical at first position', () => {
  assert.deepEqual(
    canonicalizeParticipantValues(['jorge castillo', 'Jorge Castillo'], [opt('Jorge Castillo')]),
    ['Jorge Castillo'],
  );
  assert.deepEqual(
    canonicalizeParticipantValues(['Ana', 'Jorge Castillo', 'JORGE CASTILLO'], [opt('Jorge Castillo')]),
    ['Ana', 'Jorge Castillo'],
  );
});

test('canonicalize: unknown name is kept as typed (trimmed)', () => {
  assert.deepEqual(canonicalizeParticipantValues(['  Nuevo Externo '], [opt('Jorge Castillo')]), ['Nuevo Externo']);
});

test('canonicalize: order is stable and empties are dropped', () => {
  assert.deepEqual(
    canonicalizeParticipantValues(['zoe', '', '   ', 'Bob', 'ZOE', 'carl'], [opt('Zoe'), opt('Bob')]),
    ['Zoe', 'Bob', 'carl'],
  );
});

test('canonicalize: first option wins on equal keys and empty list returns empty', () => {
  assert.deepEqual(canonicalizeParticipantValues(['ana'], [opt('Ana'), opt('ANA', true)]), ['Ana']);
  assert.deepEqual(canonicalizeParticipantValues([], [opt('Ana')]), []);
});
