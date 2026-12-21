import test from 'node:test';
import assert from 'node:assert/strict';
import './support/spanishI18n';
import {
  formatTimeZoneLabel,
  localizeEvent,
  zonedWallTimeToUtc,
} from '../src/modules/calendar/utils/eventTime';
import { formatTimeLabel, formatTimeRangeLabel } from '../src/modules/calendar/utils/dateFormats';

const BOGOTA = 'America/Bogota';
const SAN_JUAN = 'America/Puerto_Rico';

test('Bogotá 10:00 is 11:00 in San Juan (UTC-5 vs UTC-4) with start and end instants', () => {
  const local = localizeEvent({ date: '2026-03-10', time: '10:00', endTime: '11:30', timezone: BOGOTA }, SAN_JUAN);
  assert.equal(local.date, '2026-03-10');
  assert.equal(local.time, '11:00');
  assert.equal(local.endTime, '12:30');
  assert.equal(local.converted, true);
  assert.equal(local.timezoneUnconfirmed, false);
  assert.equal(local.start?.toISOString(), '2026-03-10T15:00:00.000Z');
  assert.equal(local.end?.toISOString(), '2026-03-10T16:30:00.000Z');
  assert.deepEqual(local.original, { date: '2026-03-10', time: '10:00', endTime: '11:30', timezone: BOGOTA });
});

test('23:30 in Bogotá lands on the next day in San Juan', () => {
  const local = localizeEvent({ date: '2026-03-10', time: '23:30', timezone: BOGOTA }, SAN_JUAN);
  assert.equal(local.date, '2026-03-11');
  assert.equal(local.time, '00:30');
  assert.equal(local.endTime, undefined);
  assert.equal(local.converted, true);
});

test('an event that crosses midnight once converted keeps a coherent local end', () => {
  const local = localizeEvent({ date: '2026-03-10', time: '22:30', endTime: '23:30', timezone: BOGOTA }, SAN_JUAN);
  assert.equal(local.time, '23:30');
  assert.equal(local.endTime, '00:30');
  assert.equal(local.start && local.end && local.end > local.start, true);
});

test('same zone as the viewer is not a conversion', () => {
  const local = localizeEvent({ date: '2026-03-10', time: '10:00', timezone: BOGOTA }, BOGOTA);
  assert.equal(local.converted, false);
  assert.equal(local.time, '10:00');
});

test('Lima and Bogotá share UTC-5, Caracas and San Juan share UTC-4', () => {
  assert.equal(localizeEvent({ date: '2026-03-10', time: '10:00', timezone: 'America/Lima' }, BOGOTA).converted, false);
  assert.equal(localizeEvent({ date: '2026-03-10', time: '10:00', timezone: 'America/Caracas' }, SAN_JUAN).converted, false);
  assert.equal(localizeEvent({ date: '2026-03-10', time: '10:00', timezone: 'America/Caracas' }, 'America/Lima').time, '09:00');
});

test('an event without time keeps its date and is never converted', () => {
  const local = localizeEvent({ date: '2026-03-10', timezone: BOGOTA }, SAN_JUAN);
  assert.equal(local.date, '2026-03-10');
  assert.equal(local.time, undefined);
  assert.equal(local.converted, false);
  assert.equal(local.timezoneUnconfirmed, false);
  assert.equal(local.start, undefined);
});

test('a time without zone is shown as is and flagged as unconfirmed', () => {
  const local = localizeEvent({ date: '2026-03-10', time: '23:30', endTime: '23:45' }, SAN_JUAN);
  assert.equal(local.date, '2026-03-10');
  assert.equal(local.time, '23:30');
  assert.equal(local.endTime, '23:45');
  assert.equal(local.converted, false);
  assert.equal(local.timezoneUnconfirmed, true);
  assert.equal(local.start, undefined);
});

test('without a viewer zone nothing is converted', () => {
  const local = localizeEvent({ date: '2026-03-10', time: '23:30', timezone: BOGOTA }, undefined);
  assert.equal(local.time, '23:30');
  assert.equal(local.converted, false);
  assert.equal(local.start?.toISOString(), '2026-03-11T04:30:00.000Z');
});

test('wall time to UTC resolves daylight saving gaps', () => {
  assert.equal(zonedWallTimeToUtc('2026-03-08', '02:30', 'America/New_York')?.toISOString(), '2026-03-08T07:30:00.000Z');
  assert.equal(zonedWallTimeToUtc('2026-02-30', '10:00', BOGOTA), null);
});

test('zone labels are readable Spanish', () => {
  const at = new Date('2026-03-10T12:00:00Z');
  assert.equal(formatTimeZoneLabel('America/Bogota', at), 'hora de Colombia (UTC-5)');
  assert.equal(formatTimeZoneLabel('America/Lima', at), 'hora de Perú (UTC-5)');
  assert.equal(formatTimeZoneLabel('America/Caracas', at), 'hora de Venezuela (UTC-4)');
  assert.equal(formatTimeZoneLabel('America/Puerto_Rico', at), 'hora de Puerto Rico (UTC-4)');
  assert.equal(formatTimeZoneLabel('Asia/Kolkata', at), 'hora de Kolkata (UTC+5:30)');
});

test('time labels use 12-hour format', () => {
  assert.equal(formatTimeLabel('10:30'), '10:30\u00a0AM');
  assert.equal(formatTimeLabel('00:05'), '12:05\u00a0AM');
  assert.equal(formatTimeLabel('12:00'), '12:00\u00a0PM');
  assert.equal(formatTimeLabel('23:30'), '11:30\u00a0PM');
  assert.equal(formatTimeRangeLabel('10:30', '11:30'), '10:30\u00a0AM – 11:30\u00a0AM');
  assert.equal(formatTimeRangeLabel(undefined, '11:30'), '');
});
