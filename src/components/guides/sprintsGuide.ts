import type { ProductGuide } from './guides';

/** Guía de la sección Sprints de Configuración. */
export const sprintsGuide: ProductGuide = {
  id: 'config-sprints',
  version: 1,
  pose: 'explorando',
  title: 'Sprints del proyecto',
  label: 'Guía de la sección Sprints',
  steps: [
    {
      id: 'que-es',
      title: 'Qué es un sprint',
      body: 'Un sprint es un periodo de trabajo del proyecto. Cada funcionalidad se registra dentro de uno.',
      items: ['Aparece en la planificación y ejecución de pruebas, en los reportes y en el Dashboard.'],
    },
    {
      id: 'crear',
      title: 'Crea uno con «Nuevo Sprint»',
      body: 'Completa el formulario y pulsa «Guardar».',
      items: [
        'Nombre del Sprint: por ejemplo, Sprint 25.',
        'Periodo (Inicio - Fin): la fecha inicial y la final.',
        'Estado Inicial: Planeado, En Progreso o Completado.',
        'Objetivo del Sprint: opcional, para anotar qué se espera lograr.',
      ],
    },
    {
      id: 'editar',
      title: 'Editar y cambiar el estado',
      body: 'Con el lápiz de la fila abres «Editar Sprint». Cuando el sprint empiece, cambia el Estado Inicial a En Progreso; cuando termine, a Completado.',
    },
    {
      id: 'eliminar',
      title: 'No se eliminan',
      body: 'Un sprint no se puede eliminar desde la pantalla. Si creaste uno por error, edítalo y cámbiale el nombre y las fechas para reutilizarlo.',
    },
    {
      id: 'importar',
      title: 'Si importas funcionalidades',
      body: 'Al importar un archivo con una columna Sprint, QA Tracker crea los sprints que no existan, en estado Planeado y con «Fechas pendientes». Edítalos para completar las fechas.',
    },
  ],
};
