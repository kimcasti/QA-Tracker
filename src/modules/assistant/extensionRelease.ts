/** Extensión «QA Tracker Assistant» que se descarga desde la web. */

/** Debe coincidir con `extensions/qa-tracker-assistant/manifest.json`; lo comprueba tests/assistantExtensionZip.test.ts. */
export const ASSISTANT_EXTENSION_VERSION = '0.2.0';

/** Se regenera con `npm run build:extension-zip`. */
export const ASSISTANT_EXTENSION_ZIP_PATH = '/guias/qa-tracker-assistant.zip';

/** `?v=` evita que el navegador sirva de su caché el ZIP de la versión anterior. */
export const ASSISTANT_EXTENSION_DOWNLOAD_HREF = `${ASSISTANT_EXTENSION_ZIP_PATH}?v=${ASSISTANT_EXTENSION_VERSION}`;
export const ASSISTANT_EXTENSION_FILE_NAME = `qa-tracker-assistant-${ASSISTANT_EXTENSION_VERSION}.zip`;

export const ASSISTANT_EXTENSION_CARD_ID = 'assistant-extension';
