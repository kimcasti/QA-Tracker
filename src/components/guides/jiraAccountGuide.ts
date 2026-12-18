import type { ProductGuide } from './guides';

/** Guía de «Mis integraciones» (cuenta personal de Jira). */
export const jiraAccountGuide: ProductGuide = {
  id: 'mis-integraciones-jira',
  version: 1,
  pose: 'computadora',
  title: 'Tu cuenta de Jira',
  label: 'Guía de Mis integraciones',
  steps: [
    {
      id: 'para-que',
      title: 'Para qué conectarla',
      body: 'Con tu cuenta de Jira conectada puedes crear tickets desde un bug o una nota de exploración sin copiar y pegar. Cada persona usa su propia cuenta, y sirve en todos los proyectos que apunten al mismo sitio de Jira.',
    },
    {
      id: 'conectar',
      title: 'Conectar con Jira',
      body: 'Pulsa «Conectar con Jira». Pasarás a la página de Atlassian: inicia sesión, revisa los permisos y acepta. Después vuelves a QA Tracker.',
    },
    {
      id: 'sitio',
      title: 'Elige el sitio si hace falta',
      body: 'Si tu cuenta tiene varios sitios, elige el «Sitio de Jira» y pulsa «Guardar sitio de Jira». La conexión no queda lista hasta que guardas.',
    },
    {
      id: 'estados',
      title: 'Qué dice la tarjeta',
      body: 'La etiqueta te indica en qué punto estás.',
      items: [
        'Conectada: todo listo.',
        'Falta elegir el sitio: elige uno y guarda.',
        'Necesita reconexión: el acceso venció o se retiró; pulsa «Reconectar con Jira».',
      ],
    },
    {
      id: 'cambiar',
      title: 'Cambiar o desconectar',
      body: '«Cambiar cuenta o sitio» te deja usar otra cuenta u otro sitio. «Desconectar» elimina las credenciales guardadas en QA Tracker; los tickets ya creados se conservan.',
    },
    {
      id: 'destino',
      title: 'Y el proyecto de Jira',
      body: 'A qué proyecto de Jira llegan los tickets lo elige un Owner o un QA Lead en Configuración, sección Integraciones, de cada proyecto.',
    },
  ],
};
