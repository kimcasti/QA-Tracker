import { useTranslation } from 'react-i18next';
import { labelCalendarEventType } from '../../../i18n/labels';
import type { CalendarEntry, CalendarScope } from '../types';
import { formatTimeRangeLabel } from '../utils/dateFormats';
import { conflictHelpText } from '../utils/conflicts';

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
  const { t } = useTranslation();
  const { plan, local } = entry;
  return (
    <div className="space-y-1">
      <div className="font-semibold">{plan.title}</div>
      {scope === 'workspace' && entry.project && <div>{t('workspace.calendar.tip.project', { name: entry.project.name })}</div>}
      <div>{labelCalendarEventType(plan.eventType)}</div>
      {local.time && (
        <div>
          {t('workspace.calendar.tip.time', { range: formatTimeRangeLabel(local.time, local.endTime) })}
          {local.timezoneUnconfirmed ? t('workspace.calendar.tip.zone_unconfirmed') : ''}
        </div>
      )}
      {plan.owner && <div>{t('workspace.calendar.tip.owner', { name: plan.owner })}</div>}
      {plan.sprint && <div>{t('workspace.calendar.tip.sprint', { name: plan.sprint })}</div>}
      {conflictSummary && (
        <div>
          <div className="font-semibold">{conflictSummary}</div>
          <div className="text-xs opacity-80">{conflictHelpText()}</div>
        </div>
      )}
    </div>
  );
}
