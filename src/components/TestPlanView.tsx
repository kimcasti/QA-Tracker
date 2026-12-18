import CalendarView from '../modules/calendar/components/CalendarView';
import { useWorkspaceAccess } from '../modules/workspace/hooks/useWorkspaceAccess';

// Envoltorio del calendario del proyecto. Los permisos de crear y de editar se deciden aquí,
// en un solo sitio, y entran al calendario como dos valores independientes. Developer y Designer
// crean eventos del proyecto, pero no los editan ni los eliminan (nota «Solo crear»).
export default function TestPlanView({ projectId }: { projectId?: string }) {
  const { canCreateEvents, canEditEvents } = useWorkspaceAccess();

  return (
    <CalendarView
      scope="project"
      projectId={projectId}
      canCreateEvents={canCreateEvents}
      canEditEvents={canEditEvents}
    />
  );
}
