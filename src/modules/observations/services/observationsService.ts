import { Http } from '../../../config/http';
import type { StrapiEntityResponse, StrapiListResponse } from '../../shared/services/strapi';
import type {
  ObservationDetailDto,
  ObservationListItemDto,
  ObservationSourceDto,
  ObservationSourceUpdateBody,
  ObservationStatusUpdateBody,
  ObservationSummaryDto,
} from '../types/api';
import type {
  Observation,
  ObservationDetail,
  ObservationListQuery,
  ObservationPage,
  ObservationSource,
  ObservationSourceChange,
  ObservationStatusChange,
  ObservationSummary,
} from '../types/model';
import {
  OBSERVATIONS_PAGE_SIZE,
  buildObservationListParams,
  mapObservation,
  mapObservationDetail,
  mapObservationSource,
} from '../utils/observationMapping';
import { requiresConclusion } from '../utils/observationRules';
import { mapObservationSummary } from '../utils/observationSummary';

export { OBSERVATIONS_PAGE_SIZE, buildObservationListParams, mapObservation, mapObservationDetail, mapObservationSource };

export async function listObservations(query: ObservationListQuery): Promise<ObservationPage> {
  const response = await Http.get<StrapiListResponse<ObservationListItemDto>>('/api/observations', {
    params: buildObservationListParams(query),
  });
  const pagination = response.data.meta?.pagination;
  const items = (response.data.data || []).map(mapObservation);
  return {
    items,
    page: pagination?.page ?? query.page ?? 1,
    pageSize: pagination?.pageSize ?? query.pageSize ?? OBSERVATIONS_PAGE_SIZE,
    pageCount: pagination?.pageCount ?? 1,
    total: pagination?.total ?? items.length,
  };
}

export async function getObservation(documentId: string): Promise<ObservationDetail> {
  const response = await Http.get<StrapiEntityResponse<ObservationDetailDto>>(
    `/api/observations/${encodeURIComponent(documentId)}`,
  );
  return mapObservationDetail(response.data.data);
}

export async function updateObservationStatus(
  documentId: string,
  change: ObservationStatusChange,
): Promise<void> {
  const data: ObservationStatusUpdateBody = { status: change.status };
  if (requiresConclusion(change.status)) data.conclusion = change.conclusion?.trim();
  // Decisión: no se lee la respuesta del PUT (su forma no está fijada en el contrato); los hooks invalidan y recargan.
  await Http.put(`/api/observations/${encodeURIComponent(documentId)}`, { data });
}

export async function deleteObservation(documentId: string): Promise<void> {
  await Http.delete(`/api/observations/${encodeURIComponent(documentId)}`);
}

export async function getObservationSource(projectDocumentId: string): Promise<ObservationSource> {
  const response = await Http.get<StrapiEntityResponse<ObservationSourceDto>>(
    `/api/projects/${encodeURIComponent(projectDocumentId)}/observation-source`,
  );
  return mapObservationSource(response.data.data);
}

export async function rotateObservationSource(projectDocumentId: string): Promise<ObservationSource> {
  const response = await Http.post<StrapiEntityResponse<ObservationSourceDto>>(
    `/api/projects/${encodeURIComponent(projectDocumentId)}/observation-source`,
  );
  return mapObservationSource(response.data.data);
}

export async function updateObservationSource(
  projectDocumentId: string,
  change: ObservationSourceChange,
): Promise<ObservationSource> {
  // Parcial: solo se envía el campo presente.
  const body: ObservationSourceUpdateBody = {};
  if (typeof change.recordingEnabled === 'boolean') body.recordingEnabled = change.recordingEnabled;
  if (typeof change.uatEnabled === 'boolean') body.uatEnabled = change.uatEnabled;
  const response = await Http.put<StrapiEntityResponse<ObservationSourceDto>>(
    `/api/projects/${encodeURIComponent(projectDocumentId)}/observation-source`,
    { data: body },
  );
  return mapObservationSource(response.data.data);
}

export async function getObservationSummary(): Promise<ObservationSummary> {
  const response = await Http.get<StrapiEntityResponse<ObservationSummaryDto>>('/api/observation-summary');
  return mapObservationSummary(response.data?.data);
}
