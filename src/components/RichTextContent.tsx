import { useMemo, type ReactNode } from 'react';
import { extractFirstImageSrc, normalizeEvidenceHtml, stripHtmlToText } from '../utils/evidenceRichText';
import { sanitizeRichHtml } from '../utils/richTextSanitizer';

/**
 * Único punto donde se pinta HTML enriquecido de evidencias, bugs, casos, minutas y comentarios.
 * Siempre pasa por sanitizeRichHtml: no uses dangerouslySetInnerHTML con normalizeEvidenceHtml directamente.
 */
export default function RichTextContent({
  value,
  className,
  emptyFallback = null,
}: {
  value?: string | null;
  className?: string;
  emptyFallback?: ReactNode;
}) {
  const html = useMemo(() => sanitizeRichHtml(normalizeEvidenceHtml(value)), [value]);
  const isEmpty = useMemo(
    () => !html || (!extractFirstImageSrc(html) && !stripHtmlToText(value)),
    [html, value],
  );

  if (isEmpty) return <>{emptyFallback}</>;

  return <div className={className} dangerouslySetInnerHTML={{ __html: html }} />;
}
