import type { ProductGuide } from './guides';

/** Guía de la sección Módulos de Configuración. */
export const modulesGuide: ProductGuide = {
  id: 'config-modulos',
  version: 1,
  pose: 'mantenimiento',
  title: 'Módulos del proyecto',
  label: 'Guía de la sección Módulos',
  steps: [
    {
      id: 'que-agrupa',
      title: 'Qué agrupa un módulo',
      body: 'Un módulo reúne las funcionalidades de la misma parte del sistema: Autenticación, Carrito, Pagos. Cada funcionalidad pertenece a uno.',
    },
    {
      id: 'crear',
      title: 'Crea uno con «Nuevo módulo»',
      body: 'Escribe el Nombre del módulo (obligatorio) y, si quieres, una Descripción de su alcance. Pulsa «Guardar».',
    },
    {
      id: 'id',
      title: 'De él sale el ID de la funcionalidad',
      body: 'Al elegir el módulo en una funcionalidad, su ID se genera solo con las primeras letras del módulo y el siguiente número libre, por ejemplo CAT-05.',
    },
    {
      id: 'plantillas',
      title: 'También lo usan las plantillas',
      body: 'Cada plantilla de caso de prueba pertenece a un módulo, y al crear un caso se ofrecen las plantillas del módulo de su funcionalidad.',
    },
    {
      id: 'eliminar',
      title: 'Antes de eliminar uno',
      body: 'Al eliminar un módulo sus funcionalidades no se borran, pero quedan sin módulo. Reasígnalas a otro en Funcionalidades antes de eliminarlo.',
    },
  ],
};
