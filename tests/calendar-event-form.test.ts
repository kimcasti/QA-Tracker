import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getEventModalAccess,
  nextEndAfterStartChange,
  resolveEventTimeFields,
  validateEndTime,
} from '../src/modules/calendar/utils/eventForm';
import { resolveEventPeopleIds, resolveSelectedPeople } from '../src/modules/calendar/utils/eventPeople';
import type { ParticipantDirectoryMember } from '../src/modules/participant-directory/types/model';

const member = (id: string, fullName: string, isExternal = false): ParticipantDirectoryMember => ({
  id, fullName, username: fullName.toLowerCase(), realName: fullName, displayName: fullName, isExternal,
});
const directory = [member('12', 'Ana Pérez'), member('external:abc', 'Carlos Gómez', true), member('external:dup', 'Ana Pérez', true)];

test('end proposal: one hour after the start, kept duration, empty when it would pass midnight', () => {
  assert.equal(nextEndAfterStartChange({ previousStart: null, nextStart: 600, end: null }), 660);
  assert.equal(nextEndAfterStartChange({ previousStart: 600, nextStart: 720, end: 690 }), 810);
  assert.equal(nextEndAfterStartChange({ previousStart: 600, nextStart: 23 * 60 + 30, end: 660 }), null);
  assert.equal(nextEndAfterStartChange({ previousStart: null, nextStart: 23 * 60 + 30, end: null }), null);
  assert.equal(nextEndAfterStartChange({ previousStart: 600, nextStart: null, end: 660 }), null);
});

test('end must be later than start', () => {
  assert.ok(validateEndTime('10:00', '10:00'));
  assert.ok(validateEndTime('10:00', '09:00'));
  assert.equal(validateEndTime('10:00', '10:01'), null);
  assert.equal(validateEndTime('10:00', null), null);
  assert.equal(validateEndTime(undefined, '10:00'), null);
});

const original = { date: '2026-03-10', time: '23:30', endTime: '23:50', timezone: 'America/Bogota' };

test('editing without touching date or times keeps the originals and their zone', () => {
  const result = resolveEventTimeFields({
    editing: original, touched: false, zoneConfirmed: false,
    // Lo que muestra el formulario en San Juan: ya es otro día y el fin queda antes que el inicio.
    form: { date: '2026-03-11', time: '00:30', endTime: '00:50' }, viewerTimeZone: 'America/Puerto_Rico',
  });
  assert.deepEqual(result, original);
});

test('touching times saves everything in the viewer zone', () => {
  const result = resolveEventTimeFields({
    editing: original, touched: true, zoneConfirmed: false,
    form: { date: '2026-03-11', time: '09:00', endTime: '10:00' }, viewerTimeZone: 'America/Puerto_Rico',
  });
  assert.deepEqual(result, { date: '2026-03-11', time: '09:00', endTime: '10:00', timezone: 'America/Puerto_Rico' });
});

test('creating saves the viewer zone only when there is a time', () => {
  const base = { editing: null, touched: false, zoneConfirmed: false, viewerTimeZone: 'America/Bogota' };
  assert.equal(resolveEventTimeFields({ ...base, form: { date: '2026-03-11', time: '09:00' } }).timezone, 'America/Bogota');
  const noTime = resolveEventTimeFields({ ...base, form: { date: '2026-03-11', endTime: '10:00' } });
  assert.equal(noTime.timezone, undefined);
  assert.equal(noTime.endTime, undefined);
});

test('an event without zone stays without zone unless the editor confirms or touches the time', () => {
  const legacy = { date: '2026-03-10', time: '10:00' };
  const form = { date: '2026-03-10', time: '10:00' };
  const base = { editing: legacy, form, viewerTimeZone: 'America/Lima' };
  assert.equal(resolveEventTimeFields({ ...base, touched: false, zoneConfirmed: false }).timezone, undefined);
  assert.deepEqual(resolveEventTimeFields({ ...base, touched: false, zoneConfirmed: true }),
    { date: '2026-03-10', time: '10:00', endTime: undefined, timezone: 'America/Lima' });
  assert.equal(resolveEventTimeFields({ ...base, touched: true, zoneConfirmed: false }).timezone, 'America/Lima');
});

test('without viewer zone, touching keeps the zone the form was showing', () => {
  const result = resolveEventTimeFields({
    editing: original, touched: true, zoneConfirmed: false,
    form: { date: '2026-03-10', time: '09:00' }, viewerTimeZone: undefined,
  });
  assert.equal(result.timezone, 'America/Bogota');
});

test('names resolve to directory ids, members before contacts with the same name', () => {
  const people = resolveSelectedPeople(['ana pérez', 'Carlos Gómez', 'Nadie', 'ANA PÉREZ'], directory);
  assert.deepEqual(people, [
    { name: 'ana pérez', id: '12' },
    { name: 'Carlos Gómez', id: 'external:abc' },
    { name: 'Nadie', id: null },
  ]);
});

