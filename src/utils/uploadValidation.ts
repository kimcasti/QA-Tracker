import axios from 'axios';
import { message } from 'antd';
import { tr } from '../i18n/format';

export const MAX_INLINE_IMAGE_SIZE_MB = 4;
export const MAX_INLINE_IMAGE_SIZE_BYTES = MAX_INLINE_IMAGE_SIZE_MB * 1024 * 1024;

export function validateInlineImageFile(file: File) {
  if (file.size > MAX_INLINE_IMAGE_SIZE_BYTES) {
    message.error(tr('admin.upload.imageTooLarge', { mb: MAX_INLINE_IMAGE_SIZE_MB }));
    return false;
  }

  return true;
}

export function readFileAsDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = event => resolve((event.target?.result as string) || '');
    reader.onerror = () => reject(new Error(tr('admin.upload.readFailed')));
    reader.readAsDataURL(file);
  });
}

export function isPayloadTooLargeError(error: unknown) {
  return axios.isAxiosError(error) && error.response?.status === 413;
}

export function showPayloadTooLargeMessage() {
  message.error(tr('admin.upload.payloadTooLarge', { mb: MAX_INLINE_IMAGE_SIZE_MB }));
}
