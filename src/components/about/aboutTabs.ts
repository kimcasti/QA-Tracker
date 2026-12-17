export const ABOUT_TAB_KEYS = ['contexto', 'ia', 'cuentas', 'acceso'] as const;

export type AboutTabKey = (typeof ABOUT_TAB_KEYS)[number];

export const DEFAULT_ABOUT_TAB: AboutTabKey = 'contexto';

/** Parámetro de la URL que guarda la pestaña activa de «Acerca de». */
export const ABOUT_TAB_PARAM = 'tab';

/** Developer y Designer: solo contexto y wireframes (sin cuentas de entorno ni acceso). */
export const COLLABORATOR_ABOUT_TABS: readonly AboutTabKey[] = ['contexto', 'ia'];

/** Pestañas disponibles según el rol y si el proyecto tiene entornos («Cuentas de prueba»). */
export function getAvailableAboutTabs(options: {
  showAccountsTab: boolean;
  isCollaborator: boolean;
}): AboutTabKey[] {
  if (options.isCollaborator) return [...COLLABORATOR_ABOUT_TABS];
  return options.showAccountsTab ? ['contexto', 'ia', 'cuentas', 'acceso'] : ['contexto', 'ia', 'acceso'];
}

/** Etiqueta de la pestaña «ia»: los colaboradores solo ven los wireframes. */
export function getIaTabLabel(isCollaborator: boolean): string {
  return isCollaborator ? 'Wireframes' : 'IA y wireframes';
}

/**
 * Resuelve la pestaña a mostrar a partir del valor crudo de `?tab=`.
 * Un valor ausente, desconocido o no disponible cae a la pestaña por defecto.
 */
export function resolveAboutTab(
  raw: string | null | undefined,
  available: readonly AboutTabKey[],
): AboutTabKey {
  if (!raw) return DEFAULT_ABOUT_TAB;
  const match = available.find(key => key === raw);
  return match ?? DEFAULT_ABOUT_TAB;
}

/**
 * Cuentas de prueba que `ProjectEnvironmentAccounts` pintaría: las que pertenecen a un entorno
 * del proyecto (mismo criterio de agrupación que su tarjeta).
 */
export function countEnvironmentAccounts(
  accounts: readonly { environmentId: string }[] | null | undefined,
  environments: readonly { id: string }[] | null | undefined,
): number {
  if (!accounts?.length || !environments?.length) return 0;
  const ids = new Set(environments.map(environment => environment.id));
  return accounts.filter(account => ids.has(account.environmentId)).length;
}
