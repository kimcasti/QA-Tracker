import RichTextContent from '../../../../components/RichTextContent';
import { stripHtmlToText } from '../../../../utils/evidenceRichText';

/**
 * Contenido de un caso (precondiciones, pasos, notas…). Se pinta con `RichTextContent`, el componente único
 * que normaliza y sanea el HTML enriquecido, con la clase `qa-rich-text-content` de la página pública.
 */
export function hasUatRichContent(value?: string | null): boolean {
  return Boolean(value && (stripHtmlToText(value) || /<img\b/i.test(value)));
}

export default function UatRichText({ value }: { value?: string | null }) {
  if (!hasUatRichContent(value)) return null;
  return <RichTextContent value={value} className="qa-rich-text-content break-words text-sm text-qa-text" />;
}
