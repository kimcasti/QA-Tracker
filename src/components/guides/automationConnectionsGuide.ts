import { defineGuide } from './defineGuide';

/** Guía de «Conexiones de automatización». */
export const automationConnectionsGuide = defineGuide({
  id: 'conexiones-automatizacion',
  version: 1,
  pose: 'ninja',
  textKey: 'automationConnections',
  steps: [
    { id: 'que-es' },
    { id: 'terminal' },
    { id: 'autorizar', items: 1 },
    { id: 'terminal-2' },
    { id: 'activas' },
    { id: 'despues', items: 1 },
  ],
});
