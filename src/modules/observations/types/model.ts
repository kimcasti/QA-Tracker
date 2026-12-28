import type { ObservationContext, ObservationResult, ObservationStatus } from './contract';

export type { ObservationContext, ObservationResult, ObservationStatus };

export interface Observation {
  documentId: string;
  reporterName: string;
  reporterEmail: string;
  result: ObservationResult;
  category?: string;
  noteText: string;
  hasScreenshot: boolean;
  hasRecording: boolean;
  route?: string;
  module?: string;
  sourceApp?: string;
  status: ObservationStatus;
  createdAt: string;
  updatedAt?: string;
  resolvedAt?: string;
}

export interface ObservationDetail extends Observation {
  reporterExternalId?: string;
  noteHtml: string;
  screenshot: string | null;
  recording: string | null;
  context: ObservationContext | null;
  sourceOrigin?: string;
  conclusion?: string;
  resolvedByName?: string;
}

export interface ObservationPage {
  items: Observation[];
  page: number;
  pageSize: number;
  pageCount: number;
  total: number;
}

export interface ObservationSource {
  ingestKey: string | null;
  createdAt: string | null;
  /** Grabación de pantalla (10 s) activada para el proyecto. Servidor antiguo: false. */
  recordingEnabled: boolean;
  /** Sesiones UAT públicas permitidas desde el widget. Servidor antiguo: false. */
  uatEnabled: boolean;
}

export interface ObservationSourceChange {
  recordingEnabled?: boolean;
  uatEnabled?: boolean;
}

export interface ObservationListQuery {
  projectDocumentId: string;
  search?: string;
  status?: ObservationStatus;
  page?: number;
  pageSize?: number;
}

export interface ObservationStatusChange {
  status: ObservationStatus;
  conclusion?: string;
}

export interface ObservationSummaryItem {
  documentId: string;
  reporterName: string;
  result: ObservationResult;
  category?: string;
  excerpt: string;
  hasScreenshot: boolean;
  hasRecording: boolean;
  createdAt: string;
}

export interface ObservationSummaryProject {
  projectDocumentId: string;
  /** Mismo identificador que `Project.id` y que la URL del proyecto. */
  projectKey: string;
  projectName: string;
  pendingCount: number;
  latestAt: string;
  latest: ObservationSummaryItem[];
}

export interface ObservationSummary {
  totalPending: number;
  projects: ObservationSummaryProject[];
}
