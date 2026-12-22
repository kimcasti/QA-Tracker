import createDOMPurify from 'dompurify';
import { isSafeRichImageSrc } from './richImageSrc';

export { isSafeRichImageSrc };

// Saneado único del HTML enriquecido que se pinta con dangerouslySetInnerHTML (evidencias, descripciones
// de bugs, casos de prueba, minutas, comentarios, sesiones UAT públicas). Lista blanca estricta sobre
// DOMPurify: lo que el editor tiptap produce se conserva; todo lo demás se quita.

const ALLOWED_TAGS = [
  'p', 'br', 'strong', 'b', 'em', 'i', 's', 'u', 'code', 'pre', 'blockquote',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr', 'mark', 'sub', 'sup',
  'ul', 'ol', 'li', 'a', 'img',
  'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'colgroup', 'col',
  'label', 'input', 'div', 'span',
];

// Etiquetas que se eliminan CON su contenido (las demás desconocidas se desenvuelven conservando el texto).
const FORBID_CONTENTS = [
  'script', 'style', 'iframe', 'object', 'embed', 'svg', 'math', 'template', 'noscript', 'form',
  'textarea', 'select', 'option', 'button', 'title', 'xmp', 'noembed', 'noframes', 'plaintext',
  'link', 'meta', 'base', 'frame', 'frameset', 'audio', 'video', 'source', 'track', 'picture',
  'canvas', 'dialog',
];

// Unión de atributos que DOMPurify deja pasar; la regla fina por etiqueta la aplica el hook.
const ALLOWED_ATTR = [
  'href', 'title', 'src', 'alt', 'width', 'height', 'start', 'data-type', 'data-checked',
  'type', 'checked', 'disabled', 'aria-label', 'colspan', 'rowspan', 'colwidth', 'style', 'target', 'rel',
];

const ALLOWED_ATTRS_BY_TAG: Record<string, string[]> = {
  a: ['href', 'title', 'target', 'rel'],
  img: ['src', 'alt', 'title', 'width', 'height'],
  ol: ['start'],
  ul: ['data-type'],
  li: ['data-type', 'data-checked'],
  input: ['type', 'checked', 'disabled', 'aria-label'],
  table: ['style'],
  col: ['style'],
  td: ['colspan', 'rowspan', 'colwidth', 'style'],
  th: ['colspan', 'rowspan', 'colwidth', 'style'],
};

const LINK_HREF = /^(?:https?|mailto|tel):/i;
const DIGITS_1_5 = /^\d{1,5}$/;
const DIGITS_1_3 = /^\d{1,3}$/;
const COLWIDTH = /^\d+(?:,\d+)*$/;
const CSS_SIZE = /^\d{1,5}(?:\.\d+)?(?:px|%)$/;
const TEXT_ALIGN = /^(?:left|center|right|justify)$/;

/** Texto escapado: nunca devuelve HTML crudo. */
function escapeHtmlText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Reconstruye `style` desde cero con solo width, min-width y (td/th) text-align. */
function rebuildStyle(raw: string, tag: string): string {
  const kept = new Map<string, string>();
  for (const declaration of raw.split(';')) {
    const separator = declaration.indexOf(':');
    if (separator < 0) continue;
    const property = declaration.slice(0, separator).trim().toLowerCase();
    const value = declaration.slice(separator + 1).trim();
    if ((property === 'width' || property === 'min-width') && CSS_SIZE.test(value)) {
      kept.set(property, value);
    } else if (property === 'text-align' && (tag === 'td' || tag === 'th') && TEXT_ALIGN.test(value.toLowerCase())) {
      kept.set(property, value.toLowerCase());
    }
  }
  return [...kept].map(([property, value]) => `${property}: ${value}`).join('; ');
}

let purifier: ReturnType<typeof createDOMPurify> | null = null;
let nodesToDrop: Element[] = [];

