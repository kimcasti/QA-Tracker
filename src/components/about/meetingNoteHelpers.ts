import dayjs from 'dayjs';
import { normalizeEvidenceHtml, stripHtmlToText } from '../../utils/evidenceRichText';

export function formatMeetingNoteDate(value?: string) {
  if (!value) return 'Sin fecha';
  const parsed = dayjs(value);
  return parsed.isValid() ? parsed.format('DD MMM YYYY') : value;
}

export function getMeetingParticipantCountLabel(value?: string) {
  const count = String(value || '')
    .split(',')
    .map(item => item.trim())
    .filter(Boolean).length;

  if (count === 0) return 'Sin participantes';
  return `${count} participante${count === 1 ? '' : 's'}`;
}

export function getMeetingPreview(value?: string) {
  const compact = stripHtmlToText(normalizeEvidenceHtml(value))
    .replace(/\s+/g, ' ')
    .trim();
  return compact || 'Sin notas registradas.';
}
