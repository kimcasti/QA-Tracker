import { tr } from '../i18n/format';

export function confirmedBriefConclusions(text: string): string[] {
  if (text.length > 8000) throw new Error(tr('admin.wireframeBrief.tooLong'));
  const lines = [...new Set(text.split(/\r?\n/).map(line => line.trim()).filter(Boolean))];
  if (lines.length > 20) throw new Error(tr('admin.wireframeBrief.tooMany'));
  if (lines.some(line => line.length > 1000)) throw new Error(tr('admin.wireframeBrief.lineTooLong'));
  return lines;
}
