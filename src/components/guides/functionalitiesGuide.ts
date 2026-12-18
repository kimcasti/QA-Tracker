import type { ProductGuide } from './guides';

/** Guía de la pantalla Funcionalidades: cómo crear una. */
export const functionalitiesGuide: ProductGuide = {
  id: 'crear-funcionalidad',
  version: 1,
  pose: 'casos-de-prueba',
  title: 'Cómo crear una funcionalidad',
  label: 'Guía para crear una funcionalidad',
  steps: [
    {
      id: 'que-es',
      title: 'Qué es una funcionalidad',
      body: 'Es una parte del producto que vas a probar. Cada una agrupa sus casos de prueba: primero registras la funcionalidad y después, en Casos de prueba, los casos que la cubren.',
    },
    {
      id: 'antes',
      title: 'Antes de empezar',
      body: 'Necesitas al menos un sprint y un módulo en Configuración, porque el formulario los pide.',
      items: ['Los roles son opcionales: sirven para indicar quién usa la funcionalidad.'],
    },
    {
      id: 'modulo',
      title: 'Nueva Funcionalidad y módulo',
      body: 'Pulsa «Nueva Funcionalidad» y elige el Módulo. El ID de Funcionalidad se genera solo con las primeras letras del módulo y el siguiente número libre, por ejemplo CAT-05.',
    },
    {
      id: 'datos',
      title: 'Nombre, Jira y roles',
      body: 'Escribe el Nombre de la Funcionalidad. Si tiene tarea en Jira, pega el Link de tarea Jira: debe ser la dirección completa, con https://.',
      items: ['En «Roles Autorizados» elige los roles del sistema que usan la funcionalidad (puedes elegir varios).'],
    },
    {
      id: 'riesgo',
      title: 'Prioridad, impacto y riesgo',
      body: 'Elige Prioridad, Impacto y Probabilidad. El Riesgo calculado combina impacto y probabilidad y se guarda por ti.',
    },
    {
      id: 'entrega',
      title: 'Sprint, entrega y guardar',
      body: 'Elige el Sprint y, si trabajas con propuestas, la Unidad de Entrega (opcional). Indica el Estado Actual y la Fecha de Entrega, y pulsa «Guardar».',
    },
    {
      id: 'despues',
      title: 'Después de crearla',
      body: 'Al editar la funcionalidad aparece la Clasificación QA: Es Core, Incluir en Regresión e Incluir en Smoke. Luego crea sus casos en Casos de prueba.',
    },
    {
      id: 'atajo',
      title: 'Un atajo: importar',
      body: 'Si ya tienes un listado, usa «Importar» con un archivo de Excel o CSV, o con una exportación de Jira, y crea muchas funcionalidades de una vez.',
    },
  ],
};
