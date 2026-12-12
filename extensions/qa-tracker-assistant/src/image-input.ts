import type React from 'react';
import {evidenceImageSources} from './browser';
import {t} from './strings';

const PASTE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const MAX_PASTED_BYTES = 8 * 1024 * 1024;
const MAX_DATA_URL_LENGTH = 16_000_000;

/** Lee UNA imagen pegada y la devuelve como data URL; la imagen siempre pasa antes por la vista previa de revisión. */
export function readClipboardImage(file: File): Promise<string> {
  if (!PASTE_TYPES.includes(file.type) || !file.size) return Promise.reject(new Error(t('clipboard.invalidType')));
  if (file.size > MAX_PASTED_BYTES) return Promise.reject(new Error(t('clipboard.tooLarge')));
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reader.onabort = () => reject(new Error(t('clipboard.readFailed')));
    reader.onload = () => {
      const source = reader.result;
      if (typeof source !== 'string' || !/^data:image\/(png|jpeg|webp);base64,/.test(source) || source.length > MAX_DATA_URL_LENGTH) {
        reject(new Error(t('clipboard.invalid')));
      } else {
        resolve(source);
      }
    };
    reader.readAsDataURL(file);
  });
}

export type ImageIntent = {kind: 'none'} | {kind: 'single'; file: File} | {kind: 'rejected'};

/**
 * Mira un pegado o arrastre y dice si trae imágenes. Solo se acepta UNA imagen pegada (portapapeles);
 * HTML con `<img>` o archivos arrastrados nunca entran directamente al borrador.
 */
export function imageIntent(event: React.ClipboardEvent<HTMLElement> | React.DragEvent<HTMLElement>): ImageIntent {
  const data = 'clipboardData' in event ? event.clipboardData : event.dataTransfer;
  const images = Array.from(data.files || []).filter(file => file.type.startsWith('image/'));
  if (!images.length && event.type === 'paste') {
    for (const item of Array.from(data.items || [])) {
      if (item.kind === 'file' && item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) images.push(file);
      }
    }
  }
  const html = new DOMParser().parseFromString(data.getData('text/html'), 'text/html');
  if (!images.length && !html.querySelector('img')) return {kind: 'none'};
  if (event.type !== 'paste' || images.length !== 1) return {kind: 'rejected'};
  return {kind: 'single', file: images[0]};
}

/** True si `next` tiene alguna imagen que no estaba en `previous`. */
export function hasNewImages(previous: string, next: string): boolean {
  const remaining = evidenceImageSources(previous);
  return evidenceImageSources(next).some(source => {
    const index = remaining.indexOf(source);
    if (index < 0) return true;
    remaining.splice(index, 1);
    return false;
  });
}

export function sameImages(previous: string, next: string): boolean {
  return JSON.stringify(evidenceImageSources(previous)) === JSON.stringify(evidenceImageSources(next));
}

export const captureImageTag = (image: string, alt: string): string => `<p><img src="${image}" alt="${alt}" /></p>`;
