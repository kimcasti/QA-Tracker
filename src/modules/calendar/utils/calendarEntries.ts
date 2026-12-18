import type { TestPlan } from '../../../types';
import type { CalendarEntry, CalendarProject } from '../types';
import { localizeEvent } from './eventTime';

// Se agrupa, ordena y cuenta con la fecha y la hora locales (las de quien mira).
export function compareEntries(a: CalendarEntry, b: CalendarEntry) {
  if (a.local.date !== b.local.date) return a.local.date < b.local.date ? -1 : 1;
  if (a.local.time && b.local.time) {
    return a.local.time < b.local.time ? -1 : a.local.time > b.local.time ? 1 : 0;
  }
  if (a.local.time) return -1;
  if (b.local.time) return 1;
  return 0;
}

/** Eventos localizados y ordenados. Con `projectsByKey` (workspace) cada uno lleva su proyecto; sin él, no. */
export function buildCalendarEntries(
  plans: readonly TestPlan[],
  viewerTimeZone: string | undefined,
  projectsByKey?: ReadonlyMap<string, CalendarProject>,
): CalendarEntry[] {
  const entries: CalendarEntry[] = [];
  plans.forEach(plan => {
    const local = localizeEvent(plan, viewerTimeZone);
    if (!projectsByKey) {
      entries.push({ plan, local });
      return;
    }
    const project = projectsByKey.get(plan.projectId);
    if (project) entries.push({ plan, local, project });
  });
  return entries.sort(compareEntries);
}
