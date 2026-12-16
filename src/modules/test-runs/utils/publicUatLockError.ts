export const PUBLIC_UAT_SESSION_ACTIVE_CODE = 'PUBLIC_UAT_SESSION_ACTIVE';

/** Detecta el 403 que la API devuelve al editar una ejecución con sesión UAT pública activa. */
export function isPublicUatLockError(error: unknown): boolean {
  const code = (error as { response?: { data?: { error?: { details?: { code?: unknown } } } } } | null | undefined)
    ?.response?.data?.error?.details?.code;
  return code === PUBLIC_UAT_SESSION_ACTIVE_CODE;
}
