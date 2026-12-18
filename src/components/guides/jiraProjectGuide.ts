import type { ProductGuide } from './guides';

/** Guía de la sección Integraciones de Configuración (Jira). */
export const jiraProjectGuide: ProductGuide = {
  id: 'config-integraciones-jira',
  version: 1,
  pose: 'despliegue',
  title: 'Jira en este proyecto',
  label: 'Guía de la sección Integraciones',
  steps: [
    {
      id: 'dos-partes',
      title: 'Dos partes, por separado',
      body: 'Jira se configura en dos pasos: tu cuenta personal («Mi cuenta de Jira») y el destino de este proyecto. Primero conectas tu cuenta y después eliges el destino.',
    },
    {
      id: 'cuenta',
      title: '1. Mi cuenta de Jira',
      body: 'Pulsa «Conectar con Jira», autoriza en la página de Atlassian y, si tienes varios sitios, elige el Sitio de Jira y guarda.',
      items: [
        'Conectada: todo listo.',
        'Falta elegir el sitio: elige uno y pulsa «Guardar sitio de Jira».',
        'Necesita reconexión: pulsa «Reconectar con Jira».',
        'Sin conectar: aún no has autorizado tu cuenta.',
      ],
    },
    {
      id: 'destino',
      title: '2. Destino de Jira para este proyecto',
      body: 'Con la cuenta conectada, pulsa «Comprobar cuenta y consultar proyectos» (o «Editar destino de Jira» si ya hay uno). Elige el Proyecto de Jira y el Tipo de incidencia, y pulsa «Guardar destino de Jira».',
      items: ['Solo un Owner o un QA Lead puede cambiar el destino.'],
    },
    {
      id: 'despues',
      title: 'Qué permite después',
      body: 'Desde un bug de una ejecución o una nota de exploración puedes crear un ticket en el proyecto y con el tipo de incidencia del destino, y enviar una exploración como comentario a un ticket existente. QA Tracker guarda el enlace del ticket.',
    },
    {
      id: 'confirmacion',
      title: 'Nada sale solo',
      body: 'Antes de crear un ticket o publicar un comentario revisas el contenido y lo confirmas. Cada persona usa su propia cuenta de Jira.',
    },
  ],
};
