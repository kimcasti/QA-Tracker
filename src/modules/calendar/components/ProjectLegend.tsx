import type { CalendarEntry } from '../types';
import { countEntriesByProject } from '../utils/workspaceCalendar';
import { ProjectDot } from './AgendaPanel';

/** Leyenda del calendario del workspace: marca, nombre y nº de eventos del periodo, solo con eventos. */
export function ProjectLegend({ entries }: { entries: CalendarEntry[] }) {
  const items = countEntriesByProject(entries);
  if (items.length === 0) return null;
  return (
    <ul className="m-0 flex min-w-0 list-none flex-wrap gap-2 p-0 lg:justify-end">
      {items.map(({ project, count }) => (
        <li
          key={project.key}
          className="inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-full border border-qa-border bg-qa-card px-3 py-1 text-xs text-qa-text"
        >
          <ProjectDot marker={project.marker} />
          <span className="min-w-0 max-w-[14rem] truncate" title={project.name}>
            {project.name}
          </span>
          <span className="font-semibold">{count}</span>
        </li>
      ))}
    </ul>
  );
}
