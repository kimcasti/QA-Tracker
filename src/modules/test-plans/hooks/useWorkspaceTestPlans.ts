import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { getWorkspaceTestPlans } from '../services/testPlansService';

/**
 * Eventos de varios proyectos de una organización para un año. La clave empieza por 'test-plans'
 * para que las invalidaciones de guardar y borrar también la alcancen.
 */
export function useWorkspaceTestPlans(options: {
  organizationDocumentId?: string;
  projectDocumentIds: string[];
  year: number;
}) {
  const { organizationDocumentId, year } = options;
  const ids = [...new Set(options.projectDocumentIds)].sort();
  return useQuery({
    queryKey: ['test-plans', 'workspace', organizationDocumentId, year, ids],
    queryFn: () => getWorkspaceTestPlans(ids, year),
    enabled: Boolean(organizationDocumentId) && ids.length > 0,
    // Al cambiar de año se mantiene lo anterior en pantalla hasta que llegue lo nuevo.
    placeholderData: keepPreviousData,
  });
}
