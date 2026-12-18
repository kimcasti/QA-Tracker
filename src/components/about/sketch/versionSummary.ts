/** Redacción pura del resumen de una versión de bocetos (sin React, para poder probarla). */

export const SUMMARY_REQUEST_MAX = 80;

export interface VersionSummaryInput {
  screenTitles: string[];
  /** ISO de creación. */
  createdAt: string;
  /** Etiqueta ya redactada de la librería de diseño (p. ej. «Ant Design 5.x»); vacía o ausente si no hay. */
  libraryLabel?: string | null;
  /** Solo si la versión nace de una ampliación: títulos de las pantallas añadidas (las marcadas «Nueva»). */
  addedTitles?: string[];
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
  return `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}`;
}

export function formatCreated(iso: string, timeZone?: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const day = date.toLocaleDateString('es', { timeZone });
  const time = date.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone });
  return `el ${day} a las ${time}`;
}

export function buildVersionSummary(input: VersionSummaryInput): VersionSummary {
  const total = input.screenTitles.length;
  const names = joinScreenNames(input.screenTitles);
  const addedCount = input.addedTitles?.length ?? 0;
  const created = formatCreated(input.createdAt, input.timeZone);
  const tail: string[] = [];
  if (created) tail.push(`${addedCount > 0 ? 'Se creó' : 'Se generó'} ${created}.`);
  if (input.libraryLabel) tail.push(`Usa la librería ${input.libraryLabel}.`);
  const addedNames = joinScreenNames(input.addedTitles ?? []);
  return {
    lead: 'Esta versión tiene ',
    count: `${total} ${total === 1 ? 'pantalla' : 'pantallas'}`,
    afterCount: `${names ? `: ${names}` : ''}.`,
    addedLead: addedCount > 0 ? (addedCount === 1 ? 'Se añadió' : 'Se añadieron') : '',
    added: addedCount > 0 ? `${addedCount} ${addedCount === 1 ? 'pantalla nueva' : 'pantallas nuevas'}` : '',
    rest: `${addedCount > 0 ? `${addedNames ? `: ${addedNames}` : ''}.` : ''}${tail.length ? ` ${tail.join(' ')}` : ''}`,
  };
}

/** Texto plano completo, para pruebas y lectores. */
export function summaryText(summary: VersionSummary): string {
  const added = summary.added ? ` ${summary.addedLead} ${summary.added}` : '';
  return `${summary.lead}${summary.count}${summary.afterCount}${added}${summary.rest}`;
}
