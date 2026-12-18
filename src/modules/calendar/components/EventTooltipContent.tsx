import type { CalendarEntry, CalendarScope } from '../types';
import { formatTimeRangeLabel } from '../utils/dateFormats';
import { CONFLICT_HELP_TEXT } from '../utils/conflicts';

/** Contenido del tooltip de un evento; lo comparten la celda del mes y los bloques de semana y día. */
export function EventTooltipContent({
  entry,
  scope,
  conflictSummary,
}: {
  entry: CalendarEntry;
  scope: CalendarScope;
  conflictSummary?: string;
}) {
  const { plan, local } = entry;
  return (
    <div className="space-y-1">
      <div className="font-semibold">{plan.title}</div>
      {scope === 'workspace' && entry.project && <div>Proyecto: {entry.project.name}</div>}
      <div>{plan.eventType}</div>
      {local.time && (
        <div>
          Hora: {formatTimeRangeLabel(local.time, local.endTime)}
          {local.timezoneUnconfirmed ? ' (zona sin confirmar)' : ''}
        </div>
      )}
      {plan.owner && <div>Responsable: {plan.owner}</div>}
      {plan.sprint && <div>Sprint: {plan.sprint}</div>}
      {conflictSummary && (
        <div>
          <div className="font-semibold">{conflictSummary}</div>
          <div className="text-xs opacity-80">{CONFLICT_HELP_TEXT}</div>
        </div>
      )}
    </div>
  );
}
