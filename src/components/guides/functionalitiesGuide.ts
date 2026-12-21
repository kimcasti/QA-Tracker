import { defineGuide } from './defineGuide';

/** Guía de la pantalla Funcionalidades: cómo crear una. */
export const functionalitiesGuide = defineGuide({
  id: 'crear-funcionalidad',
  version: 1,
  pose: 'casos-de-prueba',
  textKey: 'functionalities',
  steps: [
    { id: 'que-es' },
    { id: 'antes', items: 1 },
    { id: 'modulo' },
    { id: 'datos', items: 1 },
    { id: 'riesgo' },
    { id: 'entrega' },
    { id: 'despues' },
    { id: 'atajo' },
  ],
});
