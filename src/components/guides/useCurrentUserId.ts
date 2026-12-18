import { useWorkspace } from '../../modules/workspace/hooks/useWorkspace';

/** Id de la persona con sesión, como texto (la clave de «guía ya vista»), o `undefined` mientras carga. */
export function useCurrentUserId(): string | undefined {
  const { data: workspace } = useWorkspace();
  const id = workspace?.user?.id;
  return id !== undefined && id !== null ? String(id) : undefined;
}
