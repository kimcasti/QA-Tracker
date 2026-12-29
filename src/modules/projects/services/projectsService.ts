import { tr } from '../../../i18n/format';
import dayjs from 'dayjs';
import { isApplicationType } from '../../../components/about/projectAiContext';
import { localDateOnly } from '../../../utils/dateOnly';
import { parseDesignSystem, type DesignSystem } from '../../../services/designSystem';
import { Http } from '../../../config/http';
import { ProposalType, type Project } from '../../../types';
import { projectStatusFromApi, projectStatusToApi } from '../../shared/services/enumMappers';
import { nullifyUndefined, upsertDocument } from '../../shared/services/strapi';
import {
  findProjectContext,
  getActiveOrganizationDocumentId,
  getWorkspace,
  invalidateWorkspaceCache,
} from '../../workspace/services/workspaceService';
import type { WorkspaceDto } from '../../workspace/types/api';
import { readArchiveFields } from '../utils/projectArchive';
import { parseProjectEnvironments } from '../utils/projectEnvironments';
import type { ProjectDto } from '../types/api';

function parseServiceBillingPhases(value: ProjectDto['serviceBillingPhases']) {
  if (Array.isArray(value)) {
    return value;
  }

  if (typeof value !== 'string' || !value.trim()) {
    return [];
  }

  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function mapProject(document: WorkspaceDto['projects'][number]): Project {
  return {
    documentId: document.documentId,
    id: document.key,
    name: document.name,
    organizationName: document.organization?.name,
    description: document.description || '',
    version: document.version || '',
    status: projectStatusFromApi(document.status),
    createdAt: localDateOnly(document.createdAt) || dayjs().format('YYYY-MM-DD'),
    icon: document.icon,
    logo: document.logoDataUrl,
    teamMembers: document.teamMembers || [],
    purpose: document.purpose || '',
    coreRequirements: document.coreRequirements || [],
    businessRules: document.businessRules || '',
    aiProjectInsights: document.aiProjectInsights || '',
    aiWireframeBrief: document.aiWireframeBrief || '',
    applicationType: isApplicationType(document.applicationType) ? document.applicationType : undefined,
    // null = sin librería; valor ausente o corrupto = undefined (no se reenvía al guardar).
    designSystem: document.designSystem === null ? null : parseDesignSystem(document.designSystem),
    aiProjectInsightsContextHash: document.aiProjectInsightsContextHash || '',
    aiWireframeBriefContextHash: document.aiWireframeBriefContextHash || '',
    serviceBillingPhases: parseServiceBillingPhases(document.serviceBillingPhases),
    proposalType:
      document.proposalType === ProposalType.PHASES ||
      document.proposalType === ProposalType.SERVICES ||
      document.proposalType === ProposalType.MIXED
        ? document.proposalType
        : undefined,
    proposalSentAt: document.proposalSentAt || '',
    projectStartAt: document.projectStartAt || '',
    applicationCreatedAt: document.applicationCreatedAt || '',
    environments: parseProjectEnvironments(document.environments),
    contractNumber: document.contractNumber || '',
    proposalNumber: document.proposalNumber || '',
    currency: document.currency || '',
    paymentTermsDays:
      typeof document.paymentTermsDays === 'number' ? document.paymentTermsDays : undefined,
    proposalOwner: document.proposalOwner || '',
    ...readArchiveFields(document),
  };
}

async function findProjectDocumentId(projectId: string) {
  const context = await findProjectContext(projectId);
  return context?.documentId || null;
}

export async function getProjects() {
  const workspace = await getWorkspace();
  return workspace.projects || [];
}

export async function saveProject(project: Project) {
  const documentId = await findProjectDocumentId(project.id);
  const organizationDocumentId = await getActiveOrganizationDocumentId();

  if (!organizationDocumentId) {
    throw new Error('No active organization was found for the current session.');
  }

  const saved = await upsertDocument<ProjectDto>('/api/projects', documentId, {
    ...nullifyUndefined({
      name: project.name,
      key: project.id,
      description: project.description,
      version: project.version,
      status: projectStatusToApi(project.status),
      icon: project.icon || '',
      logoDataUrl: project.logo,
      teamMembers: project.teamMembers || [],
      purpose: project.purpose || '',
      coreRequirements: project.coreRequirements || [],
      businessRules: project.businessRules || '',
      aiProjectInsights: project.aiProjectInsights || '',
      aiWireframeBrief: project.aiWireframeBrief || '',
      aiProjectInsightsContextHash: project.aiProjectInsightsContextHash || '',
      aiWireframeBriefContextHash: project.aiWireframeBriefContextHash || '',
      // Los datos comerciales (propuesta, moneda, fases de facturación) se gestionan en las propuestas:
      // no se reenvían desde el proyecto para no pisar lo que ya haya guardado.
    }),
    // Keys the API handles by presence: undefined stays omitted.
    ...(project.applicationType !== undefined
      ? { applicationType: project.applicationType || null }
      : {}),
    ...(project.designSystem !== undefined ? { designSystem: project.designSystem } : {}),
    ...(project.applicationCreatedAt !== undefined
      ? { applicationCreatedAt: project.applicationCreatedAt || null }
      : {}),
    ...(project.environments !== undefined ? { environments: project.environments } : {}),
  });

  invalidateWorkspaceCache();
  return mapProject(saved);
}

/**
 * Guarda solo el brief de wireframes y su hash (PUT /projects/:documentId/wireframe-brief), para
 * quien puede crear el brief pero no editar el proyecto (Designer).
 */
export async function saveWireframeBrief(documentId: string, brief: string, hash: string) {
  try {
    const response = await Http.put<{
      data: { documentId: string; aiWireframeBrief: string; aiWireframeBriefContextHash: string };
    }>(`/api/projects/${encodeURIComponent(documentId)}/wireframe-brief`, {
      data: { aiWireframeBrief: brief, aiWireframeBriefContextHash: hash },
    });
    return response.data.data;
  } finally {
    invalidateWorkspaceCache();
  }
}

/**
 * Guarda solo el sistema de diseño (PUT /projects/:documentId/design-system), para quien puede
 * generar wireframes pero no editar el proyecto (Designer). `null` quita la librería.
 */
export async function saveProjectDesignSystem(documentId: string, designSystem: DesignSystem | null) {
  try {
    const response = await Http.put<{
      data: { documentId: string; designSystem: unknown };
    }>(`/api/projects/${encodeURIComponent(documentId)}/design-system`, {
      data: { designSystem },
    });
    return response.data.data;
  } finally {
    invalidateWorkspaceCache();
  }
}

/** Campos del contexto del proyecto que acepta PUT /projects/:documentId/context. Cualquier otra clave da 400. */
export interface ProjectContextFields {
  purpose?: string | null;
  coreRequirements?: string[];
  businessRules?: string | null;
  applicationType?: string | null;
  designSystem?: DesignSystem | null;
}

const PROJECT_CONTEXT_KEYS = [
  'purpose',
  'coreRequirements',
  'businessRules',
  'applicationType',
  'designSystem',
] as const;

/**
 * Guarda solo el contexto del proyecto (PUT /projects/:documentId/context), para quien puede editar
 * el contexto pero no el proyecto (Designer). Solo envía las cinco claves del contexto que vengan definidas.
 */
export async function saveProjectContext(documentId: string, fields: ProjectContextFields) {
  const data: Record<string, unknown> = {};
  for (const key of PROJECT_CONTEXT_KEYS) {
    if (fields[key] !== undefined) data[key] = fields[key];
  }

  try {
    const response = await Http.put<{
      data: { documentId: string } & ProjectContextFields;
    }>(`/api/projects/${encodeURIComponent(documentId)}/context`, { data });
    return response.data.data;
  } finally {
    invalidateWorkspaceCache();
  }
}

async function changeArchiveState(projectId: string, action: 'archive' | 'unarchive') {
  const documentId = await findProjectDocumentId(projectId);
  if (!documentId) {
    throw new Error(tr('apiErrors.service.projectNotFound'));
  }

  try {
    const response = await Http.post<{ data: ProjectDto }>(
      `/api/projects/${encodeURIComponent(documentId)}/${action}`,
    );
    return mapProject(response.data.data);
  } finally {
    // Archivar o recuperar cambia el cupo del plan y la lista: nunca se reutiliza la caché.
    invalidateWorkspaceCache();
  }
}

/** Saca el proyecto de la lista y lo deja en solo lectura (libera un cupo del plan). */
export function archiveProject(projectId: string) {
  return changeArchiveState(projectId, 'archive');
}

/** Lo devuelve a la lista. La API exige que haya cupo en el plan. */
export function unarchiveProject(projectId: string) {
  return changeArchiveState(projectId, 'unarchive');
}
