import { defineGuide } from './defineGuide';

/** Guía de Configuración: qué dejar listo en un proyecto antes de registrar funcionalidades y casos. */
export const projectSetupGuide = defineGuide({
  id: 'primeros-pasos-proyecto',
  version: 1,
  pose: 'bienvenida',
  textKey: 'projectSetup',
  steps: [
    { id: 'bienvenida' },
    { id: 'contexto', items: 2 },
    { id: 'sprints', items: 1 },
    { id: 'modulos', items: 1 },
    { id: 'roles', items: 1 },
    { id: 'plantillas' },
    { id: 'propuesta' },
    { id: 'cierre' },
  ],
});
