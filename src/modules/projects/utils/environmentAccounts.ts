import type { ProjectEnvironment, ProjectEnvironmentAccount } from '../../../types';

export const ENVIRONMENT_ACCOUNTS_MAX = 10;
export const ENVIRONMENT_ACCOUNT_ROLE_MAX = 60;
export const ENVIRONMENT_ACCOUNT_USERNAME_MAX = 120;
export const ENVIRONMENT_ACCOUNT_PASSWORD_MAX = 200;

/** Fila de cuenta en el formulario. `password` es lo que escribe la persona; nunca viene del servidor. */
export interface EnvironmentAccountFormRow {
  documentId?: string;
  role?: string;
  username?: string;
  password?: string;
  hasPassword?: boolean;
}

/** Fila de entorno en el formulario, con sus cuentas anidadas. */
export interface EnvironmentFormRow {
  id?: string;
  name?: string;
  url?: string;
  accounts?: EnvironmentAccountFormRow[];
}

/** Elemento del cuerpo del PUT. `password` ausente significa «conservar la guardada». */
export interface EnvironmentAccountPayload {
  documentId?: string;
  environmentId: string;
  role: string;
  username: string;
  password?: string;
}

const isBlank = (value: unknown) => typeof value !== 'string' || !value.trim();

/** Trim y colapso de espacios internos del rol. */
export function normalizeAccountRole(value: unknown): string {
  return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
}

export function isEmptyAccountRow(row: EnvironmentAccountFormRow | undefined): boolean {
  return (
    isBlank(row?.role) &&
    isBlank(row?.username) &&
    (typeof row?.password !== 'string' || row.password === '')
  );
}

/** Filas de formulario de las cuentas de un entorno. La contraseña del formulario siempre nace vacía. */
export function accountsForEnvironment(
  accounts: ProjectEnvironmentAccount[] | undefined,
  environmentId: string | undefined,
): EnvironmentAccountFormRow[] {
  if (!environmentId) return [];
  return (accounts ?? [])
    .filter(account => account.environmentId === environmentId)
    .map(account => ({
      documentId: account.documentId,
      role: account.role,
      username: account.username,
      password: '',
      hasPassword: account.hasPassword,
    }));
}

/** Agrupa las cuentas por entorno. Las cuentas huérfanas (entorno inexistente) se ignoran. */
export function mergeEnvironmentsWithAccounts(
  environments: ProjectEnvironment[] | undefined,
  accounts: ProjectEnvironmentAccount[] | undefined,
): EnvironmentFormRow[] {
  return (environments ?? []).map(environment => ({
    id: environment.id,
    name: environment.name,
    url: environment.url,
    accounts: accountsForEnvironment(accounts, environment.id),
  }));
}

/**
 * ¿Coincide el payload con las cuentas cargadas (mismas cuentas, sin contraseña nueva)?
 * Si es así no hace falta llamar al PUT.
 */
export function isPayloadUnchanged(
  payload: EnvironmentAccountPayload[],
  loaded: ProjectEnvironmentAccount[],
): boolean {
  if (payload.length !== loaded.length) return false;
  const byId = new Map(loaded.map(account => [account.documentId, account]));
  return payload.every(item => {
    if (item.password !== undefined || !item.documentId) return false;
    const current = byId.get(item.documentId);
    return (
      !!current &&
      current.environmentId === item.environmentId &&
      current.role === item.role &&
      current.username === item.username
    );
  });
}

/**
 * Construye el cuerpo del PUT (reemplazo total) a partir de las filas del formulario.
 * - Descarta las filas de cuenta totalmente vacías y las de un entorno que no se guarda.
 * - `password` vacío: se OMITE la clave. Con texto: se envía tal cual, sin recortar.
 */
export function buildEnvironmentAccountsPayload(
  rows: unknown,
  validEnvironmentIds?: ReadonlySet<string>,
): EnvironmentAccountPayload[] {
  if (!Array.isArray(rows)) return [];

  const payload: EnvironmentAccountPayload[] = [];
  for (const row of rows as Array<EnvironmentFormRow | undefined>) {
    const environmentId = typeof row?.id === 'string' ? row.id : '';
    if (!environmentId) continue;
    if (validEnvironmentIds && !validEnvironmentIds.has(environmentId)) continue;
    if (!Array.isArray(row?.accounts)) continue;

    for (const account of row.accounts) {
      if (!account || isEmptyAccountRow(account)) continue;
      const role = normalizeAccountRole(account.role);
      const username = typeof account.username === 'string' ? account.username.trim() : '';
      // La validación del formulario ya exige rol y usuario; esto es una red de seguridad.
      if (!role || !username) continue;

      const item: EnvironmentAccountPayload = { environmentId, role, username };
      if (typeof account.documentId === 'string' && account.documentId) {
        item.documentId = account.documentId;
      }
      if (typeof account.password === 'string' && account.password !== '') {
        item.password = account.password;
      }
      payload.push(item);
    }
  }
  return payload;
}
