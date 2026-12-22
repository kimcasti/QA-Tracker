// Textos en español para el código compartido con la web (editor, dictado, errores de la API…).
//
// La web carga `src/i18n/locales` con `import.meta.glob`, que esbuild no tiene: sin este módulo la extensión
// pinta las claves en crudo. Además la extensión solo existe en español, así que el idioma se fija en `es`
// sin mirar el navegador ni `qa_lang`. Se importa por su efecto, antes que cualquier otro módulo de la entrada.
//
// Qué zonas incluir: construye el panel y busca en `dist/panel.js` las claves de `src/i18n/locales/es/*.json`
// (los textos propios de `strings.ts` comparten algún prefijo, como `common.`, y no cuentan). Si el código
// compartido empieza a usar una zona nueva, impórtala aquí.
import i18n from '../../../src/i18n/i18n';
import admin from '../../../src/i18n/locales/es/admin.json';
import apiErrors from '../../../src/i18n/locales/es/apiErrors.json';
import execution from '../../../src/i18n/locales/es/execution.json';
import misc from '../../../src/i18n/locales/es/misc.json';

i18n.addResourceBundle('es', 'translation', {...admin, ...apiErrors, ...execution, ...misc});
// Con los recursos ya en memoria el cambio es síncrono: la primera pintura sale en español.
void i18n.changeLanguage('es');
