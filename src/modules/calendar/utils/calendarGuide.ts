import type { BugitoPose } from '../../../components/bugito/poses';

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
  label: 'Guía del calendario para el Owner',
  steps: [
    {
      id: 'bienvenida',
      title: '¡Hola! Soy Bugito Owner',
      body: 'Este es el calendario de toda tu organización: reúne los eventos de todos tus proyectos en un solo lugar. Te enseño a usarlo en un minuto.',
    },
    {
      id: 'equipo-o-tu',
      title: 'Equipo o solo tú',
      body: '«Calendario del equipo» muestra todo lo de los proyectos. «Mi calendario», solo los eventos donde eres responsable o participante.',
    },
    {
      id: 'tiempo',
      title: 'Muévete por el tiempo',
      body: 'Cambia entre Mes, Semana, Día, Agenda y Año. Usa «Hoy», las flechas o el selector de fecha para saltar.',
    },
    {
      id: 'proyectos',
      title: 'Cada proyecto, su color',
      body: 'El punto de color dice de qué proyecto es cada evento. Filtra por proyecto o, en «Calendario del equipo», también por persona.',
      items: [
        'Los proyectos archivados (los que ya terminaron) no salen en el calendario. Si quieres ver sus eventos, activa «Incluir archivados»: podrás consultarlos, pero no cambiarlos.',
      ],
    },
    {
      id: 'crear',
      title: 'Crea eventos',
      body: 'Pulsa «Nuevo evento» y elige el proyecto, o en Semana y Día pulsa una hora libre.',
      items: [
        'Guardamos la zona horaria: cada persona ve el evento en su hora local.',
        'Funciona igual en Puerto Rico, Venezuela, Colombia o Perú.',
      ],
    },
    {
      id: 'cruces',
      title: 'Evita los cruces',
      body: 'Si asignas a alguien que ya está ocupado, te aviso antes de guardar; tú decides si sigues.',
      items: [
        'El triángulo rojo marca los cruces, y «Solo cruces» los reúne.',
        'Los calculo con los eventos que puedes ver.',
      ],
    },
    {
      id: 'permisos',
      title: 'Lo que puedes hacer como Owner',
      body: 'Puedes crear, editar y borrar eventos en todos los proyectos activos de la organización.',
      items: [
        'QA Lead y QA Engineer pueden lo mismo que tú.',
        'Manager también, pero solo en los proyectos a los que lo asignes.',
        'Viewer solo consulta, y solo en los proyectos asignados.',
        'Los proyectos archivados son de solo lectura para todos.',
      ],
    },
  ],
};

const GUIDES: CalendarGuide[] = [OWNER_CALENDAR_GUIDE];

/** La guía del calendario global para un rol, o `null` si ese rol aún no tiene. */
export function getCalendarGuide(roleCode?: string | null): CalendarGuide | null {
  return GUIDES.find(guide => guide.role === roleCode) ?? null;
}

/** Lo mínimo de `Storage` que usa la guía (permite probarla sin navegador). */
export interface GuideStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function calendarGuideStorageKey(guide: CalendarGuide, userId: string | number): string {
  return `qa_calendar_guide_v${guide.version}:${userId}`;
}

/** `localStorage` si el navegador lo deja usar; `null` si no (modo privado, cookies bloqueadas...). */
export function getBrowserGuideStorage(): GuideStorage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

/** Con cualquier fallo de lectura se da por vista: ante la duda, la guía no se abre sola. */
export function hasSeenCalendarGuide(storage: GuideStorage | null, key: string): boolean {
  if (!storage) return true;
  try {
    return storage.getItem(key) !== null;
  } catch {
    return true;
  }
}

export function markCalendarGuideSeen(storage: GuideStorage | null, key: string): void {
  if (!storage) return;
  try {
    storage.setItem(key, new Date().toISOString());
  } catch {
    // Sin almacenamiento no se recuerda, y la guía no se abre sola, así que no molesta.
  }
}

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

export function clampGuideStep(index: number, total: number): number {
  if (total <= 0) return 0;
  return Math.min(Math.max(Math.trunc(index) || 0, 0), total - 1);
}

export function nextGuideStep(index: number, total: number): number {
  return clampGuideStep(index + 1, total);
}

export function previousGuideStep(index: number, total: number): number {
  return clampGuideStep(index - 1, total);
}
