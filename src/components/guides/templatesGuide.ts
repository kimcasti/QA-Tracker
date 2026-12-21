import { defineGuide } from './defineGuide';

/** Guía de la sección Plantillas de Configuración. */
export const templatesGuide = defineGuide({
  id: 'config-plantillas',
  version: 1,
  pose: 'cafe',
  textKey: 'templates',
  steps: [
    { id: 'para-que' },
    { id: 'crear', items: 4 },
    { id: 'uso' },
    { id: 'editar' },
  ],
});
