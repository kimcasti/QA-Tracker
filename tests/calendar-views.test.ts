import test from 'node:test';
import assert from 'node:assert/strict';
import './support/spanishI18n';
import dayjs from 'dayjs';
import {
  calendarModeToParam,
  filterEntriesByRange,
  formatPeriodLabel,
  getNavLabels,
  getPeriodRange,
  getWeekDays,
  getWeekRange,
  parseCalendarMode,
  shiftPeriod,
} from '../src/modules/calendar/utils/calendarViews';
import {
  ASSUMED_VISUAL_MINUTES,
  MIN_VISUAL_MINUTES,
  getDaySegments,
  getTimedSegments,
  filterEntriesTouchingRange,
  getUntimedEntries,
  initialScrollMinutes,
  layoutSegments,
  minutesFromClick,
  roundClickMinutes,
} from '../src/modules/calendar/utils/timeGrid';
import { formatDayHeading, groupEntriesByDay, groupEntriesForDays, splitPastGroups } from '../src/modules/calendar/utils/agenda';
import { buildCalendarEntries } from '../src/modules/calendar/utils/calendarEntries';
import { buildEventAriaLabel } from '../src/modules/calendar/utils/eventLabels';
import type { TestPlan } from '../src/types';

const BOGOTA = 'America/Bogota';
const plan = (id: string, extra: Partial<TestPlan> = {}): TestPlan => ({
  id, projectId: 'P1', eventType: 'Demo' as any, title: `Evento ${id}`, description: '', date: '2026-12-22', ...extra,
});
const timed = (id: string, time: string, endTime?: string, extra: Partial<TestPlan> = {}) =>
  plan(id, { time, endTime, timezone: BOGOTA, ...extra });
const entries = (plans: TestPlan[], viewerZone: string | undefined = BOGOTA) => buildCalendarEntries(plans, viewerZone);
const keys = (days: dayjs.Dayjs[]) => days.map(day => day.format('YYYY-MM-DD'));

test('week runs Monday to Sunday and crosses month and year', () => {
  const midweek = getWeekRange(dayjs('2026-12-22'));
  assert.equal(midweek.start.format('YYYY-MM-DD'), '2026-12-21');
  assert.equal(midweek.end.format('YYYY-MM-DD'), '2026-12-27');
  assert.equal(getWeekRange(dayjs('2026-12-27')).start.format('YYYY-MM-DD'), '2026-12-21');
  assert.equal(getWeekRange(dayjs('2026-12-21')).start.format('YYYY-MM-DD'), '2026-12-21');
  assert.deepEqual(keys(getWeekDays(dayjs('2026-12-31'))), [
    '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03',
  ]);
  assert.deepEqual(getPeriodRange(dayjs('2026-03-04'), 'week'), { from: '2026-03-02', to: '2026-03-08' });
  assert.deepEqual(getPeriodRange(dayjs('2026-03-01'), 'week'), { from: '2026-02-23', to: '2026-03-01' });
});

test('week does not depend on the dayjs locale', () => {
  const before = dayjs.locale();
  try {
    dayjs.locale('en');
    assert.equal(getWeekRange(dayjs('2026-12-23')).start.format('YYYY-MM-DD'), '2026-12-21');
  } finally {
    dayjs.locale(before);
  }
});

test('period ranges per view', () => {
  assert.deepEqual(getPeriodRange(dayjs('2026-02-10'), 'month'), { from: '2026-02-01', to: '2026-02-28' });
  assert.deepEqual(getPeriodRange(dayjs('2026-02-10'), 'agenda'), { from: '2026-02-01', to: '2026-02-28' });
  assert.deepEqual(getPeriodRange(dayjs('2026-02-10'), 'day'), { from: '2026-02-10', to: '2026-02-10' });
  assert.deepEqual(getPeriodRange(dayjs('2026-02-10'), 'year'), { from: '2026-01-01', to: '2026-12-31' });
});

test('week period events include days of the neighbouring month and year', () => {
  const list = entries([plan('a', { date: '2026-12-31' }), plan('b', { date: '2027-01-02' }), plan('c', { date: '2027-01-04' })]);
  const week = filterEntriesByRange(list, getPeriodRange(dayjs('2026-12-30'), 'week'));
  assert.deepEqual(week.map(entry => entry.plan.id), ['a', 'b']);
});

