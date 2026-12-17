import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { getProjectArchivedEventName, type ProjectArchivedDetail } from '../../../config/http';
import { invalidateWorkspaceCache } from '../../workspace/services/workspaceService';

/**
 * Otra persona archivó el proyecto mientras se editaba y la API rechazó la escritura
 * (409 `PROJECT_ARCHIVED`): se avisa con el mensaje del servidor y se refresca el espacio
 * de trabajo para que la pantalla pase a solo lectura.
 */
export function useProjectArchivedRefresh(notify: (text: string) => void) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;

    const eventName = getProjectArchivedEventName();
    const handleArchived = (event: Event) => {
      invalidateWorkspaceCache();
      void queryClient.invalidateQueries({ queryKey: ['workspace'] });
      void queryClient.invalidateQueries({ queryKey: ['projects'] });
      const detail = (event as CustomEvent<ProjectArchivedDetail>).detail;
      if (detail?.message) notify(detail.message);
    };

    window.addEventListener(eventName, handleArchived);
    return () => window.removeEventListener(eventName, handleArchived);
  }, [notify, queryClient]);
}
