// Validación del `src` de imágenes dentro de HTML enriquecido (evidencias, descripciones, comentarios).
// Vive aparte de richTextSanitizer.ts para que evidenceRichText.ts pueda usarla sin arrastrar DOMPurify
// ni crear un ciclo de importaciones.
const RICH_IMAGE_DATA_SRC = /^data:image\/(?:png|jpeg|jpg|gif|webp);base64,[A-Za-z0-9+/=]+$/;
// Espacios y caracteres de control: los navegadores los ignoran al resolver una URL, así que se rechazan.
const UNSAFE_URL_CHARS = /[\u0000-\u0020\u007f]/;

/**
 * Verdadero solo para un data URL de imagen raster en base64 (png, jpeg, jpg, gif, webp) o una URL
 * absoluta `https:` sin usuario ni contraseña. Todo lo demás (http, javascript:, blob:, relativas,
 * data:image/svg+xml...) es falso.
 */
export function isSafeRichImageSrc(src: string): boolean {
  if (typeof src !== 'string' || !src) return false;
  if (RICH_IMAGE_DATA_SRC.test(src)) return true;
  if (UNSAFE_URL_CHARS.test(src)) return false;
  try {
    const url = new URL(src);
    return url.protocol === 'https:' && !url.username && !url.password;
  } catch {
    return false;
  }
}