test('modo parameter: known values, absent and unknown fall back to month', () => {
  assert.equal(parseCalendarMode('semana'), 'week');
  assert.equal(parseCalendarMode('dia'), 'day');
  assert.equal(parseCalendarMode('agenda'), 'agenda');
  assert.equal(parseCalendarMode('anio'), 'year');
  assert.equal(parseCalendarMode(null), 'month');
  assert.equal(parseCalendarMode(undefined), 'month');
  assert.equal(parseCalendarMode(''), 'month');
  assert.equal(parseCalendarMode('mes'), 'month');
  assert.equal(parseCalendarMode('toString'), 'month');
  assert.equal(parseCalendarMode('__proto__'), 'month');
  assert.equal(calendarModeToParam('month'), null);
  assert.equal(calendarModeToParam('week'), 'semana');
  (['week', 'day', 'agenda', 'year'] as const).forEach(mode =>
    assert.equal(parseCalendarMode(calendarModeToParam(mode)), mode),
  );
});

test('previous and next per view', () => {
  const d = dayjs('2026-01-31');
  assert.equal(shiftPeriod(d, 'month', 1).format('YYYY-MM-DD'), '2026-02-28');
  assert.equal(shiftPeriod(d, 'agenda', 1).format('YYYY-MM-DD'), '2026-02-28');
  assert.equal(shiftPeriod(dayjs('2026-03-31'), 'month', -1).format('YYYY-MM-DD'), '2026-02-28');
  assert.equal(shiftPeriod(d, 'week', 1).format('YYYY-MM-DD'), '2026-02-07');
  assert.equal(shiftPeriod(d, 'week', -1).format('YYYY-MM-DD'), '2026-01-24');
  assert.equal(shiftPeriod(d, 'day', 1).format('YYYY-MM-DD'), '2026-02-01');
  assert.equal(shiftPeriod(dayjs('2026-01-01'), 'day', -1).format('YYYY-MM-DD'), '2025-12-31');
  assert.equal(shiftPeriod(d, 'year', 1).format('YYYY-MM-DD'), '2027-01-31');
  assert.equal(shiftPeriod(dayjs('2024-02-29'), 'year', 1).format('YYYY-MM-DD'), '2025-02-28');
  assert.equal(getNavLabels('week').previous, 'Semana anterior');
  assert.equal(getNavLabels('day').next, 'Día siguiente');
});

test('period labels', () => {
  assert.equal(formatPeriodLabel(dayjs('2026-12-10'), 'month'), 'Diciembre de 2026');
  assert.equal(formatPeriodLabel(dayjs('2026-12-22'), 'week'), '21 – 27 dic 2026');
  assert.equal(formatPeriodLabel(dayjs('2026-12-01'), 'week'), '30 nov – 6 dic 2026');
  assert.equal(formatPeriodLabel(dayjs('2026-12-31'), 'week'), '28 dic 2026 – 3 ene 2027');
  assert.equal(formatPeriodLabel(dayjs('2026-12-22'), 'day'), 'Martes 22 de diciembre');
  assert.equal(formatPeriodLabel(dayjs('2026-12-22'), 'year'), '2026');
});

const layout = (plans: TestPlan[], date = '2026-12-22') =>
  layoutSegments(getDaySegments(entries(plans), date)).map(item => ({
    id: item.entry.plan.id, column: item.column, columns: item.columns,
  }));

test('columns: no overlap keeps one full-width column each', () => {
  assert.deepEqual(layout([timed('a', '09:00', '10:00'), timed('b', '10:00', '11:00')]), [
    { id: 'a', column: 0, columns: 1 },
    { id: 'b', column: 0, columns: 1 },
  ]);
});

test('columns: two overlapping events go side by side', () => {
  assert.deepEqual(layout([timed('a', '09:00', '10:30'), timed('b', '10:00', '11:00')]), [
    { id: 'a', column: 0, columns: 2 },
    { id: 'b', column: 1, columns: 2 },
  ]);
});

test('columns: three chained events share the column count and reuse a freed column', () => {
  assert.deepEqual(layout([timed('a', '09:00', '10:00'), timed('b', '09:30', '10:30'), timed('c', '10:00', '11:00')]), [
    { id: 'a', column: 0, columns: 2 },
    { id: 'b', column: 1, columns: 2 },
    { id: 'c', column: 0, columns: 2 },
  ]);
  assert.deepEqual(layout([timed('a', '09:00', '12:00'), timed('b', '09:30', '10:30'), timed('c', '10:00', '11:00')]).map(i => i.columns), [3, 3, 3]);
});

test('columns: the 30 minute visual minimum counts to decide the split', () => {
  // a dura 10 min pero se pinta 30: b a las 09:20 la pisa.
  const [a] = getDaySegments(entries([timed('a', '09:00', '09:10')]), '2026-12-22');
  assert.equal(a.endMinutes - a.startMinutes, MIN_VISUAL_MINUTES);
  assert.deepEqual(layout([timed('a', '09:00', '09:10'), timed('b', '09:20', '10:00')]), [
    { id: 'a', column: 0, columns: 2 },
    { id: 'b', column: 1, columns: 2 },
  ]);
  assert.deepEqual(layout([timed('a', '09:00', '09:10'), timed('b', '09:30', '10:00')]).map(i => i.columns), [1, 1]);
});

