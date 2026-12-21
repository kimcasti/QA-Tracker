import { tr } from '../../../i18n/format';

/** Valores que se guardan en la base: no se traducen. Su etiqueta visible sale de `labelDeliveryActivityCategory`. */
export const deliveryActivityCategoryOptions = [
  'Gestión y Gobernanza del Proyecto',
  'Discovery y Evaluación Inicial',
  'Administración de Infraestructura y Entornos',
  'Mantenimiento y Soporte Técnico',
  'Desarrollo y Evolución del Software',
  'Gestión de Calidad y Control de Pruebas',
  'Gestión de Seguridad y Cumplimiento',
  'Gestión de DevOps y Configuración Técnica',
  'Monitoreo, Optimización y Rendimiento',
  'Documentación e Informes',
] as const;

export type DeliveryActivityCategory =
  (typeof deliveryActivityCategoryOptions)[number];

const CATEGORY_LABEL_KEYS: Record<DeliveryActivityCategory, string> = {
  'Gestión y Gobernanza del Proyecto': 'project.activity_category.governance',
  'Discovery y Evaluación Inicial': 'project.activity_category.discovery',
  'Administración de Infraestructura y Entornos': 'project.activity_category.infrastructure',
  'Mantenimiento y Soporte Técnico': 'project.activity_category.maintenance',
  'Desarrollo y Evolución del Software': 'project.activity_category.development',
  'Gestión de Calidad y Control de Pruebas': 'project.activity_category.quality',
  'Gestión de Seguridad y Cumplimiento': 'project.activity_category.security',
  'Gestión de DevOps y Configuración Técnica': 'project.activity_category.devops',
  'Monitoreo, Optimización y Rendimiento': 'project.activity_category.monitoring',
  'Documentación e Informes': 'project.activity_category.documentation',
};

/** Etiqueta de una categoría en el idioma activo; un valor desconocido se muestra tal cual. */
export function labelDeliveryActivityCategory(value: string | undefined): string {
  const key = value ? CATEGORY_LABEL_KEYS[value as DeliveryActivityCategory] : undefined;
  return key ? tr(key) : value || '';
}
