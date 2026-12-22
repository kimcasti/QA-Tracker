/** Redacción pura del resumen de una versión de bocetos (sin React, para poder probarla). */

import { currentLanguage, localeFor, tr } from '../../../i18n/format';

export const SUMMARY_REQUEST_MAX = 80;

export interface VersionSummaryInput {
  screenTitles: string[];
  /** ISO de creación. */
  createdAt: string;
  /** Etiqueta ya redactada de la librería de diseño (p. ej. «Ant Design 5.x»); vacía o ausente si no hay. */
  libraryLabel?: string | null;
  /** Solo si la versión nace de una ampliación: títulos de las pantallas añadidas (las marcadas «Nueva»). */
  addedTitles?: string[];
  /** Nombres únicos de los componentes de la librería usados en la versión; solo se mencionan si hay `libraryLabel`. */
  components?: string[];
  /** Zona horaria; por defecto la del navegador. */
  timeZone?: string;
}

export interface VersionSummary {
  /** «Esta versión tiene » */
  lead: string;
  /** «7 pantallas», para resaltarlo. */
  count: string;
  /** Lo que sigue al recuento, hasta la frase de lo añadido (puede quedar vacío). */
  afterCount: string;
  /** «Se añadió» o «Se añadieron»; vacío sin ampliación. */
  addedLead: string;
  /** «1 pantalla nueva», para resaltarlo; vacío sin ampliación. */
  added: string;
  /** Lo que sigue a lo añadido (fecha y librería). */
  rest: string;
}

export function clip(text: string, max: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
}

/** «A», «A y B», «A, B y C»: todos los nombres, sin recorte. */
export function joinScreenNames(titles: string[]): string {
  const names = titles.map(title => title.trim()).filter(Boolean);
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} ${tr('project.about.sketch.and')} ${names[names.length - 1]}`;
}

export const SUMMARY_COMPONENTS_MAX = 12;

/** «Componentes: A, B y C.»; con más de 12, los 12 primeros y «… y N más.». Vacío sin componentes. */
function componentsPhrase(components: string[]): string {
  const names = components.map(name => name.trim()).filter(Boolean);
  if (!names.length) return '';
  if (names.length <= SUMMARY_COMPONENTS_MAX) return tr('project.about.sketch.components_phrase', { names: joinScreenNames(names) });
  return tr('project.about.sketch.components_more', { names: names.slice(0, SUMMARY_COMPONENTS_MAX).join(', '), count: names.length - SUMMARY_COMPONENTS_MAX });
}

export function formatCreated(iso: string, timeZone?: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const day = date.toLocaleDateString(localeFor('es'), { timeZone });
  const time = date.toLocaleTimeString(localeFor('es'), {
    hour: '2-digit',
    minute: '2-digit',
    ...(currentLanguage() === 'es' ? { hour12: false } : {}),
    timeZone,
  });
  return tr('project.about.sketch.created_at', { day, time });
}

export function buildVersionSummary(input: VersionSummaryInput): VersionSummary {
  const total = input.screenTitles.length;
  const names = joinScreenNames(input.screenTitles);
  const addedCount = input.addedTitles?.length ?? 0;
  const created = formatCreated(input.createdAt, input.timeZone);
  const tail: string[] = [];
  if (created) tail.push(tr(addedCount > 0 ? 'project.about.sketch.created' : 'project.about.sketch.generated', { when: created }));
  if (input.libraryLabel) {
    tail.push(tr('project.about.sketch.uses_library', { name: input.libraryLabel }));
    const phrase = componentsPhrase(input.components ?? []);
    if (phrase) tail.push(phrase);
  }
  const addedNames = joinScreenNames(input.addedTitles ?? []);
  return {
    lead: tr('project.about.sketch.summary_lead'),
    count: tr('project.about.sketch.screens_count', { count: total }),
    afterCount: `${names ? `: ${names}` : ''}.`,
    addedLead: addedCount > 0 ? tr('project.about.sketch.added_lead', { count: addedCount }) : '',
    added: addedCount > 0 ? tr('project.about.sketch.new_screens_count', { count: addedCount }) : '',
    rest: `${addedCount > 0 ? `${addedNames ? `: ${addedNames}` : ''}.` : ''}${tail.length ? ` ${tail.join(' ')}` : ''}`,
  };
}

/** Texto plano completo, para pruebas y lectores. */
export function summaryText(summary: VersionSummary): string {
  const added = summary.added ? ` ${summary.addedLead} ${summary.added}` : '';
  return `${summary.lead}${summary.count}${summary.afterCount}${added}${summary.rest}`;
}
