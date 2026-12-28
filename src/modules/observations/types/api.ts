import type { ObservationContext, ObservationResult, ObservationStatus } from './contract';

/** Elemento del listado: solo campos ligeros. */
export interface ObservationListItemDto {
  documentId: string;
  reporterName: string;
  reporterEmail: string;
  result: ObservationResult;
  category?: string | null;
  noteText?: string | null;
  hasScreenshot?: boolean;
  hasRecording?: boolean;
  route?: string | null;
  module?: string | null;
  sourceApp?: string | null;
  status: ObservationStatus;
  createdAt: string;
  updatedAt?: string | null;
  resolvedAt?: string | null;
}

export interface ObservationDetailDto extends ObservationListItemDto {
  reporterExternalId?: string | null;
  noteHtml?: string | null;
  screenshot?: string | null;
  recording?: string | null;
  context?: ObservationContext | null;
  sourceOrigin?: string | null;
  conclusion?: string | null;
  resolvedBy?: { username: string } | null;
}

export interface ObservationSourceDto {
  ingestKey: string | null;
  createdAt: string | null;
  recordingEnabled?: boolean;
  uatEnabled?: boolean;
}

/** Cambio parcial: solo viaja el campo que cambia. */
export interface ObservationSourceUpdateBody {
  recordingEnabled?: boolean;
  uatEnabled?: boolean;
}

export interface ObservationStatusUpdateBody {
  status: ObservationStatus;
  conclusion?: string;
}

/** GET /api/observation-summary: pendientes por proyecto. */
export interface ObservationSummaryItemDto {
  documentId: string;
  reporterName: string;
  result: ObservationResult;
  category?: string | null;
  excerpt: string;
  hasScreenshot: boolean;
  hasRecording: boolean;
  createdAt: string;
}

export interface ObservationSummaryProjectDto {
  projectDocumentId: string;
  projectKey: string;
  projectName: string;
  pendingCount: number;
  latestAt: string;
  latest: ObservationSummaryItemDto[];
}

export interface ObservationSummaryDto {
  totalPending: number;
  projects: ObservationSummaryProjectDto[];
}
