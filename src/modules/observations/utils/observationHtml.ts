import { OBSERVATION_LIMITS } from '../types/contract';

// Saneado de HTML de observaciones. El HTML llega desde un endpoint público: el servidor ya lo sanea,
// pero aquí se vuelve a sanear (lista blanca estricta) antes de usar dangerouslySetInnerHTML.
const ALLOWED_TAGS = new Set([
  'p', 'br', 'strong', 'b', 'em', 'i', 's', 'u', 'ul', 'ol', 'li', 'a', 'img',
  'table', 'thead', 'tbody', 'tr', 'th', 'td', 'label', 'input', 'div', 'span',
]);
const DISCARD_TAGS = new Set([
  'script', 'style', 'iframe', 'object', 'embed', 'svg', 'math', 'template', 'noscript', 'form',
]);
const IMG_DATA_SRC = /^data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+/=]+$/;
const SCREENSHOT_SRC = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
// Sin `;codecs=`: es el mismo patrón exacto que valida el servidor.
const RECORDING_SRC = /^data:video\/(webm|mp4);base64,[A-Za-z0-9+/=]+$/;
/** Largo máximo del data URL de la grabación (igual que OBSERVATION_LIMITS.recording). */
const RECORDING_SRC_MAX_LENGTH = OBSERVATION_LIMITS.recording;

// El HTML viene de un endpoint público: una imagen remota arbitraria serviría de píxel de rastreo
// de quien revisa la observación. Cloudinary es el único origen remoto que genera el editor
// (ver services/cloudinaryService.ts), así que solo se admite ese host exacto.
const ALLOWED_REMOTE_IMAGE_HOST = 'res.cloudinary.com';

function isAllowedImageSrc(src: string): boolean {
  if (IMG_DATA_SRC.test(src)) return true;
  try {
    const url = new URL(src);
    return url.protocol === 'https:' && url.hostname === ALLOWED_REMOTE_IMAGE_HOST;
  } catch {
    return false;
  }
}

/** Falla cerrado sin DOM: texto escapado (conserva entidades inertes para ser idempotente). */
function escapedText(html: string): string {
  return html
    .replace(/&(?!(?:amp|lt|gt|quot|#39);)/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function isSafeScreenshotSrc(value: unknown): value is string {
  return typeof value === 'string' && SCREENSHOT_SRC.test(value);
}

export function isSafeRecordingSrc(value: unknown): value is string {
  return typeof value === 'string' && value.length <= RECORDING_SRC_MAX_LENGTH && RECORDING_SRC.test(value);
}

function copyAttributes(tag: string, source: Element, clean: Element) {
  const attr = (name: string) => source.getAttribute(name);
  switch (tag) {
    case 'a': {
      try {
        const url = new URL(attr('href') ?? '');
        if (['http:', 'https:'].includes(url.protocol)) {
          clean.setAttribute('href', url.href);
          clean.setAttribute('target', '_blank');
          clean.setAttribute('rel', 'noopener noreferrer');
        }
      } catch {
        /* URL inválida o relativa: queda como texto sin navegación. */
      }
      break;
    }
    case 'img': {
      const src = attr('src') ?? '';
      if (isAllowedImageSrc(src)) clean.setAttribute('src', src);
      const alt = attr('alt');
      if (alt !== null) clean.setAttribute('alt', alt);
      break;
    }
    case 'input':
      clean.setAttribute('type', 'checkbox');
      if (source.hasAttribute('checked')) clean.setAttribute('checked', '');
      clean.setAttribute('disabled', '');
      break;
    case 'ul':
    case 'li':
      for (const name of ['data-type', 'data-checked']) {
        const value = attr(name);
        if (value !== null) clean.setAttribute(name, value);
      }
      break;
    case 'td':
    case 'th':
      for (const name of ['colspan', 'rowspan']) {
        const value = attr(name);
        if (value !== null && /^\d{1,3}$/.test(value)) clean.setAttribute(name, value);
      }
      break;
    default:
  }
}

export function sanitizeObservationHtml(html: string): string {
  if (typeof DOMParser === 'undefined') return escapedText(html);
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const output = doc.createElement('div');

  function copy(node: Node, parent: Node): void {
    if (node.nodeType === 3) {
      parent.appendChild(doc.createTextNode(node.textContent ?? ''));
      return;
    }
    if (node.nodeType !== 1) return;
    const element = node as Element;
    const tag = element.localName.toLowerCase();
    if (DISCARD_TAGS.has(tag)) return;
    let target = parent;
    if (ALLOWED_TAGS.has(tag)) {
      const clean = doc.createElement(tag);
      copyAttributes(tag, element, clean);
      // Una imagen sin src permitido no se conserva.
      if (tag === 'img' && !clean.hasAttribute('src')) return;
      parent.appendChild(clean);
      target = clean;
      if (tag === 'br' || tag === 'img' || tag === 'input') return;
    }
    for (const child of Array.from(node.childNodes)) copy(child, target);
  }

  for (const node of Array.from(doc.body.childNodes)) copy(node, output);
  return output.innerHTML;
}
