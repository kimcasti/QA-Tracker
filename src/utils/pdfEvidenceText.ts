/** Characters Helvetica/WinAnsi (jsPDF's built-in font) can draw. */
export const PDF_SUPPORTED_CHARACTER = /[\n\x20-\xff\u0152\u0153\u0160\u0161\u0178\u017d\u017e\u0192\u02c6\u02dc\u2013-\u2014\u2018-\u201a\u201c-\u201e\u2020-\u2022\u2026\u2030\u2039\u203a\u20ac]/u;

export interface PdfEvidenceTextOptions {
  /**
   * Keep emoji and symbols the built-in font cannot draw (the layout renders them
   * as inline images) instead of replacing them with a textual fallback.
   */
  keepIcons?: boolean;
}

/** Keep evidence compatible with the PDF's built-in Helvetica/WinAnsi font. */
export function normalizePdfEvidenceBody(text: string, options: PdfEvidenceTextOptions = {}) {
  const normalized = text.normalize('NFC');
  if (options.keepIcons) {
    // Joiners and variation selectors stay: they glue emoji sequences together.
    return normalized
      .replace(/[\u200b\u200c\u2060\ufeff]/g, '')
      .replace(/[^\S\n]+/g, ' ')
      .replace(/[\x00-\x09\x0b-\x1f]/g, character => `[U+${character.codePointAt(0)!.toString(16).toUpperCase()}]`)
      .trim();
  }
  return normalized
    .replace(/\u2705/g, '[Verificado]')
    .replace(/\u26a0\ufe0f?/g, '[Advertencia]')
    .replace(/\u274c/g, '[Error]')
    .replace(/[\u200b-\u200d\u2060\ufeff\ufe0e\ufe0f]/g, '')
    .replace(/[^\S\n]+/g, ' ')
    // Unsupported characters otherwise make jsPDF encode the entire line as
    // UTF-16, which the built-in font cannot render. Keep an explicit fallback.
    .replace(/[^\n\x20-\xff\u0152\u0153\u0160\u0161\u0178\u017d\u017e\u0192\u02c6\u02dc\u2013-\u2014\u2018-\u201a\u201c-\u201e\u2020-\u2022\u2026\u2030\u2039\u203a\u20ac]/gu,
      character => `[U+${character.codePointAt(0)!.toString(16).toUpperCase()}]`)
    .trim();
}
