import type { ProductGuide } from './guides';

/** Guía de la sección Plantillas de Configuración. */
export const templatesGuide: ProductGuide = {
  id: 'config-plantillas',
  version: 1,
  pose: 'cafe',
  title: 'Plantillas de casos de prueba',
  label: 'Guía de la sección Plantillas',
  steps: [
    {
      id: 'para-que',
      title: 'Para qué sirven',
      body: 'Una plantilla guarda la descripción, las precondiciones, los pasos y el resultado esperado de un caso que se repite, para no escribirlos cada vez. Cada una pertenece a un módulo.',
    },
    {
      id: 'crear',
      title: 'Crea una con «Nueva Plantilla»',
      body: 'El formulario es largo: desplázate dentro de la ventana. Estos campos son obligatorios:',
      items: [
        'Nombre de la plantilla y Módulo.',
        'Tipo de prueba (Funcional o UAT) y Prioridad.',
        'Estado de automatizacion (No automatizado, Candidata, Automatizada u Obsoleta).',
        'Herramienta (Playwright), solo si el estado es Automatizada.',
      ],
    },
    {
      id: 'uso',
      title: 'Dónde se usan',
      body: 'Al crear un caso de prueba, el campo «Plantilla» lista las plantillas del módulo de la funcionalidad. Al elegir una, rellena el caso con sus datos.',
    },
    {
      id: 'editar',
      title: 'Editar no cambia lo ya creado',
      body: 'Los cambios en una plantilla afectan a los casos que crees después. Los casos que ya se crearon con ella no cambian.',
    },
  ],
};
