import type { ProductGuide } from './guides';

/** Guía de Configuración: qué dejar listo en un proyecto antes de registrar funcionalidades y casos. */
export const projectSetupGuide: ProductGuide = {
  id: 'primeros-pasos-proyecto',
  version: 1,
  pose: 'bienvenida',
  title: 'Primeros pasos del proyecto',
  label: 'Guía de primeros pasos del proyecto',
  steps: [
    {
      id: 'bienvenida',
      title: 'Empieza por la base del proyecto',
      body: 'Antes de registrar funcionalidades y casos de prueba, el proyecto necesita una base. Hacerlo en orden te ahorra volver atrás: las funcionalidades piden sprint y módulo desde el primer momento.',
    },
    {
      id: 'contexto',
      title: '1. Contexto del proyecto',
      body: 'Cuenta de qué trata el proyecto en Acerca de, pestaña Contexto: el objetivo, los requisitos básicos y las normas empresariales.',
      items: [
        'Tu equipo entiende el alcance sin preguntar.',
        'El análisis, el brief y los bocetos con IA (plan Growth) se apoyan en ese contexto para ser útiles.',
      ],
    },
    {
      id: 'sprints',
      title: '2. Sprints (obligatorio)',
      body: 'Un sprint es un periodo de trabajo del proyecto. Cada funcionalidad debe tener uno.',
      items: ['Aparece en la planificación y la ejecución de pruebas, en los reportes y en el Dashboard.'],
    },
    {
      id: 'modulos',
      title: '3. Módulos (obligatorio)',
      body: 'Un módulo agrupa funcionalidades de la misma parte del sistema: Autenticación, Carrito, Pagos.',
      items: ['Cada funcionalidad pertenece a un módulo, y su ID sale del módulo (por ejemplo, CAT-05).'],
    },
    {
      id: 'roles',
      title: '4. Roles (opcional)',
      body: 'Son los tipos de persona que usan el sistema que pruebas, como Cliente o Administrador de tienda. Se asignan a las funcionalidades en «Roles Autorizados».',
      items: ['No son los roles de acceso a QA Tracker (Owner, QA Lead...).'],
    },
    {
      id: 'plantillas',
      title: '5. Plantillas (opcional)',
      body: 'Si hay casos de prueba que se repiten, guarda una plantilla por módulo con su descripción, precondiciones, pasos y resultado esperado, y no los escribas cada vez.',
    },
    {
      id: 'propuesta',
      title: '6. Propuesta y unidades de entrega (opcional)',
      body: 'Úsalas si el trabajo se vende o se entrega por fases o servicios. En esa sección tienes una guía propia.',
    },
    {
      id: 'cierre',
      title: 'Y ahora, a registrar',
      body: 'Con sprints y módulos listos, crea tus funcionalidades y después sus casos de prueba. Puedes volver a esta guía cuando quieras con «¿Cómo funciona?».',
    },
  ],
};
