import { defineGuide } from './defineGuide';

/** Guía de la sección Módulos de Configuración. */
export const modulesGuide = defineGuide({
  id: 'config-modulos',
  version: 1,
  pose: 'mantenimiento',
  textKey: 'modules',
  steps: [
    { id: 'que-agrupa' },
    { id: 'crear' },
    { id: 'id' },
    { id: 'plantillas' },
    { id: 'eliminar' },
  ],
});
