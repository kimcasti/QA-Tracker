import type { ObservationDetailDto, ObservationListItemDto, ObservationSourceDto } from '../types/api';
import type { Observation, ObservationDetail, ObservationListQuery, ObservationSource } from '../types/model';

export const OBSERVATIONS_PAGE_SIZE = 10;

const optional = (value?: string | null) => (value ? value : undefined);

export function buildObservationListParams(query: ObservationListQuery) {
  const params: Record<string, string | number> = {
    'filters[project][documentId][$eq]': query.projectDocumentId,
    'pagination[page]': query.page && query.page > 0 ? query.page : 1,
    'pagination[pageSize]': query.pageSize && query.pageSize > 0 ? query.pageSize : OBSERVATIONS_PAGE_SIZE,
    'pagination[withCount]': 'true',
    sort: 'createdAt:desc',
  };
  if (query.status) params['filters[status][$eq]'] = query.status;
  const search = query.search?.trim();
  if (search) {
    params['filters[$or][0][reporterName][$containsi]'] = search;
    params['filters[$or][1][reporterEmail][$containsi]'] = search;
  }
  return params;
}

export function mapObservation(dto: ObservationListItemDto): Observation {
  return {
    documentId: dto.documentId,
    reporterName: dto.reporterName || '',
    reporterEmail: dto.reporterEmail || '',
    result: dto.result,
    category: optional(dto.category),
    noteText: dto.noteText || '',
    hasScreenshot: Boolean(dto.hasScreenshot),
    hasRecording: Boolean(dto.hasRecording),
    route: optional(dto.route),
    module: optional(dto.module),
    sourceApp: optional(dto.sourceApp),
    status: dto.status,
    createdAt: dto.createdAt,
    updatedAt: optional(dto.updatedAt),
    resolvedAt: optional(dto.resolvedAt),
  };
}

export function mapObservationDetail(dto: ObservationDetailDto): ObservationDetail {
  return {
    ...mapObservation(dto),
    reporterExternalId: optional(dto.reporterExternalId),
    noteHtml: dto.noteHtml || '',
    screenshot: dto.screenshot || null,
    recording: dto.recording || null,
    context: dto.context || null,
    sourceOrigin: optional(dto.sourceOrigin),
    conclusion: optional(dto.conclusion),
    resolvedByName: optional(dto.resolvedBy?.username),
  };
}

/** Tolera un servidor antiguo: sin `recordingEnabled` / `uatEnabled` o sin datos, ambas opciones están desactivadas. */
export function mapObservationSource(dto?: Partial<ObservationSourceDto> | null): ObservationSource {
  return {
    ingestKey: dto?.ingestKey ?? null,
    createdAt: dto?.createdAt ?? null,
    recordingEnabled: dto?.recordingEnabled === true,
    uatEnabled: dto?.uatEnabled === true,
  };
}
