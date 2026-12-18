import type { CalendarViewProps } from '../types';
import { ProjectCalendar } from './ProjectCalendar';
import { WorkspaceCalendar } from './WorkspaceCalendar';

/** Entrada única del calendario: el de un proyecto o el de todo el workspace. */
export default function CalendarView(props: CalendarViewProps) {
  return props.scope === 'workspace' ? <WorkspaceCalendar {...props} /> : <ProjectCalendar {...props} />;
}
