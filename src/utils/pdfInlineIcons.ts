import { normalizePdfEvidenceBody, PDF_SUPPORTED_CHARACTER } from './pdfEvidenceText';

/** Font families tried, in order, to draw characters Helvetica cannot. */
const ICON_FONTS = '"Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
const ICON_FONT_PX = 96;
const ICON_PAD_PX = 4;
/** Canvas box, in em: baseline sits 0.95 em below its top; the box is 1.25 em high. */
export const ICON_BASELINE_EM = 0.95;
export const ICON_HEIGHT_EM = 1.25;

export interface PdfIcon {
  data: string;
  alias: string;
  /** Advance of the glyph and total image width, in em. */
  advanceEm: number;
  imageWidthEm: number;
  padEm: number;
}

export function splitGraphemes(text: string): string[] {
  const Segmenter = (Intl as unknown as { Segmenter?: new (locale?: string, options?: { granularity: 'grapheme' }) => { segment(input: string): Iterable<{ segment: string }> } }).Segmenter;
  if (Segmenter) return Array.from(new Segmenter(undefined, { granularity: 'grapheme' }).segment(text), item => item.segment);
  return Array.from(text);
}

/** A grapheme is drawable with the built-in font when every code point is WinAnsi. */
export function isPdfSupportedGrapheme(grapheme: string) {
  const base = grapheme.replace(/[\ufe0e\ufe0f]/g, '');
  return base.length > 0 && Array.from(base).every(character => PDF_SUPPORTED_CHARACTER.test(character));
}

export function hasUnsupportedGraphemes(text: string) {
  // Fast path: pure WinAnsi text needs no segmentation.
  if (Array.from(text).every(character => PDF_SUPPORTED_CHARACTER.test(character))) return false;
  return splitGraphemes(text).some(grapheme => !isPdfSupportedGrapheme(grapheme));
}

/** Colour emoji keep their own colours; plain symbols (✓, ★) follow the text colour. */
export function isColourEmoji(grapheme: string) {
  return /\p{Emoji_Presentation}|\ufe0f|\p{Regional_Indicator}/u.test(grapheme);
}

/** Text shown when an icon cannot be drawn: same as the plain-text export. */
export function iconFallbackText(grapheme: string) {
  return normalizePdfEvidenceBody(grapheme) || '?';
}

const cache = new Map<string, PdfIcon>();
export const clearPdfIconCache = () => cache.clear();

/** Draws one grapheme to a PNG. Returns null without a canvas or on any failure. */
export function renderPdfIcon(grapheme: string, color: [number, number, number]): PdfIcon | null {
  const colour = isColourEmoji(grapheme);
  const key = `${grapheme}|${colour ? '' : color.join(',')}`;
  const cached = cache.get(key);
  if (cached) return cached;
  let icon: PdfIcon | null = null;
  try {
    if (typeof document === 'undefined' || typeof document.createElement !== 'function') throw new Error('no canvas');
    const canvas = document.createElement('canvas');
    const font = `${ICON_FONT_PX}px ${ICON_FONTS}`;
    const probe = canvas.getContext('2d');
    if (!probe) throw new Error('no context');
    probe.font = font;
    const advance = probe.measureText(grapheme).width;
    if (!Number.isFinite(advance) || advance <= 0) throw new Error('no width');
    canvas.width = Math.ceil(advance) + ICON_PAD_PX * 2;
    canvas.height = Math.ceil(ICON_HEIGHT_EM * ICON_FONT_PX);
    const context = canvas.getContext('2d');
    if (!context) throw new Error('no context');
    context.font = font;
    context.textBaseline = 'alphabetic';
    context.fillStyle = `rgb(${color.join(',')})`;
    context.fillText(grapheme, ICON_PAD_PX, Math.round(ICON_BASELINE_EM * ICON_FONT_PX));
    const data = canvas.toDataURL('image/png');
    if (!data.startsWith('data:image/png;base64,')) throw new Error('bad png');
    const codes = Array.from(grapheme, character => character.codePointAt(0)!.toString(16)).join('-');
    icon = {
      data, alias: `pdf-icon-${codes}${colour ? '' : `-${color.join('_')}`}`,
      advanceEm: advance / ICON_FONT_PX, imageWidthEm: canvas.width / ICON_FONT_PX, padEm: ICON_PAD_PX / ICON_FONT_PX,
    };
  } catch { icon = null; }
  if (icon) cache.set(key, icon);
  return icon;
}