test('no end time paints one hour; the assumed duration is cut at midnight', () => {
  const [open] = getTimedSegments(entries([timed('a', '09:00')])[0]);
  assert.equal(open.endMinutes - open.startMinutes, ASSUMED_VISUAL_MINUTES);
  assert.equal(open.assumed, true);
  const [late] = getTimedSegments(entries([timed('b', '23:30')])[0]);
  assert.equal(late.endMinutes, 24 * 60);
  assert.equal(getTimedSegments(entries([timed('c', '23:30')])[0]).length, 1);
});

test('an event whose converted end falls on the next day shows on both days', () => {
  // 22:30-23:50 en Bogotá (UTC-5) = 23:30-00:50 del día siguiente en Puerto Rico (UTC-4).
  const list = entries([timed('a', '22:30', '23:50')], 'America/Puerto_Rico');
  const segments = getTimedSegments(list[0]);
  assert.equal(segments.length, 2);
  assert.equal(segments[0].continuesToNext, true);
  assert.equal(segments[0].endMinutes, 24 * 60);
  assert.equal(segments[1].continuesFromPrevious, true);
  assert.equal(segments[0].startMinutes, 23 * 60 + 30);
  assert.equal(segments[1].startMinutes, 0);
  assert.equal(segments[1].endMinutes, 50);
  assert.equal(segments[1].date, dayjs(segments[0].date).add(1, 'day').format('YYYY-MM-DD'));
  assert.equal(getDaySegments(list, segments[1].date).length, 1);
});

test('end exactly at midnight does not open a segment on the next day', () => {
  // 22:30-23:00 en Bogotá = 23:30-00:00 en Puerto Rico.
  const [segment, ...rest] = getTimedSegments(entries([timed('a', '22:30', '23:00')], 'America/Puerto_Rico')[0]);
  assert.equal(rest.length, 0);
  assert.equal(segment.endMinutes, 24 * 60);
  assert.equal(segment.continuesToNext, false);
});

test('an event without a confirmed zone stays at the written time', () => {
  const [segment] = getTimedSegments(entries([plan('a', { time: '09:00', endTime: '10:00' })], 'Asia/Tokyo')[0]);
  assert.equal(segment.startMinutes, 9 * 60);
  assert.equal(segment.endMinutes, 10 * 60);
  const ignoredEnd = getTimedSegments(entries([plan('b', { time: '09:00', endTime: '08:00' })])[0])[0];
  assert.equal(ignoredEnd.assumed, true);
  assert.equal(ignoredEnd.endMinutes - ignoredEnd.startMinutes, ASSUMED_VISUAL_MINUTES);
});

test('events without time go to the strip, not to the grid', () => {
  const list = entries([plan('a'), timed('b', '09:00', '10:00')]);
  assert.deepEqual(getUntimedEntries(list, '2026-12-22').map(entry => entry.plan.id), ['a']);
  assert.deepEqual(getDaySegments(list, '2026-12-22').map(segment => segment.entry.plan.id), ['b']);
  assert.deepEqual(getTimedSegments(list.find(entry => entry.plan.id === 'a')!), []);
});

test('click rounds down to the 30 minute slot and stays inside the day', () => {
  assert.equal(roundClickMinutes(0), 0);
  assert.equal(roundClickMinutes(29), 0);
  assert.equal(roundClickMinutes(30), 30);
  assert.equal(roundClickMinutes(14 * 60 + 44), 14 * 60 + 30);
  assert.equal(roundClickMinutes(24 * 60 - 1), 23 * 60 + 30);
  assert.equal(roundClickMinutes(-20), 0);
  // 64 px por hora: 100 px = 93,75 min -> 01:30
  assert.equal(minutesFromClick(100, 64), 90);
});

test('initial scroll: 7:00, or the hour of an earlier event', () => {
  assert.equal(initialScrollMinutes([]), 7 * 60);
  const early = getDaySegments(entries([timed('a', '05:40', '06:00')]), '2026-12-22');
  assert.equal(initialScrollMinutes(early), 5 * 60);
  const late = getDaySegments(entries([timed('a', '13:00', '14:00')]), '2026-12-22');
  assert.equal(initialScrollMinutes(late), 7 * 60);
});

test('agenda groups by local day, only days with events, in order', () => {
  const list = entries([plan('a', { date: '2026-12-24' }), plan('b', { date: '2026-12-02' }), plan('c', { date: '2026-12-24' })]);
  const groups = groupEntriesByDay(list);
  assert.deepEqual(groups.map(group => group.date), ['2026-12-02', '2026-12-24']);
  assert.deepEqual(groups[1].entries.map(entry => entry.plan.id).sort(), ['a', 'c']);
  assert.deepEqual(groupEntriesByDay([]), []);
});

