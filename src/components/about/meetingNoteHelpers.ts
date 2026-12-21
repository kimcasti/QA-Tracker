import dayjs from 'dayjs';
import { datePattern, tr } from '../../i18n/format';
import { normalizeEvidenceHtml, stripHtmlToText } from '../../utils/evidenceRichText';

export function formatMeetingNoteDate(value?: string) {
  if (!value) return tr('project.about.meeting.no_date');
  const parsed = dayjs(value);
  return parsed.isValid() ? parsed.format(datePattern('medium')) : value;
}

export function getDefaultMeetingNoteTitle(date?: string) {
  return tr('project.about.meeting.default_title', { date: formatMeetingNoteDate(date) });
}

const LEGACY_DEFAULT_TITLE = /^Minuta del (\d{4}-\d{2}-\d{2})$/;

// Los títulos antiguos se guardaron con la fecha cruda («Minuta del 2026-12-11»); se muestran
// formateados solo si coinciden exactamente con ese patrón. Los demás títulos no se tocan.
export function getMeetingNoteDisplayTitle(note: { title?: string; date?: string }) {
  const title = String(note.title || '').trim();
  if (!title) return getDefaultMeetingNoteTitle(note.date);
  const legacy = title.match(LEGACY_DEFAULT_TITLE);
  if (legacy && dayjs(legacy[1]).isValid()) return getDefaultMeetingNoteTitle(legacy[1]);
  return title;
}

export function getMeetingParticipantCountLabel(value?: string) {
  const count = String(value || '')
    .split(',')
    .map(item => item.trim())
    .filter(Boolean).length;

  if (count === 0) return tr('project.about.meeting.no_participants');
  return tr('project.about.meeting.participants_count', { count });
}

export function getMeetingPreview(value?: string) {
  const compact = stripHtmlToText(normalizeEvidenceHtml(value))
    .replace(/\s+/g, ' ')
    .trim();
  return compact || tr('project.about.meeting.no_notes');
}
