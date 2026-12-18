import dayjs from 'dayjs';

/** Ids de proyecto por petición, para no pasarse de la longitud de URL. */
export const WORKSPACE_PLAN_PROJECT_BATCH = 30;
/** Margen alrededor del año visible: una hora convertida de zona puede caer en el día vecino. */
export const WORKSPACE_PLAN_DATE_MARGIN_DAYS = 14;

export function workspacePlanDateRange(year: number) {
  const start = dayjs(`${year}-01-01`).subtract(WORKSPACE_PLAN_DATE_MARGIN_DAYS, 'day');
  const end = dayjs(`${year}-12-31`).add(WORKSPACE_PLAN_DATE_MARGIN_DAYS, 'day');
  return { from: start.format('YYYY-MM-DD'), to: end.format('YYYY-MM-DD') };
}

/**
 * Parámetros de cada petición de eventos de varios proyectos. Nunca sin filtro de proyecto
 * (lista vacía = ninguna petición) y sin filtrar por organización, que el saneado de Strapi rechaza.
 */
export function buildWorkspacePlanQueries(projectDocumentIds: string[], year: number) {
  const ids = [...new Set(projectDocumentIds.filter(Boolean))];
  const { from, to } = workspacePlanDateRange(year);
  const queries: Array<Record<string, string>> = [];
  for (let start = 0; start < ids.length; start += WORKSPACE_PLAN_PROJECT_BATCH) {
    const params: Record<string, string> = {
      'filters[date][$gte]': from,
      'filters[date][$lte]': to,
    };
    ids.slice(start, start + WORKSPACE_PLAN_PROJECT_BATCH).forEach((id, index) => {
      params[`filters[project][documentId][$in][${index}]`] = id;
    });
    queries.push(params);
  }
  return queries;
}
