import type { CalendarEntry, CalendarScope } from '../types';
import { labelCalendarEventType } from '../../../i18n/labels';
import { tr } from '../../../i18n/format';
import { formatTimeLabel } from './dateFormats';

/**
 * Texto que leen los lectores de pantalla en el botón de un evento (celda del mes, bloque de
 * semana y día). `conflictSummary` es el texto de `formatConflictSummary`, si hay cruce.
 */
export function buildEventAriaLabel(entry: CalendarEntry, scope: CalendarScope, conflictSummary?: string): string {
  const { plan, local } = entry;
  return `${scope === 'workspace' && entry.project ? `${entry.project.name}, ` : ''}${labelCalendarEventType(plan.eventType)}: ${plan.title}${
    local.time ? `, ${formatTimeLabel(local.time)}` : ''
  }${local.timezoneUnconfirmed ? `, ${tr('workspace.calendar.zone_unconfirmed')}` : ''}${conflictSummary ? `, ${conflictSummary}` : ''}`;
}
