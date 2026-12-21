import { tr } from '../../../i18n/format';
import type { BugitoPose } from '../../../components/bugito/poses';
import {
  clampGuideStep,
  getBrowserGuideStorage,
  hasSeenGuide,
  markGuideSeen,
  nextGuideStep,
  previousGuideStep,
  type GuideStorage,
} from '../../../components/guides/guides';

/** Un paso de la guía: título, un párrafo corto y, si ayuda, una lista breve. */
export interface CalendarGuideStep {
  id: string;
  title: string;
  body: string;
  items?: string[];
}

export interface CalendarGuide {
  /** Código del rol de la organización para el que se escribió (`owner`, `qa-lead`...). */
  role: string;
  /** Sube la versión para que la guía vuelva a abrirse sola a quien ya la vio. */
  version: number;
  pose: BugitoPose;
  /** Nombre accesible de la guía (título del diálogo). */
  label: string;
  steps: CalendarGuideStep[];
}

export const OWNER_CALENDAR_GUIDE: CalendarGuide = {
  role: 'owner',
  version: 1,
  pose: 'owner',
  get label() { return tr('workspace.calendar.guide.label'); },
  steps: [
    {
      id: 'bienvenida',
      get title() { return tr('workspace.calendar.guide.welcome.title'); },
      get body() { return tr('workspace.calendar.guide.welcome.body'); },
    },
    {
      id: 'equipo-o-tu',
      get title() { return tr('workspace.calendar.guide.team_or_you.title'); },
      get body() { return tr('workspace.calendar.guide.team_or_you.body'); },
    },
    {
      id: 'tiempo',
      get title() { return tr('workspace.calendar.guide.time.title'); },
      get body() { return tr('workspace.calendar.guide.time.body'); },
    },
    {
      id: 'proyectos',
      get title() { return tr('workspace.calendar.guide.projects.title'); },
      get body() { return tr('workspace.calendar.guide.projects.body'); },
      get items() {
        return [
          tr('workspace.calendar.guide.projects.item1'),
        ];
      },
    },
    {
      id: 'crear',
      get title() { return tr('workspace.calendar.guide.create.title'); },
      get body() { return tr('workspace.calendar.guide.create.body'); },
      get items() {
        return [
          tr('workspace.calendar.guide.create.item1'),
          tr('workspace.calendar.guide.create.item2'),
        ];
      },
    },
    {
      id: 'cruces',
      get title() { return tr('workspace.calendar.guide.conflicts.title'); },
      get body() { return tr('workspace.calendar.guide.conflicts.body'); },
      get items() {
        return [
          tr('workspace.calendar.guide.conflicts.item1'),
          tr('workspace.calendar.guide.conflicts.item2'),
        ];
      },
    },
    {
      id: 'permisos',
      get title() { return tr('workspace.calendar.guide.permissions.title'); },
      get body() { return tr('workspace.calendar.guide.permissions.body'); },
      get items() {
        return [
          tr('workspace.calendar.guide.permissions.item1'),
          tr('workspace.calendar.guide.permissions.item2'),
          tr('workspace.calendar.guide.permissions.item3'),
          tr('workspace.calendar.guide.permissions.item4'),
        ];
      },
    },
  ],
};

const GUIDES: CalendarGuide[] = [OWNER_CALENDAR_GUIDE];

/** La guía del calendario global para un rol, o `null` si ese rol aún no tiene. */
export function getCalendarGuide(roleCode?: string | null): CalendarGuide | null {
  return GUIDES.find(guide => guide.role === roleCode) ?? null;
}

export function calendarGuideStorageKey(guide: CalendarGuide, userId: string | number): string {
  return `qa_calendar_guide_v${guide.version}:${userId}`;
}


// La lógica de almacenamiento y de pasos es la genérica de `components/guides`.
export { getBrowserGuideStorage, clampGuideStep, nextGuideStep, previousGuideStep };
export type { GuideStorage };
export const hasSeenCalendarGuide = hasSeenGuide;
export const markCalendarGuideSeen = markGuideSeen;

/** Se abre sola solo si el rol tiene guía, hay usuario y todavía no la vio. */
export function shouldAutoOpenCalendarGuide(options: {
  roleCode?: string | null;
  userId?: string | number | null;
  storage: GuideStorage | null;
}): boolean {
  const guide = getCalendarGuide(options.roleCode);
  if (!guide || options.userId === undefined || options.userId === null || options.userId === '') return false;
  return !hasSeenCalendarGuide(options.storage, calendarGuideStorageKey(guide, options.userId));
}
