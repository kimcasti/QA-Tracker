import type { ProductGuide } from './guides';

/** Guía de «Propuesta y unidades de entrega» (Configuración). */
export const proposalsGuide: ProductGuide = {
  id: 'propuestas-unidades',
  version: 1,
  pose: 'owner',
  title: 'Propuestas y unidades de entrega',
  label: 'Guía de propuestas y unidades de entrega',
  steps: [
    {
      id: 'que-resuelve',
      title: 'Qué resuelve esta sección',
      body: 'Aquí registras cómo se vende y se entrega el trabajo de QA del proyecto. QA Tracker no emite facturas: guarda lo acordado (monto, moneda, términos de pago) para dar seguimiento y alimentar los reportes.',
    },
    {
      id: 'propuestas',
      title: 'Propuestas',
      body: 'Con «Nueva propuesta» registras un documento comercial del proyecto.',
      items: [
        'Estado: Borrador, Enviada, Aprobada, Rechazada o Archivada.',
        'Solo una puede ser la principal: usa «Marcar principal».',
        'Tipo: Por fases, Por servicios o Mixta. También puedes indicar Moneda y Términos de pago (días).',
        'El número lo asigna QA Tracker y no se edita.',
      ],
    },
    {
      id: 'actividades',
      title: 'Actividades operativas',
      body: 'Son tareas de QA reutilizables, por ejemplo «Informe de resultados por sprint». Se crean una vez con «Nueva actividad» y se eligen después en las unidades.',
      items: ['Solo las actividades Activas se pueden elegir. Si ya no se usan, desactívalas en vez de eliminarlas.'],
    },
    {
      id: 'unidades',
      title: 'Unidades de entrega',
      body: 'Con «Nueva unidad» defines una fase, servicio, mantenimiento, soporte, hito u otro.',
      items: [
        'Estado: Planeada, En progreso, Completada, Pausada o Cancelada.',
        'Puede apuntar a una Propuesta asociada y tener fechas, Período o mes y Monto.',
        'En «Actividades realizadas» eliges del catálogo; la «Descripción base» recoge su alcance.',
      ],
    },
    {
      id: 'orden',
      title: 'Orden recomendado',
      body: 'Primero la propuesta, luego las actividades y al final la unidad de entrega: así la unidad ya encuentra la propuesta y las actividades que necesita.',
    },
    {
      id: 'uso',
      title: 'Dónde se usa',
      body: 'La unidad de entrega se elige en el campo «Unidad de Entrega» de cada funcionalidad. Con eso, el reporte «Progreso por Unidad», en Reportes, muestra el avance de cada fase.',
      items: ['Según el plan de tu organización, ese reporte puede aparecer bloqueado.'],
    },
  ],
};
