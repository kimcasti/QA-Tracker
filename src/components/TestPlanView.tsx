import CalendarView from '../modules/calendar/components/CalendarView';
import { useWorkspaceAccess } from '../modules/workspace/hooks/useWorkspaceAccess';

// Envoltorio del calendario del proyecto. Los permisos de crear y de editar se deciden aquí,
// en un solo sitio, y entran al calendario como dos valores independientes.
export default function TestPlanView({ projectId }: { projectId?: string }) {
  const { isViewer } = useWorkspaceAccess();
  const canCreateEvents = !isViewer;
  const canEditEvents = !isViewer;

  return (
    <CalendarView
      scope="project"
      projectId={projectId}
      canCreateEvents={canCreateEvents}
      canEditEvents={canEditEvents}
    />
  );
}
