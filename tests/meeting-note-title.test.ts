import './support/spanishI18n';
import test from 'node:test';
import assert from 'node:assert/strict';
import dayjs from 'dayjs';
import {
  formatMeetingNoteDate,
  getDefaultMeetingNoteTitle,
  getMeetingNoteDisplayTitle,
} from '../src/components/about/meetingNoteHelpers';

test('el título por defecto usa la fecha formateada, no la cruda', () => {
  assert.equal(getDefaultMeetingNoteTitle('2026-12-11'), `Minuta del ${dayjs('2026-12-11').format('DD MMM YYYY')}`);
  assert.ok(!getDefaultMeetingNoteTitle('2026-12-11').includes('2026-12-11'));
});

test('un título antiguo con la fecha cruda se muestra formateado', () => {
  assert.equal(
    getMeetingNoteDisplayTitle({ title: 'Minuta del 2026-12-11', date: '2026-12-11' }),
    `Minuta del ${formatMeetingNoteDate('2026-12-11')}`,
  );
});

test('solo se reescribe el patrón exacto: otros títulos se respetan', () => {
  for (const title of [
    'Minuta del 2026-12-11 con el cliente',
    'Revisión del 2026-12-11',
    'Minuta del 11 dic 2026',
    'minuta del 2026-12-11',
  ]) {
    assert.equal(getMeetingNoteDisplayTitle({ title, date: '2026-12-11' }), title);
  }
});

test('sin título se muestra el título por defecto con la fecha de la nota', () => {
  assert.equal(getMeetingNoteDisplayTitle({ title: '', date: '2026-12-11' }), getDefaultMeetingNoteTitle('2026-12-11'));
});