// Instancia PROPIA (no el singleton): jspdf también usa DOMPurify y sus hooks no deben mezclarse con estos.
function getPurifier() {
  if (purifier) return purifier;
  const instance = createDOMPurify(window);
  if (!instance.isSupported) return null;

  // aria-label es texto inerte, pero DOMPurify lo descarta si el valor parece un protocolo (el texto que pone
  // tiptap, «Completar tarea: …», lleva dos puntos). Se fuerza solo en el checkbox; en el resto lo quita el
  // hook siguiente.
  instance.addHook('uponSanitizeAttribute', (node, data) => {
    if (data.attrName === 'aria-label' && node.nodeName.toLowerCase() === 'input') data.forceKeepAttr = true;
  });

  instance.addHook('afterSanitizeAttributes', node => {
    const tag = node.nodeName.toLowerCase();
    const allowed = ALLOWED_ATTRS_BY_TAG[tag] ?? [];
    for (const attribute of Array.from(node.attributes)) {
      if (!allowed.includes(attribute.name)) node.removeAttribute(attribute.name);
    }
    const attr = (name: string) => node.getAttribute(name);

    switch (tag) {
      case 'a': {
        const href = (attr('href') ?? '').trim();
        if (href && LINK_HREF.test(href)) {
          node.setAttribute('href', href);
          node.setAttribute('target', '_blank');
          node.setAttribute('rel', 'noopener noreferrer nofollow');
        } else {
          node.removeAttribute('href');
          node.removeAttribute('target');
          node.removeAttribute('rel');
        }
        break;
      }
      case 'img': {
        if (!isSafeRichImageSrc(attr('src') ?? '')) {
          nodesToDrop.push(node);
          break;
        }
        for (const dimension of ['width', 'height']) {
          const value = attr(dimension);
          if (value !== null && !DIGITS_1_5.test(value)) node.removeAttribute(dimension);
        }
        break;
      }
      case 'ol': {
        const start = attr('start');
        if (start !== null && !DIGITS_1_5.test(start)) node.removeAttribute('start');
        break;
      }
      case 'ul':
        if (attr('data-type') !== 'taskList') node.removeAttribute('data-type');
        break;
      case 'li': {
        if (attr('data-type') !== 'taskItem') node.removeAttribute('data-type');
        const checked = attr('data-checked');
        if (checked !== null && checked !== 'true' && checked !== 'false') node.removeAttribute('data-checked');
        break;
      }
      case 'input': {
        if ((attr('type') ?? '').toLowerCase() !== 'checkbox') {
          nodesToDrop.push(node);
          break;
        }
        node.setAttribute('type', 'checkbox');
        if (node.hasAttribute('checked')) node.setAttribute('checked', '');
        node.setAttribute('disabled', '');
        break;
      }
      case 'td':
      case 'th': {
        for (const span of ['colspan', 'rowspan']) {
          const value = attr(span);
          if (value !== null && !DIGITS_1_3.test(value)) node.removeAttribute(span);
        }
        const colwidth = attr('colwidth');
        if (colwidth !== null && !COLWIDTH.test(colwidth)) node.removeAttribute('colwidth');
        break;
      }
      default:
        break;
    }

    if (node.hasAttribute('style')) {
      const style = rebuildStyle(attr('style') ?? '', tag);
      if (style) node.setAttribute('style', style);
      else node.removeAttribute('style');
    }
  });

  purifier = instance;
  return purifier;
}

/**
 * HTML seguro para dangerouslySetInnerHTML. Sin DOM (SSR, pruebas en Node) devuelve el texto escapado,
 * nunca el HTML crudo. Es idempotente.
 */
export function sanitizeRichHtml(html: string | null | undefined): string {
  const source = String(html ?? '');
  if (!source) return '';
  if (typeof window === 'undefined') return escapeHtmlText(source);

  const instance = getPurifier();
  if (!instance) return escapeHtmlText(source);

  nodesToDrop = [];
  try {
    const body = instance.sanitize(source, {
      ALLOWED_TAGS,
      ALLOWED_ATTR,
      FORBID_CONTENTS,
      KEEP_CONTENT: true,
      ALLOW_DATA_ATTR: false,
      ALLOW_ARIA_ATTR: false,
      ALLOW_UNKNOWN_PROTOCOLS: false,
      RETURN_DOM: true,
    });
    for (const node of nodesToDrop) node.remove();
    return (body as HTMLElement).innerHTML;
  } catch {
    return escapeHtmlText(source);
  } finally {
    nodesToDrop = [];
  }
}
