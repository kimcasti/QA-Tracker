import { useWorkspaceAccess } from '../../workspace/hooks/useWorkspaceAccess';
import CalendarView from './CalendarView';

// Página de /calendar. Los permisos generales de crear y de editar se deciden aquí, en un solo sitio;
// el calendario aplica además las restricciones por proyecto. Developer y Designer solo consultan:
// no crean desde el calendario global (sí en el de cada proyecto) y nunca editan.
export default function WorkspaceCalendarPage() {
  const { canCreateEventsFromGlobalCalendar, canEditEvents } = useWorkspaceAccess();

  return (
    <CalendarView
      scope="workspace"
      canCreateEvents={canCreateEventsFromGlobalCalendar}
      canEditEvents={canEditEvents}
    />
  );
}
