import React from 'react';

export type AiDetailBlock =
  | { type: 'heading'; level: number; content: string }
  | { type: 'paragraph'; content: string }
  | { type: 'list'; items: string[] };

type AiInlineToken = { type: 'text' | 'bold' | 'italic'; content: string };

const AI_HEADING_NORMALIZATION: Record<string, string> = {
  'resumen ejecutivo': 'Resumen ejecutivo',
  'desafios probables': 'Desaf\u00edos probables',
  'riesgos y dependencias': 'Riesgos y dependencias',
  'vacios de definicion': 'Vac\u00edos de definici\u00f3n',
  'recomendaciones de gestion': 'Recomendaciones de gesti\u00f3n',
  'sugerencias qa': 'Sugerencias QA',
  'preguntas para validar con el cliente': 'Preguntas para validar con el cliente',
};

// Línea de solo `---`, `***` o `___` (con o sin espacios): separador, no texto.
const AI_SEPARATOR_LINE = /^([-*_])(?:\s*\1){2,}$/;

// Negrita `**x**`, cursiva `*x*` y `_x_`. La cursiva exige que el marcador no toque una palabra por
// fuera (`nombre_de_variable`) ni espacios por dentro (`2 * 3`).
const AI_INLINE_PATTERN =
  /\*\*([^*\n]+)\*\*|(?<![\p{L}\p{N}_*])\*(?![\s*])([^*\n]*?[^\s*])\*(?![\p{L}\p{N}_*])|(?<![\p{L}\p{N}_])_(?![\s_])([^_\n]*?[^\s_])_(?![\p{L}\p{N}_])/gu;

function normalizeAiDetailText(value?: string) {
  return String(value || '')
    .replace(/\r/g, '')
    .trim();
}

function normalizeAiHeading(value: string) {
  const normalizedKey = value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

  return AI_HEADING_NORMALIZATION[normalizedKey] || value.trim();
}

export function parseAiDetailBlocks(value?: string): AiDetailBlock[] {
  const normalized = normalizeAiDetailText(value);
  if (!normalized) return [];

  const lines = normalized.split('\n');
  const blocks: AiDetailBlock[] = [];
  let paragraphLines: string[] = [];
  let listItems: string[] = [];

  const flushParagraph = () => {
    if (!paragraphLines.length) return;
    blocks.push({
      type: 'paragraph',
      content: paragraphLines.join(' ').replace(/\s+/g, ' ').trim(),
    });
    paragraphLines = [];
  };

  const flushList = () => {
    if (!listItems.length) return;
    blocks.push({ type: 'list', items: [...listItems] });
    listItems = [];
  };

  lines.forEach(line => {
    const trimmed = line.trim();

    if (!trimmed) {
      flushParagraph();
      flushList();
      return;
    }

    if (AI_SEPARATOR_LINE.test(trimmed)) {
      flushParagraph();
      flushList();
      return;
    }

    const headingMatch = trimmed.match(/^(#{1,6})\s+(.+)$/);
    if (headingMatch) {
      flushParagraph();
      flushList();
      blocks.push({
        type: 'heading',
        level: headingMatch[1].length,
        content: normalizeAiHeading(headingMatch[2]),
      });
      return;
    }

    const bulletMatch = trimmed.match(/^(?:[-*\u2022]|\d+\.)\s+(.+)$/);
    if (bulletMatch) {
      flushParagraph();
      listItems.push(bulletMatch[1].trim());
      return;
    }

    flushList();
    paragraphLines.push(trimmed);
  });

  flushParagraph();
  flushList();

  return blocks;
}

export function tokenizeAiInline(value: string): AiInlineToken[] {
  const tokens: AiInlineToken[] = [];
  let cursor = 0;

  for (const match of value.matchAll(AI_INLINE_PATTERN)) {
    const index = match.index ?? 0;
    if (index > cursor) tokens.push({ type: 'text', content: value.slice(cursor, index) });

    if (match[1] !== undefined) {
      tokens.push({ type: 'bold', content: match[1] });
    } else {
      tokens.push({ type: 'italic', content: match[2] ?? match[3] });
    }
    cursor = index + match[0].length;
  }

  if (cursor < value.length) tokens.push({ type: 'text', content: value.slice(cursor) });
  return tokens;
}

export function renderAiInlineContent(value: string, keyPrefix: string) {
  return tokenizeAiInline(value).map((token, index) => {
    if (token.type === 'bold') {
      return (
        <strong key={`${keyPrefix}-bold-${index}`} className="font-semibold text-slate-800">
          {token.content}
        </strong>
      );
    }

    if (token.type === 'italic') {
      return <em key={`${keyPrefix}-italic-${index}`}>{token.content}</em>;
    }

    return <React.Fragment key={`${keyPrefix}-text-${index}`}>{token.content}</React.Fragment>;
  });
}

export function stripAiInlineMarkdown(value: string) {
  return tokenizeAiInline(value)
    .map(token => token.content)
    .join('')
    .replace(/`([^`]+)`/g, '$1')
    .trim();
}