test('week list keeps the seven days, empty ones included', () => {
  const list = entries([plan('a', { date: '2026-12-23' })]);
  const groups = groupEntriesForDays(getWeekDays(dayjs('2026-12-22')), list);
  assert.equal(groups.length, 7);
  assert.deepEqual(groups.map(group => group.entries.length), [0, 0, 1, 0, 0, 0, 0]);
});

test('agenda tucks past days away only in the current month', () => {
  const groups = groupEntriesByDay(entries([
    plan('a', { date: '2026-12-02' }), plan('b', { date: '2026-12-02' }), plan('c', { date: '2026-12-17' }), plan('d', { date: '2026-12-30' }),
  ]));
  const current = splitPastGroups(groups, '2026-12-17', '2026-12');
  assert.deepEqual(current.past.map(group => group.date), ['2026-12-02']);
  assert.deepEqual(current.upcoming.map(group => group.date), ['2026-12-17', '2026-12-30']);
  assert.equal(current.pastCount, 2);
  const other = splitPastGroups(groups, '2026-11-20', '2026-12');
  assert.equal(other.pastCount, 0);
  assert.equal(other.upcoming.length, 3);
  assert.equal(splitPastGroups(groups, '2027-01-05', '2026-12').past.length, 0);
});

test('day heading says Hoy only for today', () => {
  assert.equal(formatDayHeading('2026-12-22', '2026-12-22'), 'Hoy · Martes 22 de diciembre');
  assert.equal(formatDayHeading('2026-12-23', '2026-12-22'), 'Miércoles 23 de diciembre');
});

test('aria label is shared by every view and carries project, time, zone and conflict', () => {
  const project = { key: 'P1', documentId: 'd1', name: 'App Repartos', archived: false, marker: { color: 'primary', variant: 'solid' } } as any;
  const [entry] = buildCalendarEntries([timed('a', '09:00', '10:00', { title: 'Demo de rutas' })], BOGOTA, new Map([['P1', project]]));
  assert.equal(buildEventAriaLabel(entry, 'workspace'), 'App Repartos, Demo: Demo de rutas, 09:00\u00a0AM');
  assert.equal(buildEventAriaLabel(entry, 'project'), 'Demo: Demo de rutas, 09:00\u00a0AM');
  assert.match(buildEventAriaLabel(entry, 'project', 'Cruce: Luis'), /, Cruce: Luis$/);
  const [unzoned] = entries([plan('b', { time: '09:00' })]);
  assert.match(buildEventAriaLabel(unzoned, 'project'), /zona sin confirmar$/);
});

test('grid entries include the continuation of an event that started the previous day', () => {
  // 31-dic 23:30 a 1-ene 00:30 en Bogotá, visto en Bogotá.
  const list = entries([
    timed('night', '23:30', '23:59', { date: '2026-12-31' }),
    plan('later', { date: '2027-01-02' }),
  ]);
  const crossing = entries([timed('x', '22:30', '23:50', { date: '2026-12-31' })], 'America/Puerto_Rico');
  const day1 = { from: '2027-01-01', to: '2027-01-01' };
  assert.deepEqual(filterEntriesTouchingRange(crossing, day1).map(e => e.plan.id), ['x']);
  assert.deepEqual(getDaySegments(filterEntriesTouchingRange(crossing, day1), '2027-01-01').map(s => s.endMinutes), [50]);
  // Por fecha de inicio no aparece: contadores y leyenda no lo cuentan en el día 1.
  assert.deepEqual(filterEntriesByRange(crossing, day1), []);
  assert.deepEqual(filterEntriesTouchingRange(list, day1), []);
  // Evento que termina en la misma noche: no se arrastra.
  assert.deepEqual(filterEntriesTouchingRange(list, day1).length, 0);
});

test('week grid shows Sunday night continuing on Monday', () => {
  // Domingo 27-dic 22:30-23:50 Bogotá = 23:30-00:50 en Puerto Rico; el lunes 28 pertenece a la semana siguiente.
  const list = entries([timed('x', '22:30', '23:50', { date: '2026-12-27' })], 'America/Puerto_Rico');
  const nextWeek = getPeriodRange(dayjs('2026-12-28'), 'week');
  const prevWeek = getPeriodRange(dayjs('2026-12-27'), 'week');
  assert.deepEqual(filterEntriesTouchingRange(list, nextWeek).map(e => e.plan.id), ['x']);
  assert.deepEqual(filterEntriesTouchingRange(list, prevWeek).map(e => e.plan.id), ['x']);
  assert.deepEqual(filterEntriesByRange(list, nextWeek), []);
  assert.equal(getDaySegments(list, '2026-12-28').length, 1);
});
