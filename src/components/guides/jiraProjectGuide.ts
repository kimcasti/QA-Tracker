import { defineGuide } from './defineGuide';

/** Guía de la sección Integraciones de Configuración (Jira). */
export const jiraProjectGuide = defineGuide({
  id: 'config-integraciones-jira',
  version: 1,
  pose: 'despliegue',
  textKey: 'jiraProject',
  steps: [
    { id: 'dos-partes' },
    { id: 'cuenta', items: 4 },
    { id: 'destino', items: 1 },
    { id: 'despues' },
    { id: 'confirmacion' },
  ],
});
