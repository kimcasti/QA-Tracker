import { useWorkspaceAccess } from '../../workspace/hooks/useWorkspaceAccess';
import CalendarView from './CalendarView';

// Página de /calendar. Los permisos generales de crear y de editar se deciden aquí, en un solo sitio
// (hoy ambos son «no ser Viewer»); el calendario aplica además las restricciones por proyecto.
export default function WorkspaceCalendarPage() {
  const { isViewer } = useWorkspaceAccess();
  const canCreateEvents = !isViewer;
  const canEditEvents = !isViewer;

  return (
    <CalendarView scope="workspace" canCreateEvents={canCreateEvents} canEditEvents={canEditEvents} />
  );
}