test('creating: unmatched owner is null and attendee ids only include the recognised ones', () => {
  const ids = resolveEventPeopleIds({
    ownerNames: ['Nadie'], attendeeNames: ['Ana Pérez', 'Nadie', 'Carlos Gómez'],
    members: directory, directoryLoaded: true, editing: null,
  });
  assert.deepEqual(ids, { ownerId: null, attendeeIds: ['12', 'external:abc'] });
  assert.deepEqual(
    resolveEventPeopleIds({ ownerNames: [], attendeeNames: [], members: directory, directoryLoaded: true, editing: null }),
    { ownerId: null, attendeeIds: [] },
  );
});

test('editing with unchanged text and existing ids leaves the keys undefined', () => {
  const editing = { owner: 'Ana Pérez', ownerId: '12', attendees: 'Carlos Gómez, Ana Pérez', attendeeIds: ['external:abc', '12'] };
  const same = resolveEventPeopleIds({
    ownerNames: ['ana pérez'], attendeeNames: ['Carlos Gómez', 'Ana Pérez'],
    members: directory, directoryLoaded: true, editing,
  });
  assert.deepEqual(same, { ownerId: undefined, attendeeIds: undefined });

  const changed = resolveEventPeopleIds({
    ownerNames: ['Carlos Gómez'], attendeeNames: ['Ana Pérez'],
    members: directory, directoryLoaded: true, editing,
  });
  assert.deepEqual(changed, { ownerId: 'external:abc', attendeeIds: ['12'] });
});

test('editing with text but no stored ids resolves them', () => {
  const legacy = { owner: 'Ana Pérez', ownerId: null, attendees: 'Carlos Gómez', attendeeIds: null };
  const ids = resolveEventPeopleIds({
    ownerNames: ['Ana Pérez'], attendeeNames: ['Carlos Gómez'], members: directory, directoryLoaded: true, editing: legacy,
  });
  assert.deepEqual(ids, { ownerId: '12', attendeeIds: ['external:abc'] });
});

test('directory not loaded: ids stay undefined', () => {
  assert.deepEqual(
    resolveEventPeopleIds({ ownerNames: ['Ana Pérez'], attendeeNames: ['Carlos Gómez'], members: [], directoryLoaded: false, editing: null }),
    { ownerId: undefined, attendeeIds: undefined },
  );
});

test('permissions: create without edit shows the new-event flow but opens existing events read-only', () => {
  assert.deepEqual(getEventModalAccess({ canCreate: true, canEdit: false, isEditing: false }),
    { readOnly: false, canSubmit: true, canDelete: false });
  assert.deepEqual(getEventModalAccess({ canCreate: true, canEdit: false, isEditing: true }),
    { readOnly: true, canSubmit: false, canDelete: false });
  assert.deepEqual(getEventModalAccess({ canCreate: false, canEdit: true, isEditing: true }),
    { readOnly: false, canSubmit: true, canDelete: true });
  assert.deepEqual(getEventModalAccess({ canCreate: false, canEdit: false, isEditing: false }),
    { readOnly: true, canSubmit: false, canDelete: false });
});

import { resolveZoneNotice } from '../src/modules/calendar/utils/eventForm';

const zoneBase = {
  isEditing: true, eventTime: '10:00', eventTimezone: undefined as string | undefined, canSubmit: true,
  hasViewerZone: true, zoneConfirmed: false, touched: false, formHasTime: true,
};

test('zone notice: new event or event with zone shows only the zone line', () => {
  assert.deepEqual(resolveZoneNotice({ ...zoneBase, isEditing: false, eventTime: undefined }), { note: null, showZoneLine: true });
  assert.deepEqual(resolveZoneNotice({ ...zoneBase, eventTimezone: 'America/Bogota' }), { note: null, showZoneLine: true });
});

test('zone notice: event without zone, untouched, asks for confirmation and hides the zone line', () => {
  assert.deepEqual(resolveZoneNotice(zoneBase), { note: 'confirm', showZoneLine: false });
});

test('zone notice: confirmed or touched event without zone will be saved in the editor zone', () => {
  assert.deepEqual(resolveZoneNotice({ ...zoneBase, zoneConfirmed: true }), { note: 'will-save', showZoneLine: true });
  assert.deepEqual(resolveZoneNotice({ ...zoneBase, touched: true }), { note: 'will-save', showZoneLine: true });
  assert.deepEqual(resolveZoneNotice({ ...zoneBase, touched: true, formHasTime: false }), { note: null, showZoneLine: false });
});

test('zone notice: read-only and no browser zone get the informative notice without the zone line', () => {
  assert.deepEqual(resolveZoneNotice({ ...zoneBase, canSubmit: false }), { note: 'info', showZoneLine: false });
  assert.deepEqual(resolveZoneNotice({ ...zoneBase, hasViewerZone: false }), { note: 'info', showZoneLine: false });
});

test('zone notice: event without time has no notice', () => {
  assert.deepEqual(resolveZoneNotice({ ...zoneBase, eventTime: undefined }), { note: null, showZoneLine: true });
  assert.deepEqual(resolveZoneNotice({ ...zoneBase, eventTime: undefined, hasViewerZone: false }), { note: null, showZoneLine: false });
});
