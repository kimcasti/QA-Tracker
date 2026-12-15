import { useQuery } from '@tanstack/react-query';
import { getEnvironmentAccounts } from '../services/environmentAccountsService';

export const environmentAccountsQueryKey = (projectDocumentId?: string) =>
  ['project-environment-accounts', projectDocumentId] as const;

/**
 * Lista de cuentas de prueba (sin contraseñas). La revelación de una contraseña NO pasa por aquí:
 * es una llamada directa al servicio para que el valor no entre en la caché de React Query.
 */
export function useEnvironmentAccounts(projectDocumentId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: environmentAccountsQueryKey(projectDocumentId),
    queryFn: () => getEnvironmentAccounts(projectDocumentId as string),
    enabled: enabled && Boolean(projectDocumentId),
  });
}
