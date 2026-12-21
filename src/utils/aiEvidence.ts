import type { JSONContent } from '@tiptap/react';
import { tr } from '../i18n/format';

// Build editor nodes instead of interpreting model output as HTML.
export function aiEvidenceParagraph(text: string): JSONContent {
  return {
    type: 'paragraph',
    content: text.trim().split(/(\*\*[^*]+\*\*|`[^`]+`)/g).filter(Boolean).map(part => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return { type: 'text', text: part.slice(2, -2), marks: [{ type: 'bold' }] };
      }
      if (part.startsWith('`') && part.endsWith('`')) {
        return { type: 'text', text: part.slice(1, -1), marks: [{ type: 'code' }] };
      }
      return { type: 'text', text: part };
    }),
  };
}

export const aiEvidenceHeading = () => tr('misc.evidence.ai_heading');

/** Un párrafo por bloque separado por línea en blanco; los saltos simples pasan a saltos de línea. */
export function aiEvidenceParagraphs(text: string): JSONContent[] {
  return text
    .replace(/\r\n?/g, '\n')
    .split(/\n{2,}/)
    .map(block => block.trim())
    .filter(Boolean)
    .map(block => {
      const lines = block.split('\n').map(line => line.trim()).filter(Boolean);
      const content = lines.flatMap((line, index): JSONContent[] => [
        ...(index > 0 ? [{ type: 'hardBreak' }] : []),
        ...(aiEvidenceParagraph(line).content ?? []),
      ]);
      return { type: 'paragraph', content };
    });
}

const isEmptyParagraph = (node: JSONContent) =>
  node.type === 'paragraph' && !(node.content?.length);

/**
 * Añade al final de las notas «Interpretación con IA» y el texto sugerido, sin tocar nada de lo
 * existente (texto, listas, tablas ni imágenes). Solo se descartan los párrafos vacíos del final,
 * para no dejar huecos antes del encabezado; si las notas están vacías no queda ninguno antes.
 */
export function appendEvidenceInterpretation(document: JSONContent, text: string): JSONContent {
  const existing = [...(document.content ?? [])];
  while (existing.length > 0 && isEmptyParagraph(existing[existing.length - 1])) existing.pop();
  const heading: JSONContent = {
    type: 'paragraph',
    content: [{ type: 'text', text: aiEvidenceHeading(), marks: [{ type: 'bold' }] }],
  };
  return { type: 'doc', content: [...existing, heading, ...aiEvidenceParagraphs(text)] };
}
