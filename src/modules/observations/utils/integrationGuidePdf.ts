/** Personalización en el navegador de la guía PDF (página de datos de conexión). Sin React. */

export interface GuideFieldRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Posiciones en puntos PDF con origen arriba-izquierda (generadas por scripts/build-integration-guide.mjs). */
export interface GuideLayout {
  page: number;
  fields: Record<'project' | 'appName' | 'qaUrl' | 'apiUrl' | 'key' | 'scriptTag' | 'generatedAt', GuideFieldRect>;
}

export interface GuideValues {
  project: string;
  appName: string;
  qaUrl: string;
  apiUrl: string;
  key: string;
  scriptTagLines: string[];
  generatedAt: Date;
}

/** Caracteres de WinAnsi (Windows-1252) fuera de Latin-1 que la fuente estándar sí codifica. */
const WIN_ANSI_EXTRA = new Set('€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ');

function isWinAnsi(char: string) {
  const code = char.codePointAt(0)!;
  if (code >= 0x20 && code <= 0x7e) return true;
  if (code >= 0xa0 && code <= 0xff) return true;
  return WIN_ANSI_EXTRA.has(char);
}

/** Quita saltos de línea y controles y sustituye por `?` lo que la fuente estándar no puede codificar. */
export function toPdfSafeText(text: string): string {
  let out = '';
  for (const char of String(text ?? '')) {
    const code = char.codePointAt(0)!;
    if (code < 0x20 || (code >= 0x7f && code < 0xa0)) continue;
    out += isWinAnsi(char) ? char : '?';
  }
  return out;
}

/** Slug para nombres de archivo: sin tildes, min\u00fasculas, guiones, m\u00e1x. 60 caracteres. Puede devolver ''. */
export function slugifyFileName(text?: string): string {
  return (text ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '');
}

export function guideFileName(projectName?: string): string {
  return `Guia-integracion-widget-${slugifyFileName(projectName) || 'QA-Tracker'}.pdf`;
}

/** La guía solo existe en español: este texto no se traduce. */
const GENERATED_AT_TEXT = (date: string) => `Página generada el ${date} desde QA Tracker con los datos de este proyecto.`;

function formatDate(date: Date) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
}

function hex(color: string) {
  return [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16) / 255) as [number, number, number];
}

interface Measurer {
  widthOfTextAtSize(text: string, size: number): number;
}

/** Reduce el tamaño hasta `min`; si no cabe, trunca con `…`. */
function fitText(font: Measurer, text: string, size: number, min: number, maxWidth: number) {
  let current = size;
  while (current > min && font.widthOfTextAtSize(text, current) > maxWidth) current = Math.max(min, current - 0.5);
  if (font.widthOfTextAtSize(text, current) <= maxWidth) return { text, size: current };
  let chars = Array.from(text);
  while (chars.length > 0 && font.widthOfTextAtSize(`${chars.join('')}…`, current) > maxWidth) chars = chars.slice(0, -1);
  return { text: `${chars.join('')}…`, size: current };
}

export async function personalizeGuide(
  baseBytes: ArrayBuffer | Uint8Array,
  layout: GuideLayout,
  values: GuideValues,
): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
  const pdf = await PDFDocument.load(baseBytes);
  const page = pdf.getPage(layout.page);
  const pageHeight = page.getHeight();
  const courier = await pdf.embedFont(StandardFonts.Courier);
  const helvetica = await pdf.embedFont(StandardFonts.Helvetica);
  const ink = rgb(...hex('#1B2733'));
  const muted = rgb(...hex('#5B6B7A'));

  const singleLine: Array<'project' | 'appName' | 'qaUrl' | 'apiUrl' | 'key'> = ['project', 'appName', 'qaUrl', 'apiUrl', 'key'];
  for (const name of singleLine) {
    const box = layout.fields[name];
    const raw = toPdfSafeText(values[name]).trim();
    const fitted = fitText(courier, raw || '—', 9, 6, box.width - 14);
    const height = courier.heightAtSize(fitted.size, { descender: false });
    const baseline = pageHeight - box.y - box.height / 2 - height / 2;
    page.drawText(fitted.text, { x: box.x + 7, y: baseline, size: fitted.size, font: courier, color: ink });
  }

  const tag = layout.fields.scriptTag;
  const lines = values.scriptTagLines.map(toPdfSafeText);
  const maxWidth = tag.width - 16;
  let size = 8.5;
  const widest = () => Math.max(0, ...lines.map(l => courier.widthOfTextAtSize(l, size)));
  while (size > 5.5 && widest() > maxWidth) size = Math.max(5.5, size - 0.5);
  const drawn = lines.map(l => fitText(courier, l, size, size, maxWidth).text);
  const lineHeight = size * 1.5;
  drawn.forEach((line, i) => {
    const top = tag.y + 9 + i * lineHeight;
    page.drawText(line, { x: tag.x + 8, y: pageHeight - top - size, size, font: courier, color: ink });
  });

  const stamp = layout.fields.generatedAt;
  const stampText = toPdfSafeText(GENERATED_AT_TEXT(formatDate(values.generatedAt)));
  const stampHeight = helvetica.heightAtSize(8, { descender: false });
  page.drawText(stampText, {
    x: stamp.x,
    y: pageHeight - stamp.y - stamp.height / 2 - stampHeight / 2,
    size: 8,
    font: helvetica,
    color: muted,
  });

  return pdf.save();
}
