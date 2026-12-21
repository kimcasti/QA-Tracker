import { defineGuide } from './defineGuide';

/** Guía de la sección Roles de Configuración. */
export const rolesGuide = defineGuide({
  id: 'config-roles',
  version: 1,
  pose: 'gracias',
  textKey: 'roles',
  steps: [
    { id: 'que-son', items: 1 },
    { id: 'crear' },
    { id: 'uso' },
    { id: 'eliminar' },
  ],
});
