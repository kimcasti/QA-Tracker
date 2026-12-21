import { defineGuide } from './defineGuide';

/** Guía de «Propuesta y unidades de entrega» (Configuración). */
export const proposalsGuide = defineGuide({
  id: 'propuestas-unidades',
  version: 2,
  pose: 'owner',
  textKey: 'proposals',
  steps: [
    { id: 'que-resuelve' },
    { id: 'propuestas', items: 4 },
    { id: 'fases', items: 2 },
    { id: 'actividades', items: 2 },
    { id: 'unidades', items: 5 },
    { id: 'orden' },
    { id: 'uso', items: 2 },
  ],
});
