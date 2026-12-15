import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  clampMeetingDrawerWidth,
  MEETING_DRAWER_DEFAULT_WIDTH,
  MEETING_DRAWER_MAX_WIDTH,
  MEETING_DRAWER_MIN_WIDTH,
  MEETING_DRAWER_WIDTH_STORAGE_KEY,
  readStoredMeetingDrawerWidth,
  storeMeetingDrawerWidth,
} from '../src/components/about/meetingDrawerWidth';

test('the drawer range is 400-860 with a 520 default and the documented storage key', () => {
  assert.equal(MEETING_DRAWER_DEFAULT_WIDTH, 520);
  assert.equal(MEETING_DRAWER_MIN_WIDTH, 400);
  assert.equal(MEETING_DRAWER_MAX_WIDTH, 860);
  assert.equal(MEETING_DRAWER_WIDTH_STORAGE_KEY, 'qa-tracker:about-meetings-drawer-width');
});

test('clampMeetingDrawerWidth keeps valid widths and bounds out-of-range ones', () => {
  assert.equal(clampMeetingDrawerWidth(500), 500);
  assert.equal(clampMeetingDrawerWidth(400), 400);
  assert.equal(clampMeetingDrawerWidth(860), 860);
  assert.equal(clampMeetingDrawerWidth(100), 400);
  assert.equal(clampMeetingDrawerWidth(0), 400);
  assert.equal(clampMeetingDrawerWidth(-50), 400);
  assert.equal(clampMeetingDrawerWidth(5000), 860);
  assert.equal(clampMeetingDrawerWidth('600'), 600);
  assert.equal(clampMeetingDrawerWidth(480.6), 481);
});

test('clampMeetingDrawerWidth falls back to the default for invalid values', () => {
  for (const value of [undefined, null, '', '   ', 'abc', NaN, Infinity, -Infinity, {}, []]) {
    assert.equal(clampMeetingDrawerWidth(value), MEETING_DRAWER_DEFAULT_WIDTH);
  }
});

test('readStoredMeetingDrawerWidth tolerates missing, invalid and throwing storage', () => {
  assert.equal(readStoredMeetingDrawerWidth(null), MEETING_DRAWER_DEFAULT_WIDTH);
  assert.equal(readStoredMeetingDrawerWidth({ getItem: () => null }), MEETING_DRAWER_DEFAULT_WIDTH);
  assert.equal(readStoredMeetingDrawerWidth({ getItem: () => 'basura' }), MEETING_DRAWER_DEFAULT_WIDTH);
  assert.equal(readStoredMeetingDrawerWidth({ getItem: () => '99999' }), MEETING_DRAWER_MAX_WIDTH);
  assert.equal(readStoredMeetingDrawerWidth({ getItem: () => '520' }), 520);
  assert.equal(
    readStoredMeetingDrawerWidth({
      getItem: () => {
        throw new Error('blocked');
      },
    }),
    MEETING_DRAWER_DEFAULT_WIDTH,
  );
});

test('storeMeetingDrawerWidth writes the clamped value under the key and ignores storage errors', () => {
  const written: Record<string, string> = {};
  storeMeetingDrawerWidth(9000, { setItem: (key, value) => void (written[key] = value) });
  assert.deepEqual(written, { [MEETING_DRAWER_WIDTH_STORAGE_KEY]: '860' });
  assert.doesNotThrow(() =>
    storeMeetingDrawerWidth(500, {
      setItem: () => {
        throw new Error('quota');
      },
    }),
  );
  assert.doesNotThrow(() => storeMeetingDrawerWidth(500, null));
});
