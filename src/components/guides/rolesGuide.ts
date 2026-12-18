import type { ProductGuide } from './guides';

/** Guía de la sección Roles de Configuración. */
export const rolesGuide: ProductGuide = {
  id: 'config-roles',
  version: 1,
  pose: 'gracias',
  title: 'Roles del proyecto',
  label: 'Guía de la sección Roles',
  steps: [
    {
      id: 'que-son',
      title: 'Roles del sistema que pruebas',
      body: 'Aquí registras los tipos de persona que usan el sistema que estás probando: por ejemplo Cliente, Cliente invitado o Administrador de tienda.',
      items: ['No son los roles de acceso a QA Tracker (Owner, QA Lead, QA Engineer, Manager y Viewer). Esos se administran en la organización.'],
    },
    {
      id: 'crear',
      title: 'Crea uno con «Nuevo Rol»',
      body: 'Escribe el Nombre del Rol (obligatorio) y, si quieres, una Descripción de lo que hace esa persona en el sistema. Pulsa «Guardar».',
    },
    {
      id: 'uso',
      title: 'Dónde se usan',
      body: 'Al registrar una funcionalidad, el campo «Roles Autorizados» te deja elegir uno o varios roles, para saber quién usa cada parte del producto. Es opcional.',
    },
    {
      id: 'eliminar',
      title: 'Editar y eliminar',
      body: 'El lápiz edita el nombre o la descripción. La papelera elimina el rol tras confirmar, y no se puede deshacer.',
    },
  ],
};
