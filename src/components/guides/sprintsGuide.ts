import { defineGuide } from './defineGuide';

/** Guía de la sección Sprints de Configuración. */
export const sprintsGuide = defineGuide({
  id: 'config-sprints',
  version: 1,
  pose: 'explorando',
  textKey: 'sprints',
  steps: [
    { id: 'que-es', items: 1 },
    { id: 'crear', items: 4 },
    { id: 'editar' },
    { id: 'eliminar' },
    { id: 'importar' },
  ],
});
