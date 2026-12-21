import { defineGuide } from './defineGuide';

/** Guía de «Mis integraciones» (cuenta personal de Jira). */
export const jiraAccountGuide = defineGuide({
  id: 'mis-integraciones-jira',
  version: 1,
  pose: 'computadora',
  textKey: 'jiraAccount',
  steps: [
    { id: 'para-que' },
    { id: 'conectar' },
    { id: 'sitio' },
    { id: 'estados', items: 3 },
    { id: 'cambiar' },
    { id: 'destino' },
  ],
});
