import { Http } from '../../../config/http';
import type { ProjectEnvironmentAccount } from '../../../types';
import type { EnvironmentAccountPayload } from '../utils/environmentAccounts';

function accountsPath(projectDocumentId: string) {
  return `/api/projects/${encodeURIComponent(projectDocumentId)}/environment-accounts`;
}

/** Lectura tolerante: descarta lo que no sea una cuenta bien formada. Nunca lanza. */
export function parseEnvironmentAccounts(value: unknown): ProjectEnvironmentAccount[] {
  if (!Array.isArray(value)) return [];

  const accounts: ProjectEnvironmentAccount[] = [];
  for (const item of value) {
    if (typeof item !== 'object' || item === null) continue;
    const { documentId, environmentId, role, username, hasPassword } = item as Record<
      string,
      unknown
    >;
    if (typeof documentId !== 'string' || !documentId) continue;
    if (typeof environmentId !== 'string' || !environmentId) continue;
    if (typeof role !== 'string' || typeof username !== 'string') continue;
    accounts.push({ documentId, environmentId, role, username, hasPassword: hasPassword === true });
  }
  return accounts;
}

/** Mensaje de error enviado por el servidor (en español en la validación), o `''` si no hay. */
export function serverErrorMessage(error: unknown): string {
  const response = (error as { response?: { data?: unknown } } | null)?.response;
  const data = response?.data as { error?: { message?: unknown }; message?: unknown } | undefined;
  const message = data?.error?.message ?? data?.message;
  return typeof message === 'string' ? message.trim() : '';
}

export async function getEnvironmentAccounts(
  projectDocumentId: string,
): Promise<ProjectEnvironmentAccount[]> {
  const response = await Http.get<{ data?: unknown }>(accountsPath(projectDocumentId));
  return parseEnvironmentAccounts(response.data?.data);
}

/** Reemplazo TOTAL de las cuentas del proyecto: las que no vengan en `accounts` se borran. */
export async function saveEnvironmentAccounts(
  projectDocumentId: string,
  accounts: EnvironmentAccountPayload[],
): Promise<ProjectEnvironmentAccount[]> {
  const response = await Http.put<{ data?: unknown }>(accountsPath(projectDocumentId), {
    data: { accounts },
  });
  return parseEnvironmentAccounts(response.data?.data);
}

/**
 * Devuelve la contraseña en claro. Llamada directa: el valor no debe pasar por la caché de
 * TanStack Query (ni query ni mutation) ni persistirse; el llamador lo guarda solo en estado local.
 */
export async function revealEnvironmentAccountPassword(
  projectDocumentId: string,
  accountDocumentId: string,
): Promise<string> {
  const response = await Http.post<{ data?: { password?: unknown } }>(
    `${accountsPath(projectDocumentId)}/${encodeURIComponent(accountDocumentId)}/reveal`,
  );
  const password = response.data?.data?.password;
  if (typeof password !== 'string') {
    throw new Error('No pudimos mostrar la contraseña.');
  }
  return password;
}
