import { tr } from '../../i18n/format';

/** Si el título ya trae su ordinal ("1. ", "2) ", "12. ") se respeta tal cual; si no, se antepone "N. " con N = step + 1. */
export function formatWireframeScreenTitle(step: number, title: string): string {
  const trimmed = title.trim();
  if (/^\d{1,3}[.)]\s+/.test(trimmed)) return trimmed;
  return `${step + 1}. ${trimmed}`.trimEnd();
}

// Presentation only: never rewrite the saved brief or historical artifact.
export function compactFlowSummary(value?: string): string | undefined {
  if (!value?.trim()) return undefined;
  if (/```|[│┌└├┬┼─▼]|^\s*\[Escena\b/im.test(value)) {
    return tr('project.about.wireframes.flow_fallback');
  }
  const text = value.replace(/^\s{0,3}#{1,6}\s+/gm, '').replace(/\*\*|__|`/g, '').replace(/\s+/g, ' ').trim();
  if (text.length <= 360) return text;
  const start = text.slice(0, 357);
  const sentenceEnd = Math.max(start.lastIndexOf('. '), start.lastIndexOf('! '), start.lastIndexOf('? '));
  if (sentenceEnd >= 80) return start.slice(0, sentenceEnd + 1);
  const wordEnd = start.lastIndexOf(' ');
  return start.slice(0, wordEnd > 0 ? wordEnd : start.length) + '…';
}
